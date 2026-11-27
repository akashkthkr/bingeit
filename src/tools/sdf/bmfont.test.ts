import { describe, expect, it } from 'vitest';
import { bmfont } from './bmfont';

describe('bmfont', () => {
  it('describes the atlas as Lightning reads it: glyphs from the line top, kerning by code point', () => {
    const json = bmfont('manrope-700', 48, 51, 66, { w: 1024, h: 600 }, 8, [{ char: 'A', x: 1, y: 2, width: 30, height: 40, left: -6, top: -41, advance: 31.5 }], [{ first: 'A', second: 'V', amount: -1.25 }]);
    expect(json.chars).toEqual([{ id: 65, char: 'A', x: 1, y: 2, width: 30, height: 40, xoffset: -6, yoffset: 10, xadvance: 31.5, page: 0, chnl: 15 }]);
    expect(json.kernings).toEqual([{ first: 65, second: 86, amount: -1.25 }]);
    expect(json.common).toMatchObject({ lineHeight: 66, base: 51, scaleW: 1024, scaleH: 600 });
    expect(json.info).toMatchObject({ face: 'manrope-700', size: 48, charset: ['A'] });
    expect(json.distanceField).toEqual({ fieldType: 'sdf', distanceRange: 8 });
    expect(json.pages).toEqual(['manrope-700.png']);
  });
});
