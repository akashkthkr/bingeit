// The page's localStorage, as the worker sees it: a copy taken at start, kept in step by the worker's own
// writes, which go back to the page to be saved (a worker has no localStorage).
import type { StorageMessage } from '../shared/host-protocol';

export function workerStorage(initial: Record<string, string>, send: (message: StorageMessage) => void): Storage {
  const items = new Map(Object.entries(initial));
  return {
    get length() {
      return items.size;
    },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem(key, value) {
      items.set(key, String(value));
      send({ type: 'storage', key, value: String(value) });
    },
    removeItem(key) {
      items.delete(key);
      send({ type: 'storage', key, value: null });
    },
    clear() {
      for (const key of [...items.keys()]) this.removeItem(key);
    },
  };
}
