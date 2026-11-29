// The remote, in the worker: keys arrive from the page as messages and reach the screens as actions.
import { createContext, onCleanup, useContext } from 'solid-js';
import { actionFor, type Action } from '../ui/remote/keys';

export interface KeyHub {
  /** A key as the page received it; `pressed`, when the remote's key was pressed, and `sent`, when the page
   * passed it on (ms since 1970). */
  press(keyCode: number, up: boolean, pressed?: number, sent?: number): void;
  /** Hears every key press as an action, while `enabled` says so (always, when not given); returns how to stop. */
  listen(listener: (action: Action) => void, enabled?: () => boolean): () => void;
  /** As `listen`, also for keys that are no action of the app's (undefined then). */
  listenAll(listener: (action: Action | undefined) => void, enabled?: () => boolean): () => void;
}

/** `handled` is told when each key arrived and how long the screens took over it (the frame probe). */
export function createKeyHub(now: () => number, handled?: (at: number, ms: number, pressed?: number, sent?: number) => void): KeyHub {
  const listeners = new Set<{ hear(action: Action | undefined): void; enabled(): boolean }>();
  const add = (hear: (action: Action | undefined) => void, enabled: () => boolean = () => true) => {
    const listener = { hear, enabled };
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  return {
    press(keyCode, up, pressed, sent) {
      if (up) return;
      const at = now();
      const action = actionFor({ keyCode });
      // Who hears a key is settled when it arrives: one given the remote by that very key (focus moving
      // from a tab up to the top bar, or down from it) does not hear it too.
      for (const listener of [...listeners].filter((l) => l.enabled())) listener.hear(action);
      handled?.(at, now() - at, pressed, sent);
    },
    listen: (listener, enabled) => add((action) => action !== undefined && listener(action), enabled),
    listenAll: add,
  };
}

export const Keys = createContext<KeyHub>();

/** Calls `handler` for every key while the calling component is mounted and `enabled` says so. */
export function useKeys(handler: (action: Action) => void, enabled: () => boolean = () => true): void {
  const hub = useContext(Keys) as KeyHub;
  onCleanup(hub.listen(handler, enabled));
}

/** As `useKeys`, for a screen that also reacts to keys that are no action of the app's (the player: any key
 * brings its bar back). */
export function useAllKeys(handler: (action: Action | undefined) => void, enabled: () => boolean = () => true): void {
  const hub = useContext(Keys) as KeyHub;
  onCleanup(hub.listenAll(handler, enabled));
}
