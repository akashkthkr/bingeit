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

  it('makes real images by default', () => {
    expect(() => createPreloader().ahead(['x'])).not.toThrow();
  });
});
