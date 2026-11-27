// Text styles for the WebGL screens, from the type tokens.
// - Text is drawn from the atlases (scripts/sdf) when they hold every character: one face per family,
//   weight and optical size. Anything else goes to the canvas text engine, with the variable font.
// - Lightning's canvas text has no weight property; it writes `${fontStyle} ${fontSize}px ${fontFamily}`
//   as the CSS font, so the weight rides in the style ("normal 800"), a valid font shorthand.
// - Line heights are given in pixels: Lightning reads a number up to 3 as a multiple of the font's own
//   line height, not of its size, and without one uses 1.2 of it; CSS's "normal" is 1 of it.
import { inAtlas } from '../tools/sdf/charset';
import { sdfFace } from '../ui/design/tokens';

export interface TypeToken {
  family: string;
  size: number;
  weight: number;
  spacing: number;
  /** A multiple of the size, as in CSS. */
  lineHeight?: number;
}

export interface TextStyle {
  fontFamily: string;
  fontSize: number;
  fontStyle: 'normal';
  letterSpacing: number;
  lineHeight: number;
  textRendererOverride?: 'canvas';
}

/** The font's own line height (ascent, descent and gap): CSS's `line-height: normal`. */
export const NORMAL_LINE_HEIGHT = 1;

/** The style for `text` (by default, text the atlases hold: the app's own words). */
export function textStyle(type: TypeToken, text = ''): TextStyle {
  const lineHeight = type.lineHeight === undefined ? NORMAL_LINE_HEIGHT : type.size * type.lineHeight;
  const common = { fontSize: type.size, letterSpacing: type.spacing, lineHeight };
  if (inAtlas(text)) return { fontFamily: sdfFace(type).name, fontStyle: 'normal', ...common };
  return { fontFamily: type.family, fontStyle: `normal ${type.weight}` as 'normal', ...common, textRendererOverride: 'canvas' };
}
