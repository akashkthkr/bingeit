// Where the parts of a side sheet sit, as the page lays them out (styles.css, "Side sheet").
// - The sheet is a column: its title, the text under it, then the list in what room is left. That text's
//   lines are 30.8 tall, so the list starts between pixel rows: Chromium then draws boxes at the nearest
//   row and text baselines on the row reached (docs/tv-rendering.md).
// - An option is a row of three boxes, each centred in it (`align-items: center` centres boxes, not
//   baselines): the tick, its words (one line, or two under one another), and what is on its right (a
//   line, or a version's line with its dots under it). It is as tall as the tallest needs, and at least
//   `sheetOptionHeight`.
import { CANVAS, COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import { ascent, layoutUnit, normalLineHeight } from '../text';

/** A line of the text under the title, as the page spaces it (22 at 1.4, cut to a 64th). */
export const NOTE_LINE = layoutUnit(TYPE.sheetSub.size * TYPE.sheetSub.lineHeight);
export const LABEL_LINE = normalLineHeight(TYPE.sheetOption);
export const SUB_LINE = normalLineHeight(TYPE.sheetOptionSub);
const RIGHT_LINE = normalLineHeight(TYPE.sheetRight);
const TICK_LINE = normalLineHeight(TYPE.sheetTick);
/** How many dots a version shows, and how wide they run together. */
export const DOTS = 4;
export const DOTS_WIDTH = DOTS * SIZE.sheetDot + (DOTS - 1) * SIZE.sheetDotGap;
/** Where an option's words start, from its left edge: after its padding, the tick's column and the gap. */
export const WORDS_LEFT = SIZE.sheetOptionPadX + SIZE.sheetTickWidth + SIZE.sheetOptionGap;

/** Where the title, the text under it (of `noteLines` lines) and the list start, from the sheet's top, and
 * where the list ends. The list's start may lie between pixel rows. */
export function sheetLayout(noteLines: number): { title: number; note: number; list: number; bottom: number } {
  const title = SIZE.sheetPadY;
  const note = title + normalLineHeight(TYPE.sheetTitle) + SIZE.sheetTitleBottom;
  const list = note + noteLines * NOTE_LINE + SIZE.sheetSubBottom;
  return { title, note, list, bottom: CANVAS.height - SIZE.sheetPadY };
}

export interface OptionParts {
  ticked: boolean;
  /** How many lines its label takes, and its second line (0 when it has none). */
  labelLines: number;
  subLines: number;
  /** On its right: nothing, a line of text, or a version's line with its dots under it. */
  right: 'none' | 'line' | 'dots';
}

/** An option's height, and where each part's box starts from its top (some by half a unit). */
export function optionLayout(parts: OptionParts): { height: number; tick: number; label: number; sub: number; right: number; dots: number } {
  const label = parts.labelLines * LABEL_LINE;
  const words = label + (parts.subLines ? SIZE.sheetTwoGap + parts.subLines * SUB_LINE : 0);
  const right = parts.right === 'none' ? 0 : parts.right === 'line' ? RIGHT_LINE : 2 * RIGHT_LINE;
  const height = Math.max(SIZE.sheetOptionHeight, 2 * SIZE.sheetOptionPadY + Math.max(parts.ticked ? TICK_LINE : 0, words, right));
  const centred = (box: number) => (height - box) / 2;
  return {
    height,
    tick: centred(TICK_LINE),
    label: centred(words),
    sub: centred(words) + label + SIZE.sheetTwoGap,
    right: centred(right),
    // The dots are a box with no text in a line of their own: it stands on that line's baseline.
    dots: centred(right) + RIGHT_LINE + ascent(TYPE.sheetRight) - SIZE.sheetDot,
  };
}

/** Where each option starts in the list, from their heights; one more at the end: the height of them all. */
export function optionTops(heights: number[]): number[] {
  const tops = [0];
  for (const height of heights) tops.push((tops[tops.length - 1] as number) + height);
  return tops;
}

/**
 * How far the list has slid up for the focused option: none until focus passes the options that show
 * (`sheetVisibleOptions`), then one option at each step, so the focused one stays the last of them. The
 * page moved it one option's least height a step, whatever the options' heights: down a long list of
 * versions, which are taller, focus left the sheet's foot. Here it slides by their heights, and further
 * if tall options would still leave the focused one cut off in the `room` the list has.
 */
export const listShift = (tops: number[], focused: number, room: number): number =>
  Math.max(tops[Math.max(0, focused - (SIZE.sheetVisibleOptions - 1))] as number, (tops[focused + 1] ?? 0) - room);

/** The share of a normal distribution below `z` (Abramowitz and Stegun 7.1.26: good to seven places). */
function below(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z < 0 ? (1 - erf) / 2 : (1 + erf) / 2;
}

/** A piece of the shadow: a box left of the sheet (x is negative), with the shadow's colour at each corner. */
export interface ShadowPatch {
  x: number;
  y: number;
  w: number;
  h: number;
  tl: number;
  tr: number;
  bl: number;
  br: number;
}

/** Where the shadow's pieces meet, in deviations: from its own left edge outwards, and from the top and the foot inwards. */
const ACROSS = [-2.5, -1.25, 0] as const;
const ALONG = [0, 1, 2.5] as const;

/**
 * The sheet's shadow (the CSS: box-shadow -30px 0 80px rgba(0, 0, 0, 0.5)), as boxes with a colour at each
 * corner: drawn in one batch with everything else, as the hero's fades are. A CSS shadow is the sheet's
 * own box, moved 30 to the left and blurred: a normal curve whose deviation is half the blur. So it
 * darkens towards the sheet's edge, and less near the top and the foot of the screen, where half of what
 * would blur in lies outside the box. Between the places listed above the curve is taken as straight:
 * fifteen boxes, nowhere more than two hundredths of full black off.
 */
export function shadowPatches(): ShadowPatch[] {
  const deviation = SIZE.sheetShadowBlur / 2;
  const xs = [...ACROSS.map((z) => z * deviation - SIZE.sheetShadowOffset), 0];
  const ys = [...ALONG.map((z) => z * deviation), ...[...ALONG].reverse().map((z) => CANVAS.height - z * deviation)];
  const across = (x: number) => below((x + SIZE.sheetShadowOffset) / deviation);
  const along = (y: number) => below(y / deviation) - below((y - CANVAS.height) / deviation);
  const colour = (x: number, y: number) => ((COLOR.sheetShadow & 0xffffff00) | Math.round((COLOR.sheetShadow & 0xff) * across(x) * along(y))) >>> 0;
  const patches: ShadowPatch[] = [];
  for (let j = 0; j < ys.length - 1; j++) {
    for (let i = 0; i < xs.length - 1; i++) {
      const [x, right, y, foot] = [xs[i], xs[i + 1], ys[j], ys[j + 1]] as [number, number, number, number];
      patches.push({ x, y, w: right - x, h: foot - y, tl: colour(x, y), tr: colour(right, y), bl: colour(x, foot), br: colour(right, foot) });
    }
  }
  return patches;
}
