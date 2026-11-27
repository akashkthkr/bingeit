import { describe, expect, it, vi } from 'vitest';
import type { Catalog } from '../shared/catalog/catalog';
import { reportingCatalog, sourceErrorLogger } from './reporting';

describe('reportingCatalog', () => {
  it('logs what each call returned, and failures, passing results and errors through', async () => {
    const log = vi.fn();
    const inner: Catalog = {
      search: vi.fn(() => Promise.resolve([])),
      list: vi.fn(() => Promise.resolve([])),
      person: vi.fn(() => Promise.resolve([])),
      detail: vi.fn(() => Promise.resolve({ id: 'a', kind: 'movie' as const, name: 'A', genres: [], cast: [], episodes: [] })),
      streams: vi.fn(() => Promise.reject(new Error('offline'))),
      subtitles: vi.fn(() => Promise.resolve([])),
      free: vi.fn(() => Promise.resolve([])),
    };
    const c = reportingCatalog(inner, log);
    await c.search('x');
    await c.list('movie', 'top');
    await c.person('Zendaya');
    await c.detail({ id: 'a', kind: 'movie', name: 'A' });
    await expect(c.streams({ kind: 'movie', id: 'a' })).rejects.toThrow('offline');
    await c.subtitles({ kind: 'movie', id: 'a' });
    await c.free({ id: 'a', kind: 'movie', name: 'A' });
    expect(inner.search).toHaveBeenCalledWith('x');
    expect(log.mock.calls.map((c) => c[0])).toEqual([
      'catalog search: 0',
      'catalog list: 0',
      'catalog person: 0',
      'catalog detail: A, 0 episodes',
      'catalog streams failed: offline',
      'catalog subtitles: 0',
      'catalog free: 0',
    ]);
  });
});

describe('sourceErrorLogger', () => {
  it('logs which search source failed and why', () => {
    const log = vi.fn();
    sourceErrorLogger(log)('films', new Error('Failed to fetch'));
    expect(log).toHaveBeenCalledWith('catalog films failed: Failed to fetch');
  });
});
