// Build step (vite.config.ts): the stylesheet is written in design pixels, as
// drawn on the 1920x1080 reference; every `Npx` becomes N design units, so the
// whole screen scales with the canvas. Code-built styles use `u()` (tokens.ts).
import { UNIT } from './tokens';

/** "0 12px 40px" -> "0 calc(12 * var(--u)) calc(40 * var(--u))". */
export function toUnits(value: string): string {
  return value.replace(/(-?\d*\.?\d+)px\b/g, (_, n: string) => (Number(n) === 0 ? '0' : `calc(${n} * var(${UNIT}))`));
}

/** The same, as a PostCSS plugin for Vite. */
export const designUnits = () => ({
  postcssPlugin: 'bingeit-design-units',
  Declaration(decl: { value: string }) {
    if (decl.value.includes('px')) decl.value = toUnits(decl.value);
  },
});
designUnits.postcss = true;
