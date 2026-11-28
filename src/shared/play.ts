// What the screens hand to the app to play: one title (or episode), the
// torrent or free copy, the versions to race, and where to find subtitles.
import type { Playable, TitleCard } from './catalog/catalog';
import type { FreeStream } from './catalog/free';
import type { StreamOption } from './catalog/streams';

export interface RaceEntry {
  magnet: string;
  fileIndex?: number;
  bitrateBps: number;
  height: number;
  label: string;
  /** Played last time: wins as soon as it is healthy. */
  preferred?: boolean;
}

export interface PlayRequest {
  /** The title it belongs to, for "Continue watching". */
  card: TitleCard;
  /** What exactly plays: the film's id, or the episode's. */
  playKey: string;
  episodeTitle?: string;
  title: string;
  magnet: string;
  /** The torrent's release name, to find subtitles timed for it. */
  release: string;
  /** A free copy to play straight over HTTPS, without the engine (then `magnet` is empty). */
  directUrl?: string;
  /** Versions to race (Play pressed): the engine keeps the best healthy one. `magnet` is the first. */
  candidates?: RaceEntry[];
  /** The version's quality and label, remembered for resuming. */
  height?: number;
  label?: string;
  fileIndex?: number;
  /** Where to look for subtitles. */
  subtitles: Playable;
  /** Start over: ignore where it was stopped. */
  fromStart?: boolean;
  /** Start here (switching version mid-play). */
  startAtMs?: number;
}

/** A version to play: the best one, chosen by racing the top ones; a free copy; or one torrent picked. */
export type VersionChoice = { kind: 'auto' } | { kind: 'free'; free: FreeStream } | { kind: 'torrent'; stream: StreamOption };

/** One of a film's audio tracks, as the player lists them. */
export interface AudioTrack {
  index: number;
  /** "English · AC3 · 5.1" */
  label: string;
  language: string;
  selected: boolean;
}
