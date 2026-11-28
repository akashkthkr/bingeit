import { describe, expect, it } from 'vitest';
import { ascii, leanAtlas, usual, type FullAtlas } from './lean';

const glyph = (id: number) => ({ id, char: String.fromCharCode(id), x: 1, y: 2, width: 3, height: 4, xoffset: 0.123456, yoffset: 5, xadvance: 10.338251287286932, page: 0, chnl: 15 });

describe('leanAtlas', () => {
  it('keeps what the renderer reads, and the kerning between the characters asked for', () => {
    const atlas = { pages: ['a.png'], chars: [glyph(65), glyph(0x141)], kernings: [{ first: 65, second: 86, amount: -1.5 }, { first: 0x141, second: 65, amount: -2 }], info: { face: 'x', size: 48, charset: ['A'] }, common: { base: 40 }, distanceField: { distanceRange: 8 } } as unknown as FullAtlas;
    const lean = leanAtlas(atlas, usual);
    expect(lean).toEqual({
      chars: [{ id: 65, x: 1, y: 2, width: 3, height: 4, xoffset: 0.123456, yoffset: 5, xadvance: 10.338251287286932 }, { id: 0x141, x: 1, y: 2, width: 3, height: 4, xoffset: 0.123456, yoffset: 5, xadvance: 10.338251287286932 }],
      kernings: [{ first: 65, second: 86, amount: -1.5 }], // Ł's is gone: not a usual character
      info: { size: 48 },
      common: { base: 40 },
      distanceField: { distanceRange: 8 },
    });
    expect(leanAtlas({ ...atlas, lightningMetrics: { ascender: 1 } }, ascii).lightningMetrics).toEqual({ ascender: 1 });
  });

  it('knows the usual characters, and those of a twin', () => {
    expect(['A', 'é', '’', '—', '…', '★', '€'].every((c) => usual(c.charCodeAt(0)))).toBe(true);
    expect(['Ł', 'ş', '⌫', '♥', '\n'].some((c) => usual(c.charCodeAt(0)))).toBe(false);
    expect([ascii(0x31), ascii(0xe9)]).toEqual([true, false]);
  });
});
