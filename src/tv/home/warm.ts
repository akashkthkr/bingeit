// Home's first lists, asked for as the worker starts: they come over the network while the fonts load, and
// Home finds them waiting (the catalog remembers each list asked for), each row's titles already drawn from
// it. The same rows as Home's own, from what this TV watches and keeps: those on its first screen and the
// next one's. The others wait until Home is drawn (Home.tsx): asked for now, they came in while it was being
// made, parsed on the same thread.
import type { Catalog, TitleCard } from '../../shared/catalog/catalog';
import { homeRows } from '../../ui/browse/rows';
import { createHistory } from '../../ui/history/history';
import { createLibrary } from '../../ui/library/library';
import { FIRST_ROWS } from './making';

/** `items`: the page's storage as it came with the worker's start, only read here. Gives each row's titles
 * by its id once its list is in, as the row itself makes them from the list (its `load`). */
export function warmHome(catalog: Pick<Catalog, 'list'>, items: Record<string, string>): ReadonlyMap<string, TitleCard[]> {
  const storage = { getItem: (key: string) => items[key] ?? null } as Storage;
  const library = createLibrary(storage);
  const taste = { watching: createHistory(storage).continueWatching().map((entry) => entry.card), kept: [...library.myList(), ...library.likes()] };
  const warmed = new Map<string, TitleCard[]>();
  // A list that fails is asked for again when Home needs it.
  for (const row of homeRows(catalog, taste).slice(0, FIRST_ROWS)) row.load?.().then((list) => void warmed.set(row.id, list), () => {});
  return warmed;
}
