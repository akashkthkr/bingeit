import { onCleanup, onMount } from 'solid-js';
import { actionFor, type Action } from './keys';

/** Calls `handler` for every remote key while the calling component is on screen. */
export function useKeys(handler: (action: Action) => void): void {
  const listener = (event: KeyboardEvent) => {
    const action = actionFor(event);
    if (action === undefined) return;
    event.preventDefault();
    handler(action);
  };
  onMount(() => document.addEventListener('keydown', listener));
  onCleanup(() => document.removeEventListener('keydown', listener));
}
