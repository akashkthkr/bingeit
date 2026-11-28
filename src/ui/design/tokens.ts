// The design's sizes, defined once. Values are in design units: the reference
// design is a 1920x1080 canvas (Samsung's web app grid), where 1 unit is 1 px.
// On any other canvas, 720p, 4K or a desktop window, the unit is scaled so the
// whole screen is the same picture. CSS reads these as custom properties;
// code that positions things (scrolling rows, lists) computes from the same
// numbers with `u()`. Nothing here is repeated anywhere else.

import { EASE } from './motion';

/**
 * The colours, as 0xRRGGBBAA: what the WebGL screens draw with. The page gets them as CSS custom
 * properties (--bg, --surface-2, --accent-soft...) from `designProperties`.
 */
export const COLOR = {
  bg: 0x0a0a10ff,
  surface: 0x16161fff,
  surface2: 0x23232fff,
  line: 0xffffff1f,
  text: 0xf2f1f7ff,
  muted: 0xa6a4b8ff,
  dim: 0x6f6d82ff,
  accent: 0x8b5cffff,
  accentSoft: 0x8b5cff3d,
  good: 0x4fd18bff,
  warn: 0xf2b84bff,
  bad: 0xff7a7aff,
  /** The hero's description; the outline of a Top 10 rank. */
  descText: 0xd6d4e2ff,
  /** Text on a focused chip (white ground). */
  onLight: 0x111111ff,
  rankStroke: 0x5a586dff,
  /** Shades over images: a widened tile's foot, Continue watching's, a chip's ground, the progress track. */
  wideShade: 0x000000c7,
  progressShade: 0x000000e6,
  chipGround: 0x000000b3,
  progressTrack: 0xffffff40,
  /** A title page's button; the shade over its backdrop once it scrolls; a person's initials. */
  button: 0xffffff24,
  titleShade: 0x0a0a10db,
  onFace: 0xffffffff,
  /** A side sheet: the dimming behind it, its ground (see-through over the video), the shadow it casts. */
  scrim: 0x0000008c,
  sheet: 0x14141cff,
  sheetOverVideo: 0x0c0c129e,
  sheetShadow: 0x00000080,
  /** On a focused option (white ground): its second line, and a version's dots, lit and not. */
  onLightMuted: 0x333333ff,
  goodOnLight: 0x1b8f52ff,
  dotOnLight: 0x0000002e,
  /** A version's dot that is not lit. */
  dot: 0xffffff2e,
  /** A message's ground. */
  toast: 0x14141cf2,
  /** The player, over the film. Its words (the episode's line, the times) and the engine's line above the bar. */
  playerText: 0xddddddff,
  playerSwarm: 0xcfcde0ff,
  /** The shades behind its top and bottom bars are black; behind the episodes and the Audio & Subtitles strip, this. */
  playerShade: 0x000000ff,
  sheetShade: 0x08080cff,
  /** The bar: its track, the parts downloaded, the knob and the ring around it. */
  barTrack: 0xffffff33,
  barCached: 0xffffff73,
  knob: 0xffffffff,
  knobRing: 0x8b5cff80,
  /** A button under the bar; the grounds of the time bubble and of a message, of the pause mark, of a
   * subtitle's line, of the buffering card (and its spinner's ring) and of the next-episode card. */
  control: 0xffffff1f,
  bubble: 0x14141cf2,
  pauseGround: 0x00000080,
  cueGround: 0x000000b8,
  bufferingGround: 0x0c0c12e0,
  spinnerRing: 0xffffff26,
  nextGround: 0x15151dff,
  /** The line along the top of the Audio & Subtitles strip. */
  glassLine: 0xffffff14,
  /** The top bar's shade over what lies under it, at its top: it thins out to nothing at its foot. */
  navShade: 0x0a0a10eb,
  /** The logo's progress bar: what is left to play, and its knob. */
  logoTrack: 0xffffff2e,
  logoKnob: 0xffffffff,
  /** While a title starts. The tint that darkens its blurred backdrop to 0.4 of itself (the CSS's
   * brightness(0.4): 102 of 255), and the shade over it, from the left edge to the right. */
  startDim: 0x666666ff,
  startShadeLeft: 0x0a0a10e6,
  startShadeRight: 0x0a0a1066,
  /** A version racing: its ground, its meter's track (the bar's too), and the mark of the speed it needs. */
  racer: 0xffffff0f,
  meterTrack: 0xffffff1f,
  meterMark: 0xf2f1f799,
  /** The ground of the card that says why a film cannot be played; what went wrong, in a plain message. */
  errorGround: 0x000000cc,
  alert: 0xff8a8aff,
} as const;

/** Opacities: the hero's backdrop, under its fades, and a widened tile's foot shade. */
export const ALPHA = { heroArt: 0.62, wideShade: 0.75 } as const;

/** A colour as CSS. */
export function cssColor(rgba: number): string {
  const byte = (shift: number) => (rgba >>> shift) & 0xff;
  return `rgba(${byte(24)}, ${byte(16)}, ${byte(8)}, ${Math.round((byte(0) / 255) * 1000) / 1000})`;
}

