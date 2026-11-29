// Starts the worker that draws, from the page's own HTML at its first frame, before the app's script is
// read (scripts/build.mjs puts it there). The worker is made at once from a few lines (worker-prelude.ts)
// and reads its own files: its script, Home's atlases, the fonts. The page only hands it the canvas and its
// start (`init`) once it has the canvas, and keeps what it says until the app's script listens (host.ts takes
// it over). On the TV the page's thread is slow to start (its first paint, Tizen's APIs): the page read the
// worker's script and the atlases itself before, and the worker was made 0.35-0.75 s after launch and had
// its atlases at ~0.9-1.0 s (measured 2026-11-28).
import type { InitMessage, ToHost } from '../shared/host-protocol';
import { actionFor, heldKeys } from '../ui/remote/keys';
import { atlasReader, workerPrelude, workerScript } from './worker-prelude';

/** The launch screen fades out over this long (styles.css: .splash), then goes. */
export const SPLASH_FADE_MS = 500;
/** The page's own scripts are read by then at the latest. */
export const PAGE_SCRIPTS_MAX_MS = 6000;
/** And this long after Home is shown at the latest: its first pictures are on the GPU by then (~0.5 s on
 * the TV), and opening a title waits for the page's scripts. */
export const PAGE_AFTER_HOME_MS = 1000;

export interface BootFiles {
  /** The worker's script (a file of the package). */
  worker: string;
  /** Each font family's file. */
  fonts: Record<string, string>;
  /** The atlases' packs: Home's faces, and the others (tv/fonts/atlas-pack.ts). */
  atlases: { first: string; later: string };
  dev: boolean;
  /**
   * The engine's Tizen app id: launched once Home is up, with the page's scripts. Home does not need it (the
   * catalog is read from the internet, the posters by the worker), and launched first it took the page's
   * thread 0.1-0.25 s (Tizen's APIs load on their first use) before the worker could be made.
   */
  service?: string;
}

export interface BootedWorker {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<ToHost>) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent<ToHost>) => void): void;
}

export interface Booted {
  worker: BootedWorker;
  /** The storage it was started with, as sent. */
  storage: string;
  /** Stops keeping what the worker says (and forwarding the remote), and hands over what it has said so far. */
  release(): Array<MessageEvent<ToHost>>;
  /**
   * Resolves once the page's own scripts may be read: Home's first screen has its pictures, or Home has been
   * shown PAGE_AFTER_HOME_MS, or it was released, or PAGE_SCRIPTS_MAX_MS have gone by (should the worker never
   * be ready, the page still comes to say so).
   */
  pageMay: Promise<void>;
  /** When Home was shown, on the page's clock, should it have been before the app's script took over. */
  revealedAt(): number | undefined;
  /** When (page's clock) the loader started, had the worker made, had the page parsed, the canvas handed over,
   * the storage read and the worker told to start: development builds time starting. */
  times: { began: number; made: number; parsed: number; transferred: number; stored: number; sent: number };
}

export interface BootWindow {
  document: { readyState?: string; getElementById(id: string): unknown; addEventListener(type: string, listener: (event: Event) => void): void; removeEventListener(type: string, listener: (event: Event) => void): void };
  location: { href: string };
  localStorage: Storage;
  innerWidth: number;
  innerHeight: number;
  performance: { timeOrigin: number; now(): number };
  setTimeout(handler: () => void, ms: number): unknown;
  URL: { new (url: string, base: string): { href: string }; createObjectURL(blob: Blob): string };
  Blob: new (parts: BlobPart[], options?: BlobPropertyBag) => Blob;
  MessageChannel: new () => { port1: MessagePort; port2: MessagePort };
  Worker: new (url: string) => BootedWorker;
  tizen?: { application?: { launch(id: string, ok: () => void, fail: () => void): void } };
}

/** The page's storage, item by item. */
export function snapshot(storage: Storage): Record<string, string> {
  const items: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i) as string;
    items[key] = storage.getItem(key) as string;
  }
  return items;
}

