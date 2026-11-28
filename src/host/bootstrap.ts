// Starts the worker that draws, from the page's own HTML at its first frame, before the app's script is
// read (scripts/build.mjs puts it there). On the TV's web engine a worker is only made once the page's
// thread is free, and reading the app's script kept that thread busy: the worker was made ~1.7-2.2 s after
// launch (measured 2026-11-28). This makes the worker from its file, hands it the canvas and its start
// (`init`) at once, then the fonts and the atlas pack once read (`assets`), and keeps what it says until
// the app's script listens (host.ts takes it over).
import type { AssetsMessage, InitMessage, ToHost } from '../shared/host-protocol';
import { fontUrls, readBlob, type Xhr } from './fonts';

export interface BootFiles {
  /** The worker's script (a file of the package). */
  worker: string;
  /** Each font family's file. */
  fonts: Record<string, string>;
  /** The atlases' pack. */
  pack: string;
  dev: boolean;
  /** The engine's Tizen app id: launched now, so it answers by the time Home is drawn. */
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
  /** Stops keeping what the worker says, and hands over what it has said so far. */
  release(): Array<MessageEvent<ToHost>>;
}

export interface BootWindow {
  document: { getElementById(id: string): unknown };
  localStorage: Storage;
  innerWidth: number;
  innerHeight: number;
  performance: { timeOrigin: number };
  URL: { createObjectURL(blob: Blob): string };
  XMLHttpRequest: new () => unknown;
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

/** A worker made from a file of the package: read as a blob (a page from file:// may not start one from a
 * file itself). */
export async function workerFrom(url: string, win: Pick<BootWindow, 'URL' | 'XMLHttpRequest' | 'Worker'>): Promise<BootedWorker> {
  const script = await readBlob(url, () => new win.XMLHttpRequest() as Xhr);
  if (!script) throw new Error(`the worker's script did not load: ${url}`);
  return new win.Worker(win.URL.createObjectURL(script));
}

export async function bootstrap(win: BootWindow, files: BootFiles): Promise<Booted> {
  // The engine first: it takes ~1.5 s to answer, which the launch screen waits for. The app's script
  // launches it again, which does nothing once it runs.
  if (files.service) {
    try {
      win.tizen?.application?.launch(files.service, () => {}, () => {});
    } catch {
      // the app's script tries again
    }
  }
  const xhr = () => new win.XMLHttpRequest() as Xhr;
  // The fonts and the pack are read while the worker is made and starts: it gets the canvas at once, and
  // them when they are read (InitMessage.assetsFollow). Reading the pack held the canvas back ~0.6 s.
  const assets = Promise.all([fontUrls(files.fonts, xhr, (blob) => win.URL.createObjectURL(blob)), readBlob(files.pack, xhr)]);
  const worker = await workerFrom(files.worker, win);
  const heard: Array<MessageEvent<ToHost>> = [];
  const keep = (event: MessageEvent<ToHost>) => void heard.push(event);
  worker.addEventListener('message', keep);
  const canvas = win.document.getElementById('screen') as { transferControlToOffscreen(): OffscreenCanvas; style: { visibility: string } };
  const offscreen = canvas.transferControlToOffscreen();
  canvas.style.visibility = 'hidden';
  const storage = snapshot(win.localStorage);
  const init: InitMessage = {
    type: 'init',
    canvas: offscreen,
    screen: { width: win.innerWidth, height: win.innerHeight },
    storage,
    fonts: {},
    atlases: {},
    assetsFollow: true,
    fontFamilies: Object.keys(files.fonts),
    // A desktop browser reads the posters through the engine; the TV reads them itself (host-protocol.ts).
    imagesThroughEngine: win.tizen === undefined,
    dev: files.dev,
    launchedAt: win.performance.timeOrigin,
  };
  worker.postMessage(init, [offscreen]);
  void assets.then(([fonts, atlasPack]) => worker.postMessage({ type: 'assets', fonts, atlases: {}, ...(atlasPack ? { atlasPack } : {}) } satisfies AssetsMessage));
  return {
    worker,
    storage: JSON.stringify(storage),
    release() {
      worker.removeEventListener('message', keep);
      return heard.splice(0);
    },
  };
}
