import { describe, expect, it } from 'vitest';
import { packFiles, unpack } from './atlas-pack';

describe('the atlas pack', () => {
  it('holds each file whole, from an 8-byte boundary, and gives each back as a view of itself', () => {
    const glyphs = Uint8Array.from([1, 2, 3]);
    const pixels = Uint8Array.from([9, 8, 7, 6, 5, 4, 3, 2, 1]);
    const pack = packFiles([['manrope-400.glyphs', glyphs], ['manrope-400.l8', pixels], ['empty', new Uint8Array(0)]]);
    const files = unpack(pack.buffer);
    expect(Object.keys(files)).toEqual(['manrope-400.glyphs', 'manrope-400.l8', 'empty']);
    expect([...(files['manrope-400.glyphs'] as Uint8Array)]).toEqual([1, 2, 3]);
    expect([...(files['manrope-400.l8'] as Uint8Array)]).toEqual([9, 8, 7, 6, 5, 4, 3, 2, 1]);
    expect(files.empty?.length).toBe(0);
    expect(Object.values(files).every((view) => view.buffer === pack.buffer && view.byteOffset % 8 === 0)).toBe(true);
  });
});
