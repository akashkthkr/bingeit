// Verifies torrent pieces with the built-in SHA-1 (OpenSSL) in worker threads,
// so the main thread, which feeds the video, stays free. Measured on the TV:
// 4 threads check 3-4x faster than one core (docs/tv-runtime.md).
import { createHash } from 'crypto';
import { Worker } from 'worker_threads';
import { hashWorker, sha1Matches, type HashJob, type HashReply } from './hash-worker';

export interface WorkerLike {
  postMessage(message: unknown, transfer?: ArrayBuffer[]): void;
  on(event: 'message' | 'error' | 'exit', listener: (...args: any[]) => void): unknown;
  terminate(): Promise<number>;
}

export interface HashPoolOptions {
  workers: number;
  /** How many crashed workers may be replaced before hashing moves to the main thread. */
  maxRestarts?: number;
  spawn?: () => WorkerLike;
}

export interface HashPoolStats {
  workers: number;
  queued: number;
  verified: number;
  /** Pieces hashed on the main thread because no worker was left. */
  inline: number;
  restarts: number;
  perWorker: number[];
}

export interface HashPool {
  verify(data: Uint8Array, expected: Uint8Array): Promise<boolean>;
  stats(): HashPoolStats;
  close(): Promise<void>;
}

// Two per worker: the next piece is already waiting when one finishes.
const IN_FLIGHT_PER_WORKER = 2;

const WORKER_SOURCE = `(${hashWorker.toString()})(require('worker_threads').parentPort, require('crypto').createHash);`;

// On Node 12.16 a heap too small for start-up aborts the whole service, so
// never lower these; they only cap a runaway worker.
const spawnThread = (): WorkerLike =>
  new Worker(WORKER_SOURCE, { eval: true, resourceLimits: { maxOldGenerationSizeMb: 24, maxYoungGenerationSizeMb: 4 } });

interface Job extends HashJob {
  resolve(ok: boolean): void;
  reject(error: Error): void;
}

interface Slot {
  index: number;
  worker: WorkerLike;
  inFlight: Map<number, Job>;
}

/** Copies just the view's bytes into a buffer of its own, which can be moved to a worker without a second copy. */
function own(view: Uint8Array): Uint8Array {
  const copy = new Uint8Array(view.byteLength);
  copy.set(view);
  return copy;
}

export function createHashPool({ workers, maxRestarts = 8, spawn = spawnThread }: HashPoolOptions): HashPool {
  if (!Number.isInteger(workers) || workers < 1 || workers > 16) throw new RangeError('workers must be an integer from 1 to 16');

  const slots: Slot[] = [];
  const queue: Job[] = [];
  const perWorker = new Array<number>(workers).fill(0);
  let nextId = 0;
  let verified = 0;
  let inline = 0;
  let restarts = 0;
  let closed = false;

  function start(index: number): void {
    let worker: WorkerLike;
    try {
      worker = spawn();
    } catch {
      return; // no thread: the work runs on the main thread instead
    }
    const slot: Slot = { index, worker, inFlight: new Map() };
    worker.on('message', (message: unknown) => onReply(slot, message as HashReply | null));
    worker.on('error', () => onCrash(slot));
    worker.on('exit', () => onCrash(slot));
    slots.push(slot);
  }

  function onReply(slot: Slot, reply: HashReply | null): void {
    const job = reply === null ? undefined : slot.inFlight.get(reply.id);
    if (job === undefined || reply === null) return;
    slot.inFlight.delete(reply.id);
    if ('error' in reply) {
      job.reject(new Error(`hash worker failed: ${reply.error}`));
    } else {
      verified++;
      perWorker[slot.index]!++;
      job.resolve(reply.ok);
    }
    pump();
  }

  function onCrash(slot: Slot): void {
    const at = slots.indexOf(slot);
    if (at < 0 || closed) return; // 'error' is followed by 'exit'; terminate() also ends in 'exit'
    slots.splice(at, 1);
    queue.unshift(...slot.inFlight.values()); // hashing is idempotent: run them again
    slot.inFlight.clear();
    if (restarts < maxRestarts) {
      restarts++;
      start(slot.index);
    }
    pump();
  }

  function runInline(job: Job): void {
    inline++;
    verified++;
    job.resolve(sha1Matches(createHash, job.data, job.expected));
  }

  function leastBusy(): Slot | undefined {
    let best: Slot | undefined;
    for (const slot of slots) if (best === undefined || slot.inFlight.size < best.inFlight.size) best = slot;
    return best !== undefined && best.inFlight.size < IN_FLIGHT_PER_WORKER ? best : undefined;
  }

  function pump(): void {
    if (slots.length === 0) {
      for (let job = queue.shift(); job !== undefined; job = queue.shift()) runInline(job);
      return;
    }
    for (let slot = leastBusy(); slot !== undefined && queue.length > 0; slot = leastBusy()) {
      const job = queue.shift() as Job;
      slot.inFlight.set(job.id, job);
      const message: HashJob = { id: job.id, data: job.data, expected: job.expected };
      slot.worker.postMessage(message, [job.data.buffer as ArrayBuffer]);
    }
  }

  for (let index = 0; index < workers; index++) start(index);

  return {
    verify(data, expected) {
      if (closed) return Promise.reject(new Error('hash pool closed'));
      if (!ArrayBuffer.isView(data) || !ArrayBuffer.isView(expected)) {
        return Promise.reject(new TypeError('pieces and digests must be Uint8Arrays'));
      }
      return new Promise((resolve, reject) => {
        queue.push({ id: nextId++, data: own(data), expected: own(expected), resolve, reject });
        pump();
      });
    },
    stats() {
      return { workers: slots.length, queued: queue.length, verified, inline, restarts, perWorker: perWorker.slice() };
    },
    async close() {
      if (closed) return;
      closed = true;
      const error = new Error('hash pool closed');
      for (const job of queue.splice(0)) job.reject(error);
      for (const slot of slots) for (const job of slot.inFlight.values()) job.reject(error);
      await Promise.all(slots.splice(0).map((slot) => slot.worker.terminate()));
    },
  };
}
