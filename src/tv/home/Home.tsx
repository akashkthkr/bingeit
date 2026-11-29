/** @jsxImportSource @solidtv/solid */
// Home on the WebGL screens: the same rows as the DOM screens (homeRows), from what this TV watches,
// lists and likes.
import { createMemo, createSignal } from 'solid-js';
import type { Catalog, TitleCard } from '../../shared/catalog/catalog';
import type { RowSpec } from '../../ui/browse/BrowseTab';
import { homeRows } from '../../ui/browse/rows';
import type { History } from '../../ui/history/history';
import { progressOf } from '../../ui/history/progress';
import type { Library } from '../../ui/library/library';
import type { Hint } from '../images/hint';
import { badgeLookup } from '../browse/badges';
import { FIRST_ROWS } from './making';
import { Rows, type RowsProps } from './Rows';

export interface HomeProps {
  catalog: Pick<Catalog, 'list' | 'streams'>;
  /** What this TV watches, keeps and likes, as the page last sent it. */
  history(): Pick<History, 'continueWatching'>;
  library(): Pick<Library, 'myList' | 'likes'>;
  /** The titles of the rows whose lists came before Home was made, by row (warm.ts). */
  warmed?: ReadonlyMap<string, TitleCard[]> | undefined;
  image(url: string, hint?: Hint): string;
  prepare?: (srcs: string[]) => void;
  /** False while focus is elsewhere (the top bar, another screen). */
  enabled?(): boolean;
  onReady?(): void;
  onPreview?: RowsProps['onPreview'];
  onUp(): void;
  onOpen(card: TitleCard): void;
  onResume?(card: TitleCard): void;
}

export function Home(props: HomeProps) {
  const watching = createMemo(() => props.history().continueWatching());
  const kept = createMemo(() => [...props.library().myList(), ...props.library().likes()]);
  const badgesOf = badgeLookup(props.catalog);
  const progress = (card: TitleCard) => {
    const entry = watching().find((e) => e.card.id === card.id);
    return entry ? progressOf(entry) : undefined;
  };
  // Until its first screen is drawn, only the lists of the rows on it and the next one's are asked for (as
  // when the worker started: warm.ts); the others once it is. Asked for with them, they came in while Home
  // was being made, each parsed on this thread (1.6 MB of JSON in all at launch on the TV).
  const [up, setUp] = createSignal(false);
  // The rows whose lists came before Home was made are given their titles outright, so its first pass makes
  // them whole. Left to load, each was made first with empty tiles, thrown away a moment later in the same
  // task: a list that is in still answers a turn after it is asked for. Only those from the top down to the
  // first still loading: the rows show from the top down (browse-state.ts).
  const warmed = new Map(props.warmed);
  const given = (all: RowSpec[]) => {
    let top = true;
    return all.map((spec) => {
      const items = top && !spec.items ? warmed.get(spec.id) : undefined;
      top = top && (spec.items !== undefined || items !== undefined);
      return items ? { ...spec, items } : spec;
    });
  };
  return (
    <Rows
      rows={() => given(homeRows(props.catalog, { watching: watching().map((e) => e.card), kept: kept() }))}
      progressOf={progress}
      badgesOf={badgesOf}
      kindChips
      image={props.image}
      prepare={props.prepare}
      enabled={props.enabled}
      onReady={props.onReady}
      onPreview={props.onPreview}
      onOpen={props.onOpen}
      onResume={props.onResume}
      onUp={props.onUp}
      asking={() => (up() ? Infinity : FIRST_ROWS)}
      onShown={() => setUp(true)}
    />
  );
}
