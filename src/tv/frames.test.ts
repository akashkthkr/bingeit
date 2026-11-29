import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'solid-js';
import { drawnBy, useAfterDrawn } from './frames';

function renderer() {
  const listeners = new Set<() => void>();
  return {
    on: (_event: 'frameTick', listener: () => void) => void listeners.add(listener),
    off: (_event: 'frameTick', listener: () => void) => void listeners.delete(listener),
    tick: () => [...listeners].forEach((listener) => listener()),
    listening: () => listeners.size,
  };
}

afterEach(() => vi.useRealTimers());

describe('afterDrawn', () => {
  it('runs at the start of the renderer\'s second frame: the first draws what was made before it', () => {
    const frames = renderer();
    const run = vi.fn();
    drawnBy(frames)(run);
    frames.tick();
    expect(run).not.toHaveBeenCalled();
    frames.tick();
    expect(run).toHaveBeenCalledTimes(1);
    frames.tick();
    expect([run.mock.calls.length, frames.listening()]).toEqual([1, 0]); // once, and it stops listening
  });

  it('runs a step asked from a step at the next frame: what the first made is drawn in the frame it began', () => {
    const frames = renderer();
    const after = drawnBy(frames);
    const second = vi.fn();
    const first = vi.fn(() => after(second));
    after(first);
    frames.tick();
    frames.tick();
    expect([first.mock.calls.length, second.mock.calls.length]).toEqual([1, 0]);
    frames.tick();
    expect(second).toHaveBeenCalledTimes(1);
    const third = vi.fn();
    after(third); // asked outside a tick again: two frames
    frames.tick();
    expect(third).not.toHaveBeenCalled();
    frames.tick();
    expect(third).toHaveBeenCalledTimes(1);
  });

  it('stops waiting when told to', () => {
    const frames = renderer();
    const run = vi.fn();
    const stop = drawnBy(frames)(run);
    frames.tick();
    stop();
    frames.tick();
    expect([run.mock.calls.length, frames.listening()]).toEqual([0, 0]);
  });

  it('is the next animation frame where no renderer tells of its frames', () => {
    vi.useFakeTimers();
    const run = vi.fn();
    const after = createRoot(() => useAfterDrawn());
    after(run);
    const stop = after(run);
    stop();
    vi.advanceTimersToNextFrame();
    expect(run).toHaveBeenCalledTimes(1);
  });
});