/**
 * Type, for the WebGL screens (sizes in design units). The DOM stylesheet carries its own copies until
 * it is removed (docs/tv-rendering.md, phase 6).
 */
export const FONT = { display: 'Bricolage Grotesque', body: 'Manrope', logo: 'Fraunces', logoItalic: 'Fraunces Italic' } as const;
export const TYPE = {
  /** FILM, SERIES above the hero's title. */
  kind: { family: FONT.body, size: 22, weight: 700, spacing: 3 },
  /** The hero's title when the title has no logo. */
  title: { family: FONT.display, size: 80, weight: 800, spacing: -2 },
  /** A row's title, and the muted note beside it ("Because you watch Drama"). */
  rowTitle: { family: FONT.body, size: 30, weight: 700, spacing: 0 },
  rowNote: { family: FONT.body, size: 22, weight: 500, spacing: 0 },
  /** The hero's line of rating, year, running time and genres; its badges; its description. */
  meta: { family: FONT.body, size: 26, weight: 400, spacing: 0, tabular: true },
  metaStrong: { family: FONT.body, size: 26, weight: 700, spacing: 0, tabular: true },
  badge: { family: FONT.body, size: 18, weight: 800, spacing: 1, tabular: true },
  desc: { family: FONT.body, size: 26, weight: 400, spacing: 0, lineHeight: 1.45 },
  /** A widened tile's name, when the title has no logo. */
  wideName: { family: FONT.display, size: 48, weight: 800, spacing: 0, lineHeight: 1 },
  /** SERIES or ANIME on a poster; time left on Continue watching; a poster's name while it has no image. */
  chip: { family: FONT.body, size: 15, weight: 800, spacing: 1 },
  progress: { family: FONT.body, size: 21, weight: 700, spacing: 0 },
  fallback: { family: FONT.body, size: 20, weight: 700, spacing: 0, lineHeight: 1.2 },
  /** A filter chip above the rows, and the small arrow after its label. */
  filterChip: { family: FONT.body, size: 24, weight: 600, spacing: 0 },
  chipCaret: { family: FONT.body, size: 18, weight: 600, spacing: 0 },
  /** "Nothing matches these filters", and the line under it. */
  emptyStrong: { family: FONT.body, size: 30, weight: 700, spacing: 0, lineHeight: 1.5 },
  empty: { family: FONT.body, size: 30, weight: 400, spacing: 0, lineHeight: 1.5 },
  /** A title page: Director and Starring, their names; a button, and the smaller words in it. */
  peopleStrong: { family: FONT.body, size: 22, weight: 600, spacing: 0 },
  people: { family: FONT.body, size: 22, weight: 400, spacing: 0 },
  button: { family: FONT.body, size: 26, weight: 700, spacing: 0 },
  buttonSmall: { family: FONT.body, size: 22, weight: 500, spacing: 0 },
  /** Its header once scrolled: the name when the title has no logo, and the year beside it. */
  compactName: { family: FONT.body, size: 40, weight: 700, spacing: 0 },
  compactMeta: { family: FONT.body, size: 24, weight: 400, spacing: 0 },
  /** An episode: its name, what it is about, and WATCHED on its still. */
  episodeName: { family: FONT.body, size: 24, weight: 700, spacing: 0 },
  episodeText: { family: FONT.body, size: 19, weight: 400, spacing: 0, lineHeight: 1.4 },
  watched: { family: FONT.body, size: 16, weight: 800, spacing: 0 },
  /** A person: initials, name and role. */
  face: { family: FONT.display, size: 52, weight: 800, spacing: 0 },
  personName: { family: FONT.body, size: 21, weight: 700, spacing: 0 },
  personRole: { family: FONT.body, size: 18, weight: 400, spacing: 0 },
  /** Search: what is typed, and the words in its place before; a key, and Space, Delete and Clear; a heading
   * ("Recent searches", "Results for…") and the count after it, which the CSS leaves at the browser's
   * `smaller` (the heading's size over 1.2); a recent search. */
  searchQuery: { family: FONT.body, size: 40, weight: 600, spacing: 0 },
  searchPlaceholder: { family: FONT.body, size: 30, weight: 600, spacing: 0 },
  searchKey: { family: FONT.body, size: 34, weight: 700, spacing: 0 },
  searchWideKey: { family: FONT.body, size: 24, weight: 700, spacing: 0 },
  searchHeading: { family: FONT.body, size: 26, weight: 700, spacing: 0 },
  searchCount: { family: FONT.body, size: 26 / 1.2, weight: 500, spacing: 0 },
  recentChip: { family: FONT.body, size: 22, weight: 600, spacing: 0 },
  /** A title's name under its poster, in a grid (search results, a person's titles): one line of 28. */
  posterName: { family: FONT.body, size: 20, weight: 600, spacing: 0, lineHeight: 1.4 },
  /** A person's page: the initials, the name, and how many titles. */
  personHeadFace: { family: FONT.display, size: 64, weight: 800, spacing: 0 },
  personHeadName: { family: FONT.display, size: 72, weight: 800, spacing: -2 },
  personHeadCount: { family: FONT.body, size: 26, weight: 400, spacing: 0 },
  /** A side sheet: its title and the line under it; an option, its tick, its second line, what is on its right. */
  sheetTitle: { family: FONT.display, size: 44, weight: 800, spacing: -1 },
  sheetSub: { family: FONT.body, size: 22, weight: 400, spacing: 0, lineHeight: 1.4 },
  sheetOption: { family: FONT.body, size: 26, weight: 600, spacing: 0 },
  sheetTick: { family: FONT.body, size: 26, weight: 800, spacing: 0 },
  sheetOptionSub: { family: FONT.body, size: 19, weight: 500, spacing: 0 },
  sheetRight: { family: FONT.body, size: 20, weight: 600, spacing: 0 },
  /** A message ("Added to My List"). */
  toast: { family: FONT.body, size: 24, weight: 600, spacing: 0 },
  /** The top bar: a tab's name, and the time. */
  tab: { family: FONT.body, size: 28, weight: 600, spacing: 0 },
  clock: { family: FONT.body, size: 26, weight: 400, spacing: 0, tabular: true },
  /** The outlined number beside a Top 10 poster; an episode's number on its still (both drawn on a canvas). */
  rank: { family: FONT.display, size: 420, weight: 800, spacing: -14, lineHeight: 1 },
  episodeNumber: { family: FONT.display, size: 40, weight: 800, spacing: 0 },
  /** The player. Under the title: the episode's line. Above the bar: the engine's line (also the buffering
   * card's lines). Under it: the times, and a button's words. */
  playerEpisode: { family: FONT.body, size: 26, weight: 400, spacing: 0 },
  playerSwarm: { family: FONT.body, size: 22, weight: 400, spacing: 0, tabular: true },
  playerTime: { family: FONT.body, size: 24, weight: 400, spacing: 0, tabular: true },
  control: { family: FONT.body, size: 22, weight: 700, spacing: 0 },
  /** The bubble over a skip's target: the time, and whether it is downloaded. */
  scrubTime: { family: FONT.body, size: 34, weight: 700, spacing: 0, tabular: true },
  scrubNote: { family: FONT.body, size: 18, weight: 400, spacing: 0 },
  /** A subtitle's line, at the three sizes on offer; a message at the top. */
  cueSmall: { family: FONT.body, size: 30, weight: 600, spacing: 0 },
  cueMedium: { family: FONT.body, size: 40, weight: 600, spacing: 0 },
  cueLarge: { family: FONT.body, size: 52, weight: 600, spacing: 0 },
  /** The next-episode card: "Next episode in 9 s", the episode, the keys' line and a key's name in it. */
  nextLabel: { family: FONT.body, size: 22, weight: 600, spacing: 0 },
  nextName: { family: FONT.body, size: 28, weight: 700, spacing: 0 },
  note: { family: FONT.body, size: 20, weight: 400, spacing: 0 },
  kbd: { family: FONT.body, size: 18, weight: 800, spacing: 0 },
  /** The Audio & Subtitles strip: its title and the note beside it, a column's heading, an option and its tick. */
  avTitle: { family: FONT.body, size: 28, weight: 700, spacing: 0 },
  avNote: { family: FONT.body, size: 20, weight: 500, spacing: 0 },
  avHeading: { family: FONT.body, size: 18, weight: 700, spacing: 2 },
  avOption: { family: FONT.body, size: 23, weight: 600, spacing: 0 },
  avTick: { family: FONT.body, size: 23, weight: 800, spacing: 0 },
  /** The logo in the top bar (drawn on a canvas, with its reel and bar): the name, and the part of it in
   * italics. Its letters sit 0.03 of its size closer (the CSS: -0.03em). */
  logo: { family: FONT.logo, size: 42, weight: 900, spacing: -0.03 * 42, lineHeight: 1 },
  logoItalic: { family: FONT.logoItalic, size: 42, weight: 900, spacing: -0.03 * 42, lineHeight: 1 },
  /** While a title starts: the episode under its name, a line of what is happening, a racing version's
   * figures, the share downloaded after the bar, the line at the foot. */
  startEpisode: { family: FONT.display, size: 50, weight: 800, spacing: -1 },
  startStatus: { family: FONT.body, size: 28, weight: 400, spacing: 0 },
  racer: { family: FONT.body, size: 24, weight: 400, spacing: 0, tabular: true },
  startPercent: { family: FONT.body, size: 26, weight: 400, spacing: 0 },
  startFoot: { family: FONT.body, size: 22, weight: 400, spacing: 0 },
  /** Why a film cannot be played: the card's title; and a plain message's title, its words and its hint. */
  errorTitle: { family: FONT.body, size: 56, weight: 700, spacing: 0 },
  problemTitle: { family: FONT.body, size: 72, weight: 800, spacing: -1 },
  message: { family: FONT.body, size: 32, weight: 400, spacing: 0 },
  messageHint: { family: FONT.body, size: 26, weight: 400, spacing: 0 },
} as const;

