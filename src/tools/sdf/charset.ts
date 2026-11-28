// The characters the text atlases hold: printable ASCII, Latin-1 and Latin Extended-A (Western and
// Central European languages), and typographic punctuation. Text with anything else is drawn by the
// canvas text engine instead (src/tv/text.ts).
const ranges: Array<[number, number]> = [
  [0x20, 0x7e],
  [0xa0, 0x17f],
];
const extra = [0x2013, 0x2014, 0x2018, 0x2019, 0x201a, 0x201c, 0x201d, 0x201e, 0x2022, 0x2026, 0x2032, 0x2033, 0x20ac, 0x2122, 0x2605, 0x25be, 0x2713, 0xff0b, 0x2665, 0x2661, 0x232b, 0x2212, 0x25cf];

export const CHARSET: string[] = [...ranges.flatMap(([from, to]) => Array.from({ length: to - from + 1 }, (_, i) => String.fromCodePoint(from + i))), ...extra.map((c) => String.fromCodePoint(c))];

const known = new Set(CHARSET);

/** Whether every character of `text` is in the atlases (line breaks are layout, not glyphs). */
export function inAtlas(text: string): boolean {
  for (const c of text) if (!known.has(c) && c !== '\n') return false;
  return true;
}
