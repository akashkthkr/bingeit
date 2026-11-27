import { describe, expect, it, vi } from 'vitest';
import { createCatalog, mergeSearch, type TitleCard } from './catalog';

const CM = 'https://v3-cinemeta.strem.io';
const KITSU = 'https://anime-kitsu.strem.fun';
const TIO = 'https://torrentio.strem.fun';
const SUBS = 'https://opensubtitles-v3.strem.io';

const meta = (id: string, name: string, extra: Record<string, unknown> = {}) => ({ id, name, poster: `p/${id}`, background: `b/${id}`, releaseInfo: '2010', imdbRating: '8.8', ...extra });

function fake(routes: Record<string, unknown>) {
  return vi.fn((url: string) => (url in routes ? Promise.resolve(routes[url]) : Promise.reject(new Error(`no route ${url}`))));
}

describe('createCatalog', () => {
  it('searches everything at once and merges the answers', async () => {
    const fetchJson = fake({
      [`${CM}/catalog/movie/top/search=the%20office.json`]: { metas: [meta('tt9', 'Office Space')] },
      [`${CM}/catalog/series/top/search=the%20office.json`]: { metas: [meta('tt0386676', 'The Office')] },
      [`${KITSU}/catalog/anime/kitsu-anime-list/search=the%20office.json`]: { metas: [] },
    });
    const errors: string[] = [];
    const results = await createCatalog(fetchJson, (source, e) => errors.push(`${source}: ${e.message}`)).search('  the office ');
    expect(errors).toEqual([]);
    expect(results.map((r) => [r.name, r.kind])).toEqual([
      ['The Office', 'series'],
      ['Office Space', 'movie'],
    ]);
    expect(await createCatalog(fetchJson).search('  ')).toEqual([]);
  });

  it('reports a search source that fails, and still answers with the others', async () => {
    const errors: string[] = [];
    const fetchJson = fake({ [`${CM}/catalog/movie/top/search=x.json`]: { metas: [meta('tt9', 'X')] } });
    expect((await createCatalog(fetchJson, (source, e) => errors.push(`${source}: ${e.message}`)).search('x')).map((c) => c.name)).toEqual(['X']);
    expect(errors).toEqual([`series: no route ${CM}/catalog/series/top/search=x.json`, `anime: no route ${KITSU}/catalog/anime/kitsu-anime-list/search=x.json`]);
    expect(await createCatalog(fetchJson).search('x')).toHaveLength(1); // without a listener too
  });

  it('reads a film\'s details', async () => {
    const catalog = createCatalog(
      fake({ [`${CM}/meta/movie/tt1375666.json`]: { meta: meta('tt1375666', 'Inception', { description: 'Dreams', runtime: '148 min', genres: ['Sci-Fi'], cast: ['Leo'], logo: 'l' }) } }),
    );
    const detail = await catalog.detail({ id: 'tt1375666', kind: 'movie', name: 'Inception' });
    expect(detail).toMatchObject({ name: 'Inception', description: 'Dreams', runtime: '148 min', genres: ['Sci-Fi'], cast: ['Leo'], logo: 'l', episodes: [] });
  });

  it('reads a series\' episodes in order, specials last, and anime episodes from Kitsu', async () => {
    const catalog = createCatalog(
      fake({
        [`${CM}/meta/series/tt2.json`]: {
          meta: meta('tt2', 'Show', {
            videos: [
              { id: 'tt2:1:2', season: 1, episode: 2, name: 'Second', thumbnail: 't2', overview: 'o', released: 'r' },
              { id: 'tt2:0:1', season: 0, episode: 1, name: 'Special' },
              { id: 'tt2:1:1', season: 1, number: 1, title: 'First' },
            ],
          }),
        },
        [`${KITSU}/meta/anime/kitsu:11.json`]: { meta: meta('kitsu:11', 'Naruto', { videos: [{ id: 'kitsu:11:1', season: 1, episode: 1, title: 'Enter' }] }) },
      }),
    );
    const show = await catalog.detail({ id: 'tt2', kind: 'series', name: 'Show' });
    expect(show.episodes.map((e) => [e.id, e.name])).toEqual([
      ['tt2:1:1', 'First'],
      ['tt2:1:2', 'Second'],
      ['tt2:0:1', 'Special'],
    ]);
    expect(show.episodes[1]).toEqual({ id: 'tt2:1:2', season: 1, episode: 2, name: 'Second', thumbnail: 't2', overview: 'o', released: 'r' });
    const anime = await catalog.detail({ id: 'kitsu:11', kind: 'anime', name: 'Naruto' });
    expect(anime.episodes[0]).toEqual({ id: 'kitsu:11:1', season: 1, episode: 1, name: 'Enter' });
  });

  it('lists ranked torrents for a film, an episode and an anime film', async () => {
    const stream = { name: 'Torrentio\n1080p', title: 'X 1080p\n👤 9 💾 1 GB', infoHash: 'A'.repeat(40) };
    const fetchJson = fake({
      [`${TIO}/stream/movie/tt1.json`]: { streams: [stream, { name: 'no hash' }] },
      [`${TIO}/stream/series/tt2:1:2.json`]: { streams: [{ ...stream, fileIdx: 3 }] },
      [`${TIO}/stream/movie/kitsu:2245.json`]: { streams: [] },
    });
    const catalog = createCatalog(fetchJson);
    expect((await catalog.streams({ kind: 'movie', id: 'tt1' }))[0]).toMatchObject({ infoHash: 'a'.repeat(40), quality: '1080p' });
    expect((await catalog.streams({ kind: 'series', id: 'tt2:1:2' }))[0]!.fileIndex).toBe(3);
    expect(await catalog.streams({ kind: 'movie', id: 'kitsu:2245' })).toEqual([]);
  });

  it('finds English subtitles first, then the rest', async () => {
    const catalog = createCatalog(
      fake({
        [`${SUBS}/subtitles/movie/tt1.json`]: {
          subtitles: [
            { id: '1', lang: 'fre', url: 'u1' },
            { id: '2', lang: 'eng', url: 'u2', movieReleaseName: 'Film.2010.1080p.BluRay', releaseFormat: 'BluRay' },
          ],
        },
      }),
    );
    expect(await catalog.subtitles({ kind: 'movie', id: 'tt1' })).toEqual([
      { id: '2', lang: 'eng', url: 'u2', release: 'Film.2010.1080p.BluRay', format: 'BluRay' },
      { id: '1', lang: 'fre', url: 'u1' },
    ]);
  });
});