/** Type drawn on a canvas, not from the atlases: outlined, with a shadow, or set among shapes (the logo). */
const DRAWN: ReadonlySet<string> = new Set(['rank', 'episodeNumber', 'logo', 'logoItalic']);

/**
 * The logo's shapes, as shares of its type size (the CSS, in em): the reel that stands for the "g" (its box,
 * how far it hangs under the baseline, the space either side), and the progress bar under the name (the
 * space above it, its height, its knob, and how much of it is played).
 */
export const LOGO = { reelWidth: 0.55, reelHeight: 0.82, reelDrop: 0.24, reelMargin: 0.01, barGap: 0.12, barHeight: 0.07, knob: 0.2, played: 0.68 } as const;

/**
 * The fonts' vertical metrics, read from the files by scripts/font-metrics.mjs. Lightning's text engine
 * needs them to place text as the browser does (on Chromium 85 it would guess them from glyph bounds).
 */
export const FONT_METRICS: Record<string, { ascender: number; descender: number; lineGap: number; unitsPerEm: number; capHeight: number; xHeight: number }> = {
  [FONT.body]: { ascender: 2132, descender: -600, lineGap: 0, unitsPerEm: 2000, capHeight: 1440, xHeight: 1080 },
  [FONT.display]: { ascender: 930, descender: -270, lineGap: 0, unitsPerEm: 1000, capHeight: 660, xHeight: 528 },
  [FONT.logo]: { ascender: 1956, descender: -510, lineGap: 0, unitsPerEm: 2000, capHeight: 1400, xHeight: 964 },
  [FONT.logoItalic]: { ascender: 1956, descender: -510, lineGap: 0, unitsPerEm: 2000, capHeight: 1400, xHeight: 940 },
};

