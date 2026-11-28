// Home's lists, asked for as the worker starts: they come over the network while the fonts load, and
// Home finds them waiting (the catalog remembers each list asked for). The same rows as Home's own, from
// what this TV watches and keeps.
import type { Catalog } from '../../shared/catalog/catalog';
import { homeRows } from '../../ui/browse/rows';
import { createHistory } from '../../ui/history/history';
import { createLibrary } from '../../ui/library/library';

/** `items`: the page's storage as it came with the worker's start, only read here. */
export function warmHome(catalog: Pick<Catalog, 'list'>, items: Record<string, string>): void {
  const storage = { getItem: (key: string) => items[key] ?? null } as Storage;
  const library = createLibrary(storage);
  const taste = { watching: createHistory(storage).continueWatching().map((entry) => entry.card), kept: [...library.myList(), ...library.likes()] };
  // A list that fails is asked for again when Home needs it.
  for (const row of homeRows(catalog, taste)) row.load?.().catch(() => {});
}
