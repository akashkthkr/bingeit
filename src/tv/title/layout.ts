// Where the parts of a title page's info sit, as the page lays them out: a column of blocks, some of
// them a fraction of a unit tall (the description's lines are 37.7), so what follows starts between
// pixel rows. Chromium then draws boxes at the nearest row and text baselines on the row reached.
import { SIZE, TYPE } from '../../ui/design/tokens';
import { layoutUnit, normalLineHeight } from '../text';

/** The CSS: the logo's margins, and the name's when the title has none (and its lines, 0.95 of its size). */
const LOGO_TOP = 10;
const LOGO_BOTTOM = 14;
const NAME_TOP = 12;
const NAME_BOTTOM = 18;
export const NAME_LINE = TYPE.title.size * 0.95;
/** A line of the description, as the page spaces it. */
export const DESC_LINE = layoutUnit(TYPE.desc.size * TYPE.desc.lineHeight);

export interface InfoParts {
  /** The logo's height as drawn; undefined when the title has none and shows its name. */
  logoHeight: number | undefined;
  nameLines: number;
  descLines: number;
  /** Director, Starring: the lines there are. */
  peopleLines: number;
}

/** Where each part starts, from the info's top. */
export function infoLayout(parts: InfoParts): { head: number; meta: number; desc: number; people: number; buttons: number } {
  const kind = normalLineHeight(TYPE.kind);
  const named = parts.logoHeight === undefined;
  const head = kind + (named ? NAME_TOP : LOGO_TOP);
  const meta = head + (named ? parts.nameLines * NAME_LINE + NAME_BOTTOM : (parts.logoHeight as number) + LOGO_BOTTOM);
  const desc = meta + normalLineHeight(TYPE.meta) + SIZE.titleBlockGap;
  const people = desc + parts.descLines * DESC_LINE + SIZE.titleBlockGap;
  const buttons = people + parts.peopleLines * SIZE.titlePeopleLine + SIZE.titleButtonsTop;
  return { head, meta, desc, people, buttons };
}

/**
 * A logo's height as the page lays it out, from its height as drawn. One held to its box's height is a
 * hair short of it there: Chromium works the width out from the height, cuts it to a 64th of a pixel, and
 * works the height back from that. What sits beside or under it is placed from that height.
 */
export const logoBox = (drawn: number, max: number): number => (drawn >= max ? max - 1 / 64 : drawn);

/** How many lines a text was drawn on, from its height once laid out. */
export const linesOf = (height: number, line: number): number => Math.max(1, Math.round(height / line));