/** The width every digit takes where figures line up (CSS's tabular-nums), as a share of the font's size:
 * the fonts' own `tnum` advance, read in the browser. The WebGL screens space digits by it (fonts/tabular.ts). */
export const FONT_TABULAR: Record<string, number> = { [FONT.body]: 0.62 };

/** Families with optical sizes (an opsz axis): the browser draws each size's own shapes, within this range. */
export const FONT_OPSZ: Record<string, [number, number]> = { [FONT.display]: [12, 96], [FONT.logo]: [9, 144], [FONT.logoItalic]: [9, 144] };

/**
 * A face of the WebGL screens' text atlases (scripts/sdf, src/tv/fonts/sdf): one family at one weight
 * and, for families with optical sizes, the size its shapes are taken from (as the browser would).
 */
export interface SdfFace {
  name: string;
  family: string;
  weight: number;
  opsz?: number;
  /** The atlas files' name, without extension. */
  file: string;
}

export function sdfFace(type: { family: string; size: number; weight: number }): SdfFace {
  const range = FONT_OPSZ[type.family];
  const opsz = range ? Math.min(range[1], Math.max(range[0], type.size)) : undefined;
  const name = `${type.family} ${type.weight}${opsz === undefined ? '' : ` ${opsz}`}`;
  const face: SdfFace = { name, family: type.family, weight: type.weight, file: name.toLowerCase().replace(/ /g, '-') };
  if (opsz !== undefined) face.opsz = opsz;
  return face;
}

/**
 * Text met only on screens opened later (a title page's cast initials, a person's page, a sheet's title, the
 * starting screen): their faces load once Home is up, not before it. Every atlas costs the TV ~150 ms to
 * read and upload; these five held Home back ~1 s (measured 2026-11-28).
 */
const LATER_TYPES: ReadonlySet<string> = new Set(['face', 'personHeadFace', 'personHeadName', 'sheetTitle', 'startEpisode']);

/** Whether a face is only needed by screens opened later (LATER_TYPES). */
export const isLaterFace = (face: SdfFace): boolean =>
  Object.entries(TYPE).every(([key, type]) => DRAWN.has(key) || sdfFace(type).name !== face.name || LATER_TYPES.has(key));

/** The faces with a tabular twin (digits one width), for types that line figures up. */
export const tabularFaceNames = (): Set<string> => new Set(Object.values(TYPE).filter((type) => 'tabular' in type).map((type) => sdfFace(type).name));

/** Every face the type tokens use, except what is drawn on a canvas (DRAWN). */
export const SDF_FACES: SdfFace[] = [
  ...new Map(
    Object.entries(TYPE)
      .filter(([key]) => !DRAWN.has(key))
      .map(([, type]) => sdfFace(type))
      .map((face) => [face.name, face] as const),
  ).values(),
];

/** A family at one optical size, as the worker registers it for drawing on a canvas. */
export interface CanvasFace {
  /** The family the font file is known by, and the name of this cut of it. */
  family: string;
  name: string;
  opsz: number;
}

/**
 * The face a canvas in the worker draws a type with: for a family with optical sizes, a face of its own
 * set to the size's shapes, so they never depend on whether the TV's engine picks them for a canvas as it
 * does for the page (a desktop Chromium does; the TV's is not known to).
 */
export function canvasFace(type: { family: string; size: number }): CanvasFace | undefined {
  const range = FONT_OPSZ[type.family];
  if (!range) return undefined;
  const opsz = Math.min(range[1], Math.max(range[0], type.size));
  return { family: type.family, name: `${type.family} opsz ${opsz}`, opsz };
}

