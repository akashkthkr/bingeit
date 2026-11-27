// The rolling piece cache for one torrent: a fixed number of piece-sized
// slots in one file in the app's flash folder, so playback needs only
// `capacityBytes` however large the film is. When full, already-watched
// pieces make room first (see eviction.ts).
//
// The slot map is saved by flush() and close(), not on every write: flash is
// slow (~9-25 MiB/s on the TV). After a crash the saved map can name a piece
// whose slot was reused since, so callers must re-verify pieces on open.
import { promises as fs } from 'fs';
import path from 'path';
import { pickVictim } from './eviction';

export interface PieceStoreOptions {
  dir: string;
  pieceLength: number;
  pieceCount: number;
  lastPieceLength: number;
  capacityBytes: number;
  /** Pieces from the playhead on that are never evicted. */
  readAhead: number;
}

export interface PieceStoreStats {
  capacityPieces: number;
  storedPieces: number;
  evicted: number;
}

export interface PieceStore {
  has(piece: number): boolean;
  stored(): number[];
  write(piece: number, data: Uint8Array): Promise<void>;
  read(piece: number, offset?: number, length?: number): Promise<Buffer>;
  setPlayhead(piece: number): void;
  /** Forgets a piece, e.g. one that failed re-verification after a restart. */
  discard(piece: number): void;
  /**
   * The disk is full: halves the capacity (never below `minPieces`), drops
   * the pieces held in the slots given up and frees their space. The caller
   * re-fetches whatever playback still needs.
   */
  shrink(minPieces: number): Promise<void>;
  onEvict(listener: (piece: number) => void): void;
  stats(): PieceStoreStats;
  flush(): Promise<void>;
  close(): Promise<void>;
  /** Closes and deletes the cache folder. */
  destroy(): Promise<void>;
}

interface SavedIndex {
  pieceLength: number;
  pieceCount: number;
  lastPieceLength: number;
  slots: Array<[number, number]>;
}

function coded(message: string, code: string): Error {
  return Object.assign(new Error(message), { code });
}

/** Deletes a folder of plain files; works on Node 12 (no fs.rm) and newer. */
export async function removeDir(dir: string): Promise<void> {
  for (const name of await fs.readdir(dir)) await fs.unlink(path.join(dir, name));
  await fs.rmdir(dir);
}

async function loadIndex(file: string, options: PieceStoreOptions, capacity: number): Promise<Map<number, number>> {
  const slots = new Map<number, number>();
  try {
    const saved = JSON.parse(await fs.readFile(file, 'utf8')) as SavedIndex;
    const sameLayout =
      saved.pieceLength === options.pieceLength &&
      saved.pieceCount === options.pieceCount &&
      saved.lastPieceLength === options.lastPieceLength;
    if (sameLayout) for (const [piece, slot] of saved.slots) if (slot < capacity) slots.set(piece, slot);
  } catch {
    // no index yet, or unreadable: start empty
  }
  return slots;
}

