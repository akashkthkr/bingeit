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

export interface HashJob {
  id: number;
  data: Uint8Array;
  expected: Uint8Array;
}

export type HashReply = { id: number; ok: boolean } | { id: number; error: string };

/**
 * The body of each hash worker thread. It is turned into source text, so it
 * must not use anything from its module: everything comes in as arguments.
 */
export function hashWorker(port: Port, createHash: CreateHash): void {
  port.on('message', (message) => {
    const job = message as HashJob;
    try {
      const ok = job.expected.length === 20 && createHash('sha1').update(job.data).digest().equals(job.expected);
      port.postMessage({ id: job.id, ok });
    } catch (error) {
      port.postMessage({ id: job.id, error: String(error) });
    }
  });
}
