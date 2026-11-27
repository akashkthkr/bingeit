import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEV_MUTE, muteTv, startDevRemote } from './dev-remote';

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
    const stop = startDevRemote(get, document, { mute: vi.fn() });
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual([13, 40]);
    await vi.advanceTimersByTimeAsync(700);
    expect(get).toHaveBeenCalledTimes(3);
    stop();
    await vi.advanceTimersByTimeAsync(1000);
    expect(get.mock.calls.length).toBeLessThanOrEqual(4);
  });
});

describe('startDevRemote commands', () => {
  it('runs the mute command instead of pressing a key', async () => {
    const get = vi.fn().mockResolvedValueOnce(new Response(`[${DEV_MUTE},13]`)).mockResolvedValue(new Response('[]'));
    const seen: number[] = [];
    const target = new EventTarget();
    target.addEventListener('keydown', (e) => seen.push((e as KeyboardEvent).keyCode));
    const mute = vi.fn();
    const stop = startDevRemote(get, target, { mute });
    await vi.advanceTimersByTimeAsync(0);
    expect(mute).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([13]);
    stop();
  });
});

describe('muteTv', () => {
  const audio = (muted: boolean, fail = false) => {
    let m = muted, v = 12;
    return {
      setMute: vi.fn((on: boolean) => {
        if (fail) throw new Error('not allowed');
        m = on;
      }),
      isMute: vi.fn(() => m),
      setVolume: vi.fn((n: number) => void (v = n)),
      getVolume: vi.fn(() => v),
    };
  };

  it('mutes the TV and reports that it is muted', () => {
    const a = audio(false);
    const log: string[] = [];
    muteTv(a, (m) => log.push(m));
    expect(a.setMute).toHaveBeenCalledWith(true);
    expect(a.setVolume).not.toHaveBeenCalled();
    expect(log).toEqual(['dev: muted (volume 12)']);
  });

  it('turns the volume to 0 when muting does not take or is refused', () => {
    const stuck = { setMute: vi.fn(), isMute: vi.fn(() => false), setVolume: vi.fn(), getVolume: vi.fn(() => 0) };
    const log: string[] = [];
    muteTv(stuck, (m) => log.push(m));
    expect(stuck.setVolume).toHaveBeenCalledWith(0);
    expect(log).toEqual(['dev: mute did not take; volume 0']);
    const refused = audio(false, true);
    muteTv(refused, (m) => log.push(m));
    expect(refused.setVolume).toHaveBeenCalledWith(0);
    expect(log.at(-1)).toBe('dev: mute refused (not allowed); volume 0');
  });

  it('says when the TV has no audio control', () => {
    const log: string[] = [];
    muteTv(undefined, (m) => log.push(m));
    expect(log).toEqual(['dev: no audio control here']);
  });
});
