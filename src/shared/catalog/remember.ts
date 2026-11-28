// Each list is fetched once per launch and shared: Home's top films are also the Movies tab's first two
// rows, so a tab's first screen is there the moment it opens, and the TV parses each list once.
import type { Catalog, TitleCard } from './catalog';

export function rememberLists<C extends Pick<Catalog, 'list'>>(catalog: C): C {
  const asked = new Map<string, Promise<TitleCard[]>>();
  const list: Catalog['list'] = (kind, id, options = {}) => {
    const key = JSON.stringify([kind, id, options]);
    let found = asked.get(key);
    if (!found) {
      found = catalog.list(kind, id, options);
      asked.set(key, found);
      // One that failed is asked for again next time.
      found.catch(() => asked.delete(key));
    }
    return found;
  };
  return { ...catalog, list };
}
