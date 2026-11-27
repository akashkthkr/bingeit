import { describe, expect, it, vi } from 'vitest';
import type { Kind, ListOptions, TitleCard } from '../../shared/catalog/catalog';
import { homeRows, kindRows, topGenres } from './rows';

const card = (id: string, kind: Kind = 'movie', genres?: string[]): TitleCard => ({ id, kind, name: `T${id}`, ...(genres ? { genres } : {}) });
const ids = (list: TitleCard[]) => list.map((c) => c.id);

function fakeLists() {
  const calls: string[] = [];
  const list = vi.fn((kind: Kind, id: string, options: ListOptions = {}) => {
    calls.push([kind, id, options.genre].filter(Boolean).join('/'));
    return Promise.resolve(Array.from({ length: 14 }, (_, i) => card(`${kind}${i}`, kind)));
  });
  return { catalog: { list }, calls };
}

describe('topGenres', () => {
  it('ranks the genres of one kind by how often they come up', () => {
    const cards = [card('1', 'movie', ['Drama', 'Crime']), card('2', 'movie', ['Drama']), card('3', 'series', ['Comedy']), card('4')];
    expect(topGenres(cards, 'movie')).toEqual(['Drama', 'Crime']);
    expect(topGenres(cards, 'anime')).toEqual([]);
  });
});

describe('homeRows', () => {
  it('starts with Continue watching and leans on what is watched, listed and liked', async () => {
    const { catalog, calls } = fakeLists();
    const watching = [card('w1', 'series', ['Crime']), card('movie0', 'movie', ['Sci-Fi'])];
    const rows = homeRows(catalog, { watching, kept: [card('k1', 'movie', ['Sci-Fi', 'Drama'])] });
    expect(rows.map((r) => r.title)).toEqual([
      'Continue watching', 'Top 10 films right now', 'Films for you', 'Trending TV', `Because you watched Tmovie0`, 'TV for you', 'Top 10 TV right now', 'Trending anime', 'Highest rated films',
    ]);
    expect(rows[0]?.items).toBe(watching);
    expect(rows[2]?.note).toBe('Because you watch Sci-Fi');
    const loaded = await Promise.all(rows.slice(1).map((r) => (r.load as () => Promise<TitleCard[]>)()));
    expect(loaded[0]).toHaveLength(10); // Top 10
    expect(ids(loaded[1] as TitleCard[])).not.toContain('movie0'); // already watched
    expect(ids(loaded[3] as TitleCard[])).not.toContain('movie0'); // not the title it is because of
    expect(calls).toEqual(['movie/top', 'movie/top/Sci-Fi', 'series/top', 'movie/imdbRating/Sci-Fi', 'series/top/Crime', 'series/top', 'anime/kitsu-anime-trending', 'movie/imdbRating']);
  });

  it('falls back to Drama and Crime with nothing watched yet, and leaves out the personal rows that need it', async () => {
    const { catalog, calls } = fakeLists();
    const rows = homeRows(catalog, { watching: [], kept: [] });
    expect(rows.map((r) => r.id)).toEqual(['top10-films', 'films-for-you-Drama', 'trending-tv', 'tv-for-you-Crime', 'top10-tv', 'trending-anime', 'rated-films']);
    await Promise.all(rows.map((r) => r.load?.()));
    expect(calls).toContain('movie/top/Drama');
    expect(calls).toContain('series/top/Crime');
  });

  it('uses the favourite film genre when the film watched has none', async () => {
    const { catalog, calls } = fakeLists();
    const rows = homeRows(catalog, { watching: [card('m', 'movie')], kept: [] });
    await rows.find((r) => r.id === 'because-m')?.load?.();
    expect(calls).toEqual(['movie/imdbRating/Drama']);
  });
});

describe('kindRows', () => {
  it('gives films and TV their Top 10, popular, highest rated and genre rows', async () => {
    const { catalog, calls } = fakeLists();
    const films = kindRows(catalog, 'movie');
    expect(films.map((r) => r.title)).toEqual(['Top 10 films right now', 'Popular films', 'Highest rated', 'Action', 'Sci-Fi', 'Comedy', 'Thriller', 'Animation', 'Horror']);
    const [top, popular] = await Promise.all(films.slice(0, 2).map((r) => (r.load as () => Promise<TitleCard[]>)()));
    expect(top).toHaveLength(10);
    expect(ids(popular as TitleCard[])).toEqual(['movie10', 'movie11', 'movie12', 'movie13']);
    expect(kindRows(catalog, 'series').map((r) => r.title).slice(0, 4)).toEqual(['Top 10 TV right now', 'Popular TV', 'Highest rated', 'Crime']);
    await Promise.all(films.slice(2).map((r) => r.load?.()));
    expect(calls.slice(-2)).toEqual(['movie/top/Animation', 'movie/top/Horror']);
  });

  it('gives anime Kitsu\'s trending, airing, popular, highest rated and genre rows', async () => {
    const { catalog, calls } = fakeLists();
    const rows = kindRows(catalog, 'anime');
    expect(rows.map((r) => r.title)).toEqual(['Trending anime', 'Airing now', 'Most popular', 'Highest rated', 'Action', 'Romance', 'Comedy', 'Fantasy']);
    expect(await rows[0]?.load?.()).toHaveLength(10);
    await Promise.all(rows.slice(1).map((r) => r.load?.()));
    expect(calls).toEqual(['anime/kitsu-anime-trending', 'anime/kitsu-anime-airing', 'anime/kitsu-anime-popular', 'anime/kitsu-anime-rating', 'anime/kitsu-anime-popular/Action', 'anime/kitsu-anime-popular/Romance', 'anime/kitsu-anime-popular/Comedy', 'anime/kitsu-anime-popular/Fantasy']);
  });
});
