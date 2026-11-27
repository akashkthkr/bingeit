// Development builds: the drawing worker's long tasks (a worker has no PerformanceObserver 'longtask').
// Timer callbacks (where the screens' rests run) and animation frames (where the renderer works) are
// timed; those over two frames are reported to the frame probe by where they ran.

type Callback = (...args: unknown[]) => void;

export interface TaskScope {
  setTimeout(handler: Callback, ms?: number, ...args: unknown[]): unknown;
  requestAnimationFrame(callback: (time: number) => void): unknown;
}

/** A task this long or longer is reported: two frames on a 60 Hz screen. */
export const LONG_TASK_MS = 34;

export function watchWorkerTasks(scope: TaskScope, now: () => number): (onTask: (ms: number, where?: string) => void) => void {
  const listeners: Array<(ms: number, where?: string) => void> = [];
  const timed = (where: string, run: () => void) => {
    const start = now();
    run();
    const ms = now() - start;
    if (ms >= LONG_TASK_MS) for (const l of listeners) l(ms, where);
  };
  const setTimer = scope.setTimeout.bind(scope);
  scope.setTimeout = (handler, ms, ...args) => setTimer(() => timed('timer', () => handler(...args)), ms);
  const frame = scope.requestAnimationFrame.bind(scope);
  scope.requestAnimationFrame = (callback) => frame((time) => timed('frame', () => callback(time)));
  return (onTask) => void listeners.push(onTask);
}
