// The page's side of the canvas (docs/tv-rendering.md): once the worker that draws on it is started
// (bootstrap.ts), it tells it which of its screens is on top and whether it has the remote, forwards the
// remote while it has, keeps localStorage for it, and passes on what happens there.
import { screenId, type FilmStatus, type ScreenAsk, type SheetAnswer, type SurfaceEvent, type ToHost } from '../shared/host-protocol';
import { actionFor, heldKeys } from '../ui/remote/keys';
import { snapshot, type Booted } from './bootstrap';

export interface HostDeps {
  /** The canvas the worker draws on, shown only while one of its screens is on top. */
  canvas: { style: { visibility: string } };
  /** The worker, started (bootstrap.ts). */
  booted: Booted;
  /** Where the remote's keys arrive: the page's document. */
  keys: EventTarget;
  storage: Storage;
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
  /** When the page's loader showed Home itself, before the app's script took over (bootstrap.ts), if it did. */
  revealedAt?: number | undefined;
}

export function startHost(deps: HostDeps): Surface {
  const worker = deps.booted.worker;
  let sent = deps.booted.storage;
  let shown: ScreenAsk | undefined;
  let keys = false;
  const held = heldKeys();
  const forward = (up: boolean) => (event: Event) => {
    const repeat = held(event as KeyboardEvent, up);
    if (!keys) return; // the page's own screens have the remote
    const keyCode = (event as KeyboardEvent).keyCode;
    // The app's keys are the app's: not the page's (no scrolling, no going back in history).
    if (actionFor({ keyCode }) !== undefined) event.preventDefault();
    // When it was pressed: the event's time is on the page's clock, which starts at performance.timeOrigin;
    // a key from the laptop says when the engine got it (dev-remote.ts).
    const pressed = (event as { pressed?: number }).pressed ?? performance.timeOrigin + event.timeStamp;
    worker.postMessage({ type: 'key', keyCode, up, pressed, sent: performance.timeOrigin + performance.now(), ...(repeat ? { repeat } : {}) });
  };
  deps.keys.addEventListener('keydown', forward(false));
  deps.keys.addEventListener('keyup', forward(true));
  const listeners = new Set<(event: SurfaceEvent) => void>();
  const handle = (event: MessageEvent<ToHost>) => {
    const message = event.data;
    if (message.type !== 'storage') for (const listener of [...listeners]) listener(message);
    else if (message.value === null) deps.storage.removeItem(message.key);
    else deps.storage.setItem(message.key, message.value);
  };
  // What the worker said before the app's script listened is heard once the app's screens are drawn (they
  // listen as they are: Home's first row may already be there), in order, before anything said since.
  const early = deps.booted.release();
  let pending: Array<MessageEvent<ToHost>> | undefined = early.length > 0 ? early : undefined;
  worker.addEventListener('message', (event) => (pending ? pending.push(event) : handle(event)));
  if (pending)
    setTimeout(() => {
      const said = pending as Array<MessageEvent<ToHost>>;
      pending = undefined;
      said.forEach(handle);
    }, 0);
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
      for (const key of dropped.splice(0)) worker.postMessage({ type: 'drop', key });
    });
  };
  const tell = () => {
    // What the page's screens wrote meanwhile (a title watched, kept or liked) goes with it.
    const items = snapshot(deps.storage);
    const now = JSON.stringify(items);
    const storage = shown !== undefined && now !== sent ? ((sent = now), { storage: items }) : {};
    worker.postMessage({ type: 'show', screen: shown ?? null, keys, ...storage });
    deps.canvas.style.visibility = shown === undefined ? 'hidden' : 'visible';
  };
  const revealedAt = deps.booted.revealedAt();
  // Home shown already: the worker has the tabs, with the remote, until the app's screens say otherwise.
  if (revealedAt !== undefined) {
    shown = { kind: 'tabs' };
    keys = true;
    deps.canvas.style.visibility = 'visible';
  }
  return {
    revealedAt,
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
    answer: (answer) => worker.postMessage({ type: 'answer', ...(answer ? { answer } : {}) }),
    previewing: (on) => worker.postMessage({ type: 'previewing', on }),
    film: (key, status) => worker.postMessage({ type: 'film', key, status }),
    say: (text) => worker.postMessage({ type: 'say', text }),
  };
}
