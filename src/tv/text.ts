// Text styles for the WebGL screens, from the type tokens. Lightning's text has no weight property; its
// canvas text engine writes `${fontStyle} ${fontSize}px ${fontFamily}` as the CSS font, so the weight
// rides in the style ("normal 800"), which is a valid font shorthand. Line heights are given in pixels:
// Lightning reads a number up to 3 as a multiple of the font's own line height, not of its size. Without
// one it uses 1.2 of the font's: CSS's "normal" is 1 of it, so that is given instead.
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
}

/** The font's own line height (ascent, descent and gap): CSS's `line-height: normal`. */
export const NORMAL_LINE_HEIGHT = 1;

export function textStyle(type: TypeToken): TextStyle {
  const lineHeight = type.lineHeight === undefined ? NORMAL_LINE_HEIGHT : type.size * type.lineHeight;
  return { fontFamily: type.family, fontSize: type.size, fontStyle: `normal ${type.weight}` as 'normal', letterSpacing: type.spacing, lineHeight };
}