export async function openPieceStore(options: PieceStoreOptions): Promise<PieceStore> {
  const { dir, pieceLength, pieceCount, lastPieceLength, readAhead } = options;
  let capacity = Math.floor(options.capacityBytes / pieceLength);
  if (capacity < 1) throw new RangeError('capacity is smaller than one piece');

  await fs.mkdir(dir, { recursive: true });
  const indexFile = path.join(dir, 'index.json');
  const dataFile = path.join(dir, 'pieces.bin');
  const slots = await loadIndex(indexFile, options, capacity);
  // A layout change makes old slot contents meaningless, so a fresh file is fine either way.
  const file = await fs.open(dataFile, slots.size > 0 ? 'r+' : 'w+');
  // A smaller capacity than last time must also free the disk, not just forget the slots.
  if ((await file.stat()).size > capacity * pieceLength) await file.truncate(capacity * pieceLength);

  const reading = new Map<number, number>(); // piece -> reads in progress
  const writing = new Map<number, number>(); // piece -> slot its bytes are going to
  const listeners: Array<(piece: number) => void> = [];
  let playhead = 0;
  let evicted = 0;
  let closed = false;

  const sizeOf = (piece: number) => (piece === pieceCount - 1 ? lastPieceLength : pieceLength);
  const free = () => {
    const used = new Set([...slots.values(), ...writing.values()]);
    for (let slot = 0; slot < capacity; slot++) if (!used.has(slot)) return slot;
    return undefined;
  };
  const ensureOpen = () => {
    if (closed) throw new Error('piece store closed');
  };

  function slotFor(piece: number): number {
    const existing = slots.get(piece);
    if (existing !== undefined) return existing;
    const empty = free();
    if (empty !== undefined) return empty;
    const victim = pickVictim(slots.keys(), { playhead, readAhead, pinned: (p) => reading.has(p) });
    if (victim === undefined) throw coded('piece cache is full of pieces playback still needs', 'ECACHEFULL');
    const slot = slots.get(victim) as number;
    slots.delete(victim);
    evicted++;
    for (const listener of listeners) listener(victim);
    return slot;
  }

  async function save(): Promise<void> {
    const saved: SavedIndex = { pieceLength, pieceCount, lastPieceLength, slots: [...slots] };
    const temp = `${indexFile}.tmp`;
    await fs.writeFile(temp, JSON.stringify(saved));
    await fs.rename(temp, indexFile);
  }

  async function close(): Promise<void> {
    if (closed) return;
    closed = true;
    await save();
    await file.close();
  }

  return {
    has: (piece) => slots.has(piece),
    stored: () => [...slots.keys()],
    async write(piece, data) {
      ensureOpen();
      if (!Number.isInteger(piece) || piece < 0 || piece >= pieceCount) throw new RangeError(`no piece ${piece}`);
      if (data.length !== sizeOf(piece)) throw new RangeError(`piece ${piece} must be ${sizeOf(piece)} bytes, got ${data.length}`);
      const slot = slotFor(piece);
      // Reserved until written, so a write running alongside cannot take the same slot;
      // and not readable while its bytes change.
      slots.delete(piece);
      writing.set(piece, slot);
      try {
        await file.write(data, 0, data.length, slot * pieceLength);
      } finally {
        writing.delete(piece);
      }
      slots.set(piece, slot);
    },
    async read(piece, offset = 0, length = sizeOf(piece) - offset) {
      ensureOpen();
      const slot = slots.get(piece);
      if (slot === undefined) throw coded(`piece ${piece} is not cached`, 'ENOTCACHED');
      if (offset < 0 || length < 0 || offset + length > sizeOf(piece)) throw new RangeError(`bad range in piece ${piece}`);
      reading.set(piece, (reading.get(piece) ?? 0) + 1);
      try {
        const out = Buffer.alloc(length);
        await file.read(out, 0, length, slot * pieceLength + offset);
        return out;
      } finally {
        const left = (reading.get(piece) as number) - 1;
        if (left === 0) reading.delete(piece);
        else reading.set(piece, left);
      }
    },
    setPlayhead(piece) {
      playhead = piece;
    },
    discard(piece) {
      slots.delete(piece);
    },
    async shrink(minPieces) {
      ensureOpen();
      const target = Math.max(1, minPieces, Math.floor(capacity / 2));
      for (const [piece, slot] of [...slots]) {
        if (slot < target) continue;
        slots.delete(piece);
        evicted++;
        for (const listener of listeners) listener(piece);
      }
      capacity = target;
      await file.truncate(capacity * pieceLength);
      await save();
    },
    onEvict(listener) {
      listeners.push(listener);
    },
    stats: () => ({ capacityPieces: capacity, storedPieces: slots.size, evicted }),
    async flush() {
      ensureOpen();
      await save();
    },
    close,
    async destroy() {
      await close();
      await removeDir(dir);
    },
  };
}
