import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openPieceStore, type PieceStore, type PieceStoreOptions } from './piece-store';

let dir: string;
let store: PieceStore | undefined;

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bingeit-store-'));
});
afterEach(async () => {
  await store?.close();
  store = undefined;
  await fs.rm(dir, { recursive: true, force: true });
});

// 10 pieces of 8 bytes, the last one 5 bytes; room for 4 pieces.
const options = (overrides: Partial<PieceStoreOptions> = {}): PieceStoreOptions => ({
  dir: path.join(dir, 'torrent'),
  pieceLength: 8,
  pieceCount: 10,
  lastPieceLength: 5,
  capacityBytes: 32,
  readAhead: 2,
  ...overrides,
});
const piece = (i: number, length = 8) => Buffer.alloc(length, i + 1);

describe('openPieceStore', () => {
  it('writes and reads pieces, whole or in part', async () => {
    store = await openPieceStore(options());
    await store.write(3, piece(3));
    await store.write(9, piece(9, 5));
    expect(store.has(3)).toBe(true);
    expect(store.has(4)).toBe(false);
    expect(await store.read(3)).toEqual(piece(3));
    expect(await store.read(3, 2, 4)).toEqual(Buffer.alloc(4, 4));
    expect(await store.read(9)).toEqual(piece(9, 5));
    expect(store.stored().sort()).toEqual([3, 9]);
    expect(store.stats()).toEqual({ capacityPieces: 4, storedPieces: 2, evicted: 0 });
  });

  it('gives pieces written at the same time different slots', async () => {
    store = await openPieceStore(options());
    await Promise.all([0, 1, 2, 3].map((i) => store!.write(i, piece(i))));
    for (const i of [0, 1, 2, 3]) expect(await store.read(i)).toEqual(piece(i));
  });

  it('overwrites a piece in place', async () => {
    store = await openPieceStore(options());
    await store.write(1, piece(1));
    await store.write(1, Buffer.alloc(8, 0xee));
    expect(await store.read(1)).toEqual(Buffer.alloc(8, 0xee));
    expect(store.stats().storedPieces).toBe(1);
  });

  it('evicts watched pieces first when full, and reports each eviction', async () => {
    store = await openPieceStore(options());
    const evicted: number[] = [];
    store.onEvict((i) => evicted.push(i));
    for (const i of [0, 1, 5, 6]) await store.write(i, piece(i));
    store.setPlayhead(5);
    await store.write(7, piece(7));
    await store.write(8, piece(8));
    expect(evicted).toEqual([0, 1]);
    expect(store.stored().sort()).toEqual([5, 6, 7, 8]);
    expect(await store.read(8)).toEqual(piece(8));
    expect(store.stats().evicted).toBe(2);
  });

  it('refuses a write when every stored piece is still needed', async () => {
    store = await openPieceStore(options({ readAhead: 4 }));
    for (const i of [0, 1, 2, 3]) await store.write(i, piece(i));
    await expect(store.write(4, piece(4))).rejects.toMatchObject({ code: 'ECACHEFULL' });
  });

  it('never evicts a piece while it is being read', async () => {
    store = await openPieceStore(options({ capacityBytes: 16 }));
    await store.write(0, piece(0));
    await store.write(1, piece(1));
    store.setPlayhead(5);
    const reading = store.read(0);
    await store.write(6, piece(6));
    expect(await reading).toEqual(piece(0));
    expect(store.stored().sort()).toEqual([0, 6]);
  });

  it('serves overlapping reads of one piece and keeps it pinned until both finish', async () => {
    store = await openPieceStore(options({ capacityBytes: 16 }));
    await store.write(0, piece(0));
    await store.write(1, piece(1));
    store.setPlayhead(5);
    const first = store.read(0);
    const second = store.read(0, 4);
    await store.write(6, piece(6));
    expect(await first).toEqual(piece(0));
    expect(await second).toEqual(Buffer.alloc(4, 1));
    await store.write(7, piece(7));
    expect(store.stored().sort()).toEqual([6, 7]);
  });

  it('discards a piece found to be bad, freeing its slot', async () => {
    store = await openPieceStore(options());
    await store.write(2, piece(2));
    store.discard(2);
    store.discard(3);
    expect(store.has(2)).toBe(false);
    expect(store.stats().storedPieces).toBe(0);
  });

  it('shrinks to half when the disk is full and frees the disk', async () => {
    store = await openPieceStore(options({ capacityBytes: 64 })); // 8 slots
    const evicted: number[] = [];
    store.onEvict((i) => evicted.push(i));
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) await store.write(i, piece(i));
    store.setPlayhead(5);
    await store.shrink(2);
    expect(store.stats().capacityPieces).toBe(4);
    expect(store.stored().sort()).toEqual([0, 1, 2, 3]);
    expect((await fs.stat(path.join(options().dir, 'pieces.bin'))).size).toBe(32);
    await store.shrink(3); // never below the minimum given
    expect(store.stats().capacityPieces).toBe(3);
    expect(evicted.length).toBe(5);
    await store.shrink(1);
    await store.shrink(1);
    expect(store.stats().capacityPieces).toBe(1);
  });

  it('shrinking keeps every piece already in the slots it keeps', async () => {
    store = await openPieceStore(options({ capacityBytes: 32 })); // 4 slots
    for (const i of [0, 1]) await store.write(i, piece(i));
    await store.shrink(1);
    expect(store.stored().sort()).toEqual([0, 1]);
  });

  it('rejects reads of pieces it does not hold, and bad ranges', async () => {
    store = await openPieceStore(options());
    await expect(store.read(2)).rejects.toMatchObject({ code: 'ENOTCACHED' });
    await store.write(2, piece(2));
    await expect(store.read(2, 6, 4)).rejects.toThrow(RangeError);
    await expect(store.read(2, -1)).rejects.toThrow(RangeError);
  });

  it('rejects pieces of the wrong length or index', async () => {
    store = await openPieceStore(options());
    await expect(store.write(2, piece(2, 7))).rejects.toThrow('piece 2 must be 8 bytes, got 7');
    await expect(store.write(9, piece(9, 8))).rejects.toThrow('piece 9 must be 5 bytes, got 8');
    await expect(store.write(10, piece(1))).rejects.toThrow(RangeError);
    expect(() => store!.has(-1)).not.toThrow();
  });

  it('keeps its pieces across a restart once flushed', async () => {
    store = await openPieceStore(options());
    await store.write(4, piece(4));
    await store.flush();
    await store.close();
    store = await openPieceStore(options());
    expect(await store.read(4)).toEqual(piece(4));
  });

  it('drops pieces in slots beyond a smaller capacity on reopen, and frees the disk', async () => {
    store = await openPieceStore(options());
    for (const i of [0, 1, 2]) await store.write(i, piece(i));
    await store.close();
    store = await openPieceStore(options({ capacityBytes: 16 }));
    expect(store.stored().sort()).toEqual([0, 1]);
    expect(await store.read(1)).toEqual(piece(1));
    expect((await fs.stat(path.join(options().dir, 'pieces.bin'))).size).toBe(16);
  });

  it('starts empty when the saved index is unreadable or for another layout', async () => {
    store = await openPieceStore(options());
    await store.write(4, piece(4));
    await store.close();
    store = await openPieceStore(options({ pieceLength: 16, lastPieceLength: 5, pieceCount: 5 }));
    expect(store.stored()).toEqual([]);
    await store.close();
    await fs.writeFile(path.join(options().dir, 'index.json'), '{not json');
    store = await openPieceStore(options());
    expect(store.stored()).toEqual([]);
  });

  it('rejects use after close, and close is idempotent', async () => {
    store = await openPieceStore(options());
    await store.close();
    await store.close();
    await expect(store.write(0, piece(0))).rejects.toThrow('piece store closed');
    await expect(store.read(0)).rejects.toThrow('piece store closed');
    store = undefined;
  });

  it('destroy deletes everything it stored', async () => {
    store = await openPieceStore(options());
    await store.write(0, piece(0));
    await store.destroy();
    await expect(fs.stat(options().dir)).rejects.toMatchObject({ code: 'ENOENT' });
    store = undefined;
  });

  it('needs room for at least one piece', async () => {
    await expect(openPieceStore(options({ capacityBytes: 7 }))).rejects.toThrow('capacity is smaller than one piece');
  });
});
