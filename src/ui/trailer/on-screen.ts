import { createContext } from 'solid-js';

/**
 * Whether the screen inside it can be seen. Covered screens and tabs left
 * behind stay mounted (to keep their place) but are hidden, and a hidden
 * YouTube player still streams and decodes: trailers only exist on screen,
 * so nothing competes with the race or the player for bandwidth and decoder.
 */
export const OnScreen = createContext<() => boolean>(() => true);
