// Text styles for the WebGL screens, from the type tokens.
// - Text is drawn from the atlases (scripts/sdf) when they hold every character: one face per family,
//   weight and optical size. Anything else goes to the canvas text engine, with the variable font.
// - Lightning's canvas text has no weight property; it writes `${fontStyle} ${fontSize}px ${fontFamily}`
//   as the CSS font, so the weight rides in the style ("normal 800"), a valid font shorthand.
// - Line heights are given in pixels, and text is placed in its line as CSS places it (the renderer's
//   'linebox' baseline). CSS's `line-height: normal` is the font's ascent plus its descent, each rounded
//   to a whole unit, as Chromium lays text out: so a line here is as tall as the page's, to the unit.
// - Where figures line up (`tabular`), digits come from the face's tabular twin (fonts/tabular.ts).
import { inAtlas } from '../tools/sdf/charset';
import { FONT_METRICS, sdfFace } from '../ui/design/tokens';

export interface TypeToken {
  family: string;
  size: number;
  weight: number;
  spacing: number;
  /** A multiple of the size, as in CSS. */
  lineHeight?: number;
  /** Digits all one width (CSS's tabular-nums). */
  tabular?: boolean;
}

export interface TextStyle {
  fontFamily: string;
  fontSize: number;
  fontStyle: 'normal';
  letterSpacing: number;
  lineHeight: number;
  textRendererOverride?: 'canvas';
}

/** What a face's tabular twin is called. */
export const TABULAR = ' tnum';

/** How far a line's baseline lies below its top at `line-height: normal`: the ascent, to a whole unit. */
export function ascent(type: Pick<TypeToken, 'family' | 'size'>): number {
  const font = FONT_METRICS[type.family] as { ascender: number; unitsPerEm: number };
  return Math.round((font.ascender / font.unitsPerEm) * type.size);
}

/** The height of a line at CSS's `line-height: normal`. */
export function normalLineHeight(type: Pick<TypeToken, 'family' | 'size'>): number {
  const font = FONT_METRICS[type.family] as { descender: number; unitsPerEm: number };
  return ascent(type) + Math.round((-font.descender / font.unitsPerEm) * type.size);
}

/**
 * Two lines of text at a fractional line height (the description: 1.45 of its size), placed as Chromium
 * draws them: it puts each line's baseline on a whole pixel row (the row it has reached, rounding down).
 * The renderer spaces lines evenly and draws between rows, so the two baselines are given as a whole line
 * height and a nudge to the text's top (`dy`). Exact for a text starting on a whole unit, up to two lines.
 */
export function twoLines(type: TypeToken & { lineHeight: number }): { lineHeight: number; dy: number } {
  const font = FONT_METRICS[type.family] as { ascender: number; descender: number; unitsPerEm: number };
  const line = type.size * type.lineHeight;
  const first = (line - normalLineHeight(type)) / 2 + ascent(type);
  const rows = [Math.floor(first), Math.floor(line + first)] as const;
  const lineHeight = rows[1] - rows[0];
  // Where the renderer would put the first baseline at that line height: half the leading, then the ascent.
  const bare = ((font.ascender - font.descender) / font.unitsPerEm) * type.size;
  const own = (lineHeight - bare) / 2 + (font.ascender / font.unitsPerEm) * type.size;
  return { lineHeight, dy: rows[0] - own };
}

/** The style for `text` (by default, text the atlases hold: the app's own words). */
export function textStyle(type: TypeToken, text = ''): TextStyle {
  const lineHeight = type.lineHeight === undefined ? normalLineHeight(type) : type.size * type.lineHeight;
  const common = { fontSize: type.size, letterSpacing: type.spacing, lineHeight };
  if (inAtlas(text)) return { fontFamily: sdfFace(type).name + (type.tabular ? TABULAR : ''), fontStyle: 'normal', ...common };
  return { fontFamily: type.family, fontStyle: `normal ${type.weight}` as 'normal', ...common, textRendererOverride: 'canvas' };
}
