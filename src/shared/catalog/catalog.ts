// What there is to watch: films and series from Cinemeta, anime from Kitsu,
// torrents from Torrentio and subtitles from OpenSubtitles, all public Stremio
// add-ons with no account. They allow cross-origin requests, so the screens
// can call them directly.
import { findFreeStreams, type FreeStream } from './free';
import { parseTorrentioStream, rankStreams, type StreamOption, type TorrentioStream } from './streams';

export type Kind = 'movie' | 'series' | 'anime';

export interface TitleCard {
  id: string;
  kind: Kind;
  name: string;
  year?: string;
  poster?: string;
  background?: string;
  rating?: number;
  /** Anime entries carry their IMDb id, so the same show from Cinemeta can be dropped. */
  imdbId?: string;
  /** The title's logo (transparent), shown instead of its name when there is one. */
  logo?: string;
  description?: string;
  /** "148 min" */
  runtime?: string;
  genres?: string[];
  cast?: string[];
  director?: string[];
  /** Its trailers' YouTube ids, best first: YouTube refuses some outside its own app, so the next is tried. */
  trailers?: string[];
}

export interface Episode {
  id: string;
  season: number;
  episode: number;
  name: string;
  thumbnail?: string;
  overview?: string;
  released?: string;
}

export interface TitleDetail extends TitleCard {
  genres: string[];
  cast: string[];
  episodes: Episode[];
}

export interface Subtitle {
  id: string;
  lang: string;
  url: string;
  /** The release it was timed against, e.g. "Inception.2010.1080p.BluRay.x264-SPARKS". */
  release?: string;
  /** "BluRay", "Web", "Cam"… */
  format?: string;
}

interface RawSubtitle {
  id: string;
  lang: string;
  url: string;
  movieReleaseName?: string;
  releaseFormat?: string;
}

/** What to fetch torrents or subtitles for: a film, or an episode id like tt123:1:2 / kitsu:11:1. */
export interface Playable {
  kind: 'movie' | 'series';
  id: string;
}

export type FetchJson = (url: string) => Promise<unknown>;

const CINEMETA = 'https://v3-cinemeta.strem.io';
const KITSU = 'https://anime-kitsu.strem.fun';
const TORRENTIO = 'https://torrentio.strem.fun';
const SUBTITLES = 'https://opensubtitles-v3.strem.io';

interface Meta {
  id: string;
  name: string;
  imdb_id?: string;
  poster?: string;
  background?: string;
  logo?: string;
  releaseInfo?: string;
  imdbRating?: string;
  description?: string;
  runtime?: string;
  genres?: string[];
  cast?: string[];
  director?: string[];
  trailers?: Array<{ source?: string }>;
  videos?: Array<{ id: string; season: number; episode?: number; number?: number; name?: string; title?: string; thumbnail?: string; overview?: string; released?: string }>;
}


const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Catalogue text can carry HTML entities ("O&apos;Dea"); the screens show text, so decode them. Unknown ones stay. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') return String.fromCodePoint(code[1] === 'x' || code[1] === 'X' ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1)));
    return NAMED[code.toLowerCase()] ?? whole;
  });
}

function card(meta: Meta, kind: Kind): TitleCard {
  const out: TitleCard = { id: meta.id, kind, name: decodeEntities(meta.name) };
  if (meta.releaseInfo) out.year = meta.releaseInfo;
  if (meta.poster) out.poster = meta.poster;
  if (meta.background) out.background = meta.background;
  const rating = Number.parseFloat(meta.imdbRating ?? '');
  if (rating > 0) out.rating = rating;
  if (meta.imdb_id) out.imdbId = meta.imdb_id;
  if (meta.logo) out.logo = meta.logo;
  if (meta.description) out.description = decodeEntities(meta.description);
  if (meta.runtime) out.runtime = meta.runtime;
  if (meta.genres?.length) out.genres = meta.genres;
  if (meta.cast?.length) out.cast = meta.cast.map(decodeEntities);
  if (meta.director?.length) out.director = meta.director.map(decodeEntities);
  const trailers = [...new Set((meta.trailers ?? []).map((t) => t.source).filter((id): id is string => !!id))];
  if (trailers.length) out.trailers = trailers;
  return out;
}

/** Which catalogue: Cinemeta's 'top', 'imdbRating' or 'year' for films and series; Kitsu's for anime. */
export interface ListOptions {
  genre?: string;
  /** Titles to skip: catalogues come 50 (Cinemeta) or 20 (Kitsu) at a time. */
  skip?: number;
}

function episodes(meta: Meta): Episode[] {
  const list = (meta.videos ?? []).map((v) => {
    const e: Episode = { id: v.id, season: v.season, episode: (v.episode ?? v.number) as number, name: decodeEntities((v.name ?? v.title) as string) };
    if (v.thumbnail) e.thumbnail = v.thumbnail;
    if (v.overview) e.overview = decodeEntities(v.overview);
    if (v.released) e.released = v.released;
    return e;
  });
  // Specials (season 0) after the regular seasons.
  const order = (e: Episode) => (e.season === 0 ? Number.MAX_SAFE_INTEGER : e.season);
  return list.sort((a, b) => order(a) - order(b) || a.episode - b.episode);
}

const settled = async <T>(promise: Promise<T>, fallback: T, onError?: (error: Error) => void): Promise<T> => {
  try {
    return await promise;
  } catch (error) {
    onError?.(error as Error);
    return fallback;
  }
};

