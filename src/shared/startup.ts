// Development builds: how long starting takes, step by step, counted from the moment the TV launched the
// page. Each thread (the page, the worker) keeps its own steps and reports them as one "start:" line in the
// engine's log once it is up: the engine is launched by the page, so earlier lines would be lost.

export interface Startup {
  /** A step reached, now; or at `ms` since launch, when it was reached earlier. */
  mark(step: string, ms?: number): void;
  /** Sends the steps so far, once. */
  report(log: (line: string) => void): void;
}

/** `sinceLaunch`: milliseconds since the page was launched, on this thread's clock. */
export function createStartup(sinceLaunch: () => number, thread: string): Startup {
  const steps: string[] = [];
  let sent = false;
  return {
    mark: (step, ms = sinceLaunch()) => void steps.push(`${step} ${Math.round(ms)}`),
    report(log) {
      if (sent) return;
      sent = true;
      log(`start (${thread}, ms since launch): ${steps.join(', ')}`);
    },
  };
}
