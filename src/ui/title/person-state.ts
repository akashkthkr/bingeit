// A person's titles, apart from how they are drawn: what is loaded, which title focus is on, what each
// key does. Shared by the DOM screen (PersonPage.tsx) and the WebGL one (src/tv/title/PersonPage.tsx).
import { createSignal, onMount } from 'solid-js';
import type { Catalog, TitleCard } from '../../shared/catalog/catalog';
import type { Action } from '../remote/keys';
import type { Person } from './model';

/** Their films and series stand five across. */
export const PERSON_COLUMNS = 5;

export interface PersonStateProps {
  catalog: Pick<Catalog, 'person'>;
  person: Person;
  onOpen(card: TitleCard): void;
  onBack(): void;
}

export function createPersonState(props: PersonStateProps) {
  const [titles, setTitles] = createSignal<TitleCard[] | undefined>(undefined);
  const [at, setAt] = createSignal(0);
  onMount(() => {
    props.catalog.person(props.person.name).then(setTitles, () => setTitles([]));
  });
  return {
    /** Their titles; undefined while they are being found. */
    titles,
    /** The title focus is on. */
    titleAt: at,
    /** The line of titles focus is on. */
    line: () => Math.floor(at() / PERSON_COLUMNS),
    /** "12 titles", under the name. */
    count(): string {
      const list = titles();
      return list ? `${list.length} ${list.length === 1 ? 'title' : 'titles'}` : 'Finding titles…';
    },
    /** What stands in the titles' place when none were found. */
    none: (): string | undefined => (titles()?.length === 0 ? `No films or series found for ${props.person.name}.` : undefined),
    /** A key from the remote, while the page has it. */
    key(action: Action): void {
      const n = titles()?.length ?? 0;
      const i = at();
      if (action === 'back') props.onBack();
      else if (action === 'left' && i % PERSON_COLUMNS > 0) setAt(i - 1);
      else if (action === 'right' && i % PERSON_COLUMNS < PERSON_COLUMNS - 1 && i < n - 1) setAt(i + 1);
      else if (action === 'up' && i >= PERSON_COLUMNS) setAt(i - PERSON_COLUMNS);
      else if (action === 'down' && i + PERSON_COLUMNS < n) setAt(i + PERSON_COLUMNS);
      else if (action === 'select' && n > 0) props.onOpen((titles() as TitleCard[])[i] as TitleCard);
    },
  };
}
