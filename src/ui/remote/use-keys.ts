import { createContext, onCleanup, onMount, useContext } from 'solid-js';
import { actionFor, type Action } from './keys';

/**
 * Whether the screen inside it is the one on top. Screens below stay mounted
 * (so going back keeps their place) but must not react to the remote.
 */
export const KeysActive = createContext<() => boolean>(() => true);

/** Calls `handler` for every remote key while the calling component is on screen and on top. */
export function useKeys(handler: (action: Action) => void): void {
  const active = useContext(KeysActive);
  const listener = (event: KeyboardEvent) => {
    const action = actionFor(event);
    // A key one part of the screen took (it called preventDefault) is not handled again by another,
    // e.g. when Up moves focus from the rows to the tabs in the middle of the same key press.
    if (action === undefined || event.defaultPrevented || !active()) return;
    event.preventDefault();
    handler(action);
  };
  onMount(() => document.addEventListener('keydown', listener));
  onCleanup(() => document.removeEventListener('keydown', listener));
}
