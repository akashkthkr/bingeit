// The atlas description Lightning's SDF text engine reads (BMFont JSON, as msdf-bmfont-xml writes it).

export interface Glyph {
  char: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** From the pen to the cell's left edge, and from the baseline to its top (design units, y down). */
  left: number;
  top: number;
  advance: number;
}

export interface Kerning {
  first: string;
  second: string;
  amount: number;
}

export function bmfont(face: string, size: number, base: number, lineHeight: number, atlas: { w: number; h: number }, range: number, glyphs: Glyph[], kernings: Kerning[]) {
  const code = (c: string) => c.codePointAt(0) as number;
  return {
    pages: [`${face}.png`],
    chars: glyphs.map((g) => ({ id: code(g.char), char: g.char, x: g.x, y: g.y, width: g.width, height: g.height, xoffset: g.left, yoffset: base + g.top, xadvance: g.advance, page: 0, chnl: 15 })),
    info: { face, size, bold: 0, italic: 0, charset: glyphs.map((g) => g.char), unicode: 1, stretchH: 100, smooth: 1, aa: 1, padding: [0, 0, 0, 0], spacing: [0, 0] },
    common: { lineHeight, base, scaleW: atlas.w, scaleH: atlas.h, pages: 1, packed: 0, alphaChnl: 0, redChnl: 0, greenChnl: 0, blueChnl: 0 },
    distanceField: { fieldType: 'sdf', distanceRange: range },
    kernings: kernings.map((k) => ({ first: code(k.first), second: code(k.second), amount: k.amount })),
  };
}
