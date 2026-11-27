// How the screens move, defined once for the page and the WebGL screens (docs/tv-rendering.md).

/** Focus must rest this long on a tile before its trailer starts: scrolling past loads nothing. */
export const PREVIEW_REST_MS = 500;
/**
 * The top section and the widened tile follow focus once it rests this long: skimming along a row
 * then moves only the focus ring and the row, as smooth TV interfaces do.
 */
export const REST_MS = 300;
/**
 * Focus pausing this long on a tile starts loading what it shows widened, before the rest: half the wait
 * is spent loading. Short enough to gain time, long enough that a fast skim loads nothing.
 */
export const AIM_MS = 150;
/**
 * This long after a rest, its own motion (the widening, the top section rising) has ended: work for the
 * next moves starts then, so it never shares a frame with that motion.
 */
export const CALM_MS = 400;
/** And this long before the top section looks up quality badges. */
export const BADGES_REST_MS = 700;
/** The curve every motion follows. */
export const EASE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';
/** A row sliding to the next tile, and the column of rows to the next row. */
export const SLIDE_MS = 320;
/** A tile widening, and the tiles after it moving aside. */
export const WIDEN_MS = 260;
