import { describe, expect, it, vi } from 'vitest';
import type { Kind, ListOptions, TitleCard } from '../../shared/catalog/catalog';
import { NO_FILTERS, chipLabel, chipSet, chips, describeFilters, filterOptions, filterResults, isActive, peopleIn, type Filters } from './filters';

const card = (id: string, extra: Partial<TitleCard> = {}): TitleCard => ({ id, kind: 'movie', name: id, ...extra });
const f = (extra: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...extra });

describe('chips', () => {
  it('lists the chips, Cast & crew only outside anime, Clear only while filtering', () => {
    expect(chips('movie', NO_FILTERS)).toEqual(['genre', 'rating', 'decade', 'sort', 'person']);
    expect(chips('anime', f({ rating: 7 }))).toEqual(['genre', 'rating', 'decade', 'sort', 'clear']);
    expect(isActive(NO_FILTERS)).toBe(false);
    expect([f({ sort: 'new' }), f({ person: 'X' }), f({ decade: '2010s' }), f({ genre: 'Drama' })].every(isActive)).toBe(true);
  });

  it('labels each chip with its choice or its default, and marks the set ones', () => {
    const set = f({ genre: 'Drama', rating: 7, decade: '1990s', sort: 'rated', person: 'Zendaya' });
    expect(chips('movie', set).map((k) => chipLabel(k, set))).toEqual(['Drama', 'IMDb 7+', '1990s', 'Highest rated', 'Zendaya', 'Clear filters']);
    expect(chips('movie', NO_FILTERS).map((k) => chipLabel(k, NO_FILTERS))).toEqual(['All genres', 'Any rating', 'Any year', 'Most popular', 'Cast & crew']);
    expect(chips('movie', set).map((k) => chipSet(k, set))).toEqual([true, true, true, true, true, false]);
    expect(chipSet('sort', NO_FILTERS)).toBe(false);
  });

  it('describes the filters for the results line', () => {
    expect(describeFilters(f({ person: 'Zendaya', genre: 'Sci-Fi', rating: 7, decade: '2010s', sort: 'new' }), 'movie')).toBe('Zendaya · Sci-Fi · IMDb 7+ · 2010s · newest first');
    expect(describeFilters(f({ sort: 'rated' }), 'series')).toBe('highest rated first');
    expect([describeFilters(NO_FILTERS, 'movie'), describeFilters(NO_FILTERS, 'series'), describeFilters(NO_FILTERS, 'anime')]).toEqual(['Films', 'TV', 'Anime']);
  });
});

describe('options and people', () => {
  it('offers each chip\'s choices', () => {
    expect(filterOptions('genre', 'anime', [])[0]).toEqual({ value: null, label: 'All genres' });
    expect(filterOptions('genre', 'anime', []).map((o) => o.label)).toContain('Slice of Life');
    expect(filterOptions('rating', 'movie', []).map((o) => o.value)).toEqual([0, 6, 7, 8]);
    expect(filterOptions('decade', 'movie', []).map((o) => o.label)).toEqual(['Any year', '2020s', '2010s', '2000s', '1990s', '1980s', 'Before 1980']);
    expect(filterOptions('sort', 'movie', []).map((o) => o.value)).toEqual(['popular', 'rated', 'new']);
    expect(filterOptions('person', 'movie', [{ name: 'A', role: 'Actor' }])).toEqual([{ value: null, label: 'Anyone' }, { value: 'A', label: 'A', right: 'Actor' }]);
  });

  it('ranks the people credited across the titles browsed, directors first', () => {
    const cards = [
      card('1', { director: ['Villeneuve'], cast: ['Zendaya', 'Chalamet', 'Ferguson', 'Bardem'] }),
      card('2', { cast: ['Zendaya'] }),
      card('3', { kind: 'series', cast: ['Other'] }),
      card('4'),
    ];
    expect(peopleIn(cards, 'movie')).toEqual([
      { name: 'Villeneuve', role: 'Director' },
      { name: 'Zendaya', role: 'Actor' },
      { name: 'Chalamet', role: 'Actor' },
      { name: 'Ferguson', role: 'Actor' },
    ]);
    expect(peopleIn(cards, 'movie', 1)).toHaveLength(1);
  });
});

