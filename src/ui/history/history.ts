// Where each title was stopped, kept in the TV's browser storage, for
// resuming and the "Continue watching" row.
import type { TitleCard } from '../../shared/catalog/catalog';

export interface Storage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface WatchEntry {
  card: TitleCard;
  /** What exactly played: the film's id, or the episode's id for a series. */
  playKey: string;
  positionMs: number;
  durationMs: number;
  episodeTitle?: string | undefined;
  savedAt?: number;
}

const KEY = 'bingeit.history';
const LIMIT = 20;
/** Too early to be worth resuming, or into the credits: start over / finished. */
const MIN_MS = 60_000;
const FINISHED = 0.95;

const resumable = (e: WatchEntry) => e.positionMs >= MIN_MS && e.positionMs < e.durationMs * FINISHED;

export function createHistory(storage: Storage, now: () => number = Date.now) {
  let entries: WatchEntry[] = [];
  try {
    const saved = JSON.parse(storage.getItem(KEY) ?? '[]') as unknown;
    if (Array.isArray(saved)) entries = saved as WatchEntry[];
  } catch {
    // broken or blocked storage: start empty
  }

  return {
    save(entry: WatchEntry): void {
      // One entry per title: a series keeps the episode watched last.
      entries = [{ ...entry, savedAt: now() }, ...entries.filter((e) => e.card.id !== entry.card.id)].slice(0, 50);
      try {
        storage.setItem(KEY, JSON.stringify(entries));
      } catch {
        // storage full or blocked: remembered for this session only
      }
    },
    resumeAt(playKey: string): number {
      const entry = entries.find((e) => e.playKey === playKey);
      return entry && resumable(entry) ? entry.positionMs : 0;
    },
    continueWatching(): WatchEntry[] {
      return entries.filter(resumable).slice(0, LIMIT);
    },
  };
}

export type History = ReturnType<typeof createHistory>;
