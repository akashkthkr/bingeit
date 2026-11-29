// How the screens move, defined once for the page and the WebGL screens (docs/tv-rendering.md).

/**
 * Focus must rest this long on a tile before its trailer starts: scrolling past loads nothing.
 * It was 500 ms. On the TV a preview's player blocks the screen for about a second while it loads
 * (measured 2026-11-27 from the product owner's own browsing: 340 ms a key on average), so at 500 ms
 * nearly every stop froze the next key. At this length it loads while a title is being read, not
 * between two presses. To come back down once one player is kept and reused (docs/loading.md).
 * 2026-11-28, the WebGL screens on the TV: with one player kept, each preview's load still holds the
 * page's thread (where the remote's keys arrive) for 100-370 ms, and the TV's frames stall up to 575 ms
 * as its video starts; with previews off, no stall over 74 ms. At 2.5 s a preview starts only once the
 * viewer has stopped to look, never between the presses of a browse.
 */
export const PREVIEW_REST_MS = 2500;
/**
 * Whether trailers play by themselves: a tile's that focus rests on (Home, the kind tabs, a title page's More
 * like this), and a title page's behind its info. Off since 2026-11-28. On the TV each one's start stalled
 * the screen 0.2-1 s (YouTube's player runs on the page's thread, where the remote's keys arrive, and its
 * video starts under the canvas), and the next keys ran into it: press to frame up to 975 ms on Home and
 * 834 ms leaving a title page with its trailer playing; under 70 ms without. A trailer plays when asked for
 * (the Trailer button), and YouTube's player loads only then.
 */
export const AUTOPLAY_TRAILERS = false;
/**
 * Home's tiles play their trailers by themselves all the same (2026-11-28, the product owner: Home "WITH
 * PREVIEWS"). Measured on the TV that day, frame by frame: only loading a new trailer costs (the page's
 * thread held 1.1-1.6 s in blocks of up to ~300 ms, and one frame gap of ~200 ms as the TV starts its
 * video); hiding, pausing, moving and resuming one cost nothing (under 50 ms). So a trailer loads only
 * once focus has rested (PREVIEW_REST_MS), hidden until it plays, and moving on only pauses and hides it.
 */
export const HOME_PREVIEWS = true;
/**
 * The top section follows focus once it rests this long: skimming along a row then changes only the
 * tiles, as smooth TV interfaces do. (The focused tile itself widens from the key.)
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
/**
 * A held key: a row glides one tile every this long, at one even speed (linear), for as long as the key is
 * held. The remote repeats a held key about ten times a second; taken one step a repeat, the screens moved
 * 8-10 tiles a second on the TV, faster than pictures can be had and than the worker can draw evenly: rows
 * of empty tiles, uneven motion (the product owner's film of it beside Netflix, 2026-11-29). Netflix moves
 * ~4.5 tiles a second under a held key (25 tiles in 5.6 s in that film), every picture there: the same here.
 */
export const GLIDE_MS = 220;
/** A held Up or Down: one row every this long. */
export const GLIDE_ROW_MS = 300;
/** The curve of a glide: one speed, so a step runs into the next without a pulse. */
export const GLIDE_EASE = 'linear';
/** A glide is over this long after the remote's last repeat, should its release not be heard. */
export const GLIDE_IDLE_MS = 400;
/** A tile widening, and the tiles after it moving aside. */
export const WIDEN_MS = 260;
/** A grid of posters with names (search results, a person's titles) sliding to the next line. */
export const GRID_SLIDE_MS = 300;
/** The search field's cursor: there for half of this, gone for the other half. */
export const CURSOR_BLINK_MS = 1000;
