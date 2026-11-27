// The streaming engine: one title at a time (a TV plays one film), a shared
// pool of hash workers, and a cache that is cleaned before each new title.
import type { Duplex } from 'stream';
import type { HashPool } from './hashing/hash-pool';
import { cleanCache, type CleanupResult } from './storage/cleanup';
import { fromMagnet, fromTorrentFile, pickVideoFile, type TorrentFileEntry, type TorrentInfo } from './torrent/metadata';
import { openSession, type Session, type SessionOptions, type SessionStats } from './torrent/session';

export type Source = { magnet: string } | { torrent: Buffer };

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
      stats?: SessionStats;
      error?: string;
    };

export interface Engine {
  start(): Promise<CleanupResult>;
  play(source: Source): Promise<{ id: string }>;
  status(): EngineStatus;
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
  error?: string;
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
    if ('torrent' in source) return source;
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
      if (current?.id === id) return { id };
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
      current = title;
      session.ready().then(
        (info) => {
          title.info = info;
          const video = pickVideoFile(info.files);
          if (video) title.fileIndex = info.files.indexOf(video);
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
        ...(fileIndex === undefined ? {} : { fileIndex }),
        ...(error === undefined ? {} : { error }),
      };
    },
    open(id) {
      if (current?.id !== id || current.info === undefined || current.fileIndex === undefined) return undefined;
      return { session: current.session, file: current.info.files[current.fileIndex] as TorrentFileEntry };
    },
    stop,
  };
}
