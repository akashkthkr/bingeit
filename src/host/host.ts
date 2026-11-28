// The page's side of the canvas (docs/tv-rendering.md): it hands the canvas to the worker that draws the
// browse tabs, tells it which tab is on screen and whether it has the remote, forwards the remote while
// it has, keeps localStorage for it, and passes on what happens there.
import type { BrowseTabId, SheetAnswer, SurfaceEvent, ToHost, ToWorker } from '../shared/host-protocol';
import { actionFor } from '../ui/remote/keys';

export interface WorkerLike {
  postMessage(message: ToWorker, transfer?: Transferable[]): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<ToHost>) => void): void;
}

export interface HostDeps {
  canvas: { transferControlToOffscreen(): OffscreenCanvas; style: { visibility: string } };
  worker: WorkerLike;
  /** Where the remote's keys arrive: the page's document. */
  keys: EventTarget;
  storage: Storage;
  screen: { width: number; height: number };
  fonts: Record<string, string>;
  atlases: Record<string, string>;
  imagesThroughEngine: boolean;
  dev: boolean;
}

/** The canvas under the page, as the page's screens use it. */
export interface Surface {
  /** This tab is on screen; `keys` when focus is in it. */
  show(tab: BrowseTabId, keys: boolean): void;
  /** This tab left the screen: nothing is drawn unless another has been shown since. */
  hide(tab: BrowseTabId): void;
  on(listener: (event: SurfaceEvent) => void): () => void;
  /** The sheet a tab asked for was answered, or closed without a choice. */
  answer(answer?: SheetAnswer): void;
}

function snapshot(storage: Storage): Record<string, string> {
  const items: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i) as string;
    items[key] = storage.getItem(key) as string;
  }
  return items;
}

export function startHost(deps: HostDeps): Surface {
  const canvas = deps.canvas.transferControlToOffscreen();
  const first = snapshot(deps.storage);
  let sent = JSON.stringify(first);
  let shown: BrowseTabId | undefined;
  let keys = false;
  deps.canvas.style.visibility = 'hidden';
  deps.worker.postMessage({ type: 'init', canvas, screen: deps.screen, storage: first, fonts: deps.fonts, atlases: deps.atlases, imagesThroughEngine: deps.imagesThroughEngine, dev: deps.dev }, [canvas]);
  const forward = (up: boolean) => (event: Event) => {
    if (!keys) return; // the page's own screens have the remote
    const keyCode = (event as KeyboardEvent).keyCode;
    // The app's keys are the app's: not the page's (no scrolling, no going back in history).
    if (actionFor({ keyCode }) !== undefined) event.preventDefault();
    deps.worker.postMessage({ type: 'key', keyCode, up });
  };
  deps.keys.addEventListener('keydown', forward(false));
  deps.keys.addEventListener('keyup', forward(true));
  const listeners = new Set<(event: SurfaceEvent) => void>();
  deps.worker.addEventListener('message', (event) => {
    const message = event.data;
    if (message.type !== 'storage') for (const listener of [...listeners]) listener(message);
    else if (message.value === null) deps.storage.removeItem(message.key);
    else deps.storage.setItem(message.key, message.value);
  });
  const tell = () => {
    // What the page's screens wrote meanwhile (a title watched, kept or liked) goes with it.
    const items = snapshot(deps.storage);
    const now = JSON.stringify(items);
    const storage = shown !== undefined && now !== sent ? ((sent = now), { storage: items }) : {};
    deps.worker.postMessage({ type: 'show', tab: shown ?? null, keys, ...storage });
    deps.canvas.style.visibility = shown === undefined ? 'hidden' : 'visible';
  };
  return {
    show(tab, hasKeys) {
      shown = tab;
      keys = hasKeys;
      tell();
    },
    hide(tab) {
      if (shown !== tab) return;
      shown = undefined;
      keys = false;
      tell();
    },
    on(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    answer: (answer) => deps.worker.postMessage({ type: 'answer', ...(answer ? { answer } : {}) }),
  };
}