/** The CSS font of a type drawn on a canvas in the worker. */
export function canvasFont(type: { family: string; size: number; weight: number }): string {
  return `${type.weight} ${type.size}px "${canvasFace(type)?.name ?? type.family}"`;
}

/** Every face the worker registers for its canvases. */
export const CANVAS_FACES: CanvasFace[] = [...DRAWN].map((key) => canvasFace(TYPE[key as keyof typeof TYPE])).filter((face): face is CanvasFace => face !== undefined);
/**
 * Those Home draws (its Top 10 ranks, the top bar's logo), registered before it is drawn; the others once it
 * is up. Each face reads its font file anew: all eight, with the families themselves, took the TV ~1 s
 * before Home could be drawn (measured 2026-11-28).
 */
export const FIRST_CANVAS_FACES: CanvasFace[] = CANVAS_FACES.filter((face) => (['rank', 'logo', 'logoItalic'] as const).some((key) => canvasFace(TYPE[key])?.name === face.name));

/** The weights each font file covers (variable fonts): a face registered without them would be faked bold. */
export const FONT_WEIGHTS: Record<string, string> = { [FONT.body]: '400 800', [FONT.display]: '600 800', [FONT.logo]: '900', [FONT.logoItalic]: '900' };

/** The canvas the design is drawn on. Tizen gives web apps this canvas (index.html's viewport meta says the same). */
export const CANVAS = { width: 1920, height: 1080 } as const;

