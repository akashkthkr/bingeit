// A text is heard of once laid out, and an image once loaded: with its size as drawn.
import type { ElementNode } from '@solidtv/solid';

/** A handler for a node's `loaded` event that passes on the size. */
export const sized =
  (use: (w: number, h: number) => void) =>
  (_node: ElementNode, loaded?: { dimensions: { w: number; h: number } }): void => {
    const { w, h } = (loaded as { dimensions: { w: number; h: number } }).dimensions;
    use(w, h);
  };
