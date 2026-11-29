// What the top bar draws once on a canvas in the worker and keeps as textures: the logo, and the Search
// tab's icon.
//
// The logo (the DOM's Logo, and its CSS under "The logo") is the name in a cinema serif, its last part in
// italics and in the accent, a film reel standing for its "g", and a progress bar beneath. It is drawn
// whole on a canvas rather than from the text atlases: the reel and the bar's knob are shapes, not text;
// the bar is as wide as the words measure, and where the reel and the tabs after the logo sit depends on
// those widths too, which the canvas measures with the very engine the page lays text out with; and that
// engine draws this serif's hairlines as the page does, which a distance field rounds off.
//
// Every position is the page's layout, worked out as Chromium works it out: lengths kept in 64ths of a
// unit, boxes painted on whole pixels (each edge on the nearest), text with its baseline on the nearest row.
import { COLOR, LOGO, SIZE, TYPE, canvasFont, cssColor } from '../../ui/design/tokens';
import { ascent, normalLineHeight, runWidth, type TypeToken } from '../text';
import { pictureOf, type Picture } from '../picture';

type Canvas2D = Pick<
  OffscreenCanvasRenderingContext2D,
  'font' | 'fillStyle' | 'strokeStyle' | 'lineWidth' | 'lineCap' | 'measureText' | 'fillText' | 'beginPath' | 'moveTo' | 'lineTo' | 'arc' | 'arcTo' | 'quadraticCurveTo' | 'closePath' | 'fill' | 'stroke' | 'setTransform' | 'getImageData'
> & { canvas?: unknown };
export type MakeCanvas = (w: number, h: number) => { getContext(type: '2d'): Canvas2D | null };
const offscreen: MakeCanvas = (w, h) => new OffscreenCanvas(w, h) as never;

/** A length as Chromium keeps it: in 64ths of a unit, cut off. */
const cut = (length: number): number => Math.trunc(length * 64) / 64;

/** The name, as the page writes it: these letters, the reel, this letter, then these in italics. */
const BEFORE = 'Bin';
const AFTER = 'e';
const ITALIC = 'It';

const type = TYPE.logo;
const size = type.size;
const line = size * type.lineHeight;
// The reel's box (an inline block): it hangs under the baseline by its drop, with a hair of space either side.
const reel = { w: cut(LOGO.reelWidth * size), h: cut(LOGO.reelHeight * size), drop: cut(LOGO.reelDrop * size), margin: cut(LOGO.reelMargin * size) };
/** The page's SVG for it: a 56 by 84 box holding a disc with five holes around a smaller one, and the tail of the "g". */
const REEL = { w: 56, h: 84, cx: 26, cy: 30, r: 25, holes: 5, ring: 13, hole: 5, hub: 2.25, tailWidth: 9 };
// The bar under the name: the space above it, its height, and its knob, which is set back by half its size.
const bar = { gap: cut(LOGO.barGap * size), h: cut(LOGO.barHeight * size), knob: cut(LOGO.knob * size), knobBack: cut((LOGO.knob / 2) * size) };

// The name's line. Its letters' own share of it (line-height: 1, less than the font's ascent and descent):
// half the difference comes off above the baseline, in whole units, and the rest below.
const fontAscent = ascent(type);
const fontDescent = normalLineHeight(type) - fontAscent;
const lettersAbove = fontAscent + Math.floor((line - (fontAscent + fontDescent)) / 2);
// The reel hangs lower than the letters' share, so the line grows to hold it: the name's box is taller
// than its line-height says, and everything centred on the logo sits higher for it.
const above = Math.max(lettersAbove, reel.h - reel.drop);
const below = Math.max(line - lettersAbove, reel.drop);
/** The logo's height: the name's line, the space, the bar. */
const HEIGHT = above + below + bar.gap + bar.h;
/** Its top: centred in its box (the CSS: .brand-logo, align-items: center), and that box in the bar. */
const TOP = (SIZE.navHeight - SIZE.navLogoBox) / 2 + cut((SIZE.navLogoBox - HEIGHT) / 2);
const LEFT = SIZE.gutter;
/** The row the letters stand on. */
const BASELINE = Math.round(TOP + above);
const reelTop = TOP + above + reel.drop - reel.h;
const barTop = TOP + above + below + bar.gap;
const knobTop = barTop + cut(bar.h / 2) - bar.knobBack;
/** Room around it on the canvas: letters lean and reach a little past their boxes. */
const PAD = 8;

export interface LogoImage {
  /** Where to draw it, in the bar. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** How wide the logo is in the bar's layout: the tabs come after it. */
  width: number;
  src(): Picture;
}

let logo: Picture | undefined;

/** The texture keys of the logo's and the Search tab's drawings (drawn ahead as the screens start: start-pictures.ts). */
export const LOGO_KEY = 'logo';
export const SEARCH_MARK_KEY = 'search-mark';

