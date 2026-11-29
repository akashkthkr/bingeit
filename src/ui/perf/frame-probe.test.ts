import { describe, expect, it, vi } from 'vitest';
import { QUIET_MS, createFrameProbe, longTasksOf, startFrameProbe, summarise } from './frame-probe';


describe('summarise', () => {
  it('gives the frame times that matter: median, 95th percentile, worst, and frames over 33 ms', () => {
    const gaps = [...Array.from({ length: 18 }, () => 16.7), 50, 120];
    expect(summarise(gaps)).toEqual({ frames: 20, p50: 17, p95: 50, max: 120, slow: 2 });
    expect(summarise([])).toEqual({ frames: 0, p50: 0, p95: 0, max: 0, slow: 0 });
  });
});

describe('startFrameProbe', () => {
  it('times the frames from a key until the screen rests, and reports one line per burst', () => {
    let now = 0;
    let queued: Array<(t: number) => void> = [];
    const frames = {
      requestAnimationFrame: (f: (t: number) => void) => queued.push(f),
      now: () => now,
    };
    const step = (ms: number) => {
      now += ms;
      const run = queued;
      queued = [];
      run.forEach((f) => f(now));
    };
    // Keys come from a child of the probe's target: the screens' handlers sit between its capture and bubble.
    const target = document.createElement('div');
    const screens = target.appendChild(document.createElement('span'));
    screens.addEventListener('keydown', () => {
      now += 3; // the screens' own work for the key
    });
    const key = () => {
      screens.dispatchEvent(new Event('keydown', { bubbles: true }));
      now -= 3; // keep the frames' clock where the test put it
    };
    const lines: string[] = [];
    let longTasks: (ms: number, where?: string) => void = () => {};
    startFrameProbe(frames, target, (m) => lines.push(m), (onTask) => (longTasks = onTask));
    key();
    key();
    step(16); step(16); step(80); step(16); // 128 ms, one frame missed
    longTasks(75, 'self');
    longTasks(10); // not long: ignored
    while (lines.length === 0) step(16); // the screen rests: frames at 60 Hz until QUIET_MS has passed
    expect(now).toBe(QUIET_MS);
    // Frames within 300 ms of the last key are moving (14 here: 16, 32, 112, 128, then every 16 ms to 288; one slow); the rest settling.
    expect(lines).toEqual(['perf: 2 keys, handlers p50 3 ms max 3 ms; moving 14 frames, p50 16 ms, p95 80 ms, 1 over 33 ms; settling 57 frames, p50 16 ms, p95 16 ms, max 16 ms, 0 over 33 ms; long tasks 1 (75 ms) self 75 ms']);
    step(16);
    expect(queued).toHaveLength(0); // stopped until the next key
    longTasks(90); // while stopped: not counted
    key();
    longTasks(60); // a frame does not say where
    longTasks(120, 'cross-origin-descendant');
    while (lines.length === 1) step(16);
    expect(lines.at(-1)).toBe('perf: 1 key, handlers p50 3 ms max 3 ms; moving 18 frames, p50 16 ms, p95 16 ms, 0 over 33 ms; settling 57 frames, p50 16 ms, p95 16 ms, max 16 ms, 0 over 33 ms; long tasks 2 (180 ms) unknown 60 ms, cross-origin-descendant 120 ms');
  });
});

describe('longTasksOf', () => {
  it('passes on the long tasks the engine reports, and does nothing where it cannot', () => {
    let deliver: (list: { getEntries(): Array<{ duration: number; name: string }> }) => void = () => {};
    const observe = vi.fn();
    const Observer = vi.fn(function (this: unknown, callback: typeof deliver) {
      deliver = callback;
      return { observe };
    });
    const seen: Array<[number, string | undefined]> = [];
    longTasksOf(Observer as unknown as typeof PerformanceObserver)((ms, where) => seen.push([ms, where]));
    expect(observe).toHaveBeenCalledWith({ entryTypes: ['longtask'] });
    deliver({ getEntries: () => [{ duration: 64, name: 'self' }, { duration: 120, name: 'cross-origin-descendant' }] });
    expect(seen).toEqual([[64, 'self'], [120, 'cross-origin-descendant']]);
    expect(() => longTasksOf(undefined)(() => {})).not.toThrow();
  });
});

describe('createFrameProbe', () => {
  it('times each key from its press to the first frame drawn after it, where the press time is known', () => {
    let now = 1000;
    const queued: Array<(t: number) => void> = [];
    const frames = { requestAnimationFrame: (f: (t: number) => void) => queued.push(f), now: () => now };
    const lines: string[] = [];
    const probe = createFrameProbe(frames, (line) => lines.push(line), () => {});
    probe.key(1000, 2, 900); // waited 100 ms before it reached the screens
    probe.key(1010, 2); // no press time: not timed
    while (lines.length === 0) {
      now += 16;
      queued.shift()?.(now);
    }
    expect(lines[0]).toMatch(/; press to frame p50 116 ms, p95 116 ms, max 116 ms$/);
  });

  it('says how long presses waited on the page and then here, where it knows when the page passed them on', () => {
    let now = 1000;
    const queued: Array<(t: number) => void> = [];
    const frames = { requestAnimationFrame: (f: (t: number) => void) => queued.push(f), now: () => now };
    const lines: string[] = [];
    const probe = createFrameProbe(frames, (line) => lines.push(line), () => {});
    probe.key(1000, 2, 600, 900); // 300 ms on the page, 100 here
    probe.key(1010, 2, 1000, 1004); // 4 ms on the page, 6 here
    while (lines.length === 0) {
      now += 16;
      queued.shift()?.(now);
    }
    expect(lines[0]).toMatch(/; waited on the page p50 4 ms, max 300 ms, then here p50 6 ms, max 100 ms$/);
  });
});
