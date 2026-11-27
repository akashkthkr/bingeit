// The streaming engine: one title at a time (a TV plays one film), a shared
// pool of hash workers, and a cache that is cleaned before each new title.
import type { Duplex } from 'stream';
import type { HashPool } from './hashing/hash-pool';
import { cleanCache, type CleanupResult } from './storage/cleanup';
import { fromMagnet, fromTorrentFile, pickVideoFile, type TorrentFileEntry, type TorrentInfo } from './torrent/metadata';
import { openSession, type Session, type SessionOptions, type SessionStats } from './torrent/session';

/** `fileIndex` picks one file of a multi-file torrent (an episode in a season pack); otherwise the largest video plays. */
export type Source = ({ magnet: string } | { torrent: Buffer }) & { fileIndex?: number };

export interface EngineOptions {
  cacheRoot: string;
  /** The rolling window for the title playing now. */
  titleCacheBytes: number;
  /** All titles together, enforced before each new title starts. */
  cacheBudgetBytes: number;
  maxAgeMs: number;
  hashPool: HashPool;
  port: number;
  /** Public trackers added to every magnet link, as Popcorn Time does. */
  trackers: string[];
  connect(address: string): Duplex;
  discover?: SessionOptions['discover'];
  now?: () => number;
}

export interface TitleFile {
  index: number;
  name: string;
  length: number;
}

export type EngineStatus =
  | { phase: 'idle' }
  | {
      phase: 'finding' | 'ready' | 'failed';
      id: string;
      name?: string;
      files?: TitleFile[];
      /** The file to play: the largest video. */
      fileIndex?: number;
      /** Of that file: its size, and how much from its start is downloaded. */
      fileLength?: number;
      bufferedBytes?: number;
      /** Downloaded parts of that file as [start, end) fractions of its length, for the player's bar. */
      cached?: Array<[number, number]>;
      /** Bytes ready in one run from where the player is reading. */
      aheadBytes?: number;
      stats?: SessionStats;
      error?: string;
    };

export interface Engine {
  start(): Promise<CleanupResult>;
  play(source: Source): Promise<{ id: string }>;
  status(): EngineStatus;
  /** The player is about to seek to `fraction` (0-1) of the film: start fetching there now. */
  seekHint(fraction: number): void;
  /** The session and file to stream, once the title `id` is ready to play. */
  open(id: string): { session: Session; file: TorrentFileEntry } | undefined;
  stop(): Promise<void>;
}

interface Title {
  id: string;
  session: Session;
  phase: 'finding' | 'ready' | 'failed';
  info?: TorrentInfo;
  fileIndex?: number;
  /** Asked for before the metadata said how many files there are. */
  wanted?: number;
  error?: string;
}

/** The asked-for file if it exists, else the largest video. */
function chooseFile(info: TorrentInfo, wanted: number | undefined): number | undefined {
  if (wanted !== undefined && wanted >= 0 && wanted < info.files.length) return wanted;
  const video = pickVideoFile(info.files);
  return video ? info.files.indexOf(video) : undefined;
}

function fileStatus(session: Session, file: TorrentFileEntry, fileIndex: number) {
  return {
    fileIndex,
    fileLength: file.length,
    bufferedBytes: session.buffered(file),
    cached: session.cachedRanges(file).map(([a, b]): [number, number] => [a / file.length, b / file.length]),
    aheadBytes: session.readyAhead(file),
  };
}

function idOf(source: Source): string {
  return 'torrent' in source ? fromTorrentFile(source.torrent).infoHash : fromMagnet(source.magnet).infoHash;
}

export function createEngine(options: EngineOptions): Engine {
  const { cacheRoot, hashPool, port, connect, discover, now = Date.now } = options;
  let current: Title | undefined;

  const clean = (active: string[]) =>
    cleanCache(cacheRoot, { budgetBytes: options.cacheBudgetBytes, maxAgeMs: options.maxAgeMs, now: now(), active: new Set(active) });

  function withTrackers(source: Source): Source {
    if ('torrent' in source) return { torrent: source.torrent };
    return { magnet: source.magnet + options.trackers.map((t) => `&tr=${encodeURIComponent(t)}`).join('') };
  }

  async function stop(): Promise<void> {
    const title = current;
    current = undefined;
    await title?.session.close();
  }

  return {
    start: () => clean(current ? [current.id] : []),
    async play(source) {
      const id = idOf(source);
      if (current?.id === id) {
        const title = current;
        if (source.fileIndex !== undefined) {
          if (title.info === undefined) title.wanted = source.fileIndex;
          else if (source.fileIndex < title.info.files.length) {
            title.fileIndex = source.fileIndex;
            title.session.prefetch(title.info.files[source.fileIndex] as TorrentFileEntry);
          }
        }
        return { id };
      }
      await stop();
      await clean([id]);
      const session = openSession({
        source: withTrackers(source),
        cacheRoot,
        cacheBytes: options.titleCacheBytes,
        hashPool,
        connect,
        port,
        ...(discover ? { discover } : {}),
      });
      const title: Title = { id, session, phase: 'finding' };
      if (source.fileIndex !== undefined) title.wanted = source.fileIndex;
      current = title;
      session.ready().then(
        (info) => {
          title.info = info;
          const file = chooseFile(info, title.wanted);
          if (file !== undefined) {
            title.fileIndex = file;
            session.prefetch(info.files[file] as TorrentFileEntry); // start downloading before the player asks
          }
          title.phase = 'ready';
        },
        (error: Error) => {
          title.phase = 'failed';
          title.error = error.message;
        },
      );
      return { id };
    },
    status() {
      if (current === undefined) return { phase: 'idle' };
      const { id, phase, info, fileIndex, error } = current;
      return {
        phase,
        id,
        stats: current.session.stats(),
        ...(info ? { name: info.name, files: info.files.map((f, index) => ({ index, name: f.name, length: f.length })) } : {}),
        ...(fileIndex === undefined || info === undefined
          ? {}
          : fileStatus(current.session, info.files[fileIndex] as TorrentFileEntry, fileIndex)),
        ...(error === undefined ? {} : { error }),
      };
    },
    seekHint(fraction) {
      if (current?.info === undefined || current.fileIndex === undefined) return;
      const file = current.info.files[current.fileIndex] as TorrentFileEntry;
      current.session.prefetch(file, Math.round(Math.min(1, Math.max(0, fraction)) * file.length));
    },
    open(id) {
      if (current?.id !== id || current.info === undefined || current.fileIndex === undefined) return undefined;
      return { session: current.session, file: current.info.files[current.fileIndex] as TorrentFileEntry };
    },
    stop,
  };
}
