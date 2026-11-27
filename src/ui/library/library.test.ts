import { describe, expect, it, vi } from 'vitest';
import type { TitleCard } from '../../shared/catalog/catalog';
import { createLibrary } from './library';

const card = (id: string): TitleCard => ({ id, kind: 'movie', name: `Title ${id}` });
function memory(initial?: string) {
  const data = new Map<string, string>(initial === undefined ? [] : [['bingeit.library', initial]]);
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe('createLibrary', () => {
  it('adds and removes titles from My List, newest first, and remembers it', () => {
    const storage = memory();
    const library = createLibrary(storage);
    expect(library.toggleList(card('a'))).toBe(true);
    expect(library.toggleList(card('b'))).toBe(true);
    expect(library.myList().map((c) => c.id)).toEqual(['b', 'a']);
    expect(library.inList('a')).toBe(true);
    expect(library.toggleList(card('a'))).toBe(false);
    expect(library.inList('a')).toBe(false);
    expect(createLibrary(storage).myList().map((c) => c.id)).toEqual(['b']);
  });

  it('likes and unlikes titles', () => {
    const library = createLibrary(memory());
    expect(library.toggleLike(card('a'))).toBe(true);
    expect(library.liked('a')).toBe(true);
    expect(library.likes()).toHaveLength(1);
    expect(library.toggleLike(card('a'))).toBe(false);
    expect(library.liked('a')).toBe(false);
  });

  it('keeps the five latest searches, without repeats or blanks', () => {
    const library = createLibrary(memory());
    for (const q of ['dune', 'one piece', ' dune ', '  ', 'a', 'b', 'c', 'd']) library.addSearch(q);
    expect(library.recentSearches()).toEqual(['d', 'c', 'b', 'a', 'dune']);
  });

  it('tells listeners about every change, until they stop listening', () => {
    const library = createLibrary(memory());
    const listener = vi.fn();
    const stop = library.onChange(listener);
    library.toggleList(card('a'));
    library.toggleLike(card('a'));
    library.addSearch('x');
    stop();
    library.addSearch('y');
    expect(listener).toHaveBeenCalledTimes(3);
  });

  it('starts empty when storage is broken, blocked or holds something else', () => {
    expect(createLibrary(memory('{nope')).myList()).toEqual([]);
    expect(createLibrary(memory('"text"')).likes()).toEqual([]);
    expect(createLibrary(memory(JSON.stringify({ list: 'x', likes: null }))).recentSearches()).toEqual([]);
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
    const library = createLibrary(blocked);
    expect(library.toggleList(card('a'))).toBe(true); // kept for this session
    expect(library.inList('a')).toBe(true);
  });
});