describe('filterResults', () => {
  function catalog(pages: Record<string, TitleCard[]>, credited: TitleCard[] = []) {
    const calls: string[] = [];
    return {
      calls,
      catalog: {
        list: vi.fn((kind: Kind, id: string, o: ListOptions = {}) => {
          const k = [kind, id, o.genre, o.skip].filter(Boolean).join('/');
          calls.push(k);
          return k in pages ? Promise.resolve(pages[k] as TitleCard[]) : Promise.reject(new Error('offline'));
        }),
        person: vi.fn(() => Promise.resolve(credited)),
      },
    };
  }

  it('fetches three pages by genre, drops repeats, filters rating and decade, keeps popularity order', async () => {
    const { catalog: c, calls } = catalog({
      'movie/top/Drama': [card('a', { rating: 8, year: '2015' }), card('b', { rating: 6, year: '2016' }), card('u')],
      'movie/top/Drama/50': [card('a', { rating: 8, year: '2015' }), card('c', { rating: 7.5, year: '1999' })],
    });
    expect((await filterResults(c, 'movie', f({ genre: 'Drama', rating: 7 }))).map((x) => x.id)).toEqual(['a', 'c']);
    expect(calls).toEqual(['movie/top/Drama', 'movie/top/Drama/50', 'movie/top/Drama/100']); // a page that fails counts as none
    expect((await filterResults(c, 'movie', f({ genre: 'Drama', decade: '2010s' }))).map((x) => x.id)).toEqual(['a', 'b']);
  });

  it('sorts by rating from the rating catalogue, or by year', async () => {
    const { catalog: c, calls } = catalog({
      'series/imdbRating': [card('w', { kind: 'series' }), card('x', { kind: 'series', rating: 8 }), card('y', { kind: 'series', rating: 9 }), card('z', { kind: 'series' })],
      'series/top': [card('old', { kind: 'series', year: '1990' }), card('new', { kind: 'series', year: '2024-' }), card('none', { kind: 'series' })],
    });
    expect((await filterResults(c, 'series', f({ sort: 'rated' }))).map((x) => x.id)).toEqual(['y', 'x', 'w', 'z']);
    expect((await filterResults(c, 'series', f({ sort: 'new' }))).map((x) => x.id)).toEqual(['new', 'old', 'none']);
    expect(calls[0]).toBe('series/imdbRating');
  });

  it('uses Kitsu\'s catalogues and pages of 20 for anime', async () => {
    const { catalog: c, calls } = catalog({ 'anime/kitsu-anime-rating/Action/20': [card('k', { kind: 'anime' })] });
    expect((await filterResults(c, 'anime', f({ genre: 'Action', sort: 'rated' }))).map((x) => x.id)).toEqual(['k']);
    expect(calls).toEqual(['anime/kitsu-anime-rating/Action', 'anime/kitsu-anime-rating/Action/20', 'anime/kitsu-anime-rating/Action/40']);
    await filterResults(c, 'anime', f({ decade: '1990s' }));
    expect(calls).toContain('anime/kitsu-anime-popular');
  });

  it('finds a person\'s titles of this kind, narrowed by genre', async () => {
    const { catalog: c } = catalog({}, [card('d', { genres: ['Sci-Fi'] }), card('e', { genres: ['Drama'] }), card('s', { kind: 'series', genres: ['Sci-Fi'] })]);
    expect((await filterResults(c, 'movie', f({ person: 'Zendaya' }))).map((x) => x.id)).toEqual(['d', 'e']);
    expect((await filterResults(c, 'movie', f({ person: 'Zendaya', genre: 'Sci-Fi' }))).map((x) => x.id)).toEqual(['d']);
    expect(c.person).toHaveBeenCalledWith('Zendaya');
  });
});