/**
 * One list from many: an anime entry replaces the same show from Cinemeta;
 * exact name matches first, then names starting with the query, and within
 * each group the kinds take turns by their own rank.
 */
export function mergeSearch(query: string, lists: TitleCard[][]): TitleCard[] {
  const q = query.toLowerCase();
  // Only anime entries replace others: Cinemeta's own entries carry an IMDb id too.
  const anime = new Set(lists.flat().filter((c) => c.kind === 'anime').map((c) => c.imdbId).filter(Boolean));
  const kept = lists.map((list) => list.filter((c) => c.kind === 'anime' || !anime.has(c.id)));
  const turns: TitleCard[] = [];
  for (let rank = 0; kept.some((list) => rank < list.length); rank++) for (const list of kept) if (list[rank]) turns.push(list[rank] as TitleCard);
  const score = (c: TitleCard) => (c.name.toLowerCase() === q ? 0 : c.name.toLowerCase().startsWith(q) ? 1 : 2);
  return turns.map((c, i) => ({ c, i, s: score(c) })).sort((a, b) => a.s - b.s || a.i - b.i).map((x) => x.c);
}

export function createCatalog(fetchJson: FetchJson, onSourceError: (source: string, error: Error) => void = () => {}) {
  const metas = async (url: string, kind: Kind) => ((await fetchJson(url)) as { metas: Meta[] }).metas.map((m) => card(m, kind));
  const pages = new Map<string, Promise<TitleCard[]>>();

  return {
    /** Films, series and anime in one list. */
    async search(query: string): Promise<TitleCard[]> {
      const q = query.trim();
      if (!q) return [];
      const term = encodeURIComponent(q);
      const report = (source: string) => (error: Error) => onSourceError(source, error);
      const lists = await Promise.all([
        settled(metas(`${CINEMETA}/catalog/movie/top/search=${term}.json`, 'movie'), [], report('films')),
        settled(metas(`${CINEMETA}/catalog/series/top/search=${term}.json`, 'series'), [], report('series')),
        settled(metas(`${KITSU}/catalog/anime/kitsu-anime-list/search=${term}.json`, 'anime'), [], report('anime')),
      ]);
      return mergeSearch(q, lists);
    },

    /** One catalogue, by genre and from an offset. */
    async list(kind: Kind, id: string, options: ListOptions = {}): Promise<TitleCard[]> {
      const extra = [options.genre ? `genre=${encodeURIComponent(options.genre)}` : '', options.skip ? `skip=${options.skip}` : ''].filter(Boolean).join('&');
      const base = kind === 'anime' ? `${KITSU}/catalog/anime` : `${CINEMETA}/catalog/${kind}`;
      const url = `${base}/${id}${extra ? `/${extra}` : ''}.json`;
      // Rows share pages (Top 10 and Popular): each page is fetched once a session; a failure is asked again.
      let page = pages.get(url);
      if (!page) {
        page = metas(url, kind);
        pages.set(url, page);
        page.catch(() => pages.delete(url));
      }
      return page;
    },

    /** A person's films and series: Cinemeta's search matches cast and crew; keep the ones crediting them. */
    async person(name: string): Promise<TitleCard[]> {
      const term = encodeURIComponent(name);
      const found = (await Promise.all([
        settled(metas(`${CINEMETA}/catalog/movie/top/search=${term}.json`, 'movie'), []),
        settled(metas(`${CINEMETA}/catalog/series/top/search=${term}.json`, 'series'), []),
      ])).flat();
      const credited = found.filter((c) => c.cast?.includes(name) || c.director?.includes(name));
      return credited.length > 0 ? credited : found;
    },

    async detail(title: TitleCard): Promise<TitleDetail> {
      const url = title.kind === 'anime' ? `${KITSU}/meta/anime/${title.id}.json` : `${CINEMETA}/meta/${title.kind}/${title.id}.json`;
      const { meta } = (await fetchJson(url)) as { meta: Meta };
      const known = card(meta, title.kind);
      return { ...known, genres: meta.genres ?? [], cast: known.cast ?? [], episodes: episodes(meta) };
    },

    async streams(target: Playable): Promise<StreamOption[]> {
      const { streams } = (await fetchJson(`${TORRENTIO}/stream/${target.kind}/${target.id}.json`)) as { streams: TorrentioStream[] };
      return rankStreams(streams.map(parseTorrentioStream).filter((s): s is StreamOption => s !== undefined));
    },

    /** Free HD copies outside torrents (the Internet Archive), tried first. */
    free: (title: TitleCard): Promise<FreeStream[]> => findFreeStreams(title, fetchJson),

    /** English first: the default the player turns on. */
    async subtitles(target: Playable): Promise<Subtitle[]> {
      const { subtitles } = (await fetchJson(`${SUBTITLES}/subtitles/${target.kind}/${target.id}.json`)) as { subtitles: RawSubtitle[] };
      const list = subtitles.map(({ id, lang, url, movieReleaseName, releaseFormat }) => {
        const sub: Subtitle = { id, lang, url };
        if (movieReleaseName) sub.release = movieReleaseName;
        if (releaseFormat) sub.format = releaseFormat;
        return sub;
      });
      return [...list.filter((s) => s.lang === 'eng'), ...list.filter((s) => s.lang !== 'eng')];
    },
  };
}

export type Catalog = ReturnType<typeof createCatalog>;
