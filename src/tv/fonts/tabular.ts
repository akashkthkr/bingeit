// Digits all one width (CSS's tabular-nums) for text drawn from the atlases: a face's tabular twin is the
// same atlas with every digit given the font's tabular advance and centred in it, and no kerning beside
// a digit. The twin's data is made here, at start, from the face's own.

export interface AtlasData {
  info: { size: number };
  chars: Array<{ id: number; xoffset: number; xadvance: number }>;
  kernings: Array<{ first: number; second: number }>;
}

const isDigit = (id: number) => id >= 48 && id <= 57;

/** `advance` is a share of the font's size (tokens' FONT_TABULAR). */
export function tabularAtlas<A extends AtlasData>(atlas: A, advance: number): A {
  const wide = advance * atlas.info.size;
  return {
    ...atlas,
    chars: atlas.chars.map((char) => (isDigit(char.id) ? { ...char, xoffset: char.xoffset + (wide - char.xadvance) / 2, xadvance: wide } : char)),
    kernings: atlas.kernings.filter((pair) => !isDigit(pair.first) && !isDigit(pair.second)),
  };
}

/** A URL for the tabular twin of the atlas data at `url`; should that fail, the data as it is. */
export async function tabularAtlasUrl(url: string, advance: number, fetch: (url: string) => Promise<{ json(): Promise<unknown> }>, makeUrl: (blob: Blob) => string): Promise<string> {
  try {
    const atlas = (await (await fetch(url)).json()) as AtlasData;
    return makeUrl(new Blob([JSON.stringify(tabularAtlas(atlas, advance))], { type: 'application/json' }));
  } catch {
    return url;
  }
}
