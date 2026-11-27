import { createEffect, createRoot } from 'solid-js';
import { describe, expect, it } from 'vitest';
import { STORE_KEY, createTrailerAvailability, firstTrailer } from './availability';

function memory(seed: Record<string, string> = {}) {
  const data = new Map(Object.entries(seed));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe('trailer availability', () => {
  it('offers a title\'s first trailer that is not known to fail, and none when all fail', () => {
    const t = createTrailerAvailability(memory());
    const card = { trailers: ['a', 'b'] };
    expect(t.usable(card)).toBe('a');
    t.markUnplayable('a');
    expect(t.usable(card)).toBe('b');
    t.markUnplayable('b');
    expect(t.usable(card)).toBeUndefined();
    expect(t.usable({})).toBeUndefined();
  });

  it('remembers failures on this TV across restarts, keeping the newest few hundred', () => {
    const storage = memory();
    const first = createTrailerAvailability(storage);
    first.markUnplayable('a');
    first.markUnplayable('a'); // once
    expect(JSON.parse(storage.data.get(STORE_KEY) as string)).toEqual(['a']);
    expect(createTrailerAvailability(storage).usable({ trailers: ['a', 'b'] })).toBe('b');
    const full = createTrailerAvailability(memory({ [STORE_KEY]: JSON.stringify(Array.from({ length: 500 }, (_, i) => `x${i}`)) }));
    full.markUnplayable('new');
    expect(full.usable({ trailers: ['x0'] })).toBe('x0'); // the oldest made room
    expect(full.usable({ trailers: ['new'] })).toBeUndefined();
  });

  it('copes with a broken or missing store', () => {
    expect(createTrailerAvailability(memory({ [STORE_KEY]: 'not json' })).usable({ trailers: ['a'] })).toBe('a');
    expect(createTrailerAvailability(memory({ [STORE_KEY]: '{"a":1}' })).usable({ trailers: ['a'] })).toBe('a');
  });

  it('tells the screens when a trailer turns out to fail', () => {
    const t = createTrailerAvailability(memory());
    const seen: Array<string | undefined> = [];
    createRoot(() => createEffect(() => seen.push(t.usable({ trailers: ['a', 'b'] }))));
    t.markUnplayable('a');
    expect(seen).toEqual(['a', 'b']);
  });

  it('defaults to the first trailer, for screens shown without the app (tests, the mock)', () => {
    expect(firstTrailer.usable({ trailers: ['a'] })).toBe('a');
    firstTrailer.markUnplayable('a');
    expect(firstTrailer.usable({ trailers: ['a'] })).toBe('a');
  });
});
