// Auto-clean for the cache folder: one sub-folder per title. Runs when the
// engine starts and before a new title begins, so the cache never grows past
// its budget and nothing lingers after it stops being watched.
import { promises as fs } from 'fs';
import path from 'path';
import { removeDir } from './piece-store';

export interface CacheEntry {
  id: string;
  bytes: number;
  lastUsed: number;
  /** Playing or downloading now: never deleted. */
  active: boolean;
}

export interface CleanupPolicy {
  budgetBytes: number;
  maxAgeMs: number;
  now: number;
}

/** Which titles to delete: those unwatched for too long, then the least recently watched until the rest fit. */
export function planCleanup(entries: readonly CacheEntry[], { budgetBytes, maxAgeMs, now }: CleanupPolicy): string[] {
  const doomed = new Set(entries.filter((e) => !e.active && now - e.lastUsed > maxAgeMs).map((e) => e.id));
  let total = entries.reduce((sum, e) => sum + (doomed.has(e.id) ? 0 : e.bytes), 0);
  const byAge = entries.filter((e) => !e.active && !doomed.has(e.id)).sort((a, b) => a.lastUsed - b.lastUsed);
  for (const e of byAge) {
    if (total <= budgetBytes) break;
    doomed.add(e.id);
    total -= e.bytes;
  }
  return entries.filter((e) => doomed.has(e.id)).sort((a, b) => a.lastUsed - b.lastUsed).map((e) => e.id);
}

const USED = 'used.json';

/** Records that a title was just watched. */
export async function touch(dir: string, when: number): Promise<void> {
  await fs.writeFile(path.join(dir, USED), JSON.stringify({ lastUsed: when }));
}

async function measure(dir: string): Promise<{ bytes: number; lastUsed: number }> {
  let bytes = 0;
  let changed = 0;
  for (const name of await fs.readdir(dir)) {
    const file = path.join(dir, name);
    if (name.endsWith('.tmp')) {
      await fs.unlink(file); // a save cut short by a kill
      continue;
    }
    const stat = await fs.stat(file);
    bytes += stat.size;
    changed = Math.max(changed, stat.mtimeMs);
  }
  try {
    return { bytes, lastUsed: (JSON.parse(await fs.readFile(path.join(dir, USED), 'utf8')) as { lastUsed: number }).lastUsed };
  } catch {
    return { bytes, lastUsed: changed };
  }
}

export interface CleanupResult {
  deleted: string[];
  freedBytes: number;
  keptBytes: number;
}

export async function cleanCache(root: string, options: CleanupPolicy & { active: ReadonlySet<string> }): Promise<CleanupResult> {
  await fs.mkdir(root, { recursive: true });
  const entries: CacheEntry[] = [];
  for (const item of await fs.readdir(root, { withFileTypes: true })) {
    const full = path.join(root, item.name);
    if (!item.isDirectory()) {
      await fs.unlink(full);
      continue;
    }
    entries.push({ id: item.name, active: options.active.has(item.name), ...(await measure(full)) });
  }
  const deleted = planCleanup(entries, options);
  let freedBytes = 0;
  let keptBytes = 0;
  for (const e of entries) {
    if (deleted.includes(e.id)) {
      await removeDir(path.join(root, e.id));
      freedBytes += e.bytes;
    } else {
      keptBytes += e.bytes;
    }
  }
  return { deleted, freedBytes, keptBytes };
}

/** The disk is full: deletes every title but `keep`, whatever the budget. Never throws. */
export async function freeAllBut(root: string, keep: string, policy: Omit<CleanupPolicy, 'budgetBytes'>): Promise<CleanupResult | undefined> {
  try {
    return await cleanCache(root, { ...policy, budgetBytes: 0, active: new Set([keep]) });
  } catch {
    return undefined; // nothing more can be freed here
  }
}
