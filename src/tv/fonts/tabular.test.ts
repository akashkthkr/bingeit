import { describe, expect, it, vi } from 'vitest';
import { tabularAtlas, tabularAtlasUrl } from './tabular';

const atlas = {
  info: { size: 48 },
  chars: [
    { id: 48, xoffset: -3, xadvance: 29.28, char: '0' },
    { id: 49, xoffset: -4, xadvance: 18.72, char: '1' },
    { id: 65, xoffset: 1, xadvance: 33, char: 'A' },
  ],
  kernings: [
    { first: 65, second: 86, amount: -2 },
    { first: 49, second: 55, amount: -1 },
    { first: 65, second: 49, amount: -1 },
  ],
};

describe('a face\'s tabular twin', () => {
  it('gives every digit one advance, centred in it, and no kerning beside a digit; the rest as it was', () => {
    const twin = tabularAtlas(atlas, 0.62);
    expect(twin.chars.map((c) => Math.round(c.xadvance * 100) / 100)).toEqual([29.76, 29.76, 33]);
    expect(twin.chars[0]?.xoffset).toBeCloseTo(-3 + (29.76 - 29.28) / 2);
    expect(twin.chars[1]?.xoffset).toBeCloseTo(-4 + (29.76 - 18.72) / 2);
    expect(twin.chars[2]).toBe(atlas.chars[2]);
    expect(twin.kernings).toEqual([{ first: 65, second: 86, amount: -2 }]);
    expect(twin.info).toBe(atlas.info);
  });

  it('is offered as a URL to its data, or the face\'s own data should it not be readable', async () => {
    const made: Blob[] = [];
    const makeUrl = (blob: Blob) => (made.push(blob), 'blob:twin');
    const good = vi.fn(() => Promise.resolve({ json: () => Promise.resolve(atlas) }));
    expect(await tabularAtlasUrl('a.json', 0.62, good, makeUrl)).toBe('blob:twin');
    expect(made[0]?.type).toBe('application/json');
    expect(made[0]?.size).toBeGreaterThan(100);
    expect(await tabularAtlasUrl('a.json', 0.62, () => Promise.reject(new Error('offline')), makeUrl)).toBe('a.json');
  });
});
