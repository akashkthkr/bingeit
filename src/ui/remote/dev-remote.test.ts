import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startDevRemote } from './dev-remote';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('startDevRemote', () => {
  it('replays queued key presses as keydown events, polling until stopped', async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce(new Response('[13,40]'))
      .mockRejectedValueOnce(new Error('restarting'))
      .mockResolvedValue(new Response('[]'));
    const seen: number[] = [];
    document.addEventListener('keydown', (e) => seen.push(e.keyCode));
    const stop = startDevRemote(get, document);
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual([13, 40]);
    await vi.advanceTimersByTimeAsync(700);
    expect(get).toHaveBeenCalledTimes(3);
    stop();
    await vi.advanceTimersByTimeAsync(1000);
    expect(get.mock.calls.length).toBeLessThanOrEqual(4);
  });
});
