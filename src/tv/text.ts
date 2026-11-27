// Text styles for the WebGL screens, from the type tokens. Lightning's text has no weight property; its
// canvas text engine writes `${fontStyle} ${fontSize}px ${fontFamily}` as the CSS font, so the weight
// rides in the style ("normal 800"), which is a valid font shorthand.
export interface TypeToken {
  family: string;
  size: number;
  weight: number;
  spacing: number;
}

export function textStyle(type: TypeToken): { fontFamily: string; fontSize: number; fontStyle: 'normal'; letterSpacing: number } {
  return { fontFamily: type.family, fontSize: type.size, fontStyle: `normal ${type.weight}` as 'normal', letterSpacing: type.spacing };
}
