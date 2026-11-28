// What the player draws once on a canvas in the worker and keeps as textures: the pause mark, the
// buffering spinner, and the soft shadow under the Audio & Subtitles strip's words (Lightning's text has none).
import { COLOR, SIZE, canvasFont, cssColor } from '../../ui/design/tokens';
import { ascent, normalLineHeight, type TypeToken } from '../text';
import { pictureOf, type Picture } from '../picture';

type Canvas2D = Pick<
  OffscreenCanvasRenderingContext2D,
  'font' | 'fillStyle' | 'strokeStyle' | 'lineWidth' | 'shadowColor' | 'shadowBlur' | 'shadowOffsetX' | 'shadowOffsetY' | 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'arc' | 'fill' | 'stroke' | 'fillText' | 'measureText' | 'getImageData'
> & { canvas?: unknown };
export type MakeCanvas = (w: number, h: number) => { getContext(type: '2d'): Canvas2D | null };
const offscreen: MakeCanvas = (w, h) => new OffscreenCanvas(w, h) as never;

let mark: Picture | undefined;

/** The pause mark's triangle (the page's SVG: a path in a 24 unit box), white. */
export function pauseMark(makeCanvas: MakeCanvas = offscreen): Picture {
  if (!mark) {
    const size = SIZE.pauseIcon;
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

/** The spinner as drawn: its content box and both borders. */
export const SPINNER = SIZE.spinnerSize + 2 * SIZE.spinnerBorder;
let ring: Picture | undefined;

/** The buffering spinner (the CSS: a round border, its top side in the accent): a faint ring, and the
 * quarter of it between the two upper diagonals, where the top border meets its neighbours. */
export function spinner(makeCanvas: MakeCanvas = offscreen): Picture {
  if (!ring) {
    const centre = SPINNER / 2;
    const radius = centre - SIZE.spinnerBorder / 2;
    const ctx = makeCanvas(SPINNER, SPINNER).getContext('2d') as Canvas2D;
    ctx.lineWidth = SIZE.spinnerBorder;
    const stroke = (colour: number, from: number, to: number) => {
      ctx.strokeStyle = cssColor(colour);
      ctx.beginPath();
      ctx.arc(centre, centre, radius, from, to);
      ctx.stroke();
    };
    stroke(COLOR.spinnerRing, -Math.PI / 4, (5 * Math.PI) / 4);
    stroke(COLOR.accent, (-3 * Math.PI) / 4, -Math.PI / 4);
    return pictureOf(ctx, SPINNER, SPINNER, (pixels) => (ring = pixels));
  }
  return ring;
}

/** The CSS: .glass's text-shadow, 0 1px 10px rgba(0, 0, 0, 0.85). */
const SHADOW = { color: 'rgba(0, 0, 0, 0.85)', blur: 10, y: 1 };
/** Room around the words for the shadow. */
const PAD = 24;

export interface ShadowImage {
  /** Where to draw it, against the top left corner of the text's line. */
  x: number;
  y: number;
  w: number;
  h: number;
  src(): Picture;
}

const shadows = new Map<string, ShadowImage>();

/**
 * The shadow alone of a line of text, to lie under the text itself (drawn from the atlases as any other).
 * The words are drawn off the canvas, a canvas' width away, so that only their shadow falls on it. Letters
 * spaced apart are drawn one by one: this engine's canvas has no letter spacing.
 */
export function textShadow(type: TypeToken, text: string, makeCanvas: MakeCanvas = offscreen): ShadowImage {
  const font = canvasFont(type);
  const key = `${font} ${type.spacing} ${text}`;
  let shadow = shadows.get(key);
  if (!shadow) {
    const measure = makeCanvas(1, 1).getContext('2d') as Canvas2D;
    measure.font = font;
    const parts = type.spacing ? [...text] : [text];
    const widths = parts.map((part) => measure.measureText(part).width + type.spacing);
    const w = Math.ceil(widths.reduce((sum, width) => sum + width, 0)) + 2 * PAD;
    const h = normalLineHeight(type) + 2 * PAD;
    let image: Picture | undefined;
    const src = () => {
      if (!image) {
        const ctx = makeCanvas(w, h).getContext('2d') as Canvas2D;
        ctx.font = font;
        ctx.fillStyle = '#000';
        ctx.shadowColor = SHADOW.color;
        ctx.shadowBlur = SHADOW.blur;
        ctx.shadowOffsetX = w;
        ctx.shadowOffsetY = SHADOW.y;
        let x = PAD - w;
        parts.forEach((part, k) => {
          ctx.fillText(part, x, PAD + ascent(type));
          x += widths[k] as number;
        });
        return pictureOf(ctx, w, h, (pixels) => (image = pixels));
      }
      return image;
    };
    shadow = { x: -PAD, y: -PAD, w, h, src };
    shadows.set(key, shadow);
  }
  return shadow;
}

/** One canvas to measure on, per way of making them. */
const measuring = new Map<MakeCanvas, Canvas2D>();

/** How wide a text is, by the canvas' measure: for layout that must be known before anything is drawn. */
export function textWidth(type: TypeToken, text: string, makeCanvas: MakeCanvas = offscreen): number {
  let measure = measuring.get(makeCanvas);
  if (!measure) {
    measure = makeCanvas(1, 1).getContext('2d') as Canvas2D;
    measuring.set(makeCanvas, measure);
  }
  measure.font = canvasFont(type);
  return measure.measureText(text).width;
}
