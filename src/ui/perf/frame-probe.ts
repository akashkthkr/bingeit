// Development builds only: how smooth the screens are on the TV. From a key press until the screen
// has rested for QUIET_MS, every frame's time is recorded (and main-thread tasks over 50 ms, where
// the engine reports them); then one line goes to the engine's log for scripts/remote.sh runs to read.

export const QUIET_MS = 1200;
/** Frames this soon after a key count as moving; later ones as settling (the top section, the preview, badges). */
export const MOVING_MS = 300;
/** A frame over this missed at least one refresh of a 60 Hz screen. */
const SLOW_MS = 33;

export interface Frames {
  requestAnimationFrame(callback: (time: number) => void): unknown;
  now(): number;
}

export function summarise(gaps: readonly number[]): { frames: number; p50: number; p95: number; max: number; slow: number } {
  if (gaps.length === 0) return { frames: 0, p50: 0, p95: 0, max: 0, slow: 0 };
  const sorted = [...gaps].sort((a, b) => a - b);
  // Nearest rank: the smallest value with at least q of all frames at or below it.
  const at = (q: number) => Math.round(sorted[Math.max(0, Math.ceil(q * sorted.length) - 1)] as number);
  return { frames: gaps.length, p50: at(0.5), p95: at(0.95), max: Math.round(sorted[sorted.length - 1] as number), slow: gaps.filter((g) => g > SLOW_MS).length };
}

/** `watchLongTasks` hands each main-thread task over 50 ms to the callback (PerformanceObserver 'longtask'). */
/** The probe's core: told when a key arrived and how long its handlers took, it times the frames after. */
export interface FrameProbe {
  /**
   * A key arrived, at `at` (the frames' clock), and its handlers took `handledMs`. `pressed`, on the same
   * clock, is when the remote's key was pressed, where known: the first frame after is when its effect is
   * drawn, and the time between is what the viewer waits. `sent`, on the same clock, is when the page passed
   * it on: a press waited that long on the page's thread, and from then to `at` on this one.
   */
  key(at: number, handledMs: number, pressed?: number, sent?: number): void;
}

export function createFrameProbe(frames: Frames, report: (line: string) => void, watchLongTasks: (onTask: (ms: number, where?: string) => void) => void): FrameProbe {
  let running = false;
  let keys = 0;
  let moving: number[] = [];
  let settling: number[] = [];
  let tasks: number[] = [];
  /** How long each key's handlers took (the screens' own script), to tell it from drawing. */
  let handlers: number[] = [];
  /** From each key's press to the first frame drawn after it. */
  let lags: number[] = [];
  let pressedWaiting: number[] = [];
  /** How long each press waited on the page's thread, and then on this one, before it was handled. */
  let onPage: number[] = [];
  let here: number[] = [];
  /** Long tasks by where they ran: "self" is this page; "cross-origin-descendant" a frame such as YouTube's. */
  let where: Record<string, number> = {};
  let last = 0;
  let lastKey = 0;
  let restAt = 0;
  watchLongTasks((ms, origin = 'unknown') => {
    if (!running || ms < 50) return;
    tasks.push(ms);
    where[origin] = (where[origin] ?? 0) + Math.round(ms);
  });
  const frame = (time: number) => {
    for (const pressed of pressedWaiting.splice(0)) lags.push(time - pressed);
    (time - lastKey <= MOVING_MS ? moving : settling).push(time - last);
    last = time;
    if (frames.now() < restAt) return void frames.requestAnimationFrame(frame);
    running = false;
    const h = summarise(handlers);
    const m = summarise(moving);
    const s = summarise(settling);
    const total = Math.round(tasks.reduce((a, b) => a + b, 0));
    const lag = summarise(lags);
    const page = summarise(onPage);
    const self = summarise(here);
    report(
      `perf: ${keys} ${keys === 1 ? 'key' : 'keys'}, handlers p50 ${h.p50} ms max ${h.max} ms; moving ${m.frames} frames, p50 ${m.p50} ms, p95 ${m.p95} ms, ${m.slow} over ${SLOW_MS} ms; ` +
        `settling ${s.frames} frames, p50 ${s.p50} ms, p95 ${s.p95} ms, max ${s.max} ms, ${s.slow} over ${SLOW_MS} ms; long tasks ${tasks.length} (${total} ms)` +
        Object.entries(where).map(([w, ms]) => ` ${w} ${ms} ms`).join(',') +
        (lag.frames ? `; press to frame p50 ${lag.p50} ms, p95 ${lag.p95} ms, max ${lag.max} ms` : '') +
        (page.frames ? `; waited on the page p50 ${page.p50} ms, max ${page.max} ms, then here p50 ${self.p50} ms, max ${self.max} ms` : ''),
    );
  };
  return {
    key(at, handledMs, pressed, sent) {
      if (!running) {
        running = true;
        keys = 0;
        moving = [];
        settling = [];
        tasks = [];
        handlers = [];
        lags = [];
        onPage = [];
        here = [];
        where = {};
        last = at; // the first frame counts from the key, its handling included
        frames.requestAnimationFrame(frame);
      }
      handlers.push(handledMs);
      if (pressed !== undefined) pressedWaiting.push(pressed);
      if (pressed !== undefined && sent !== undefined) {
        onPage.push(sent - pressed);
        here.push(at - sent);
      }
      keys++;
      lastKey = at;
      restAt = lastKey + QUIET_MS;
    },
  };
}

export function startFrameProbe(frames: Frames, target: EventTarget, report: (line: string) => void, watchLongTasks: (onTask: (ms: number, where?: string) => void) => void): void {
  const probe = createFrameProbe(frames, report, watchLongTasks);
  // `target` is the window: a key passes it on the way in (capture), before every handler, and on the way
  // out (bubble), after them all; the time between is exactly the screens' own work for that key.
  let pressedAt = 0;
  target.addEventListener('keydown', () => void (pressedAt = frames.now()), true);
  target.addEventListener('keydown', () => probe.key(pressedAt, frames.now() - pressedAt));
}

/** Main-thread tasks over 50 ms, where the web engine reports them; nothing where it cannot. */
export function longTasksOf(observer: typeof PerformanceObserver | undefined): (onTask: (ms: number, where?: string) => void) => void {
  return (onTask) => {
    try {
      new (observer as typeof PerformanceObserver)((list) => list.getEntries().forEach((e) => onTask(e.duration, e.name))).observe({ entryTypes: ['longtask'] });
    } catch {
      // this engine does not report long tasks
    }
  };
}
