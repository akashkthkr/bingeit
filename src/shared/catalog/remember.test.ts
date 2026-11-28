import { describe, expect, it, vi } from 'vitest';
import type { Catalog, TitleCard } from './catalog';
import { rememberLists } from './remember';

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
