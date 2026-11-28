import { describe, expect, it } from 'vitest';
import { decodeAtlas, encodeAtlas } from './atlas-binary';
import { packFiles, unpack } from './atlas-pack';
import type { FullAtlas } from './lean';

const glyph = (id: number, xadvance: number) => ({ id, x: 10, y: 20, width: 30, height: 40, xoffset: -1.2345678901234, yoffset: 5.5, xadvance });

const atlas: FullAtlas = {
  chars: [glyph(65, 33.338251287286932), glyph(86, 31.25), glyph(0x2019, 9.5)],
  kernings: [
    { first: 86, second: 65, amount: -2.0833333333333335 },
    { first: 65, second: 86, amount: -1.5 },
    { first: 0x2019, second: 65, amount: -0.75 },
  ],
  info: { size: 48 },
  common: { base: 40, scaleW: 1024, scaleH: 640 },
  distanceField: { fieldType: 'sdf', distanceRange: 8 },
  lightningMetrics: { ascender: 1000 },
};

describe('an atlas as bytes', () => {
  it('gives back every glyph and kerning pair exactly, kerning by second character then first', () => {
    const data = decodeAtlas(encodeAtlas(atlas));
    expect(data.chars).toEqual(atlas.chars);
    expect(data.kernings).toEqual([]);
    expect([data.info, data.common, data.distanceField, data.lightningMetrics]).toEqual([atlas.info, atlas.common, atlas.distanceField, atlas.lightningMetrics]);
    const table = data.kerningTable;
    expect(Object.keys(table).sort()).toEqual(['65', '86']);
    expect(table[65]).toEqual({ 86: -2.0833333333333335, 0x2019: -0.75 });
    expect(table[65]).toBe(table[65]); // made once, then kept
    expect(table[86]).toEqual({ 65: -1.5 });
    expect(table[66]).toBeUndefined();
  });

  it('reads in place from a pack, and copies one that is not on an 8-byte boundary', () => {
    const bytes = encodeAtlas({ ...atlas, lightningMetrics: undefined });
    const files = unpack(packFiles([['a.glyphs', bytes]]).buffer);
    const data = decodeAtlas(files['a.glyphs'] as Uint8Array);
    expect(data.chars).toEqual(atlas.chars);
    expect('lightningMetrics' in data).toBe(false);
    const off = new Uint8Array(bytes.length + 1);
    off.set(bytes, 1);
    expect(decodeAtlas(off.subarray(1)).chars).toEqual(atlas.chars);
  });
});
