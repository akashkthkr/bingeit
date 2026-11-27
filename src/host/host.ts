// The page's side (docs/tv-rendering.md): it hands the canvas to the worker that draws the screens, then
// stays almost idle, so nothing on this thread (YouTube's player, later) can cost the screens a frame.
// It forwards the remote, keeps localStorage for the worker, and owns what only a page has.
import type { ToHost, ToWorker } from '../shared/host-protocol';
import { actionFor } from '../ui/remote/keys';

export interface WorkerLike {
  postMessage(message: ToWorker, transfer?: Transferable[]): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<ToHost>) => void): void;
}

export interface HostDeps {
  canvas: { transferControlToOffscreen(): OffscreenCanvas };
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

function snapshot(storage: Storage): Record<string, string> {
  const items: Record<string, string> = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i) as string;
    items[key] = storage.getItem(key) as string;
  }
  return items;
}

export function startHost(deps: HostDeps): void {
  const canvas = deps.canvas.transferControlToOffscreen();
  deps.worker.postMessage({ type: 'init', canvas, screen: deps.screen, storage: snapshot(deps.storage), fonts: deps.fonts, atlases: deps.atlases, imagesThroughEngine: deps.imagesThroughEngine, dev: deps.dev }, [canvas]);
  const forward = (up: boolean) => (event: Event) => {
    const keyCode = (event as KeyboardEvent).keyCode;
    // The app's keys are the app's: not the page's (no scrolling, no going back in history).
    if (actionFor({ keyCode }) !== undefined) event.preventDefault();
    deps.worker.postMessage({ type: 'key', keyCode, up });
  };
  deps.keys.addEventListener('keydown', forward(false));
  deps.keys.addEventListener('keyup', forward(true));
  deps.worker.addEventListener('message', (event) => {
    const message = event.data;
    if (message.value === null) deps.storage.removeItem(message.key);
    else deps.storage.setItem(message.key, message.value);
  });
}
