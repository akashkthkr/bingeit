// A Top 10 rank: a huge outlined number beside the poster (the DOM's .rank: the page's colour, a 4 px
// outline, letters drawn 14 units closer). Lightning's text has no outline, so each number is drawn once
// on a canvas in the worker and kept as a texture.
import { COLOR, FONT_METRICS, SIZE, TYPE, canvasFont, cssColor } from '../../ui/design/tokens';
import { pictureOf, type Picture } from '../picture';

/** Where the number's line box sits against its tile, as in the CSS: 14 to the left, 48 below the foot. */
const LEFT = -14;
const BELOW = 48;
const STROKE = 4;
/** Room around the glyphs for the outline. */
const PAD = 8;

const metrics = FONT_METRICS[TYPE.rank.family] as (typeof FONT_METRICS)[string];
const size = TYPE.rank.size;
// To whole units, as Chromium lays text out: the number's baseline then falls on a pixel row, as the page's does.
const ascent = Math.round((metrics.ascender / metrics.unitsPerEm) * size);
const descent = Math.round((-metrics.descender / metrics.unitsPerEm) * size);
/** CSS centres the font's ascent and descent in the line box (line-height 1: one size tall). */
const lineTop = SIZE.tileHeight + BELOW - size;
const baselineInBox = (size - (ascent + descent)) / 2 + ascent;

export interface RankImage {
  /** Where to draw it, against the tile's top left corner. */
  x: number;
  y: number;
  w: number;
  h: number;
  src(): Picture;
}

type Canvas2D = Pick<OffscreenCanvasRenderingContext2D, 'font' | 'fillStyle' | 'strokeStyle' | 'lineWidth' | 'lineJoin' | 'measureText' | 'fillText' | 'strokeText' | 'getImageData'> & { canvas?: unknown };
export type MakeCanvas = (w: number, h: number) => { getContext(type: '2d'): Canvas2D | null };

const drawn = new Map<number, Picture>();
const offscreen: MakeCanvas = (w, h) => new OffscreenCanvas(w, h) as never;
/** One canvas to measure with, for each way of making canvases: one made for every Top 10 tile cost the TV a
 * canvas and its context each (the two Top 10 rows made twenty). */
const measuring = new WeakMap<MakeCanvas, Canvas2D>();

/** The texture key of a rank's drawing: the drawing is the same wherever the rank is. */
export const rankKey = (rank: number): string => `rank:${rank}`;

export function rankImage(rank: number, makeCanvas: MakeCanvas = offscreen): RankImage {
  const font = canvasFont(TYPE.rank);
  const digits = String(rank).split('');
  let measure = measuring.get(makeCanvas);
  if (!measure) {
    measure = makeCanvas(1, 1).getContext('2d') as Canvas2D;
    measuring.set(makeCanvas, measure);
  }
  measure.font = font;
  const advances = digits.map((d) => measure.measureText(d).width + TYPE.rank.spacing);
  const w = Math.ceil(advances.reduce((a, b) => a + b, 0) - TYPE.rank.spacing + 2 * PAD);
  const h = Math.ceil(ascent + descent + 2 * PAD);
  const baseline = PAD + ascent;
  const y = lineTop + baselineInBox - baseline;
  const src = () => {
    let image = drawn.get(rank);
    if (!image) {
      const ctx = makeCanvas(w, h).getContext('2d') as Canvas2D;
      ctx.font = font;
      ctx.fillStyle = cssColor(COLOR.bg);
      ctx.strokeStyle = cssColor(COLOR.rankStroke);
      ctx.lineWidth = STROKE;
      ctx.lineJoin = 'round';
      let x = PAD;
      digits.forEach((d, i) => {
        ctx.fillText(d, x, baseline);
        ctx.strokeText(d, x, baseline);
        x += advances[i] as number;
      });
      image = pictureOf(ctx, w, h, (pixels) => drawn.set(rank, pixels));
    }
    return image;
  };
  return { x: LEFT - PAD, y, w, h, src };
}
