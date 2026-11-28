// Images fetched and decoded before the page shows them (docs/loading.md): a widened tile's backdrop
// starts loading when focus pauses on it, and the titles one key away are readied at each rest. The page
// then finds them in the browser's cache. The most recent are held; older ones are let go, which also
// stops a download still under way.

export interface Preloaded {
  src: string;
  /** False while it is still downloading. */
  complete?: boolean;
  decode?(): Promise<void>;
}

export interface Preloader {
  /** Fetches these, behind whatever is already loading. */
  ahead(urls: Array<string | undefined>): void;
  /** Fetches these first: every other download still under way is stopped, so they get the whole
   * connection (four backdrops loading for the next moves would otherwise share it). */
  now(urls: Array<string | undefined>): void;
}

/** About two rests' worth: the focused title, those one key away in full (three images each), and the
 * small backdrop of every title in reach (some forty). */
export const HELD_IMAGES = 128;

export function createPreloader(make: () => Preloaded = () => new Image(), keep = HELD_IMAGES): Preloader {
  const held = new Map<string, Preloaded>();
  const drop = (url: string, image: Preloaded) => {
    image.src = '';
    held.delete(url);
  };
  const ahead = (urls: Array<string | undefined>) => {
    for (const url of urls) {
      if (url === undefined) continue;
      let image = held.get(url);
      held.delete(url); // asked for again: the most recent
      if (!image) {
        image = make();
        image.src = url;
        // Decoded ahead too, off the page's thread, where the engine can. A failure shows when the page asks.
        image.decode?.().catch(() => undefined);
      }
      held.set(url, image);
    }
    for (const [url, image] of held) {
      if (held.size <= keep) break;
      drop(url, image);
    }
  };
  return {
    ahead,
    now(urls) {
      for (const [url, image] of held) if (image.complete === false && !urls.includes(url)) drop(url, image);
      ahead(urls);
    },
  };
}
