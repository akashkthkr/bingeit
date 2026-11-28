// The page's side of the canvas (docs/tv-rendering.md): it hands the canvas to the worker that draws on
// it, tells it which of its screens is on top and whether it has the remote, forwards the remote while
// it has, keeps localStorage for it, and passes on what happens there.
import { screenId, type FilmStatus, type ScreenAsk, type SheetAnswer, type SurfaceEvent, type ToHost, type ToWorker } from '../shared/host-protocol';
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
  /** The atlases in one file (tv/fonts/atlas-pack.ts), in place of `atlases`. */
  atlasPack?: Blob;
  imagesThroughEngine: boolean;
  dev: boolean;
  /** When the page was launched (performance.timeOrigin). */
  launchedAt?: number;
}

/** The canvas under the page, as the page's screens use it. */
export interface Surface {
  /** This screen is on top; `keys` when focus is in it. */
  show(screen: ScreenAsk, keys: boolean): void;
  /** This screen left the top: nothing is drawn unless another has been shown since. */
  hide(screen: ScreenAsk): void;
  /** A stacked screen is gone for good (Back from it). */
  drop(key: string): void;
  on(listener: (event: SurfaceEvent) => void): () => void;
  /** What a screen asked the page for (the full trailer) was answered, or closed without an answer. */
  answer(answer?: SheetAnswer): void;
  /** Whether the trailer preview a screen asked for is playing now. */
  previewing(on: boolean): void;
  /** What has changed in the film a player screen is drawn over (or in the trailer, for a trailer's). */
  film(key: string, status: Partial<FilmStatus>): void;
  /** Something to say over the worker's screens, as one of its own messages. */
  say(text: string): void;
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
  let shown: ScreenAsk | undefined;
  let keys = false;
  deps.canvas.style.visibility = 'hidden';
  deps.worker.postMessage({ type: 'init', canvas, screen: deps.screen, storage: first, fonts: deps.fonts, atlases: deps.atlases, ...(deps.atlasPack ? { atlasPack: deps.atlasPack } : {}), imagesThroughEngine: deps.imagesThroughEngine, dev: deps.dev, ...(deps.launchedAt === undefined ? {} : { launchedAt: deps.launchedAt }) }, [canvas]);
  const forward = (up: boolean) => (event: Event) => {
    if (!keys) return; // the page's own screens have the remote
    const keyCode = (event as KeyboardEvent).keyCode;
    // The app's keys are the app's: not the page's (no scrolling, no going back in history).
    if (actionFor({ keyCode }) !== undefined) event.preventDefault();
    // When it was pressed: the event's time is on the page's clock, which starts at performance.timeOrigin;
    // a key from the laptop says when the engine got it (dev-remote.ts).
    const pressed = (event as { pressed?: number }).pressed ?? performance.timeOrigin + event.timeStamp;
    deps.worker.postMessage({ type: 'key', keyCode, up, pressed });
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
  // A screen that leaves the top, or the stack, is told of at the end of the turn: when another of the
  // worker's takes its place in the same turn (a title starting, then its player), the worker hears of
  // that one first and never draws a frame of nothing between the two.
  let leaving = false;
  const dropped: string[] = [];
  const later = () => {
    if (leaving) return;
    leaving = true;
    void Promise.resolve().then(() => {
      leaving = false;
      if (shown === undefined) tell();
      for (const key of dropped.splice(0)) deps.worker.postMessage({ type: 'drop', key });
    });
  };
  const tell = () => {
    // What the page's screens wrote meanwhile (a title watched, kept or liked) goes with it.
    const items = snapshot(deps.storage);
    const now = JSON.stringify(items);
    const storage = shown !== undefined && now !== sent ? ((sent = now), { storage: items }) : {};
    deps.worker.postMessage({ type: 'show', screen: shown ?? null, keys, ...storage });
    deps.canvas.style.visibility = shown === undefined ? 'hidden' : 'visible';
  };
  return {
    show(screen, hasKeys) {
      shown = screen;
      keys = hasKeys;
      tell();
    },
    hide(screen) {
      if (!shown || screenId(shown) !== screenId(screen)) return;
      shown = undefined;
      keys = false;
      later();
    },
    on(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    drop(key) {
      dropped.push(key);
      later();
    },
    answer: (answer) => deps.worker.postMessage({ type: 'answer', ...(answer ? { answer } : {}) }),
    previewing: (on) => deps.worker.postMessage({ type: 'previewing', on }),
    film: (key, status) => deps.worker.postMessage({ type: 'film', key, status }),
    say: (text) => deps.worker.postMessage({ type: 'say', text }),
  };
}
