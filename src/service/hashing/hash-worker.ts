import type { createHash as nodeCreateHash } from 'crypto';

export type CreateHash = typeof nodeCreateHash;

/** True when `data` hashes to the 20-byte SHA-1 `expected`. */
export function sha1Matches(createHash: CreateHash, data: Uint8Array, expected: Uint8Array): boolean {
  return expected.length === 20 && createHash('sha1').update(data).digest().equals(expected);
}

export interface Port {
  on(event: 'message', listener: (message: unknown) => void): void;
  postMessage(message: unknown): void;
}

/** A piece to check: its bytes sit at [offset, offset + length) of the shared arena. */
export interface HashJob {
  id: number;
  offset: number;
  length: number;
  expected: Uint8Array;
}

export type HashReply = { id: number; ok: boolean } | { id: number; error: string };

/**
 * The body of each hash worker thread. It is turned into source text, so it
 * must not use anything from its module: everything comes in as arguments.
 * Pieces are read in place from `arena`, a SharedArrayBuffer shared with the
 * main thread once at start: no buffer is ever handed over per piece, so
 * nothing piles up in the worker waiting for its garbage collector.
 */
export function hashWorker(port: Port, createHash: CreateHash, arena: SharedArrayBuffer): void {
  port.on('message', (message) => {
    const job = message as HashJob;
    try {
      const data = new Uint8Array(arena, job.offset, job.length);
      const ok = job.expected.length === 20 && createHash('sha1').update(data).digest().equals(job.expected);
      port.postMessage({ id: job.id, ok });
    } catch (error) {
      port.postMessage({ id: job.id, error: String(error) });
    }
  });
}