export function logoImage(makeCanvas: MakeCanvas = offscreen): LogoImage {
  const measure = makeCanvas(1, 1).getContext('2d') as Canvas2D;
  /** A run as the page lays it out: each letter followed by the letter spacing, the last one too. */
  const run = (text: string, of: TypeToken) => {
    measure.font = canvasFont(of);
    return runWidth(measure.measureText(text).width + text.length * of.spacing);
  };
  const reelLeft = LEFT + run(BEFORE, TYPE.logo) + reel.margin;
  const afterLeft = reelLeft + reel.w + reel.margin;
  const italicLeft = afterLeft + run(AFTER, TYPE.logo);
  const width = italicLeft + run(ITALIC, TYPE.logoItalic) - LEFT;
  /** How much of the bar is played (the CSS: 68% of its width). */
  const played = cut(width * LOGO.played);
  const knobLeft = LEFT + played - bar.knobBack;
  // The canvas: from above the letters to under the knob, on whole pixels.
  const x = LEFT - PAD;
  const y = BASELINE - fontAscent - PAD;
  const w = Math.ceil(width) + 2 * PAD;
  const h = Math.max(Math.round(knobTop + bar.knob), BASELINE + fontDescent) + PAD - y;
  const src = () => {
    if (!logo) {
      const ctx = makeCanvas(w, h).getContext('2d') as Canvas2D;
      /** Letter by letter, each where the letters before it and their spacing put it: pairs keep their
       * kerning, and the spacing is the CSS's (the TV's canvas has no letter spacing of its own). */
      const write = (text: string, of: TypeToken, left: number, color: number) => {
        ctx.font = canvasFont(of);
        ctx.fillStyle = cssColor(color);
        for (let k = 0; k < text.length; k++) ctx.fillText(text.charAt(k), left - x + ctx.measureText(text.slice(0, k)).width + k * of.spacing, BASELINE - y);
      };
      write(BEFORE, TYPE.logo, LEFT, COLOR.text);
      write(AFTER, TYPE.logo, afterLeft, COLOR.text);
      write(ITALIC, TYPE.logoItalic, italicLeft, COLOR.accent);

      // The reel: its drawing fitted whole into its box and centred there (an SVG's own rule), the box
      // then stretched onto the whole pixels it is painted on, as Chromium paints an SVG.
      const box = { left: Math.round(reelLeft), right: Math.round(reelLeft + reel.w), top: Math.round(reelTop), bottom: Math.round(reelTop + reel.h) };
      const fit = Math.min(reel.w / REEL.w, reel.h / REEL.h);
      const sx = (box.right - box.left) / reel.w;
      const sy = (box.bottom - box.top) / reel.h;
      ctx.setTransform(fit * sx, 0, 0, fit * sy, box.left - x + (sx * (reel.w - REEL.w * fit)) / 2, box.top - y + (sy * (reel.h - REEL.h * fit)) / 2);
      ctx.fillStyle = cssColor(COLOR.text);
      ctx.beginPath();
      ctx.arc(REEL.cx, REEL.cy, REEL.r, 0, 2 * Math.PI);
      // The holes (the page masks them out): one path, filled where it is covered an odd number of times.
      const hole = (cx: number, cy: number, r: number) => {
        ctx.moveTo(cx + r, cy);
        ctx.arc(cx, cy, r, 0, 2 * Math.PI);
      };
      for (let k = 0; k < REEL.holes; k++) {
        const angle = ((k * 360) / REEL.holes - 90) * (Math.PI / 180);
        // To two decimals, as the page writes them.
        hole(Number((REEL.cx + Math.cos(angle) * REEL.ring).toFixed(2)), Number((REEL.cy + Math.sin(angle) * REEL.ring).toFixed(2)), REEL.hole);
      }
      hole(REEL.cx, REEL.cy, REEL.hub);
      ctx.fill('evenodd');
      // The tail (the page's path: M50 22 V62 Q50 80 30 80 Q14 80 8 72).
      ctx.strokeStyle = cssColor(COLOR.text);
      ctx.lineWidth = REEL.tailWidth;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(50, 22);
      ctx.lineTo(50, 62);
      ctx.quadraticCurveTo(50, 80, 30, 80);
      ctx.quadraticCurveTo(14, 80, 8, 72);
      ctx.stroke();
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      // The bar: what is left to play, what is played, and the knob between them. Each a box with round
      // ends (the knob as round as its box lets it be), on the pixels the page paints it on.
      const round = (left: number, top: number, right: number, bottom: number, radius: number, color: number) => {
        const [l, t, r, b] = [Math.round(left) - x, Math.round(top) - y, Math.round(right) - x, Math.round(bottom) - y] as const;
        const corner = Math.min(radius, (r - l) / 2, (b - t) / 2);
        ctx.fillStyle = cssColor(color);
        ctx.beginPath();
        ctx.moveTo(l + corner, t);
        ctx.arcTo(r, t, r, b, corner);
        ctx.arcTo(r, b, l, b, corner);
        ctx.arcTo(l, b, l, t, corner);
        ctx.arcTo(l, t, r, t, corner);
        ctx.closePath();
        ctx.fill();
      };
      round(LEFT, barTop, LEFT + width, barTop + bar.h, size, COLOR.logoTrack);
      round(LEFT, barTop, LEFT + played, barTop + bar.h, size, COLOR.accent);
      round(knobLeft, knobTop, knobLeft + bar.knob, knobTop + bar.knob, bar.knob / 2, COLOR.logoKnob);
      return pictureOf(ctx, w, h, (pixels) => (logo = pixels));
    }
    return logo;
  };
  return { x, y, w, h, width, src };
}

/** The Search tab's icon (the page's SVG: a magnifying glass in a 24 unit box), white, to be tinted. */
const SEARCH = { box: 24, path: 'M10.5 3a7.5 7.5 0 0 1 5.9 12.1l4.8 4.8-1.4 1.4-4.8-4.8A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z' };

let mark: Picture | undefined;

export function searchMark(makeCanvas: MakeCanvas = offscreen, makePath: (d: string) => Path2D = (d) => new Path2D(d)): Picture {
  if (!mark) {
    const side = SIZE.tabIcon;
    const k = side / SEARCH.box;
    const ctx = makeCanvas(side, side).getContext('2d') as Canvas2D;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fill(makePath(SEARCH.path));
    return pictureOf(ctx, side, side, (pixels) => (mark = pixels));
  }
  return mark;
}
