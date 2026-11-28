// The rows are made a screen at a time (docs/loading.md). Made all at once, Home's ~12 rows of ~20 titles
// held the worker ~2 s at launch on the TV, and no poster was asked for until the end of it (an image loads
// once its node is made and in reach of the screen; measured 2026-11-28). So what the first screen shows is
// made with it; the rest follows a slice at a time once that screen is drawn, nearest the focus first,
// while the remote is still. What a key could bring on screen is made already, by the key before it: focus
// moving makes at most a row's first screen of tiles, or one tile along a row.
import { createComputed, createEffect, createSignal, on, onCleanup, type Accessor, type Setter } from 'solid-js';
import type { createBrowseState, Line } from '../../ui/browse/browse-state';
import { CALM_MS, REST_MS } from '../../ui/design/motion';
import { CANVAS, SIZE } from '../../ui/design/tokens';
import { useAllKeys } from '../keys';
import { BOUNDS_BELOW, TILES_AHEAD } from '../settings';

/** Between two slices: frames are drawn between them (the screen's images go to the GPU on still frames). */
export const SLICE_MS = 80;
/**
 * A slice waits until the remote has been still this long: a rest (REST_MS), then the rest's own motion (the
 * top section changing to the title focus rested on). A slice in between would share its frames.
 */
export const STILL_MS = REST_MS + CALM_MS;

/** The rows' area, under the top section. */
const VIEW = CANVAS.height - SIZE.rowsTop;

/**
 * How many tiles a screen of a row is: those on screen with its column at the gutter, and as many beyond as
 * the renderer loads images for, so each is there to load before the row slides it in.
 */
export const screenOfTiles = (step: number): number => Math.ceil((CANVAS.width - SIZE.gutter) / step) + TILES_AHEAD;

type Browse = Pick<ReturnType<typeof createBrowseState>, 'rows' | 'tops' | 'height' | 'r' | 'col' | 'stepOf'>;

interface Made {
  row: Accessor<boolean>;
  setRow: Setter<boolean>;
  /** How many of its tiles, from the first. */
  tiles: Accessor<number>;
  setTiles: Setter<number>;
}

export interface Making {
  /** Whether the row is made. */
  row(line: Line): boolean;
  /** How many of its tiles are made, from the first: in order, as a node made later is drawn later (a Top 10
   * rank reaches over the tile before it). */
  tiles(line: Line): number;
}

/** `header`: focus can be above the rows (row -1, the filter chips), the rows' area then at the top. */
export function createMaking(state: Browse, header: boolean): Making {
  // By line: a row whose titles change is a new line, drawn anew (browse-state.ts), so it is made anew too.
  const made = new WeakMap<Line, Made>();
  const of = (line: Line): Made => {
    let m = made.get(line);
    if (!m) {
      const [row, setRow] = createSignal(false);
      const [tiles, setTiles] = createSignal(0);
      m = { row, setRow, tiles, setTiles };
      made.set(line, m);
    }
    return m;
  };
  const screen = (line: Line) => screenOfTiles(state.stepOf(line));
  /** Makes the row, if it is not yet, with its tiles to a screen past its column. Nothing made is unmade. */
  const make = (line: Line) => {
    const m = of(line);
    m.setRow(true);
    m.setTiles((was) => Math.max(was, state.col(line) + screen(line)));
  };

  // At once, and again in the key that moves focus: the rows on screen with focus a row up or down (where a
  // key takes it), and those whose images load now (the screen and the renderer's margin below it: the next
  // row). Each to a screen past its column, so a key along it never shows a tile that is not made.
  createComputed(() => {
    const all = state.rows();
    if (all.length === 0) return;
    const tops = state.tops();
    const r = state.r();
    /** Where the column of rows is scrolled to with focus on row `k` (as browse-state's offset). */
    const offset = (k: number) => (k < 0 ? 0 : (tops[k] as number));
    const from = offset(Math.max(header ? -1 : 0, r - 1));
    const to = Math.max(offset(r) + VIEW + BOUNDS_BELOW, offset(Math.min(all.length - 1, r + 1)) + VIEW);
    all.forEach((line, i) => {
      if ((tops[i] as number) < to && (tops[i + 1] ?? state.height()) > from) make(line);
    });
  });

  /** Makes the next slice and says whether there was one: the nearest row to the focus (below before above)
   * with something left to make, its first screen of tiles or the next. */
  const slice = (): boolean => {
    const all = state.rows();
    const at = Math.max(0, state.r());
    const far = (i: number) => (i > at ? 2 * (i - at) - 1 : 2 * (at - i));
    const order = all.map((_, i) => i).sort((a, b) => far(a) - far(b));
    for (const i of order) {
      const line = all[i] as Line;
      const m = of(line);
      if (!m.row()) return make(line), true;
      if (m.tiles() < (line.items?.length ?? 0)) return m.setTiles(m.tiles() + screen(line)), true;
    }
    return false;
  };

  // Never in a key: keys only say when the remote was last pressed, and a slice due within STILL_MS of it
  // waits until then.
  let heard = -Infinity;
  useAllKeys(() => (heard = Date.now()));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wake = (ms: number) => {
    if (timer === undefined) timer = setTimeout(turn, ms);
  };
  function turn() {
    timer = undefined;
    const wait = heard + STILL_MS - Date.now();
    if (wait > 0) wake(wait);
    else if (slice()) wake(SLICE_MS);
  }
  // From the first frame on: the first screen is drawn, its images asked for, before anything else is made.
  let drawn = false;
  const frame = requestAnimationFrame(() => {
    drawn = true;
    wake(SLICE_MS);
  });
  // A row whose titles came (or changed) is a new line to make: slicing goes on, or starts again.
  createEffect(on(state.rows, () => drawn && wake(SLICE_MS), { defer: true }));
  onCleanup(() => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  });

  return { row: (line) => of(line).row(), tiles: (line) => of(line).tiles() };
}
