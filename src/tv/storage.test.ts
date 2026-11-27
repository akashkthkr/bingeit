import { describe, expect, it } from 'vitest';
import type { StorageMessage } from '../shared/host-protocol';
import { workerStorage } from './storage';

describe('workerStorage', () => {
  it('reads the page\'s copy and sends every write back to it', () => {
    const sent: StorageMessage[] = [];
    const storage = workerStorage({ a: '1', b: '2' }, (m) => sent.push(m));
    expect(storage.getItem('a')).toBe('1');
    expect(storage.getItem('none')).toBeNull();
    expect(storage.length).toBe(2);
    expect(storage.key(1)).toBe('b');
    expect(storage.key(5)).toBeNull();
    storage.setItem('c', 3 as unknown as string);
    expect(storage.getItem('c')).toBe('3');
    storage.removeItem('a');
    expect(storage.getItem('a')).toBeNull();
    storage.clear();
    expect(storage.length).toBe(0);
    expect(sent).toEqual([
      { type: 'storage', key: 'c', value: '3' },
      { type: 'storage', key: 'a', value: null },
      { type: 'storage', key: 'b', value: null },
      { type: 'storage', key: 'c', value: null },
    ]);
  });
});
