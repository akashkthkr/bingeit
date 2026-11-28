// Images fetched before the page shows them (docs/loading.md): a widened tile's backdrop starts loading
// when focus pauses on it; at each rest the titles one key away are fetched and decoded, and the small
// backdrop of every title in reach is fetched. The page then finds them in the browser's cache. The most
// recent are held; older ones are let go, which also stops a download still under way.

export interface Preloaded {
  src: string;
  /** False while it is still downloading. */
  complete?: boolean;
  decode?(): Promise<void>;
  onload?: ((...args: never[]) => unknown) | null;
  onerror?: ((...args: never[]) => unknown) | null;
}

export interface Preloader {
  /** Fetches and decodes these, behind whatever is already loading: for the few the next key shows. */
  ahead(urls: Array<string | undefined>): void;
  /** Fetches these and no more, a few at a time, in place of any still waiting from the last call: for the
   * many a later key may show. Decoded copies are large (0.5 MB for a small backdrop), and a TV's room for
   * them is small: decoding dozens at once pushes out the pictures on screen. */
  fetch(urls: Array<string | undefined>): void;
  /** Fetches and decodes these first: every other download still under way is stopped, so they get the
   * whole connection (four backdrops loading for the next moves would otherwise share it). */
  now(urls: Array<string | undefined>): void;
}

/** About two rests' worth: the focused title, those one key away in full (three images each), and the
 * small backdrop of every title in reach (some sixty). */
export const HELD_IMAGES = 128;
/** How many of the images that are only fetched download at once. */
export const FETCH_LANES = 4;

export function createPreloader(make: () => Preloaded = () => new Image(), keep = HELD_IMAGES): Preloader {
  const held = new Map<string, Preloaded>();
  const decoded = new Set<string>();
  /** Those only fetched: still downloading, and still to start. */
  const flying = new Set<Preloaded>();
  let waiting: string[] = [];
  const drop = (url: string, image: Preloaded) => {
    image.src = '';
    held.delete(url);
    decoded.delete(url);
    flying.delete(image);
  };
  const trim = () => {
    for (const [url, image] of held) {
      if (held.size <= keep) break;
      drop(url, image);
    }
  };
  /** Holds an image as the most recent, starting its download if it is new. */
  const hold = (url: string): Preloaded => {
    let image = held.get(url);
    held.delete(url);
    if (!image) {
      image = make();
      image.src = url;
    }
    held.set(url, image);
    return image;
  };
  const pump = () => {
    while (flying.size < FETCH_LANES && waiting.length > 0) {
      const url = waiting.shift() as string;
      if (held.has(url)) continue; // asked for in full meanwhile
      const image = hold(url);
      flying.add(image);
      // One stopped meanwhile has left its lane already.
      image.onload = image.onerror = () => void (flying.delete(image) && pump());
    }
    trim();
  };
  const ahead = (urls: Array<string | undefined>) => {
    for (const url of urls) {
      if (url === undefined) continue;
      const image = hold(url);
      if (decoded.has(url)) continue;
      decoded.add(url);
      // Off the page's thread, where the engine can. A failure shows when the page asks.
      image.decode?.().catch(() => undefined);
    }
    trim();
  };
  return {
    ahead,
    fetch(urls) {
      const wanted = [...new Set(urls.filter((url): url is string => url !== undefined))];
      waiting = wanted.filter((url) => !held.has(url));
      for (const url of wanted) if (held.has(url)) hold(url); // still wanted: the most recent
      pump();
    },
    now(urls) {
      waiting = [];
      for (const [url, image] of held) if (image.complete === false && !urls.includes(url)) drop(url, image);
      ahead(urls);
    },
  };
}