describe('createCatalog lists', () => {
  it('carries what the screens show: logo, trailer, description, running time, genres, cast, director', async () => {
    const catalog = createCatalog(
      fake({
        [`${CM}/catalog/movie/top.json`]: {
          metas: [meta('tt1', 'Dune', { logo: 'l/tt1', description: 'Spice', runtime: '155 min', genres: ['Sci-Fi'], cast: ['Zendaya'], director: ['Denis Villeneuve'], trailers: [{ source: '', type: 'Trailer' }, { source: 'yt1', type: 'Trailer' }, { source: 'yt2', type: 'Teaser' }, { source: 'yt1', type: 'Clip' }] })],
        },
      }),
    );
    expect((await catalog.list('movie', 'top'))[0]).toEqual({
      id: 'tt1', kind: 'movie', name: 'Dune', year: '2010', poster: 'p/tt1', background: 'b/tt1', rating: 8.8,
      logo: 'l/tt1', description: 'Spice', runtime: '155 min', genres: ['Sci-Fi'], cast: ['Zendaya'], director: ['Denis Villeneuve'], trailers: ['yt1', 'yt2'], // every trailer, once, to fall back on one YouTube refuses
    });
  });

  it('decodes the HTML entities the catalogues leave in names, descriptions, people and episodes', async () => {
    const catalog = createCatalog(
      fake({
        [`${CM}/catalog/movie/top.json`]: { metas: [meta('tt1', 'Tom &amp; Jerry', { description: '&quot;Run&quot; &lt;now&gt; &#8211; &#x2014;', cast: ['Judith O&apos;Dea', 'Bill &#39;B&#39;'], director: ['A &amp; B'] })] },
        [`${CM}/meta/series/tt2.json`]: { meta: { id: 'tt2', name: 'S', videos: [{ id: 'tt2:1:1', season: 1, episode: 1, name: 'Rock &amp; Roll', overview: 'It&apos;s on &unknown;' }] } },
      }),
    );
    expect((await catalog.list('movie', 'top'))[0]).toMatchObject({ name: 'Tom & Jerry', description: '"Run" <now> – —', cast: ["Judith O'Dea", "Bill 'B'"], director: ['A & B'] });
    expect((await catalog.detail({ id: 'tt2', kind: 'series', name: 'S' })).episodes[0]).toMatchObject({ name: 'Rock & Roll', overview: "It's on &unknown;" });
  });

  it('keeps a bare entry to what it has, and an anime entry\'s IMDb id', async () => {
    const catalog = createCatalog(
      fake({
        [`${CM}/catalog/movie/top.json`]: { metas: [{ id: 'tt3', name: 'Bare', imdbRating: '' }, { id: 'tt4', name: 'Unrated' }] },
        [`${KITSU}/catalog/anime/kitsu-anime-trending.json`]: { metas: [meta('kitsu:11', 'Naruto', { imdb_id: 'tt0409591', releaseInfo: '2002-2007' })] },
      }),
    );
    expect(await catalog.list('movie', 'top')).toEqual([{ id: 'tt3', kind: 'movie', name: 'Bare' }, { id: 'tt4', kind: 'movie', name: 'Unrated' }]);
    expect((await catalog.list('anime', 'kitsu-anime-trending'))[0]).toMatchObject({ kind: 'anime', imdbId: 'tt0409591', year: '2002-2007' });
  });

  it('lists one catalogue by genre and from an offset; anime comes from Kitsu', async () => {
    const fetchJson = fake({
      [`${CM}/catalog/series/imdbRating/genre=Sci-Fi&skip=50.json`]: { metas: [meta('tt2', 'Show')] },
      [`${KITSU}/catalog/anime/kitsu-anime-popular/genre=Slice%20of%20Life.json`]: { metas: [meta('kitsu:1', 'Calm')] },
      [`${CM}/catalog/movie/top/skip=10.json`]: { metas: [meta('tt3', 'Later')] },
    });
    const catalog = createCatalog(fetchJson);
    expect((await catalog.list('series', 'imdbRating', { genre: 'Sci-Fi', skip: 50 })).map((c) => c.name)).toEqual(['Show']);
    expect((await catalog.list('anime', 'kitsu-anime-popular', { genre: 'Slice of Life' }))[0]).toMatchObject({ kind: 'anime', name: 'Calm' });
    expect((await catalog.list('movie', 'top', { skip: 10 })).map((c) => c.name)).toEqual(['Later']);
  });

  it('fetches each catalogue page once per session, and asks again after a failure', async () => {
    let fail = true;
    const fetchJson = vi.fn((url: string) => {
      if (url.includes('series') && fail) {
        fail = false;
        return Promise.reject(new Error('offline'));
      }
      return Promise.resolve({ metas: [meta('tt1', 'A')] });
    });
    const catalog = createCatalog(fetchJson);
    await Promise.all([catalog.list('movie', 'top'), catalog.list('movie', 'top')]);
    expect(fetchJson).toHaveBeenCalledTimes(1);
    await expect(catalog.list('series', 'top')).rejects.toThrow('offline');
    expect(await catalog.list('series', 'top')).toHaveLength(1);
    expect(fetchJson).toHaveBeenCalledTimes(3);
  });

  it('finds a person\'s films and series by their name, keeping the ones they are in', async () => {
    const catalog = createCatalog(
      fake({
        [`${CM}/catalog/movie/top/search=Zendaya.json`]: { metas: [meta('tt1', 'Dune', { cast: ['Zendaya'] }), meta('tt9', 'Becoming Zendaya')] },
        [`${CM}/catalog/series/top/search=Zendaya.json`]: { metas: [meta('tt2', 'Euphoria', { cast: ['Zendaya'] })] },
        [`${CM}/catalog/movie/top/search=Nobody.json`]: { metas: [meta('tt5', 'About Nobody')] },
        [`${CM}/catalog/series/top/search=Nobody.json`]: { metas: [] },
        [`${CM}/catalog/movie/top/search=Denis%20Villeneuve.json`]: { metas: [meta('tt1', 'Dune', { director: ['Denis Villeneuve'] })] },
      }),
    );
    expect((await catalog.person('Zendaya')).map((c) => c.name)).toEqual(['Dune', 'Euphoria']);
    expect((await catalog.person('Nobody')).map((c) => c.name)).toEqual(['About Nobody']); // none credit them: what matched the name
    expect((await catalog.person('Denis Villeneuve')).map((c) => c.name)).toEqual(['Dune']); // a failed source counts as nothing
  });
});

