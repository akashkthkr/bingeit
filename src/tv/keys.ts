// The remote, in the worker: keys arrive from the page as messages and reach the screens as actions.
import { createContext, onCleanup, useContext } from 'solid-js';
import { actionFor, type Action } from '../ui/remote/keys';

export interface KeyHub {
  /** A key as the page received it. */
  press(keyCode: number, up: boolean): void;
  /** Hears every key press as an action; returns how to stop. */
  listen(listener: (action: Action) => void): () => void;
  /** Hears every key press, also of keys that are no action of the app's (undefined then). */
  listenAll(listener: (action: Action | undefined) => void): () => void;
}

/** `handled` is told when each key arrived and how long the screens took over it (the frame probe). */
export function createKeyHub(now: () => number, handled?: (at: number, ms: number) => void): KeyHub {
  const listeners = new Set<(action: Action | undefined) => void>();
  const add = (listener: (action: Action | undefined) => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  };
  return {
    press(keyCode, up) {
      if (up) return;
      const at = now();
      const action = actionFor({ keyCode });
      for (const listener of [...listeners]) listener(action);
      handled?.(at, now() - at);
    },
    listen: (listener) => add((action) => action !== undefined && listener(action)),
    listenAll: add,
  };
}

export const Keys = createContext<KeyHub>();

/** Calls `handler` for every key while the calling component is mounted and `enabled` says so. */
export function useKeys(handler: (action: Action) => void, enabled: () => boolean = () => true): void {
  const hub = useContext(Keys) as KeyHub;
  onCleanup(hub.listen((action) => (enabled() ? handler(action) : undefined)));
}

/** As `useKeys`, for a screen that also reacts to keys that are no action of the app's (the player: any key
 * brings its bar back). */
export function useAllKeys(handler: (action: Action | undefined) => void, enabled: () => boolean = () => true): void {
  const hub = useContext(Keys) as KeyHub;
  onCleanup(hub.listenAll((action) => (enabled() ? handler(action) : undefined)));
}
