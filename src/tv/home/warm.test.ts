import { describe, expect, it, vi } from 'vitest';
import { warmHome } from './warm';

describe('warmHome', () => {
  it('asks for every list Home will show, as Home would (from what is watched), and lets a failure go', async () => {
    const list = vi.fn((kind: string, _id: string) => (kind === 'anime' ? Promise.reject(new Error('down')) : Promise.resolve([])));
    const watched = { card: { id: 'tt9', kind: 'movie', name: 'Heat', genres: ['Crime'] }, playKey: 'tt9', positionMs: 600_000, durationMs: 6_000_000, savedAt: 1 };
    warmHome({ list }, { 'bingeit.history': JSON.stringify([watched]) });
    await new Promise((r) => setTimeout(r, 0));
    expect(list.mock.calls.map(([kind, id]) => `${kind}/${id}`)).toEqual(expect.arrayContaining(['movie/top', 'series/top', 'anime/kitsu-anime-trending', 'movie/imdbRating']));
    // "Because you watched Heat": its genre's best rated.
    expect(list).toHaveBeenCalledWith('movie', 'imdbRating', { genre: 'Crime' });
  });
});
