import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanCache, freeAllBut, planCleanup, touch, type CacheEntry } from './cleanup';

const DAY = 86_400_000;
const NOW = 100 * DAY;
const entry = (id: string, bytes: number, ageDays: number, active = false): CacheEntry => ({ id, bytes, lastUsed: NOW - ageDays * DAY, active });

describe('planCleanup', () => {
  it('deletes titles not watched within the age limit', () => {
    const plan = planCleanup([entry('old', 10, 8), entry('new', 10, 1)], { budgetBytes: 1000, maxAgeMs: 7 * DAY, now: NOW });
    expect(plan).toEqual(['old']);
  });

  it('then deletes the least recently watched until the total fits the budget', () => {
    const entries = [entry('a', 400, 3), entry('b', 400, 1), entry('c', 400, 2)];
    expect(planCleanup(entries, { budgetBytes: 800, maxAgeMs: 7 * DAY, now: NOW })).toEqual(['a']);
    expect(planCleanup(entries, { budgetBytes: 300, maxAgeMs: 7 * DAY, now: NOW })).toEqual(['a', 'c', 'b']);
  });

  it('never deletes what is playing, even if it is old or over budget', () => {
    const plan = planCleanup([entry('playing', 900, 30, true), entry('b', 400, 1)], { budgetBytes: 500, maxAgeMs: 7 * DAY, now: NOW });
    expect(plan).toEqual(['b']);
  });
});

describe('cleanCache', () => {
  let root: string;
  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'bingeit-cache-'));
  });
  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true });
  });

  async function title(id: string, bytes: number, lastUsed?: number) {
    const dir = path.join(root, id);
    await fs.mkdir(dir);
    await fs.writeFile(path.join(dir, 'pieces.bin'), Buffer.alloc(bytes));
    if (lastUsed !== undefined) await touch(dir, lastUsed);
  }

  it('measures each title folder, applies the plan, and reports what it freed', async () => {
    await title('old', 100, NOW - 9 * DAY);
    await title('kept', 100, NOW - DAY);
    await title('playing', 300, NOW - 20 * DAY);
    const result = await cleanCache(root, { budgetBytes: 1000, maxAgeMs: 7 * DAY, now: NOW, active: new Set(['playing']) });
    // Sizes include each folder's small used.json.
    expect(result.deleted).toEqual(['old']);
    expect(result.freedBytes).toBeGreaterThan(100);
    expect(result.freedBytes).toBeLessThan(150);
    expect(result.keptBytes).toBeGreaterThan(400);
    expect(result.keptBytes).toBeLessThan(500);
    expect((await fs.readdir(root)).sort()).toEqual(['kept', 'playing']);
  });

  it('treats a title with no usage record as last used when its files last changed', async () => {
    await title('unmarked', 50);
    const result = await cleanCache(root, { budgetBytes: 1000, maxAgeMs: 7 * DAY, now: Date.now() + 8 * DAY, active: new Set() });
    expect(result.deleted).toEqual(['unmarked']);
  });

  it('removes half-written leftovers and stray files at the top level', async () => {
    await title('t', 10, NOW);
    await fs.writeFile(path.join(root, 't', 'index.json.tmp'), 'x');
    await fs.writeFile(path.join(root, 'stray.bin'), 'x');
    await cleanCache(root, { budgetBytes: 1000, maxAgeMs: 7 * DAY, now: NOW, active: new Set() });
    expect(await fs.readdir(root)).toEqual(['t']);
    expect((await fs.readdir(path.join(root, 't'))).sort()).toEqual(['pieces.bin', 'used.json']);
  });

  it('creates the cache folder if it does not exist yet', async () => {
    const missing = path.join(root, 'cache');
    expect(await cleanCache(missing, { budgetBytes: 1, maxAgeMs: DAY, now: NOW, active: new Set() })).toEqual({ deleted: [], freedBytes: 0, keptBytes: 0 });
    expect((await fs.stat(missing)).isDirectory()).toBe(true);
  });

  it('frees everything but the title playing when the disk is full, and never throws', async () => {
    await title('playing', 100, NOW);
    await title('other', 100, NOW);
    expect((await freeAllBut(root, 'playing', { maxAgeMs: DAY, now: NOW }))?.deleted).toEqual(['other']);
    const notAFolder = path.join(root, 'playing', 'pieces.bin');
    expect(await freeAllBut(notAFolder, 'x', { maxAgeMs: DAY, now: NOW })).toBeUndefined();
  });

  it('touch records when a title was last watched', async () => {
    await title('t', 10);
    await touch(path.join(root, 't'), 1234);
    expect(JSON.parse(await fs.readFile(path.join(root, 't', 'used.json'), 'utf8'))).toEqual({ lastUsed: 1234 });
  });
});
