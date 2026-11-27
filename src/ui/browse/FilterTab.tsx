import { For, Show, createMemo, createSignal, type JSX } from 'solid-js';
import type { Catalog, Kind, TitleCard } from '../../shared/catalog/catalog';
import { Sheet } from '../shell/Sheet';
import { BrowseTab, type BrowseTabProps, type RowSpec } from './BrowseTab';
import { NO_FILTERS, SHEET_TITLE, chipLabel, chipSet, chips, describeFilters, filterOptions, filterResults, isActive, peopleIn, type ChipKey, type Filters } from './filters';
import { kindRows } from './rows';

export interface FilterTabProps extends Pick<BrowseTabProps, 'progressOf' | 'badgesOf' | 'preview' | 'onOpen' | 'onUp'> {
  catalog: Pick<Catalog, 'list' | 'person'>;
  kind: Kind;
}

/** Height of the chips line above the rows (styles.css). */
export const CHIPS_HEIGHT = 104;

/** Movies, TV or Anime: filter chips above the rows; while filtering, the matches as a grid. */
export function FilterTab(props: FilterTabProps) {
  const [filters, setFilters] = createSignal<Filters>(NO_FILTERS);
  const [chip, setChip] = createSignal(0);
  const [sheet, setSheet] = createSignal<Exclude<ChipKey, 'clear'> | undefined>(undefined);
  // Every title the rows load, for the Cast & crew list.
  const browsed: TitleCard[] = [];
  const recorded = kindRows(props.catalog, props.kind).map((spec): RowSpec => ({
    ...spec,
    load: () =>
      (spec.load as () => Promise<TitleCard[]>)().then((list) => {
        browsed.push(...list);
        return list;
      }),
  }));

  // The results of the current filters, fetched once per combination.
  const [found, setFound] = createSignal<{ key: string; list: TitleCard[] } | undefined>(undefined);
  const key = () => JSON.stringify(filters());
  const fetching = createMemo(() => {
    const f = filters();
    if (!isActive(f)) return undefined;
    const mine = key();
    const promise = filterResults(props.catalog, props.kind, f);
    promise.then((list) => setFound({ key: mine, list }), () => setFound({ key: mine, list: [] }));
    return promise;
  });
  const rows = (): RowSpec[] => {
    if (!isActive(filters())) return recorded;
    const done = found()?.key === key() ? (found()?.list as TitleCard[]) : undefined;
    const title = done ? `${describeFilters(filters(), props.kind)} · ${done.length} ${done.length === 1 ? 'title' : 'titles'}` : 'Finding titles…';
    return [{ id: `results-${key()}`, title, type: 'grid', ...(done ? { items: done } : { load: () => fetching() as Promise<TitleCard[]> }) }];
  };

  const keys = () => chips(props.kind, filters());
  const at = () => Math.min(chip(), keys().length - 1);
  function chipKey(action: string): boolean {
    if (action === 'left') return setChip(Math.max(0, at() - 1)), true;
    if (action === 'right') return setChip(Math.min(keys().length - 1, at() + 1)), true;
    if (action !== 'select') return false;
    const k = keys()[at()] as ChipKey;
    if (k === 'clear') {
      setFilters(NO_FILTERS);
      setChip(0);
    } else setSheet(k);
    return true;
  }
  const empty = (
    <p class="empty">
      <strong>Nothing matches these filters.</strong>
      <br />
      Try another genre, a lower rating or Clear filters.
    </p>
  );

  return (
    <>
      <BrowseTab
        rows={rows}
        header={{ height: CHIPS_HEIGHT, element: (focused) => <Chips keys={keys()} filters={filters()} focused={focused() ? at() : -1} />, key: chipKey }}
        empty={empty}
        enabled={() => !sheet()}
        progressOf={props.progressOf}
        badgesOf={props.badgesOf}
        preview={props.preview}
        onOpen={props.onOpen}
        onUp={props.onUp}
      />
      <Show when={sheet()} keyed>
        {(k) => (
          <Sheet
            title={SHEET_TITLE[k]}
            sub={k === 'person' ? 'People from the titles you are browsing.' : 'Pick one. Back closes without changing anything.'}
            options={filterOptions(k, props.kind, peopleIn(browsed, props.kind)).map((o) => ({ value: o.value, label: o.label, right: o.right }))}
            current={filters()[k]}
            onPick={(value) => {
              setFilters({ ...filters(), [k]: value } as Filters);
              setSheet(undefined);
            }}
            onClose={() => setSheet(undefined)}
          />
        )}
      </Show>
    </>
  );
}

function Chips(props: { keys: ChipKey[]; filters: Filters; focused: number }): JSX.Element {
  return (
    <div class="chips">
      <For each={props.keys}>
        {(k, i) => (
          <span class="chip" classList={{ set: chipSet(k, props.filters), focused: i() === props.focused }}>
            {chipLabel(k, props.filters)}
            <Show when={k !== 'clear'}>
              <span class="caret">▾</span>
            </Show>
          </span>
        )}
      </For>
    </div>
  );
}
