// How much longer than its rest (PREVIEW_REST_MS) a preview waits, learnt from the viewer. Starting a
// trailer holds the page's thread, where the remote's keys arrive, for about 1-2 s in blocks of up to
// ~400 ms (measured on the TV, 2026-11-28): a key pressed then waits for the block. A viewer who moves on
// while one is starting is browsing, not looking: the next waits longer. One who lets a preview play is
// looking: the wait comes back down.

/** After a preview is asked for, a key this soon means it was still starting. */
export const PREVIEW_START_WINDOW_MS = 2000;
/** What one such key adds to the wait, and one let play takes off it. */
export const PREVIEW_HOLD_STEP_MS = 1500;
export const PREVIEW_HOLD_MAX_MS = 4500;

export interface PreviewPace {
  /** How much longer than its rest the next preview waits. */
  hold(): number;
  /** A preview was asked for now. */
  started(at: number): void;
  /** A key, now. */
  key(at: number): void;
}

export function createPreviewPace(): PreviewPace {
  let extra = 0;
  let startedAt: number | undefined;
  return {
    hold: () => extra,
    started(at) {
      startedAt = at;
    },
    key(at) {
      if (startedAt === undefined) return;
      extra = at - startedAt < PREVIEW_START_WINDOW_MS ? Math.min(PREVIEW_HOLD_MAX_MS, extra + PREVIEW_HOLD_STEP_MS) : Math.max(0, extra - PREVIEW_HOLD_STEP_MS);
      startedAt = undefined;
    },
  };
}
