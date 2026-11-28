// Messages between the page and the worker (docs/tv-rendering.md). The page runs the app's shell: the top
// bar, the title page, search, the player. The worker draws what must never miss a frame, the browse tabs
// (the top section and the rows), on a canvas under the page, and has the remote while focus is in them.
import type { TitleCard } from './catalog/catalog';

/** The tabs the worker draws. */
export type BrowseTabId = 'home' | 'movies' | 'tv' | 'anime' | 'mylist';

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

/** Which tab to draw (none while another screen covers the canvas) and whether it has the remote. */
export interface ShowMessage {
  type: 'show';
  tab: BrowseTabId | null;
  keys: boolean;
  /** localStorage, when the page has changed it since it last sent it (what is watched and kept). */
  storage?: Record<string, string>;
}

/** A list of choices the worker asks the page to offer in a sheet (a filter chip's). */
export interface SheetAsk {
  title: string;
  sub: string;
  options: Array<{ value: string | number | null; label: string; right?: string }>;
  /** The choice ticked now. */
  current: string | number | null;
}

/** The choice picked in the sheet (which may itself be "none": null). */
export interface SheetAnswer {
  picked: string | number | null;
}

/** The sheet the worker asked for was answered, or closed without a choice. */
export interface AnswerMessage {
  type: 'answer';
  answer?: SheetAnswer;
}

export type ToWorker = InitMessage | KeyMessage | ShowMessage | AnswerMessage;

/** The worker wrote to storage; the page writes it to localStorage. `null` removes the key. */
export interface StorageMessage {
  type: 'storage';
  key: string;
  value: string | null;
}

/** What happens in a tab that the page acts on: focus leaving upwards, a title chosen, Home having its first
 * row, a chip's choices to offer, where a trailer preview plays (nowhere, once focus moves on). */
/** Where a trailer preview plays: over the widened tile of the title focus has rested on (design units). */
export interface PreviewSpot {
  card: TitleCard;
  x: number;
  y: number;
  /** Continue watching: the time left and how far in, drawn over the preview as on the tile. */
  progress?: { label: string; fraction: number };
}

export type SurfaceEvent = { type: 'up' } | { type: 'open'; card: TitleCard } | { type: 'resume'; card: TitleCard } | { type: 'ready' } | { type: 'sheet'; sheet: SheetAsk } | { type: 'preview'; spot?: PreviewSpot };

export type ToHost = StorageMessage | SurfaceEvent;