describe('createCatalog free', () => {
  it('looks for a free HD copy outside torrents', async () => {
    const fetchJson = vi.fn((url: string) => Promise.resolve(url.includes('advancedsearch') ? { response: { docs: [] } } : {}));
    expect(await createCatalog(fetchJson).free({ id: 'tt1', kind: 'movie', name: 'Nosferatu', year: '1922' })).toEqual([]);
    expect(fetchJson.mock.calls[0]![0]).toContain('archive.org/advancedsearch');
  });
});

describe('mergeSearch', () => {
  const card = (name: string, kind: TitleCard['kind'], imdbId?: string, id = name): TitleCard => ({ id, kind, name, ...(imdbId ? { imdbId } : {}) });

  it('keeps films and series that carry their own IMDb id (Cinemeta does)', () => {
    const merged = mergeSearch('dune', [[card('Dune', 'movie', 'tt1160419', 'tt1160419')], [card('Dune: Prophecy', 'series', 'tt10466872', 'tt10466872')], [card('Tenrankai no E', 'anime')]]);
    expect(merged.map((c) => c.name)).toEqual(['Dune', 'Dune: Prophecy', 'Tenrankai no E']);
  });

  it('puts exact and prefix matches first, then alternates between kinds by rank', () => {
    const merged = mergeSearch('naruto', [
      [card('Boruto Naruto Next', 'movie'), card('Naruto the Movie', 'movie')],
      [card('Naruto', 'series', undefined, 'tt0409591')],
      [card('Naruto', 'anime', 'tt0409591', 'kitsu:11'), card('Naruto: Shippuden', 'anime')],
    ]);
    expect(merged.map((c) => c.id)).toEqual(['kitsu:11', 'Naruto the Movie', 'Naruto: Shippuden', 'Boruto Naruto Next']);
  });
});
