// Messages between the page and the worker (docs/tv-rendering.md). The page decides which screen is on top
// and still draws some itself (the top bar, the player). The worker draws the others on a canvas under the
// page (the tabs, a title's page, a person's titles) and has the remote while focus is in one of them.
import type { TitleCard, TitleDetail } from './catalog/catalog';
import type { PlayRequest } from './play';

/** The tabs the worker draws. */
export type BrowseTabId = 'search' | 'home' | 'movies' | 'tv' | 'anime' | 'mylist';

/** Everything the worker needs to start: the screen's canvas and what only the page can read. */
export interface InitMessage {
  type: 'init';
  canvas: OffscreenCanvas;
  /** The screen's size in pixels: the app draws on a 1920x1080 design canvas scaled to it. */
  screen: { width: number; height: number };
  /** localStorage as it was at start; the worker keeps its own copy and sends writes back. */
  storage: Record<string, string>;
  /** Font family -> a URL the worker can load (blob URLs: package files are the page's to read). */
  fonts: Record<string, string>;
  /** The text atlases (src/tv/fonts/sdf): file name -> a URL the worker can load. */
  atlases: Record<string, string>;
  /**
   * Images through the engine's pass-through (/img): in a desktop browser, where the posters' host sends
   * no CORS header and a worker may not read them. The TV's access policy lets the worker read them
   * directly, which keeps the engine's share of the TV's CPU for streaming.
   */
  imagesThroughEngine: boolean;
  /** A development build: dev remote, frame probe. */
  dev: boolean;
}

/** A key from the remote, as the page received it. */
export interface KeyMessage {
  type: 'key';
  keyCode: number;
  up: boolean;
}

/** A browse tab: made when first shown, and kept. */
export interface TabScreen {
  kind: 'tab';
  tab: BrowseTabId;
}

/** A title's page, stacked over the tabs: kept under its key, with where focus was, until the page drops it. */
export interface TitleScreen {
  kind: 'title';
  key: string;
  card: TitleCard;
  /** The connection's speed, for choosing a version. */
  bandwidthBps: number;
}

/** A person's titles, stacked like a title's page: kept under its key until the page drops it. */
export interface PersonScreen {
  kind: 'person';
  key: string;
  person: { name: string; role: 'Director' | 'Actor' };
}

/** A screen stacked over the tabs. */
export type StackedScreen = TitleScreen | PersonScreen;

/** A screen the worker draws. */
export type ScreenAsk = TabScreen | StackedScreen;

/** What tells one screen from another: a tab's name, a stacked screen's key. */
export const screenId = (screen: ScreenAsk): string => (screen.kind === 'tab' ? screen.tab : screen.key);

/** Which screen to draw (none while one of the page's covers the canvas) and whether it has the remote. */
export interface ShowMessage {
  type: 'show';
  screen: ScreenAsk | null;
  keys: boolean;
  /** localStorage, when the page has changed it since it last sent it (what is watched and kept). */
  storage?: Record<string, string>;
}

/** A list of choices a screen the worker draws offers in a sheet, drawn by the worker over it (a filter
 * chip's, a title's versions). */
export interface SheetAsk {
  title: string;
  sub: string;
  options: Array<{
    value: string | number | null;
    label: string;
    right?: string;
    /** A second, muted line under the label. */
    sub?: string;
    /** Listed but not to be picked: OK on it says why (its `sub`). */
    off?: boolean;
    /** A version: its size and how many share it, and one to four dots for how well. */
    detail?: string;
    dots?: number;
  }>;
  /** The choice ticked now. */
  current: string | number | null;
  /** Wider than a filter's sheet (design units). */
  width?: number;
  /** Over the video: no dimming behind it, and a see-through sheet. */
  overVideo?: boolean;
}

/** The choice picked in a sheet (which may itself be "none": null), or what the page answers the worker
 * with ("play", from the full trailer). */
export interface SheetAnswer {
  picked: string | number | null;
}

/** What the worker asked the page for (the full trailer) was answered, or closed without an answer. */
export interface AnswerMessage {
  type: 'answer';
  answer?: SheetAnswer;
}

/** The page dropped a stacked screen (Back from it): the worker forgets it. */
export interface DropMessage {
  type: 'drop';
  key: string;
}

/** Whether the trailer preview the worker asked for is playing now: what covers it gives way. */
export interface PreviewingMessage {
  type: 'previewing';
  on: boolean;
}

export type ToWorker = InitMessage | KeyMessage | ShowMessage | AnswerMessage | DropMessage | PreviewingMessage;

/** The worker wrote to storage; the page writes it to localStorage. `null` removes the key. */
export interface StorageMessage {
  type: 'storage';
  key: string;
  value: string | null;
}

/** What happens in a tab that the page acts on: focus leaving upwards, a title chosen, Home having its first
 * row, where a trailer preview plays (nowhere, once focus moves on). */
/** Where a trailer preview plays: over the widened tile of the title focus has rested on (design units). */
export interface PreviewSpot {
  card: TitleCard;
  x: number;
  y: number;
  /** A title page's: the whole screen, under the canvas, which stops drawing its backdrop while it plays. */
  backdrop?: true;
  /** Continue watching: the time left and how far in, drawn over the preview as on the tile. */
  progress?: { label: string; fraction: number };
}

export type SurfaceEvent =
  | { type: 'up' }
  | { type: 'open'; card: TitleCard }
  | { type: 'resume'; card: TitleCard }
  | { type: 'ready' }
  | { type: 'preview'; spot?: PreviewSpot }
  // From a title's page: Back (from a person's titles too); something to play; a person's titles; the full
  // trailer, answered with "play" when its Play button is pressed.
  | { type: 'back' }
  | { type: 'play'; request: PlayRequest }
  | { type: 'person'; person: { name: string; role: 'Director' | 'Actor' } }
  | { type: 'trailer'; title: TitleDetail; playLabel: string };

export type ToHost = StorageMessage | SurfaceEvent;
