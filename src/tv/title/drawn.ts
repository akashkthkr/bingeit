// What a title page draws once on a canvas in the worker and keeps as textures: a button's play mark,
// and an episode's number with its shadow (Lightning's text has none).
import { COLOR, FONT_METRICS, SIZE, TYPE, canvasFont, cssColor } from '../../ui/design/tokens';
import { pictureOf, type Picture } from '../picture';

type Canvas2D = Pick<OffscreenCanvasRenderingContext2D, 'font' | 'fillStyle' | 'shadowColor' | 'shadowBlur' | 'shadowOffsetY' | 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill' | 'fillText' | 'measureText' | 'getImageData'> & { canvas?: unknown };
export type MakeCanvas = (w: number, h: number) => { getContext(type: '2d'): Canvas2D | null };
const offscreen: MakeCanvas = (w, h) => new OffscreenCanvas(w, h) as never;

let mark: Picture | undefined;

/** The play mark (the page's SVG: a triangle in a 24 unit box), white, to be tinted. */
export function playMark(makeCanvas: MakeCanvas = offscreen): Picture {
  if (!mark) {
    const size = SIZE.buttonIcon;
    const k = size / 24;
    const ctx = makeCanvas(size, size).getContext('2d') as Canvas2D;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(8 * k, 5 * k);
    ctx.lineTo(8 * k, 19 * k);
    ctx.lineTo(19 * k, 12 * k);
    ctx.closePath();
    ctx.fill();
    return pictureOf(ctx, size, size, (pixels) => (mark = pixels));
  }
  return mark;
}

/** The CSS: text-shadow 0 2px 10px rgba(0, 0, 0, 0.8). */
const SHADOW = { color: 'rgba(0, 0, 0, 0.8)', blur: 10, y: 2 };
/** Room around the number for its shadow. */
const PAD = 24;
const type = TYPE.episodeNumber;
const metrics = FONT_METRICS[type.family] as (typeof FONT_METRICS)[string];
const ascent = Math.round((metrics.ascender / metrics.unitsPerEm) * type.size);
const descent = Math.round((-metrics.descender / metrics.unitsPerEm) * type.size);

export interface NumberImage {
  /** Where to draw it, against the still's top left corner. */
  x: number;
  y: number;
  w: number;
  h: number;
  src(): Picture;
}

const numbers = new Map<number, Picture>();

export function episodeNumber(n: number, makeCanvas: MakeCanvas = offscreen): NumberImage {
  const font = canvasFont(type);
  const measure = makeCanvas(1, 1).getContext('2d') as Canvas2D;
  measure.font = font;
  const w = Math.ceil(measure.measureText(String(n)).width + 2 * PAD);
  const h = ascent + descent + 2 * PAD;
  const src = () => {
    let image = numbers.get(n);
    if (!image) {
      const ctx = makeCanvas(w, h).getContext('2d') as Canvas2D;
      ctx.font = font;
      ctx.fillStyle = cssColor(COLOR.text);
      ctx.shadowColor = SHADOW.color;
      ctx.shadowBlur = SHADOW.blur;
      ctx.shadowOffsetY = SHADOW.y;
      ctx.fillText(String(n), PAD, PAD + ascent);
      image = pictureOf(ctx, w, h, (pixels) => numbers.set(n, pixels));
    }
    return image;
  };
  return { x: SIZE.episodeNumberLeft - PAD, y: SIZE.episodeNumberTop - PAD, w, h, src };
}
