import { describe, expect, it } from 'vitest';
import { sampleState } from './diagnostics';

const pool = { stats: () => ({ workers: 4, queued: 3, verified: 0, inline: 0, restarts: 0, perWorker: [] }) };

describe('sampleState', () => {
  it('records memory, the engine phase and, while a title plays, its peers and download', () => {
    const idle = sampleState({ status: () => ({ phase: 'idle' }) }, pool);
    expect(idle).toMatchObject({ phase: 'idle', hashQueued: 3 });
    expect(idle.maxRssMB).toBeGreaterThan(0);
    expect(idle).not.toHaveProperty('peers');
    const stats = { peers: 5, discovered: 9, verifiedPieces: 1, badPieces: 0, evictedPieces: 0, downloadedBytes: 3 * 1048576, downloadBps: 0, errors: 0 };
    expect(sampleState({ status: () => ({ phase: 'ready', id: 'x', stats }) }, pool)).toMatchObject({ phase: 'ready', peers: 5, downloadedMB: 3 });
    expect(sampleState({ status: () => ({ phase: 'racing', id: 'race', candidates: [] }) }, pool)).not.toHaveProperty('peers');
  });
});