export const SIZE = {
  /** Space between the screen's edges and the content. */
  gutter: 120,
  /** The top bar: its height; between its logo, its tabs and its clock; the box its logo is centred in. */
  navHeight: 112,
  navGap: 56,
  navLogoBox: 72,
  /** A tab in it: its height, its padding, the space to the next; the Search tab's icon; the line under the
   * selected tab (how thick, and how far above the tab's foot). */
  tabHeight: 56,
  tabPad: 24,
  tabsGap: 8,
  tabIcon: 30,
  tabLine: 4,
  tabLineBottom: 2,
  /** A poster tile, and the same tile widened to 16:9 when focused. */
  tileWidth: 300,
  tileHeight: 450,
  tileWideWidth: 800,
  tileGap: 16,
  /** Room for the large rank number beside a Top 10 poster. */
  rankWidth: 110,
  /** Where the rows begin, under the fixed top section. */
  rowsTop: 410,
  /** A row's title, and the space around it. */
  rowTitleHeight: 44,
  rowTitleMargin: 25,
  /** The strip of tiles sits this far into its track, leaving room for the focus ring. */
  trackInset: 8,
  /** From one row to the next. */
  rowHeight: 548,
  /** Between lines of a grid. */
  gridGap: 40,
  /** The filter chips above the rows: the strip's height, where the chips start, and one chip (the CSS's
   * 60 high inside a 2 unit border). */
  chipsHeight: 104,
  chipsTop: 18,
  chipsGap: 14,
  filterChipHeight: 60,
  filterChipPad: 26,
  filterChipBorder: 2,
  filterChipCaretGap: 10,
  /** The empty state's inset and width. */
  emptyPad: 40,
  emptyWidth: 1000,
  /** One option in a side sheet, and how many show before it scrolls. */
  sheetOptionHeight: 68,
  sheetVisibleOptions: 9,
  /** A side sheet: its width and padding; the space under its title and under the line after it. */
  sheetWidth: 640,
  sheetPadX: 56,
  sheetPadY: 72,
  sheetTitleBottom: 8,
  sheetSubBottom: 28,
  /** Its shadow: how far to the left it is cast, and how far it blurs. */
  sheetShadowOffset: 30,
  sheetShadowBlur: 80,
  /** An option: its padding and corners; between its tick, its words and what is on its right; the tick's
   * column; between its two lines; a version's dots and the space between them. */
  sheetOptionPadX: 24,
  sheetOptionPadY: 10,
  sheetOptionRadius: 14,
  sheetOptionGap: 16,
  sheetTickWidth: 28,
  sheetTwoGap: 4,
  sheetDot: 10,
  sheetDotGap: 5,
  /** A message: how far under the top it sits, its padding and corners. */
  toastTop: 80,
  toastPadX: 30,
  toastPadY: 18,
  toastRadius: 14,
  /** What arrives slides in from this far to the right (a sheet), or rises this far (a message, the hero's text). */
  slideIn: 80,
  rise: 12,
  /** Search results are smaller posters, five across, each with its name beneath. */
  searchTileWidth: 200,
  searchTileHeight: 300,
  searchColumnGap: 20,
  searchRowGap: 44,
  searchNameGap: 10,
  searchNameHeight: 28,
  /** The Search tab: where its two sides start, how wide the left one is, where the right one begins. */
  searchTop: 150,
  searchLeftWidth: 520,
  searchResultsLeft: 700,
  /** Its field (the CSS's 80 high inside a 2 unit border), and the cursor after what is typed. */
  searchFieldHeight: 80,
  searchFieldPad: 24,
  searchFieldBorder: 2,
  searchFieldRadius: 14,
  searchCursorWidth: 4,
  searchCursorHeight: 44,
  searchCursorGap: 4,
  /** Its keyboard: the space above it, a key, between keys, a key's corners, its ring when focused. */
  searchKeysTop: 26,
  searchKey: 76,
  searchKeyGap: 12,
  searchKeyRadius: 12,
  searchKeyRing: 4,
  /** Recent searches: the space above them; under a heading (theirs, and the results'); one of them
   * (the CSS's 52 high inside a filter chip's border). */
  searchRecentTop: 30,
  searchHeadingBottom: 16,
  recentChipHeight: 52,
  /** A person's page: its head (where it starts, the circle, the space to the words, the space above the
   * count), and where the titles start. */
  personHeadTop: 140,
  personHeadFace: 180,
  personHeadGap: 36,
  personCountTop: 8,
  personGridTop: 400,
  /** Title page: where its sections sit while scrolled, and their peek below the info before. */
  titleSectionsTop: 170,
  titleSectionsPeek: 880,
  seasonsHeight: 100,
  episodesHeight: 470,
  castHeight: 330,
  moreHeight: 560,
  /** Its info: where it starts and how wide it runs; how far it rises as it leaves; the space above the
   * description, the credits and the buttons; a line of credits. */
  titleInfoTop: 150,
  titleInfoWidth: 900,
  titleInfoRise: 40,
  titleDescLines: 4,
  titleBlockGap: 16,
  titlePeopleLine: 33,
  titleButtonsTop: 34,
  /** A button: its height, padding and corners; between its mark, words and smaller words; between buttons. */
  buttonHeight: 72,
  buttonPad: 30,
  buttonRadius: 14,
  buttonGap: 12,
  buttonsGap: 14,
  buttonIcon: 30,
  /** The header once scrolled: where it sits, its logo's largest box, the space to the year. */
  compactTop: 56,
  compactLogoMaxWidth: 300,
  compactLogoMaxHeight: 64,
  compactGap: 24,
  /** A section's title: the space above it, its height, the space below (the CSS: an h3's margins). */
  sectionTitleMargin: 30,
  sectionTitleHeight: 50,
  /** The season chips: the space above them and between them. */
  seasonsPad: 4,
  seasonsGap: 12,
  /** An episode: its still (16:9) and the space to the next. */
  episodeWidth: 400,
  episodeStillHeight: 225,
  episodeGap: 22,
  episodeRadius: 12,
  episodeRing: 4,
  /** On its still: the number's corner; WATCHED's corner and padding; the progress bar's inset. */
  episodeNumberLeft: 14,
  episodeNumberTop: 10,
  watchedInset: 12,
  watchedPadX: 10,
  watchedPadY: 3,
  episodeBarInset: 12,
  /** Under its still: the space above the name and under it. */
  episodeNameTop: 14,
  episodeNameBottom: 6,
  /** A person's circle: its size, the space above and below it, its ring when focused. */
  faceSize: 150,
  faceTop: 6,
  faceBottom: 12,
  faceRing: 5,
  /** A person in Cast & crew, and how many show before the row scrolls. */
  personWidth: 170,
  personGap: 28,
  personsBeforeScroll: 4,
  /** The hero's text: where it starts, and how wide it runs. */
  heroInfoTop: 112,
  heroInfoWidth: 860,
  /** The hero's backdrop, from the top right corner, and the logo's largest box. */
  heroArtWidth: 1500,
  heroArtHeight: 844,
  heroLogoMaxWidth: 480,
  heroLogoMaxHeight: 100,
  descWidth: 820,
  /** The meta line's spacing, and its quality badges. */
  metaGap: 18,
  badgeHeight: 30,
  badgePadding: 10,
  badgeBorder: 2,
  badgeRadius: 6,
  /** A widened tile's logo or name, from its bottom left corner. */
  wideInset: 28,
  wideLogoBottom: 26,
  wideNameBottom: 24,
  /** Both sit higher on Continue watching, above its progress. */
  wideBottomWithProgress: 62,
  wideLogoMaxWidth: 380,
  wideLogoMaxHeight: 110,
  /** A chip's place and padding on a poster. */
  chipInset: 10,
  chipPadX: 8,
  chipPadY: 3,
  /** Continue watching: the shade's height, padding and the progress bar. */
  progressShade: 50,
  progressPad: 16,
  progressBarGap: 8,
  progressBarHeight: 6,
  /** The focus ring: how far it sits outside the tile, and how thick it is. */
  ringOutset: 6,
  ringWidth: 4,
  ringRadius: 20,
  tileRadius: 16,
  /** The versions sheet is wider than a filter's: each line has size, sharing and health. */
  versionsSheetWidth: 820,
  /** The player's Audio & Subtitles strip: fixed rows in view, so its height never depends on the file. */
  avPadTop: 34,
  avPadBottom: 44,
  avTitleHeight: 52,
  avHeadingHeight: 44,
  avOptionHeight: 50,
  avVisibleOptions: 6,
  /** Between subtitles and whatever they sit above. */
  cueGap: 24,
  /** The player's top bar: its shade's height, where the logo or name starts, the logo's largest box, the
   * space above the episode's line. */
  playerTopHeight: 240,
  playerTopPad: 64,
  playerLogoMaxWidth: 360,
  playerLogoMaxHeight: 70,
  playerEpisodeTop: 12,
  /** Its bottom bar, from the screen's foot up: the space under the buttons, a button (its height and
   * padding), the space above the buttons, above the times, above the bar; and how far the shade rises
   * above it all. */
  playerBottomPad: 64,
  controlHeight: 60,
  controlPad: 24,
  controlsTop: 22,
  timesTop: 16,
  swarmBottom: 18,
  swarmGap: 28,
  playerShadeRise: 220,
  /** The bar (taller while focus is on it), its knob and the ring around it, and the mark at a skip's target. */
  barHeight: 8,
  barFocusedHeight: 12,
  barRadius: 4,
  knobSize: 26,
  knobRing: 6,
  ghostWidth: 4,
  ghostOutset: 6,
  /** The bubble over a skip's target: how far above the bar's foot, its padding and corners. */
  bubbleBottom: 34,
  bubblePadX: 18,
  bubblePadY: 12,
  bubbleRadius: 12,
  /** The pause mark in the middle of the picture. */
  pauseSize: 140,
  pauseIcon: 64,
  /** A subtitle's line: how far above the screen's foot (higher while the bar shows), its padding and corners. */
  cueBottom: 120,
  cueBottomOverBar: 330,
  cuePadX: 16,
  cuePadY: 6,
  cueRadius: 6,
  /** The buffering card and its spinner. */
  bufferingWidth: 760,
  bufferingPadX: 44,
  bufferingPadY: 36,
  bufferingRadius: 20,
  bufferingLineTop: 12,
  spinnerSize: 64,
  spinnerBorder: 6,
  spinnerBottom: 20,
  /** The next-episode card: where it sits, its picture, its padding, the spaces between its lines, and a
   * key's name in its last line. */
  nextBottom: 120,
  nextWidth: 520,
  nextRadius: 16,
  nextImageHeight: 240,
  nextPadTop: 18,
  nextPadX: 22,
  nextPadBottom: 22,
  nextNameTop: 6,
  nextNameBottom: 14,
  nextKeysTop: 14,
  kbdPadX: 8,
  kbdPadY: 2,
  kbdMinWidth: 34,
  kbdRadius: 6,
  /** The player's episodes, in a sheet from the foot: its padding and the space under its title. */
  episodesSheetPadTop: 40,
  episodesSheetPadBottom: 70,
  episodesSheetTitleBottom: 20,
  /** The Audio & Subtitles strip: between its columns; an option's padding, corners, tick and the space
   * after it; the space before the note beside the title, and above a column's note. */
  avColumnGap: 40,
  avOptionPad: 18,
  avOptionRadius: 10,
  avTickWidth: 28,
  avTickGap: 16,
  avNoteLeft: 14,
  avTrackNoteTop: 8,
  avLine: 1,
  /** While a title starts. Its backdrop: how far it is blurred. Its words: where they start and how wide
   * they run; the space above the episode's line (when the name's own margin is not larger) and above
   * each line of what is happening. */
  startBlur: 6,
  startInfoTop: 200,
  startInfoWidth: 1100,
  startEpisodeTop: 8,
  startStatusTop: 18,
  /** The versions racing: the space above them and between them; one of them (its height, padding and
   * corners, the line around the winner); its columns (name, peers, speed; the meter takes the rest) and
   * the space between them; its meter, and how far the mark of the speed it needs reaches beyond it. */
  racersTop: 40,
  racersGap: 14,
  racerHeight: 64,
  racerPad: 24,
  racerRadius: 14,
  racerLine: 2,
  racerNameWidth: 420,
  racerPeersWidth: 120,
  racerSpeedWidth: 150,
  racerColumnGap: 24,
  meterHeight: 10,
  meterMarkWidth: 3,
  meterMarkOutset: 8,
  /** The bar of the first minutes downloading: the space above it, its width, the space to the figure. */
  startBarTop: 44,
  startBarWidth: 640,
  startBarGap: 24,
  /** The line at the foot: how far above the screen's foot it ends. */
  startFootBottom: 90,
  /** Why a film cannot be played: the card's side padding, the space under its title and above each line. */
  errorPadX: 160,
  errorTitleBottom: 20,
  errorLineTop: 12,
  /** A plain message: its padding, the space under its title and above its hint. */
  messagePadX: 120,
  messagePadY: 96,
  messageTitleBottom: 24,
  messageHintTop: 16,
} as const;