export async function bootstrap(win: BootWindow, files: BootFiles): Promise<Booted> {
  const began = win.performance.now();
  const absolute = (path: string) => new win.URL(path, win.location.href).href;
  const atlases = { first: absolute(files.atlases.first), later: absolute(files.atlases.later) };
  const script = (source: string) => win.URL.createObjectURL(new win.Blob([source], { type: 'text/javascript' }));
  const worker = new win.Worker(script(workerScript(workerPrelude, absolute(files.worker))));
  // Home's atlases, read by a worker of their own and handed to the drawing worker whole (worker-prelude.ts).
  const atlasesCome = new win.MessageChannel();
  new win.Worker(script(workerScript(atlasReader, atlases.first))).postMessage(null, [atlasesCome.port1]);
  const made = win.performance.now();
  // Started from the top of the page (scripts/boot-splash.mjs), it is made while the page is still being
  // read: the canvas is handed over once the page has it.
  if (win.document.readyState === 'loading') await new Promise<void>((resolve) => win.document.addEventListener('DOMContentLoaded', () => resolve()));
  const parsed = win.performance.now();
  const canvas = win.document.getElementById('screen') as { transferControlToOffscreen(): OffscreenCanvas; style: { visibility: string } };
  // Home is shown from here the moment the worker has it ready, and the remote goes to it, before the app's
  // script is read (that script then takes over: host.ts). Waiting for it, Home waited for the page's script.
  let may!: () => void;
  const pageMay = new Promise<void>((resolve) => (may = resolve));
  win.setTimeout(() => may(), PAGE_SCRIPTS_MAX_MS);
  // The engine with the page's scripts, once Home is up (BootFiles.service). The app's script launches it
  // again, which does nothing once it runs.
  void pageMay.then(() => {
    if (!files.service) return;
    try {
      win.tizen?.application?.launch(files.service, () => {}, () => {});
    } catch {
      // the app's script tries again
    }
  });
  let revealedAt: number | undefined;
  const held = heldKeys();
  const forward = (up: boolean) => (event: Event) => {
    const keyCode = (event as KeyboardEvent).keyCode;
    const repeat = held(event as KeyboardEvent, up);
    if (actionFor({ keyCode }) !== undefined) event.preventDefault();
    worker.postMessage({ type: 'key', keyCode, up, pressed: win.performance.timeOrigin + event.timeStamp, sent: win.performance.timeOrigin + win.performance.now(), ...(repeat ? { repeat } : {}) });
  };
  const down = forward(false);
  const up = forward(true);
  const reveal = () => {
    revealedAt = win.performance.now();
    worker.postMessage({ type: 'show', screen: { kind: 'tabs' }, keys: true });
    canvas.style.visibility = 'visible';
    const splash = win.document.getElementById('boot-splash') as { classList: { add(name: string): void }; remove(): void } | null;
    splash?.classList.add('gone');
    win.setTimeout(() => splash?.remove(), SPLASH_FADE_MS);
    win.document.addEventListener('keydown', down);
    win.document.addEventListener('keyup', up);
    win.setTimeout(() => may(), PAGE_AFTER_HOME_MS);
  };
  const heard: Array<MessageEvent<ToHost>> = [];
  const keep = (event: MessageEvent<ToHost>) => {
    heard.push(event);
    if (event.data.type === 'settled') may();
    if (event.data.type === 'ready' && revealedAt === undefined) reveal();
  };
  worker.addEventListener('message', keep);
  const offscreen = canvas.transferControlToOffscreen();
  canvas.style.visibility = 'hidden';
  const transferred = win.performance.now();
  const storage = snapshot(win.localStorage);
  const stored = win.performance.now();
  const init: InitMessage = {
    type: 'init',
    canvas: offscreen,
    screen: { width: win.innerWidth, height: win.innerHeight },
    storage,
    files: { fonts: Object.fromEntries(Object.entries(files.fonts).map(([family, path]) => [family, absolute(path)])), atlases },
    // A desktop browser reads the posters through the engine; the TV reads them itself (host-protocol.ts).
    imagesThroughEngine: win.tizen === undefined,
    dev: files.dev,
    launchedAt: win.performance.timeOrigin,
    atlasPort: atlasesCome.port2,
  };
  worker.postMessage(init, [offscreen, atlasesCome.port2]);
  const sent = win.performance.now();
  return {
    worker,
    storage: JSON.stringify(storage),
    release() {
      worker.removeEventListener('message', keep);
      win.document.removeEventListener('keydown', down);
      win.document.removeEventListener('keyup', up);
      may();
      return heard.splice(0);
    },
    pageMay,
    revealedAt: () => revealedAt,
    times: { began, made, parsed, transferred, stored, sent },
  };
}
