// A text atlas as the worker reads it at launch: its glyphs and kerning as numbers, not JSON, and its distance
// field as one byte a pixel, not a PNG. On the TV, Home's ten atlases as JSON took ~0.1 s to parse and their
// kerning tables ~0.05 s to build; their PNGs, decoded to four bytes a pixel, ~0.25 s to reach the GPU
// (measured 2026-11-28). Here nothing is parsed, the kerning of a character is looked up only once text
// needs it, and the field goes to the GPU as it is (a luminance texture: the renderer's patch,
// scripts/renderer-patches.mjs).
import type { FullAtlas } from './lean';

/** A glyph as the renderer reads it. */
export interface AtlasGlyph {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  xoffset: number;
  yoffset: number;
  xadvance: number;
}

/** Kerning by the second character, then the first: as the renderer looks it up. */
export type KerningTable = Record<number, Record<number, number>>;

/** An atlas's data, ready for the renderer's SDF font handler (`atlasData`). */
export interface AtlasData {
  chars: AtlasGlyph[];
  /** Empty: `kerningTable` stands in for it. */
  kernings: never[];
  kerningTable: KerningTable;
  info: { size: number };
  common: unknown;
  distanceField: unknown;
  lightningMetrics?: unknown;
}

/** A glyph's numbers, in this order. */
const GLYPH = ['id', 'x', 'y', 'width', 'height', 'xoffset', 'yoffset', 'xadvance'] as const;

const pad8 = (n: number) => (n + 7) & ~7;

/**
 * The atlas's data as bytes: a 4-byte length and a JSON head (what is not numbers, and the counts), then,
 * each from an 8-byte boundary, every glyph's numbers (float64), the kerning amounts (float64), and the
 * pairs' second and first characters (uint16): sorted by second character, then first.
 */
export function encodeAtlas(atlas: FullAtlas): Uint8Array<ArrayBuffer> {
  const pairs = [...atlas.kernings].sort((a, b) => a.second - b.second || a.first - b.first);
  const head = new TextEncoder().encode(
    JSON.stringify({ info: atlas.info, common: atlas.common, distanceField: atlas.distanceField, ...(atlas.lightningMetrics === undefined ? {} : { lightningMetrics: atlas.lightningMetrics }), chars: atlas.chars.length, kernings: pairs.length }),
  );
  const glyphsAt = pad8(4 + head.length);
  const amountsAt = glyphsAt + atlas.chars.length * GLYPH.length * 8;
  const secondsAt = amountsAt + pairs.length * 8;
  const firstsAt = secondsAt + pairs.length * 2;
  const bytes = new Uint8Array(new ArrayBuffer(firstsAt + pairs.length * 2));
  new DataView(bytes.buffer).setUint32(0, head.length, true);
  bytes.set(head, 4);
  new Float64Array(bytes.buffer, glyphsAt, atlas.chars.length * GLYPH.length).set(atlas.chars.flatMap((glyph) => GLYPH.map((key) => glyph[key])));
  new Float64Array(bytes.buffer, amountsAt, pairs.length).set(pairs.map((pair) => pair.amount));
  new Uint16Array(bytes.buffer, secondsAt, pairs.length).set(pairs.map((pair) => pair.second));
  new Uint16Array(bytes.buffer, firstsAt, pairs.length).set(pairs.map((pair) => pair.first));
  return bytes;
}

/**
 * The kerning table, each second character's row made the first time it is looked up: text on Home uses a
 * few dozen characters of the ~200 each face kerns.
 */
function lazyKerning(seconds: Uint16Array, firsts: Uint16Array, amounts: Float64Array): KerningTable {
  const table: KerningTable = {};
  let from = 0;
  while (from < seconds.length) {
    const second = seconds[from] as number;
    let to = from + 1;
    while (to < seconds.length && seconds[to] === second) to++;
    const start = from;
    const end = to;
    Object.defineProperty(table, second, {
      configurable: true,
      enumerable: true,
      get() {
        const row: Record<number, number> = {};
        for (let k = start; k < end; k++) row[firsts[k] as number] = amounts[k] as number;
        Object.defineProperty(table, second, { value: row, enumerable: true });
        return row;
      },
    });
    from = to;
  }
  return table;
}

/** The atlas's data from its bytes (a view into a pack: not copied unless it is off an 8-byte boundary). */
export function decodeAtlas(view: Uint8Array): AtlasData {
  const bytes = view.byteOffset % 8 === 0 ? view : view.slice();
  const length = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + length))) as Omit<AtlasData, 'chars' | 'kernings' | 'kerningTable'> & { chars: number; kernings: number };
  const glyphsAt = bytes.byteOffset + pad8(4 + length);
  const numbers = new Float64Array(bytes.buffer, glyphsAt, head.chars * GLYPH.length);
  const chars: AtlasGlyph[] = [];
  for (let i = 0; i < head.chars; i++) {
    const at = i * GLYPH.length;
    chars.push({ id: numbers[at] as number, x: numbers[at + 1] as number, y: numbers[at + 2] as number, width: numbers[at + 3] as number, height: numbers[at + 4] as number, xoffset: numbers[at + 5] as number, yoffset: numbers[at + 6] as number, xadvance: numbers[at + 7] as number });
  }
  const amountsAt = glyphsAt + numbers.byteLength;
  const amounts = new Float64Array(bytes.buffer, amountsAt, head.kernings);
  const seconds = new Uint16Array(bytes.buffer, amountsAt + amounts.byteLength, head.kernings);
  const firsts = new Uint16Array(bytes.buffer, amountsAt + amounts.byteLength + seconds.byteLength, head.kernings);
  const { chars: _chars, kernings: _kernings, ...rest } = head;
  return { ...rest, chars, kernings: [], kerningTable: lazyKerning(seconds, firsts, amounts) };
}

/** An atlas's distance field as the renderer's patched WebGL texture takes it: one byte a pixel. */
export interface LuminancePixels {
  luminance: Uint8Array;
  width: number;
  height: number;
  /** Uploaded as soon as it is read, not paced with the pictures a frame at a time (Home's atlases: the
   * renderer's patch). */
  atOnce?: boolean;
}
