// Development builds: how long starting takes, step by step, counted from the moment the TV launched the
// page. Each thread (the page, the worker) keeps its own steps and reports them as one "start:" line in the
// engine's log once it is up: the engine is launched by the page, so earlier lines would be lost.

export interface Startup {
  /** A step reached, now; or at `ms` since launch, when it was reached earlier. */
  mark(step: string, ms?: number): void;
  /** Sends the steps so far, once. */
  report(log: (line: string) => void): void;
}

/** `sinceLaunch`: milliseconds since the page was launched, on this thread's clock. `launchedAt`: when, in
 * milliseconds since 1970 on the TV's clock, should the line say it (the TV's own part of a launch, before the
 * page, is timed against it from outside: scripts/tv-lab). */
export function createStartup(sinceLaunch: () => number, thread: string, launchedAt?: number): Startup {
  const steps: string[] = [];
  let sent = false;
  return {
    mark: (step, ms = sinceLaunch()) => void steps.push(`${step} ${Math.round(ms)}`),
    report(log) {
      if (sent) return;
      sent = true;
      log(`start (${thread}, ms since launch${launchedAt === undefined ? '' : ` at ${Math.round(launchedAt)}`}): ${steps.join(', ')}`);
    },
  };
}

/**
 * A line for the engine's log, sent again every `ms` while the engine does not answer yet (it is launched
 * once Home is up: host/bootstrap.ts), up to `tries` times.
 */
export function patientLog(post: (line: string) => Promise<unknown>, later: (send: () => void, ms: number) => unknown, tries = 40, ms = 500): (line: string) => void {
  return (line) => {
    let left = tries;
    const send = () =>
      void post(line).catch(() => {
        if (--left > 0) later(send, ms);
      });
    send();
  };
}
