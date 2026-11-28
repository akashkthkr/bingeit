import { describe, expect, it, vi } from 'vitest';
import type { Catalog, TitleCard } from '../../shared/catalog/catalog';
import { badgeLookup } from './badges';

describe('badgeLookup', () => {
  it('looks up a title\'s versions once, and readies its page\'s details as focus settles on it', async () => {
    const streams = vi.fn<Catalog['streams']>(() => Promise.resolve([{ height: 2160, hdr: true, audio: 'eac3' }] as never));
    const detail = vi.fn<Catalog['detail']>(() => Promise.reject(new Error('offline'))); // a failure is no matter here
    const lookup = badgeLookup({ streams, detail });
    const dune: TitleCard = { id: 'tt1', kind: 'movie', name: 'Dune' };
    expect(await lookup(dune)).toEqual(expect.arrayContaining(['4K']));
    await lookup(dune);
    expect([streams.mock.calls.length, detail.mock.calls.length]).toEqual([1, 1]);
    expect(detail).toHaveBeenCalledWith(dune);
    await badgeLookup({ streams })(dune); // a catalog without details: versions only
  });
});