/** Derived sizes: computed, never typed in. */
export const LAYOUT = {
  tileStep: SIZE.tileWidth + SIZE.tileGap,
  /** How far the tiles after a widened one move aside. */
  wideExtra: SIZE.tileWideWidth - SIZE.tileWidth,
  rankedStep: SIZE.rankWidth + SIZE.tileWidth + SIZE.tileGap,
  trackHeight: SIZE.trackInset + SIZE.tileHeight + 32,
  rowTitleBlock: SIZE.rowTitleHeight + 2 * SIZE.rowTitleMargin,
  /** A grid's first line has the title; the others are tiles only. */
  gridFirstHeight: SIZE.rowTitleHeight + 2 * SIZE.rowTitleMargin + SIZE.trackInset + SIZE.tileHeight + SIZE.gridGap,
  gridLineHeight: SIZE.trackInset + SIZE.tileHeight + SIZE.gridGap,
  /** From one line of search results to the next. */
  /** A title page's sections slide up by this much when focus leaves the info. */
  titleSectionsDrop: SIZE.titleSectionsPeek - SIZE.titleSectionsTop,
  /** A section's content starts this far under its top. */
  sectionContentTop: 2 * SIZE.sectionTitleMargin + SIZE.sectionTitleHeight,
  searchRowStep: SIZE.searchTileHeight + SIZE.searchNameGap + SIZE.searchNameHeight + SIZE.searchRowGap,
  /** From one search result to the next along a line. */
  searchTileStep: SIZE.searchTileWidth + SIZE.searchColumnGap,
  /** From one key of the search keyboard to the next; Space, Delete and Clear are each two keys wide. */
  searchKeyStep: SIZE.searchKey + SIZE.searchKeyGap,
  searchWideKey: 2 * SIZE.searchKey + SIZE.searchKeyGap,
  episodeStep: SIZE.episodeWidth + SIZE.episodeGap,
  personStep: SIZE.personWidth + SIZE.personGap,
  /** A person's titles: big posters with names, one line to the next. */
  personGridStep: SIZE.tileHeight + SIZE.searchNameGap + SIZE.searchNameHeight + SIZE.gridGap,
  avStripHeight: SIZE.avPadTop + SIZE.avTitleHeight + SIZE.avHeadingHeight + SIZE.avVisibleOptions * SIZE.avOptionHeight + SIZE.avPadBottom,
  avCueBottom: SIZE.avPadTop + SIZE.avTitleHeight + SIZE.avHeadingHeight + SIZE.avVisibleOptions * SIZE.avOptionHeight + SIZE.avPadBottom + SIZE.cueGap,
} as const;

