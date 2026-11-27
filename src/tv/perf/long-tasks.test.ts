import { describe, expect, it } from 'vitest';
import { watchWorkerTasks, type TaskScope } from './long-tasks';

describe('watchWorkerTasks', () => {
  it('reports timers and frames that run two frames or longer, by where they ran', () => {
    let clock = 0;
    const timers: Array<() => void> = [];
    const frames: Array<(t: number) => void> = [];
    const scope: TaskScope = { setTimeout: (h) => timers.push(h as () => void), requestAnimationFrame: (f) => frames.push(f) };
    const watch = watchWorkerTasks(scope, () => clock);
    const tasks: Array<[number, string | undefined]> = [];
    watch((ms, where) => tasks.push([ms, where]));
    const seen: unknown[] = [];
    scope.setTimeout((a: unknown) => ((clock += 40), seen.push(a)), 10, 'arg');
    scope.setTimeout(() => (clock += 5));
    scope.requestAnimationFrame((t) => ((clock += 50), seen.push(t)));
    for (const t of timers) t();
    for (const f of frames) f(123);
    expect(seen).toEqual(['arg', 123]);
    expect(tasks).toEqual([
      [40, 'timer'],
      [50, 'frame'],
    ]);
  });
});
