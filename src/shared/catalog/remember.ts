// Each list is fetched once per launch and shared: Home's top films are also the Movies tab's first two
// rows, so a tab's first screen is there the moment it opens, and the TV parses each list once.
// A title's details and versions are kept too, the most recent few: Home looks up the versions of the title
// focus settles on (its badges) and readies its details then, so its page opens with them already there.
import type { Catalog, TitleCard } from './catalog';

/** Titles whose details, and targets whose versions, are kept. */
export const KEPT_TITLES = 40;

/** `fetch` once per key, keeping the last `limit` (most recently asked for kept longest); a failure is
 * asked for again next time. */
function keep<A, R>(limit: number, keyOf: (arg: A) => string, fetch: (arg: A) => Promise<R>): (arg: A) => Promise<R> {
  const kept = new Map<string, Promise<R>>();
  return (arg) => {
    const key = keyOf(arg);
    const found = kept.get(key) ?? fetch(arg);
    kept.delete(key);
    kept.set(key, found);
    if (kept.size > limit) kept.delete(kept.keys().next().value as string);
    found.catch(() => kept.get(key) === found && kept.delete(key));
    return found;
  };
}

type Remembered = Pick<Catalog, 'list'> & Partial<Pick<Catalog, 'detail' | 'streams'>>;

export function rememberLists<C extends Remembered>(catalog: C): C {
  const list = keep(Infinity, ([kind, id, options = {}]: Parameters<Catalog['list']>) => JSON.stringify([kind, id, options]), ([kind, id, options = {}]) => catalog.list(kind, id, options));
  const out: C = { ...catalog, list: (kind: Parameters<Catalog['list']>[0], id: string, options?: { genre?: string }) => list([kind, id, options]) };
  const titleKey = (title: { kind: string; id: string }) => `${title.kind}/${title.id}`;
  if (catalog.detail) out.detail = keep(KEPT_TITLES, titleKey, (title: TitleCard) => (catalog.detail as Catalog['detail'])(title));
  if (catalog.streams) out.streams = keep(KEPT_TITLES, titleKey, (target: Parameters<Catalog['streams']>[0]) => (catalog.streams as Catalog['streams'])(target));
  return out;
}
