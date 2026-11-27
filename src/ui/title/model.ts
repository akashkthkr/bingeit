// The title page's logic, apart from its layout: which sections it has, the
// seasons in order, which episodes are watched, and the versions to offer.
import type { Episode, TitleDetail } from '../../shared/catalog/catalog';
import type { FreeStream } from '../../shared/catalog/free';
import type { StreamOption } from '../../shared/catalog/streams';

export type Section = 'info' | 'seasons' | 'episodes' | 'cast' | 'more';

export function sectionsOf(title: TitleDetail): Section[] {
  const out: Section[] = ['info'];
  if (title.episodes.length > 0) out.push('seasons', 'episodes');
  if (title.cast.length > 0 || (title.director?.length ?? 0) > 0) out.push('cast');
  out.push('more');
  return out;
}

/** Season numbers in order, specials (season 0) last. */
export function seasonsOf(episodes: Episode[]): number[] {
  const order = (n: number) => (n === 0 ? Number.MAX_SAFE_INTEGER : n);
  return [...new Set(episodes.map((e) => e.season))].sort((a, b) => order(a) - order(b));
}

export const seasonName = (n: number): string => (n === 0 ? 'Specials' : `Season ${n}`);

/** Episodes before the one being watched count as watched. */
export function watched(e: Episode, current: { season: number; episode: number } | undefined): boolean {
  if (!current || e.season === 0) return false;
  return e.season < current.season || (e.season === current.season && e.episode < current.episode);
}

export interface Person {
  name: string;
  role: 'Director' | 'Actor';
}

/** Directors first (two), then the cast (ten). */
export function crewOf(title: TitleDetail): Person[] {
  return [...(title.director ?? []).slice(0, 2).map((name) => ({ name, role: 'Director' as const })), ...title.cast.slice(0, 10).map((name) => ({ name, role: 'Actor' as const }))];
}

/** How well a version is shared, 1 to 4 dots. */
export function health(seeds: number): number {
  return seeds >= 200 ? 4 : seeds >= 50 ? 3 : seeds >= 10 ? 2 : 1;
}

export type VersionChoice = { kind: 'auto' } | { kind: 'free'; free: FreeStream } | { kind: 'torrent'; stream: StreamOption };

export interface VersionOption {
  value: VersionChoice;
  label: string;
  sub?: string;
  /** Size and people sharing, for the right side. */
  detail?: string;
  dots?: number;
  /** Why this TV cannot play it, when it cannot. */
  off?: string;
}

const HDR: Record<NonNullable<StreamOption['hdr']>, string> = { 'hdr10+': 'HDR10+', hdr10: 'HDR10', dv: 'Dolby Vision' };

/** "2.1 GB", "830 MB". */
export function sizeText(bytes: number): string {
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}

/** Why this TV cannot play a version well, if it cannot (the ranking's worst penalty). */
export function unplayable(s: StreamOption): string | undefined {
  if (s.audio === 'dts') return 'DTS sound: this TV plays it silently';
  if (s.audio === 'truehd') return 'TrueHD sound: this TV plays it silently';
  if (s.hdr === 'dv') return 'Dolby Vision only: wrong colours on this TV';
  if (s.english === false) return s.languages ? `No English audio (${s.languages.join(', ')})` : 'No English audio';
  return undefined;
}

/** Best automatically, then free copies, then each torrent; ones this TV cannot play are listed but off. */
export function versionOptions(free: FreeStream[], streams: StreamOption[]): VersionOption[] {
  const torrents = streams.map((s): VersionOption => {
    const label = [s.quality === 'unknown' ? 'Unknown quality' : s.quality, s.hdr ? HDR[s.hdr] : undefined].filter(Boolean).join(' · ');
    const detail = [s.sizeBytes ? sizeText(s.sizeBytes) : undefined, `${s.seeds} sharing`].filter(Boolean).join(' · ');
    const off = unplayable(s);
    return { value: { kind: 'torrent', stream: s }, label, detail, dots: health(s.seeds), ...(off ? { off } : {}) };
  });
  return [
    { value: { kind: 'auto' }, label: 'Best automatically', sub: 'Tries the top versions at once and keeps the best one that streams smoothly' },
    ...free.map((f): VersionOption => ({ value: { kind: 'free', free: f }, label: `Free ${f.height}p · ${f.source}`, sub: f.license, detail: 'Plays at once' })),
    ...torrents,
  ];
}
