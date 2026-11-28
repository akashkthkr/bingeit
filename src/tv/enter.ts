// How a sheet, a card or a message comes onto the WebGL screens, as the page's do (the CSS's keyframes
// "rise" and "slidein"): from a little off its place and clear, to its place.
import type { ElementNode } from '@solidtv/solid';
import { EASE } from '../ui/design/motion';

/** Props for a node at its parent's origin that holds what enters: it starts `from` there, clear. */
export function entering(from: { x?: number; y?: number }, duration: number): { alpha: number; x: number; y: number; onCreate(node: ElementNode): void } {
  return {
    alpha: 0,
    x: from.x ?? 0,
    y: from.y ?? 0,
    onCreate: (node) => void node.animate({ alpha: 1, x: 0, y: 0 }, { duration, easing: EASE }).start(),
  };
}
