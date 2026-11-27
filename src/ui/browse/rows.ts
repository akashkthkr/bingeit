// Which rows each tab shows. Home mixes everything and leans on what this TV
// watches, lists and likes; Movies, TV and Anime show their own kind.
import type { Catalog, Kind, TitleCard } from '../../shared/catalog/catalog';
import type { RowSpec } from './BrowseTab';

type Lists = Pick<Catalog, 'list'>;

/** The genres most common among these titles of one kind, most common first. */
export function topGenres(cards: TitleCard[], kind: Kind): string[] {
  const count = new Map<string, number>();
  for (const card of cards) if (card.kind === kind) for (const g of card.genres ?? []) count.set(g, (count.get(g) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g);
}

export interface Taste {
  /** Titles being watched, most recent first. */
  watching: TitleCard[];
  /** My List and liked titles. */
  kept: TitleCard[];
}

/** Personal rows carry their genre in their id: a new favourite genre is a new row, loaded afresh. */
export function homeRows(catalog: Lists, taste: Taste): RowSpec[] {
  const pool = [...taste.watching, ...taste.kept];
  const seen = new Set(taste.watching.map((c) => c.id));
  const unseen = (list: TitleCard[]) => list.filter((c) => !seen.has(c.id));
  const films = topGenres(pool, 'movie')[0] ?? 'Drama';
  const shows = topGenres(pool, 'series')[0] ?? 'Crime';
  const because = taste.watching.find((c) => c.kind === 'movie');
  const rows: Array<RowSpec | undefined> = [
    taste.watching.length > 0 ? { id: 'continue', title: 'Continue watching', type: 'continue', items: taste.watching } : undefined,
    { id: 'top10-films', title: 'Top 10 films right now', type: 'top10', load: () => catalog.list('movie', 'top').then((l) => l.slice(0, 10)) },
    { id: `films-for-you-${films}`, title: 'Films for you', note: `Because you watch ${films}`, load: () => catalog.list('movie', 'top', { genre: films }).then(unseen) },
    { id: 'trending-tv', title: 'Trending TV', load: () => catalog.list('series', 'top') },
    because
      ? { id: `because-${because.id}`, title: `Because you watched ${because.name}`, load: () => catalog.list('movie', 'imdbRating', { genre: because.genres?.[0] ?? films }).then((l) => l.filter((c) => c.id !== because.id)) }
      : undefined,
    { id: `tv-for-you-${shows}`, title: 'TV for you', note: `Because you watch ${shows}`, load: () => catalog.list('series', 'top', { genre: shows }).then(unseen) },
    { id: 'top10-tv', title: 'Top 10 TV right now', type: 'top10', load: () => catalog.list('series', 'top').then((l) => l.slice(0, 10)) },
    { id: 'trending-anime', title: 'Trending anime', load: () => catalog.list('anime', 'kitsu-anime-trending') },
    { id: 'rated-films', title: 'Highest rated films', load: () => catalog.list('movie', 'imdbRating') },
  ];
  return rows.filter((r): r is RowSpec => r !== undefined);
}

const GENRE_ROWS: Record<Kind, string[]> = {
  movie: ['Action', 'Sci-Fi', 'Comedy', 'Thriller', 'Animation', 'Horror'],
  series: ['Crime', 'Comedy', 'Drama', 'Sci-Fi', 'Documentary', 'Reality-TV'],
  anime: ['Action', 'Romance', 'Comedy', 'Fantasy'],
};

export function kindRows(catalog: Lists, kind: Kind): RowSpec[] {
  if (kind === 'anime') {
    return [
      { id: 'anime-trending', title: 'Trending anime', type: 'top10', load: () => catalog.list('anime', 'kitsu-anime-trending').then((l) => l.slice(0, 10)) },
      { id: 'anime-airing', title: 'Airing now', load: () => catalog.list('anime', 'kitsu-anime-airing') },
      { id: 'anime-popular', title: 'Most popular', load: () => catalog.list('anime', 'kitsu-anime-popular') },
      { id: 'anime-rated', title: 'Highest rated', load: () => catalog.list('anime', 'kitsu-anime-rating') },
      ...GENRE_ROWS.anime.map((genre) => ({ id: `anime-${genre}`, title: genre, load: () => catalog.list('anime', 'kitsu-anime-popular', { genre }) })),
    ];
  }
  const label = kind === 'movie' ? 'films' : 'TV';
  return [
    { id: `${kind}-top10`, title: `Top 10 ${label} right now`, type: 'top10', load: () => catalog.list(kind, 'top').then((l) => l.slice(0, 10)) },
    { id: `${kind}-popular`, title: `Popular ${label}`, load: () => catalog.list(kind, 'top').then((l) => l.slice(10)) },
    { id: `${kind}-rated`, title: 'Highest rated', load: () => catalog.list(kind, 'imdbRating') },
    ...GENRE_ROWS[kind].map((genre) => ({ id: `${kind}-${genre}`, title: genre, load: () => catalog.list(kind, 'top', { genre }) })),
  ];
}
