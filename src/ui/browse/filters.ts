// Filters on the Movies, TV and Anime tabs: genre, IMDb rating, decade, sort
// and a person. Catalogues filter by genre only, so the rest is applied to the
// pages fetched (three pages: 150 films or series, 60 anime).
import type { Catalog, Kind, TitleCard } from '../../shared/catalog/catalog';

export type Sort = 'popular' | 'rated' | 'new';
export interface Filters {
  genre: string | null;
  rating: number;
  decade: string | null;
  sort: Sort;
  person: string | null;
}
export type ChipKey = 'genre' | 'rating' | 'decade' | 'sort' | 'person' | 'clear';

export const NO_FILTERS: Filters = { genre: null, rating: 0, decade: null, sort: 'popular', person: null };
export const DECADES: Array<[string, number, number]> = [
  ['2020s', 2020, 2029], ['2010s', 2010, 2019], ['2000s', 2000, 2009], ['1990s', 1990, 1999], ['1980s', 1980, 1989], ['Before 1980', 0, 1979],
];
export const GENRES: Record<Kind, string[]> = {
  movie: ['Action', 'Adventure', 'Animation', 'Biography', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'History', 'Horror', 'Mystery', 'Romance', 'Sci-Fi', 'Sport', 'Thriller', 'War', 'Western'],
  series: ['Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'History', 'Horror', 'Mystery', 'Reality-TV', 'Romance', 'Sci-Fi', 'Thriller', 'War'],
  // Kitsu's own genre names; adult ones left out.
  anime: ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Horror', 'Mecha', 'Music', 'Mystery', 'Psychological', 'Romance', 'School', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller'],
};
export const SHEET_TITLE: Record<Exclude<ChipKey, 'clear'>, string> = { genre: 'Genre', rating: 'IMDb rating', decade: 'Year', sort: 'Sort by', person: 'Cast & crew' };
const SORT_LABEL: Record<Sort, string> = { popular: 'Most popular', rated: 'Highest rated', new: 'Newest' };

export const isActive = (f: Filters): boolean => !!(f.genre || f.rating || f.decade || f.sort !== 'popular' || f.person);

/** The chips in order; Cast & crew not for anime (Kitsu lists no cast); Clear only while filtering. */
export function chips(kind: Kind, f: Filters): ChipKey[] {
  const keys: ChipKey[] = ['genre', 'rating', 'decade', 'sort'];
  if (kind !== 'anime') keys.push('person');
  if (isActive(f)) keys.push('clear');
  return keys;
}

export function chipLabel(key: ChipKey, f: Filters): string {
  switch (key) {
    case 'genre': return f.genre ?? 'All genres';
    case 'rating': return f.rating ? `IMDb ${f.rating}+` : 'Any rating';
    case 'decade': return f.decade ?? 'Any year';
    case 'sort': return SORT_LABEL[f.sort];
    case 'person': return f.person ?? 'Cast & crew';
    default: return 'Clear filters';
  }
}

/** Whether a chip shows a choice made (highlighted). */
export const chipSet = (key: ChipKey, f: Filters): boolean => (key === 'sort' ? f.sort !== 'popular' : key !== 'clear' && !!f[key]);

/** "Sci-Fi · IMDb 7+ · 2010s · newest first", or the kind's name. */
export function describeFilters(f: Filters, kind: Kind): string {
  const parts = [f.person, f.genre, f.rating ? `IMDb ${f.rating}+` : null, f.decade, f.sort === 'rated' ? 'highest rated first' : f.sort === 'new' ? 'newest first' : null];
  const text = parts.filter(Boolean).join(' · ');
  return text || { movie: 'Films', series: 'TV', anime: 'Anime' }[kind];
}

export interface Person {
  name: string;
  role: 'Director' | 'Actor';
}

/** The people most credited across these titles: directors count double, first three actors once. */
export function peopleIn(cards: TitleCard[], kind: Kind, limit = 40): Person[] {
  const count = new Map<string, { n: number; role: Person['role'] }>();
  for (const c of cards) {
    if (c.kind !== kind) continue;
    for (const name of c.director?.slice(0, 1) ?? []) count.set(name, { n: (count.get(name)?.n ?? 0) + 2, role: 'Director' });
    for (const name of c.cast?.slice(0, 3) ?? []) count.set(name, { n: (count.get(name)?.n ?? 0) + 1, role: count.get(name)?.role ?? 'Actor' });
  }
  return [...count.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, limit).map(([name, v]) => ({ name, role: v.role }));
}

export interface FilterOption {
  value: string | number | null;
  label: string;
  right?: string;
}

export function filterOptions(key: Exclude<ChipKey, 'clear'>, kind: Kind, people: Person[]): FilterOption[] {
  switch (key) {
    case 'genre': return [{ value: null, label: 'All genres' }, ...GENRES[kind].map((g) => ({ value: g, label: g }))];
    case 'rating': return [{ value: 0, label: 'Any rating' }, ...[6, 7, 8].map((n) => ({ value: n, label: `IMDb ${n} or higher` }))];
    case 'decade': return [{ value: null, label: 'Any year' }, ...DECADES.map(([label]) => ({ value: label, label }))];
    case 'sort': return (['popular', 'rated', 'new'] as Sort[]).map((s) => ({ value: s, label: SORT_LABEL[s] }));
    default: return [{ value: null, label: 'Anyone' }, ...people.map((p) => ({ value: p.name, label: p.name, right: p.role }))];
  }
}

const yearOf = (c: TitleCard) => Number.parseInt(c.year ?? '', 10) || 0;

/** The titles matching the filters, in the chosen order. */
export async function filterResults(catalog: Pick<Catalog, 'list' | 'person'>, kind: Kind, f: Filters): Promise<TitleCard[]> {
  let found: TitleCard[];
  if (f.person) {
    found = (await catalog.person(f.person)).filter((c) => c.kind === kind && (!f.genre || c.genres?.includes(f.genre)));
  } else {
    const anime = kind === 'anime';
    const id = anime ? (f.sort === 'rated' ? 'kitsu-anime-rating' : 'kitsu-anime-popular') : f.sort === 'rated' ? 'imdbRating' : 'top';
    const pages = anime ? [0, 20, 40] : [0, 50, 100];
    const lists = await Promise.all(pages.map((skip) => catalog.list(kind, id, { ...(f.genre ? { genre: f.genre } : {}), ...(skip ? { skip } : {}) }).catch(() => [])));
    found = lists.flat();
  }
  const ids = new Set<string>();
  let out = found.filter((c) => !ids.has(c.id) && ids.add(c.id));
  if (f.rating) out = out.filter((c) => (c.rating ?? 0) >= f.rating);
  if (f.decade) {
    const [, from, to] = DECADES.find(([label]) => label === f.decade) as [string, number, number];
    out = out.filter((c) => yearOf(c) >= from && yearOf(c) <= to);
  }
  if (f.sort === 'rated') out.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  if (f.sort === 'new') out.sort((a, b) => yearOf(b) - yearOf(a));
  return out;
}
