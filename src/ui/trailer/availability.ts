// Which trailers play on this TV. YouTube refuses some outside its own app (error 150: the owner
// forbids embedding, often an age-restricted trailer): the screens find out the first time one is
// tried, and from then on that title shows no Trailer button and no preview, unless it has another.
import { createContext, createSignal } from 'solid-js';

export const STORE_KEY = 'bingeit.unplayableTrailers';
/** Failures kept on the TV, newest last. */
const LIMIT = 500;

export interface TrailerAvailability {
  /** The title's first trailer not known to fail; undefined when it has none left. */
  usable(card: { trailers?: string[] | undefined }): string | undefined;
  markUnplayable(id: string): void;
}

function load(storage: Pick<Storage, 'getItem'>): string[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(STORE_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function createTrailerAvailability(storage: Pick<Storage, 'getItem' | 'setItem'>): TrailerAvailability {
  const [failed, setFailed] = createSignal(load(storage));
  return {
    usable: (card) => card.trailers?.find((id) => !failed().includes(id)),
    markUnplayable(id) {
      if (failed().includes(id)) return;
      const next = [...failed(), id].slice(-LIMIT);
      setFailed(next);
      storage.setItem(STORE_KEY, JSON.stringify(next));
    },
  };
}

/** Without the app around it: every title's first trailer, nothing remembered. */
export const firstTrailer: TrailerAvailability = { usable: (card) => card.trailers?.[0], markUnplayable: () => {} };

export const Trailers = createContext<TrailerAvailability>(firstTrailer);
