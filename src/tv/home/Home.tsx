/** @jsxImportSource @solidtv/solid */
// Home on the WebGL screens: the same rows as the DOM screens (homeRows), from what this TV watches,
// lists and likes.
import { createSignal, onCleanup } from 'solid-js';
import type { Catalog, TitleCard } from '../../shared/catalog/catalog';
import { badgeTarget, badgesFrom } from '../../ui/browse/describe';
import { homeRows } from '../../ui/browse/rows';
import type { History } from '../../ui/history/history';
import { progressOf } from '../../ui/history/progress';
import type { Library } from '../../ui/library/library';
import type { Hint } from '../images/hint';
import { Rows } from './Rows';

export interface HomeProps {
  catalog: Pick<Catalog, 'list' | 'streams'>;
  history: Pick<History, 'continueWatching'>;
  library: Pick<Library, 'myList' | 'likes' | 'onChange'>;
  image(url: string, hint?: Hint): string;
  prepare?: (srcs: string[]) => void;
  onOpen(card: TitleCard): void;
}

export function Home(props: HomeProps) {
  const watching = props.history.continueWatching();
  const [kept, setKept] = createSignal([...props.library.myList(), ...props.library.likes()]);
  onCleanup(props.library.onChange(() => setKept([...props.library.myList(), ...props.library.likes()])));
  // Quality badges: one version lookup per title for the session.
  const badges = new Map<string, Promise<string[]>>();
  const badgesOf = (card: TitleCard): Promise<string[]> => {
    let found = badges.get(card.id);
    if (!found) {
      found = props.catalog.streams(badgeTarget(card)).then(badgesFrom);
      badges.set(card.id, found);
    }
    return found;
  };
  const progress = (card: TitleCard) => {
    const entry = watching.find((e) => e.card.id === card.id);
    return entry ? progressOf(entry) : undefined;
  };
  return (
    <Rows
      rows={() => homeRows(props.catalog, { watching: watching.map((e) => e.card), kept: kept() })}
      progressOf={progress}
      badgesOf={badgesOf}
      kindChips
      image={props.image}
      prepare={props.prepare}
      onOpen={props.onOpen}
      onUp={() => {}}
    />
  );
}
