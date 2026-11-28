import { describe, expect, it, vi } from 'vitest';
import { createPreloader, type Preloaded } from './preload';

describe('createPreloader', () => {
  it('fetches and decodes each image once, however often it is asked for', () => {
    const made: Array<Preloaded & { decode: ReturnType<typeof vi.fn> }> = [];
    const preload = createPreloader(() => {
      const image = { src: '', decode: vi.fn(() => Promise.reject(new Error('broken'))) };
      made.push(image);
      return image;
    });
    preload.ahead(['a', undefined, 'b']);
    preload.ahead(['a']);
    expect(made.map((i) => i.src)).toEqual(['a', 'b']);
    expect(made.every((i) => i.decode.mock.calls.length === 1)).toBe(true);
  });

  it('holds the most recent and lets the oldest go, stopping their downloads', () => {
    const made: Preloaded[] = [];
    const preload = createPreloader(() => {
      const image = { src: '' };
      made.push(image);
      return image;
    }, 2);
    preload.ahead(['a', 'b']);
    preload.ahead(['a']); // a is now more recent than b
    preload.ahead(['c']);
    expect(made.map((i) => i.src)).toEqual(['a', '', 'c']);
    preload.ahead(['b']); // fetched again
    expect(made.map((i) => i.src)).toEqual(['', '', 'c', 'b']);
  });

  it('gives what is needed now the whole connection: other downloads under way are stopped', () => {
    const made: Preloaded[] = [];
    const preload = createPreloader(() => {
      const image = { src: '', complete: false };
      made.push(image);
      return image;
    });
    preload.ahead(['done', 'loading', 'wanted']);
    (made[0] as Preloaded).complete = true;
    preload.now(['wanted', undefined, 'new']);
    expect(made.map((i) => i.src)).toEqual(['done', '', 'wanted', 'new']); // 'wanted' goes on loading, not started again
  });

  it('only fetches the many, four at a time, the next starting as one arrives or fails', () => {
    const made: Array<Preloaded & { decode: ReturnType<typeof vi.fn> }> = [];
    const preload = createPreloader(() => {
      const image = { src: '', complete: false, decode: vi.fn(() => Promise.resolve()) };
      made.push(image);
      return image;
    });
    const arrive = (k: number, how: 'onload' | 'onerror' = 'onload') => ((made[k] as Preloaded)[how] as () => void)();
    preload.fetch(['a', 'b', undefined, 'c', 'd', 'a', 'e', 'f', 'g']);
    expect(made.map((i) => i.src)).toEqual(['a', 'b', 'c', 'd']);
    preload.ahead(['e']); // wanted in full meanwhile: fetched and decoded at once, not again from the queue
    arrive(0);
    arrive(1, 'onerror');
    expect(made.map((i) => i.src)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(made.map((i) => i.decode.mock.calls.length)).toEqual([0, 0, 0, 0, 1, 0, 0]);
    preload.ahead(['a', 'a']); // one only fetched is decoded once it is a key away
    expect(made[0]?.decode).toHaveBeenCalledTimes(1);
  });

  it('starts the queue over at each call, keeps what it holds, and stops for what is needed now', () => {
    const made: Preloaded[] = [];
    const preload = createPreloader(() => {
      const image = { src: '', complete: false };
      made.push(image);
      return image;
    }, 6);
    preload.fetch(['a', 'b', 'c', 'd', 'e', 'f']);
    preload.fetch(['a', 'x', 'y', 'z']); // e and f no longer wait; a is kept, x waits for a lane
    (made[1] as Preloaded).complete = true;
    ((made[1] as Preloaded).onload as () => void)();
    expect(made.map((i) => i.src)).toEqual(['a', 'b', 'c', 'd', 'x']);
    preload.now(['n']); // the rest stop: those under way, and those waiting
    expect(made.map((i) => i.src)).toEqual(['', 'b', '', '', '', 'n']);
    ((made[0] as Preloaded).onload as () => void)(); // one stopped has left its lane: nothing starts
    expect(made.length).toBe(6);
    preload.fetch(['p', 'q', 'r', 's', 't', 'u']);
    expect(made.filter((i) => i.src !== '').map((i) => i.src)).toEqual(['b', 'n', 'p', 'q', 'r', 's']);
    for (const k of [6, 7]) ((made[k] as Preloaded).onload as () => void)();
    expect(made.filter((i) => i.src !== '').map((i) => i.src)).toEqual(['p', 'q', 'r', 's', 't', 'u']); // six held at most: the oldest, b and n, let go
  });

  it('makes real images by default', () => {
    expect(() => createPreloader().ahead(['x'])).not.toThrow();
  });
});
