import type { Progress } from '../browse/Tile';
import type { WatchEntry } from './history';

/**
 * The season and episode in a series' play key, if it is one: "tt123:1:3" is season 1 episode 3;
 * Kitsu numbers an anime's episodes within the show ("kitsu:7442:3" is its episode 3, season 1).
 */
export function episodeOf(playKey: string): { season: number; episode: number } | undefined {
  const kitsu = /^kitsu:\d+:(\d+)$/.exec(playKey);
  if (kitsu) return { season: 1, episode: Number(kitsu[1]) };
  const match = /^[^:]+:(\d+):(\d+)$/.exec(playKey);
  return match ? { season: Number(match[1]), episode: Number(match[2]) } : undefined;
}

/** "S1:E3 · 27 min left" and how far in, for Continue watching and Resume. */
export function progressOf(entry: Pick<WatchEntry, 'playKey' | 'positionMs' | 'durationMs'>): Progress {
  const episode = episodeOf(entry.playKey);
  const left = Math.max(1, Math.round((entry.durationMs - entry.positionMs) / 60_000));
  return { label: `${episode ? `S${episode.season}:E${episode.episode} · ` : ''}${left} min left`, fraction: entry.positionMs / entry.durationMs };
}
