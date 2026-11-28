import { describe, expect, it } from 'vitest';
import { PREVIEW_HOLD_MAX_MS, PREVIEW_HOLD_STEP_MS, PREVIEW_START_WINDOW_MS, createPreviewPace } from './preview-pace';

describe('createPreviewPace', () => {
  it('waits longer after a key while a preview was starting, and less after one let play', () => {
    const pace = createPreviewPace();
    expect(pace.hold()).toBe(0);
    pace.key(100); // no preview yet: nothing learnt
    expect(pace.hold()).toBe(0);
    pace.started(1000);
    pace.key(1000 + PREVIEW_START_WINDOW_MS - 1); // moved on while it started
    expect(pace.hold()).toBe(PREVIEW_HOLD_STEP_MS);
    pace.key(9000); // a key with no preview asked since: counts once only
    expect(pace.hold()).toBe(PREVIEW_HOLD_STEP_MS);
    for (let k = 0; k < 5; k++) {
      pace.started(20000 + k * 10000);
      pace.key(20000 + k * 10000 + 500);
    }
    expect(pace.hold()).toBe(PREVIEW_HOLD_MAX_MS);
    pace.started(90000);
    pace.key(90000 + PREVIEW_START_WINDOW_MS + 5000); // let it play
    expect(pace.hold()).toBe(PREVIEW_HOLD_MAX_MS - PREVIEW_HOLD_STEP_MS);
    for (let k = 0; k < 5; k++) {
      pace.started(100000 + k * 10000);
      pace.key(100000 + k * 10000 + 8000);
    }
    expect(pace.hold()).toBe(0);
  });
});
