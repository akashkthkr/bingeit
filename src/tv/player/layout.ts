// Where the parts of the player's interface sit, as the page lays them out (src/ui/styles.css, from
// "Player" on). Most of it hangs from the screen's foot, so each block's place is worked out from below.
import { CANVAS, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import { layoutUnit, normalLineHeight } from '../text';

/** A colour at another opacity: a shade's clear end keeps its colour, as a CSS gradient's does. */
export const tint = (rgba: number, alpha: number): number => ((rgba & 0xffffff00) | Math.round(alpha * 255)) >>> 0;

/** The bottom bar (the CSS: .ov-bottom and what is in it), from the screen's foot up. */
export function barLayout(focused: boolean, swarm: boolean): { controls: number; times: number; barBottom: number; barHeight: number; bar: number; swarm: number; shade: number } {
  const controls = CANVAS.height - SIZE.playerBottomPad - SIZE.controlHeight;
  const times = controls - SIZE.controlsTop - normalLineHeight(TYPE.playerTime);
  const barBottom = times - SIZE.timesTop;
  const barHeight = focused ? SIZE.barFocusedHeight : SIZE.barHeight;
  const bar = barBottom - barHeight;
  const swarmTop = bar - SIZE.swarmBottom - normalLineHeight(TYPE.playerSwarm);
  // The shade starts its rise above the first thing in the bar: the engine's line when there is one.
  return { controls, times, barBottom, barHeight, bar, swarm: swarmTop, shade: (swarm ? swarmTop : bar) - SIZE.playerShadeRise };
}

/** The bubble over a skip's target: as tall as its time and, for a film that downloads, the note under it
 * (an inline text in the page's own 16 unit type, so its line is as tall as the note's own). */
export function bubbleLayout(note: boolean): { top: number; height: number; time: number; note: number } {
  const time = normalLineHeight(TYPE.scrubTime);
  const height = 2 * SIZE.bubblePadY + time + (note ? normalLineHeight(TYPE.scrubNote) : 0);
  const top = barLayout(false, false).barBottom - SIZE.bubbleBottom - height;
  return { top, height, time: top + SIZE.bubblePadY, note: top + SIZE.bubblePadY + time };
}

export const CUE_TYPE = { small: TYPE.cueSmall, medium: TYPE.cueMedium, large: TYPE.cueLarge } as const;

/** How far a subtitle's foot is above the screen's: above the bar while it shows, above the Audio &
 * Subtitles strip while that is open (the CSS: .cue's three `bottom`s). */
export const cueBottom = (bar: boolean, strip: boolean): number => (strip ? LAYOUT.avCueBottom : bar ? SIZE.cueBottomOverBar : SIZE.cueBottom);

/**
 * A subtitle of `lines` lines: its ground's top and height, and each line's top. The CSS: an inline-block
 * with 6 units of padding in a line of the same type; its last line's baseline is the outer line's, so the
 * outer line box is the lines and both paddings, and its foot is the ground's.
 */
export function cueLayout(size: keyof typeof CUE_TYPE, lines: number, bottom: number): { top: number; height: number; line: number; first: number } {
  const line = normalLineHeight(CUE_TYPE[size]);
  const height = lines * line + 2 * SIZE.cuePadY;
  const top = CANVAS.height - bottom - height;
  return { top, height, line, first: top + SIZE.cuePadY };
}

/**
 * A card in the middle of the picture (the CSS: .buffering): a spinner (or none), a title, and `lines`
 * lines under it. Its top may lie between pixel rows (the CSS centres it with a transform). `first` is
 * where the first of those lines starts, `line` how far it is to the next.
 */
export function cardLayout(spinner: boolean, lines: number): { x: number; w: number; top: number; height: number; spinner: number; title: number; first: number; line: number } {
  const w = SIZE.bufferingWidth + 2 * SIZE.bufferingPadX;
  const ring = spinner ? SIZE.spinnerSize + 2 * SIZE.spinnerBorder + SIZE.spinnerBottom : 0;
  const line = SIZE.bufferingLineTop + normalLineHeight(TYPE.playerSwarm);
  const height = 2 * SIZE.bufferingPadY + ring + normalLineHeight(TYPE.rowTitle) + lines * line;
  const top = (CANVAS.height - height) / 2;
  const title = top + SIZE.bufferingPadY + ring;
  return { x: (CANVAS.width - w) / 2, w, top, height, spinner: top + SIZE.bufferingPadY, title, first: title + normalLineHeight(TYPE.rowTitle) + SIZE.bufferingLineTop, line };
}

/** The buffering card: one line taller when the engine has said what it is doing. */
export function bufferingLayout(live: boolean): { x: number; w: number; top: number; height: number; spinner: number; title: number; live: number; note: number } {
  const { x, w, top, height, spinner, title, first, line } = cardLayout(true, live ? 2 : 1);
  return { x, w, top, height, spinner, title, live: first, note: live ? first + line : first };
}

/** A key's name in the next-episode card's last line (the CSS: .kbd, an inline-block with 2 units of padding). */
export const KBD_HEIGHT = normalLineHeight(TYPE.kbd) + 2 * SIZE.kbdPadY;

/**
 * The next-episode card, from its foot up: the picture, then "Next episode in 9 s", the episode's name
 * (which may wrap), the bar (its top margin falls into the name's larger bottom one) and the keys' line,
 * which is as tall as a key's name in it. The keys' line has the card's padding a second time, all round
 * (the CSS: `.next-card div` is both the block under the picture and that line inside it): `keysX` is
 * where its words start.
 */
export function nextLayout(nameLines: number): { x: number; top: number; height: number; label: number; name: number; bar: number; keys: number; keysX: number } {
  const label = SIZE.nextImageHeight + SIZE.nextPadTop;
  const name = label + normalLineHeight(TYPE.nextLabel) + SIZE.nextNameTop;
  const bar = name + nameLines * normalLineHeight(TYPE.nextName) + SIZE.nextNameBottom;
  const keys = bar + SIZE.progressBarHeight + SIZE.nextKeysTop + SIZE.nextPadTop;
  const height = keys + KBD_HEIGHT + 2 * SIZE.nextPadBottom;
  return { x: CANVAS.width - SIZE.gutter - SIZE.nextWidth, top: CANVAS.height - SIZE.nextBottom - height, height, label, name, bar, keys, keysX: 2 * SIZE.nextPadX };
}

/** A line of an episode's text in the strip, as the page spaces it. */
const EPISODE_LINE = layoutUnit(TYPE.episodeText.size * TYPE.episodeText.lineHeight);

/**
 * The episodes' sheet: as tall as its tallest episode, whose text takes no line, one or two. So its top,
 * and everything in it, may lie between pixel rows.
 */
export function episodesLayout(textLines: number): { top: number; height: number; title: number; strip: number } {
  const episode = SIZE.episodeStillHeight + SIZE.episodeNameTop + normalLineHeight(TYPE.episodeName) + SIZE.episodeNameBottom + textLines * EPISODE_LINE;
  const title = SIZE.episodesSheetPadTop;
  const strip = title + normalLineHeight(TYPE.rowTitle) + SIZE.episodesSheetTitleBottom;
  const height = strip + episode + SIZE.episodesSheetPadBottom;
  const top = CANVAS.height - height;
  return { top, height, title: top + title, strip: top + strip };
}

/** How many lines an episode's text takes in the strip: none without one, two when it is wider than its still. */
export const episodeTextLines = (overview: string | undefined, width: (text: string) => number): number => (!overview ? 0 : width(overview) > SIZE.episodeWidth ? 2 : 1);

/**
 * The Audio & Subtitles strip (the CSS: .glass.track-panel): a line along its top, then its padding, its
 * title, three columns of a heading over a list. The columns share the width between the gutters evenly,
 * so the second and third start between pixel columns.
 */
export function stripLayout(): { top: number; title: number; headings: number; list: number; columns: Array<{ x: number; w: number }> } {
  const top = CANVAS.height - LAYOUT.avStripHeight;
  const title = top + SIZE.avLine + SIZE.avPadTop;
  const headings = title + SIZE.avTitleHeight;
  const room = CANVAS.width - 2 * SIZE.gutter;
  const each = layoutUnit((room - 2 * SIZE.avColumnGap) / 3);
  const columns = [0, 1, 2].map((c) => {
    const from = SIZE.gutter + c * (each + SIZE.avColumnGap);
    return { x: Math.round(from), w: Math.round(from + each) - Math.round(from) };
  });
  return { top, title, headings, list: headings + SIZE.avHeadingHeight, columns };
}
