import { describe, expect, it, vi } from 'vitest';
import type { Catalog, TitleCard } from './catalog';
import { KEPT_TITLES, rememberLists } from './remember';

describe('rememberLists', () => {
  it('fetches each list once, however many rows ask for it, and passes the rest through', async () => {
    const films: TitleCard[] = [{ id: '1', kind: 'movie', name: 'One' }];
    const list = vi.fn<Catalog['list']>(() => Promise.resolve(films));
    const catalog = rememberLists({ list, other: 7 });
    expect(await catalog.list('movie', 'top')).toBe(films);
    expect(await catalog.list('movie', 'top')).toBe(films);
    await catalog.list('movie', 'top', { genre: 'Drama' });
    await catalog.list('series', 'top');
    expect(list.mock.calls).toEqual([['movie', 'top', {}], ['movie', 'top', { genre: 'Drama' }], ['series', 'top', {}]]);
    expect(catalog.other).toBe(7);
  });

  it('asks again for a list that failed', async () => {
    const list = vi.fn<Catalog['list']>().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
    const catalog = rememberLists({ list });
    await expect(catalog.list('movie', 'top')).rejects.toThrow('offline');
    expect(await catalog.list('movie', 'top')).toEqual([]);
    expect(list).toHaveBeenCalledTimes(2);
  });
});

describe('rememberLists, for details and versions', () => {
  it('keeps the last few titles\' details and versions, the most recently asked for longest', async () => {
    const detail = vi.fn((title: TitleCard) => Promise.resolve({ ...title, genres: [], cast: [], episodes: [] }));
    const streams = vi.fn<Catalog['streams']>(() => Promise.resolve([]));
    const catalog = rememberLists({ list: vi.fn(), detail, streams });
    const title = (n: number): TitleCard => ({ id: `tt${n}`, kind: 'movie', name: `T${n}` });
    await catalog.detail(title(0));
    await catalog.detail(title(0));
    expect(detail).toHaveBeenCalledTimes(1);
    for (let n = 1; n <= KEPT_TITLES; n++) await catalog.detail(title(n)); // the first falls out...
    await catalog.detail(title(1)); // ...not one asked for again since
    expect(detail).toHaveBeenCalledTimes(1 + KEPT_TITLES);
    await catalog.detail(title(0));
    expect(detail).toHaveBeenCalledTimes(2 + KEPT_TITLES);
    await catalog.streams({ kind: 'movie', id: 'tt1' });
    await catalog.streams({ kind: 'movie', id: 'tt1' });
    await catalog.streams({ kind: 'series', id: 'tt1' });
    expect(streams).toHaveBeenCalledTimes(2);
  });

  it('asks again for a title whose details failed, and leaves out what the catalog does not have', async () => {
    const detail = vi.fn<Catalog['detail']>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ id: '1', kind: 'movie', name: 'One', genres: [], cast: [], episodes: [] });
    const catalog = rememberLists({ list: vi.fn(), detail });
    const one: TitleCard = { id: '1', kind: 'movie', name: 'One' };
    await expect(catalog.detail(one)).rejects.toThrow('offline');
    expect((await catalog.detail(one)).name).toBe('One');
    expect('streams' in rememberLists({ list: vi.fn() })).toBe(false);
  });
});
