// Where the parts of the screen a title starts on sit, as the page lays them out (src/ui/styles.css,
// "Starting"): a column of blocks from 200 units down, each after the one before by the larger of their
// two margins (CSS collapses the margins of blocks that follow each other). A logo held to its box's
// height is a hair short of it, so what follows may start between pixel rows: boxes are then drawn on
// the nearest row and text by Chromium's rule (text.ts).
import { CANVAS, SIZE, TYPE } from '../../ui/design/tokens';
import { ascent, normalLineHeight } from '../text';
import { LOGO_BOTTOM, LOGO_TOP, NAME_BOTTOM, NAME_LINE, NAME_TOP } from '../title/layout';

/** A line of what is happening; the episode's line under the name. */
export const STATUS_LINE = normalLineHeight(TYPE.startStatus);
export const EPISODE_LINE = normalLineHeight(TYPE.startEpisode);

export interface HeadParts {
  /** The logo's height as the page lays it out; undefined when the title has none and shows its name. */
  logoHeight: number | undefined;
  nameLines: number;
  /** The lines the episode's line takes: none without one. */
  episodeLines: number;
}

/**
 * The head: the logo or the name (the CSS: .logo and .title-text, with the margins they have in the hero),
 * the episode's line (an h2 with 8 units above it, which fall into the larger margin under the logo or
 * name), and where the first line of what is happening starts (18 units above it, likewise).
 */
export function headLayout(parts: HeadParts): { head: number; episode: number; status: number } {
  const named = parts.logoHeight === undefined;
  const head = SIZE.startInfoTop + (named ? NAME_TOP : LOGO_TOP);
  const end = head + (named ? parts.nameLines * NAME_LINE : (parts.logoHeight as number));
  const under = named ? NAME_BOTTOM : LOGO_BOTTOM;
  const episode = end + Math.max(under, SIZE.startEpisodeTop);
  const status = parts.episodeLines > 0 ? episode + parts.episodeLines * EPISODE_LINE + SIZE.startStatusTop : end + Math.max(under, SIZE.startStatusTop);
  return { head, episode, status };
}

/** The bar of the first minutes downloading is in a row as tall as the figure after it, centred in it. */
const BAR_ROW = normalLineHeight(TYPE.startPercent);

/**
 * What is under the head while it starts, from `top` down: where it resumes (when it does), what is
 * happening now, the versions racing (when more than one), the bar of the first minutes (once they
 * download) and the swarm's line (when no version's line shows it). Each is given its top.
 */
export function progressLayout(top: number, parts: { resume: boolean; racers: number; bar: boolean }): { resume: number; now: number; racers: number; bar: number; barRow: number; live: number } {
  const now = parts.resume ? top + STATUS_LINE + SIZE.startStatusTop : top;
  let y = now + STATUS_LINE;
  const racers = y + SIZE.racersTop;
  if (parts.racers > 1) y = racers + parts.racers * SIZE.racerHeight + (parts.racers - 1) * SIZE.racersGap;
  const bar = y + SIZE.startBarTop;
  if (parts.bar) y = bar + BAR_ROW;
  return { resume: top, now, racers, bar, barRow: BAR_ROW, live: y + SIZE.startStatusTop };
}

/** From one racing version's line to the next. */
export const RACER_STEP = SIZE.racerHeight + SIZE.racersGap;

/**
 * A racing version's line (the CSS: .racer, a grid): where each column starts from its left edge. The
 * name, the peers and the speed have their columns; the meter takes what is left of the width.
 */
export function racerColumns(): { name: number; peers: number; speed: number; meter: number; meterWidth: number } {
  const name = SIZE.racerPad;
  const peers = name + SIZE.racerNameWidth + SIZE.racerColumnGap;
  const speed = peers + SIZE.racerPeersWidth + SIZE.racerColumnGap;
  const meter = speed + SIZE.racerSpeedWidth + SIZE.racerColumnGap;
  return { name, peers, speed, meter, meterWidth: SIZE.startInfoWidth - SIZE.racerPad - meter };
}

/**
 * The line at the foot (the CSS: .start-foot, ending 90 units above the screen's foot): its words, and
 * the key's name among them, an inline box (its own line and 2 units of padding) that sits on the words'
 * baseline. The line reaches as far above the baseline as the taller of the two, and as far below as the
 * deeper: `words` is where the words' own line starts, `kbd` where the key's box does.
 */
export function footLayout(): { words: number; kbd: number } {
  const above = Math.max(ascent(TYPE.startFoot), SIZE.kbdPadY + ascent(TYPE.kbd));
  const below = Math.max(normalLineHeight(TYPE.startFoot) - ascent(TYPE.startFoot), normalLineHeight(TYPE.kbd) - ascent(TYPE.kbd) + SIZE.kbdPadY);
  const baseline = CANVAS.height - SIZE.startFootBottom - below;
  return { words: baseline - ascent(TYPE.startFoot), kbd: baseline - ascent(TYPE.kbd) - SIZE.kbdPadY };
}