/** The CSS custom property holding one design unit for the current canvas. */
export const UNIT = '--u';

/** A length of `n` design units, for inline styles. */
export const u = (n: number): string => `calc(${n} * var(${UNIT}))`;

/** Every token as a CSS custom property, plus the unit itself: fit the canvas, keep its proportions. */
export function designProperties(): Record<string, string> {
  const colours = Object.fromEntries(Object.entries(COLOR).map(([name, rgba]) => [`--${name.replace(/[A-Z0-9]/g, (c) => `-${c.toLowerCase()}`)}`, cssColor(rgba)]));
  return {
    ...colours,
    '--ease': EASE,
    [UNIT]: `min(calc(100vw / ${CANVAS.width}), calc(100vh / ${CANVAS.height}))`,
    '--canvas-w': u(CANVAS.width),
    '--canvas-h': u(CANVAS.height),
    '--gutter': u(SIZE.gutter),
    '--tile-w': u(SIZE.tileWidth),
    '--tile-h': u(SIZE.tileHeight),
    '--tile-wide-w': u(SIZE.tileWideWidth),
    '--tile-gap': u(SIZE.tileGap),
    '--rank-w': u(SIZE.rankWidth),
    '--rows-top': u(SIZE.rowsTop),
    '--row-title-h': u(SIZE.rowTitleHeight),
    '--row-title-margin': u(SIZE.rowTitleMargin),
    '--track-inset': u(SIZE.trackInset),
    '--track-h': u(LAYOUT.trackHeight),
    '--grid-gap': u(SIZE.gridGap),
    '--sheet-option-h': u(SIZE.sheetOptionHeight),
    '--search-tile-w': u(SIZE.searchTileWidth),
    '--search-tile-h': u(SIZE.searchTileHeight),
    '--search-col-gap': u(SIZE.searchColumnGap),
    '--search-row-gap': u(SIZE.searchRowGap),
    '--search-name-gap': u(SIZE.searchNameGap),
    '--search-name-h': u(SIZE.searchNameHeight),
    '--title-sections-top': u(SIZE.titleSectionsTop),
    '--episode-w': u(SIZE.episodeWidth),
    '--episode-still-h': u(SIZE.episodeStillHeight),
    '--episode-gap': u(SIZE.episodeGap),
    '--person-w': u(SIZE.personWidth),
    '--person-gap': u(SIZE.personGap),
    '--av-pad-top': u(SIZE.avPadTop),
    '--av-pad-bottom': u(SIZE.avPadBottom),
    '--av-title-h': u(SIZE.avTitleHeight),
    '--av-heading-h': u(SIZE.avHeadingHeight),
    '--av-option-h': u(SIZE.avOptionHeight),
    '--av-list-h': u(SIZE.avVisibleOptions * SIZE.avOptionHeight),
    '--av-strip-h': u(LAYOUT.avStripHeight),
    '--av-cue-bottom': u(LAYOUT.avCueBottom),
  };
}

/** Puts the tokens on the page, before anything is drawn. */
export function applyDesign(root: HTMLElement): void {
  for (const [name, value] of Object.entries(designProperties())) root.style.setProperty(name, value);
}
