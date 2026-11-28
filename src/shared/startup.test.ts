import { describe, expect, it, vi } from 'vitest';
import { createStartup, patientLog } from './startup';

describe('createStartup', () => {
  it('reports each step with its time since launch, once, in one line', () => {
    let now = 120.4;
    const startup = createStartup(() => now, 'page');
    startup.mark('files');
    now = 2310.6;
    startup.mark('home');
    startup.mark('html', 80.2); // reached earlier
    const log = vi.fn();
    startup.report(log);
    startup.report(log);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith('start (page, ms since launch): files 120, home 2311, html 80');
  });

  it('says when the launch was, when told', () => {
    const startup = createStartup(() => 5, 'worker', 1795901742862.7);
    startup.mark('home');
    const log = vi.fn();
    startup.report(log);
    expect(log).toHaveBeenCalledWith('start (worker, ms since launch at 1795901742863): home 5');
  });

  it('sends a line again while the engine does not answer, a few times', async () => {
    const later: Array<() => void> = [];
    const post = vi.fn().mockRejectedValueOnce(new Error('not up')).mockResolvedValueOnce(undefined);
    patientLog(post, (send) => later.push(send))('start');
    await vi.waitFor(() => expect(later).toHaveLength(1));
    later.shift()?.();
    await Promise.resolve();
    expect(post).toHaveBeenCalledTimes(2);
    expect(later).toHaveLength(0); // it answered
    const never = vi.fn(() => Promise.reject(new Error('never')));
    const waits: Array<() => void> = [];
    patientLog(never, (send) => waits.push(send), 2, 1)('x');
    await vi.waitFor(() => expect(waits).toHaveLength(1));
    waits.shift()?.();
    await new Promise((r) => setTimeout(r, 0));
    expect([never.mock.calls.length, waits.length]).toEqual([2, 0]); // given up
  });
});
