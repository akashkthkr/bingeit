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

/**
 * A z-index for a rectangle that must cover text drawn before it (a scrim, a sheet, a message's box). The
 * renderer draws all of a frame's text last, in one run, whatever lies over it in the tree; a rectangle with
 * a z-index draws the text met so far first. Siblings are also ordered by it.
 */
export const OVER = 1;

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

/** Chromium keeps lengths in 64ths of a pixel, cut off: a line of 37.7 is 37.6875 to it. */
export const layoutUnit = (px: number): number => Math.floor(px * 64) / 64;

/** A run of text is as wide as its letters, taken up to the next 64th: so the page's layout has it. */
export const runWidth = (px: number): number => Math.ceil(px * 64) / 64;

/** The height of the lines `textStyle` gives a type: its own multiple of the size, or the font's normal. */
export const drawnLineHeight = (type: TypeToken): number => (type.lineHeight === undefined ? normalLineHeight(type) : type.size * type.lineHeight);

/**
 * The pixel row Chromium draws a line's baseline on, for a CSS line box starting at `top` (which may lie
 * between rows: a block after lines of 37.7) and `css` tall: the top, the whole units of half the leading
 * (it drops the fraction), the ascent; then the nearest row. Read off the page, line by line.
 */
export function baselineRow(type: TypeToken, top: number, css: number = drawnLineHeight(type)): number {
  return Math.round(top + Math.floor((layoutUnit(css) - normalLineHeight(type)) / 2) + ascent(type));
}

/** How far under a text's own top the renderer draws its first baseline, at a line height: half the leading, then the ascent. */
function drawnBaseline(type: TypeToken, lineHeight: number): number {
  const font = FONT_METRICS[type.family] as { ascender: number; descender: number; unitsPerEm: number };
  const bare = ((font.ascender - font.descender) / font.unitsPerEm) * type.size;
  return (lineHeight - bare) / 2 + (font.ascender / font.unitsPerEm) * type.size;
}

/** Where to put a text so its first line's baseline falls on the row the page draws it on. `drawn` is the
 * line height the renderer is given, when not the type's own. */
export function lineY(type: TypeToken, top: number, css: number = drawnLineHeight(type), drawn: number = drawnLineHeight(type)): number {
  return baselineRow(type, top, css) - drawnBaseline(type, drawn);
}

/**
 * Two lines of text at a fractional line height (the description: 1.45 of its size), on the rows the page
 * draws them on. The renderer spaces lines evenly, so the two baselines are given as a whole line height
 * and a nudge to the text's top (`dy`, from `top`). `top` is where the first line box starts, when not on
 * a whole unit (under a block that ends between rows): the second line may then fall a row nearer.
 */
export function twoLines(type: TypeToken & { lineHeight: number }, top = 0): { lineHeight: number; dy: number } {
  const line = layoutUnit(type.size * type.lineHeight);
  const rows = [baselineRow(type, top, line), baselineRow(type, top + line, line)] as const;
  const lineHeight = rows[1] - rows[0];
  return { lineHeight, dy: rows[0] - drawnBaseline(type, lineHeight) - top };
}

/**
 * More lines than two at a fractional line height: the page's baselines are then not evenly spaced (at
 * 37.7: 38, 37, 38 apart), and the renderer's are. The text is drawn once per run of lines that share a
 * nudge, each copy shown only over its own lines (`from` to `to`), at a whole line height.
 */
export function lineRuns(type: TypeToken & { lineHeight: number }, top: number, lines: number): { lineHeight: number; runs: Array<{ y: number; from: number; to: number }> } {
  const line = layoutUnit(type.size * type.lineHeight);
  const lineHeight = Math.round(line);
  const rows = Array.from({ length: Math.max(1, lines) }, (_, k) => baselineRow(type, top + k * line, line));
  const first = rows[0] as number;
  /** Between two lines: midway from the upper one's descent to the lower one's ascent. */
  const between = (k: number) => ((rows[k] as number) + (normalLineHeight(type) - ascent(type)) + (rows[k + 1] as number) - ascent(type)) / 2;
  const runs: Array<{ y: number; from: number; to: number; nudge: number }> = [];
  rows.forEach((row, k) => {
    const nudge = row - (first + k * lineHeight);
    const last = runs[runs.length - 1];
    const to = k === rows.length - 1 ? row + lineHeight : between(k);
    if (last && last.nudge === nudge) last.to = to;
    else runs.push({ y: first + nudge - drawnBaseline(type, lineHeight), from: k === 0 ? first - lineHeight : between(k - 1), to, nudge });
  });
  return { lineHeight, runs: runs.map(({ y, from, to }) => ({ y, from, to })) };
}

/** How many lines a text was drawn on, from its height once laid out. */
export const linesOf = (height: number, line: number): number => Math.max(1, Math.round(height / line));

/** The style for `text` (by default, text the atlases hold: the app's own words). */
export function textStyle(type: TypeToken, text = ''): TextStyle {
  const lineHeight = type.lineHeight === undefined ? normalLineHeight(type) : type.size * type.lineHeight;
  const common = { fontSize: type.size, letterSpacing: type.spacing, lineHeight };
  if (inAtlas(text)) return { fontFamily: sdfFace(type).name + (type.tabular ? TABULAR : ''), fontStyle: 'normal', ...common };
  return { fontFamily: type.family, fontStyle: `normal ${type.weight}` as 'normal', ...common, textRendererOverride: 'canvas' };
}
