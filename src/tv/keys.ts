// The remote, in the worker: keys arrive from the page as messages and reach the screens as actions. A held
// direction key is paced: the remote repeats it ~10 times a second, and the screens that ask for it (the
// rows, the grids) take one step every GLIDE_MS, a glide (ui/design/motion.ts).
import { createContext, createSignal, onCleanup, useContext } from 'solid-js';
import { GLIDE_IDLE_MS, GLIDE_MS, GLIDE_ROW_MS } from '../ui/design/motion';
import { actionFor, type Action } from '../ui/remote/keys';

export interface KeyHub {
  /** A key as the page received it; `pressed`, when the remote's key was pressed, and `sent`, when the page
   * passed it on (ms since 1970); `repeat`, whether it is the remote repeating a key held. */
  press(keyCode: number, up: boolean, pressed?: number, sent?: number, repeat?: boolean): void;
  /** Hears every key press as an action, while `enabled` says so (always, when not given); returns how to
   * stop. `paced`: of a held direction key it hears a step every GLIDE_MS (a row: GLIDE_ROW_MS), not each repeat. */
  listen(listener: (action: Action) => void, enabled?: () => boolean, paced?: boolean): () => void;
  /** As `listen`, also for keys that are no action of the app's (undefined then). */
  listenAll(listener: (action: Action | undefined) => void, enabled?: () => boolean): () => void;
  /** The direction a held key glides in, while it is held. */
  gliding(): Action | undefined;
}

/** How long a held key's step takes, by its direction. */
const PACE: Partial<Record<Action, number>> = { left: GLIDE_MS, right: GLIDE_MS, up: GLIDE_ROW_MS, down: GLIDE_ROW_MS };

/** `handled` is told when each key arrived and how long the screens took over it (the frame probe). */
export function createKeyHub(
  now: () => number,
  handled?: (at: number, ms: number, pressed?: number, sent?: number) => void,
  later: (run: () => void, ms: number) => unknown = setTimeout,
  never: (timer: unknown) => void = clearTimeout as (timer: unknown) => void,
): KeyHub {
  const listeners = new Set<{ hear(action: Action | undefined): void; enabled(): boolean; paced: boolean }>();
  const add = (hear: (action: Action | undefined) => void, enabled: () => boolean = () => true, paced = false) => {
    const listener = { hear, enabled, paced };
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  // Who hears a key is settled when it arrives: one given the remote by that very key (focus moving from a
  // tab up to the top bar, or down from it) does not hear it too.
  const tell = (action: Action | undefined, paced?: boolean) => {
    for (const listener of [...listeners].filter((l) => l.enabled() && (paced === undefined || l.paced === paced))) listener.hear(action);
  };
  const [gliding, setGliding] = createSignal<Action | undefined>(undefined);
  /** When the paced screens last took a step. */
  let stepped = -Infinity;
  /** The glide's next step, waiting for its time; and the glide's end, should no release be heard. */
  let due: unknown;
  let idle: unknown;
  const rest = () => {
    never(due);
    never(idle);
    due = undefined;
    setGliding(undefined);
  };
  return {
    press(keyCode, up, pressed, sent, repeat) {
      // Released: the glide is over, a step still waiting is not taken (focus stays where it is seen).
      if (up) return rest();
      const at = now();
      const action = actionFor({ keyCode });
      const pace = repeat && action !== undefined ? PACE[action] : undefined;
      if (pace === undefined) {
        // A press of its own (or a key that is not paced): heard at once, by all.
        rest();
        stepped = at;
        tell(action);
      } else {
        setGliding(action);
        never(idle);
        idle = later(rest, GLIDE_IDLE_MS);
        // Every repeat for those that take them all (the player's scrubbing); a step in its time for the others.
        tell(action, false);
        const wait = stepped + pace - at;
        if (due === undefined && wait <= 0) {
          stepped = at;
          tell(action, true);
        } else if (due === undefined) {
          due = later(() => {
            due = undefined;
            const then = now();
            stepped = then;
            tell(action, true);
            handled?.(then, now() - then);
          }, wait);
        }
      }
      handled?.(at, now() - at, pressed, sent);
    },
    listen: (listener, enabled, paced) => add((action) => action !== undefined && listener(action), enabled, paced),
    listenAll: add,
    gliding,
  };
}

export const Keys = createContext<KeyHub>();

/** Calls `handler` for every key while the calling component is mounted and `enabled` says so; `paced`: a
 * held direction key in steps (KeyHub.listen). */
export function useKeys(handler: (action: Action) => void, enabled: () => boolean = () => true, paced = false): void {
  const hub = useContext(Keys) as KeyHub;
  onCleanup(hub.listen(handler, enabled, paced));
}

/** As `useKeys`, for a screen that also reacts to keys that are no action of the app's (the player: any key
 * brings its bar back). */
export function useAllKeys(handler: (action: Action | undefined) => void, enabled: () => boolean = () => true): void {
  const hub = useContext(Keys) as KeyHub;
  onCleanup(hub.listenAll(handler, enabled));
}

/** The direction a held key glides in (undefined while none is held): the screens then move at one speed. */
export function useGliding(): () => Action | undefined {
  return (useContext(Keys) as KeyHub).gliding;
}
