// The text atlases as packed for the TV (scripts/build.mjs): only what the renderer reads of each, and
// the kerning between characters the screens' text is made of. The worker parses Home's ten atlases before
// Home can show; parsing them (3.6 MB, nearly all kerning pairs) took ~0.45 s of its start on the TV
// (traced 2026-11-28). The sources in src/tv/fonts/sdf stay whole.

/** A character the screens' text is made of: titles, descriptions, names, the interface. */
export const usual = (code: number): boolean =>
  (code >= 0x20 && code <= 0x7e) || // ASCII
  (code >= 0xa0 && code <= 0xff) || // Latin-1: Western European letters, « » © ° ½ …
  [0x2013, 0x2014, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2026, 0x2032, 0x2033, 0x20ac, 0x2122, 0x2212, 0x2605].includes(code); // – — ‘ ’ “ ” • … ′ ″ € ™ − ★

/** What a tabular twin's text is made of: times, years, ratings, episode numbers ("2 h 53 min", "S1:E2"). */
export const ascii = (code: number): boolean => code >= 0x20 && code <= 0x7e;

interface Glyph {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  xoffset: number;
  yoffset: number;
  xadvance: number;
}

export interface FullAtlas {
  chars: Glyph[];
  kernings: Array<{ first: number; second: number; amount: number }>;
  info: { size: number };
  common: unknown;
  distanceField: unknown;
  lightningMetrics?: unknown;
}

/** The atlas data as the renderer reads it (core/text-rendering/SdfFontHandler), its kerning kept between `kept` characters. */
export function leanAtlas(atlas: FullAtlas, kept: (code: number) => boolean): FullAtlas {
  return {
    // Offsets and advances as they are: rounded, text shifted by fractions of a pixel (seen on the laptop).
    chars: atlas.chars.map((c) => ({ id: c.id, x: c.x, y: c.y, width: c.width, height: c.height, xoffset: c.xoffset, yoffset: c.yoffset, xadvance: c.xadvance })),
    kernings: atlas.kernings.filter((pair) => kept(pair.first) && kept(pair.second)),
    info: { size: atlas.info.size },
    common: atlas.common,
    distanceField: atlas.distanceField,
    ...(atlas.lightningMetrics === undefined ? {} : { lightningMetrics: atlas.lightningMetrics }),
  };
}
