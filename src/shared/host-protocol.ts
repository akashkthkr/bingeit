// Messages between the page and the worker that draws the screens (docs/tv-rendering.md). The page is a
// thin host: it hands over the canvas, forwards the remote, keeps storage and Tizen's APIs, and later
// places the video and the YouTube player where the worker says. The worker runs the app.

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

export type ToWorker = InitMessage | KeyMessage;

/** The worker wrote to storage; the page writes it to localStorage. `null` removes the key. */
export interface StorageMessage {
  type: 'storage';
  key: string;
  value: string | null;
}

export type ToHost = StorageMessage;
