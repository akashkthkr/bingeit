/** @jsxImportSource @solidtv/solid */
// Movies, TV or Anime on the WebGL screens (the DOM's FilterTab): filter chips above the rows; while
// filtering, the matches as a grid. A chip's choices open as a sheet over the tab (`ask`).
import { Text, View } from '@solidtv/solid';
import { createMemo, createSignal } from 'solid-js';
import type { Catalog, Kind, TitleCard } from '../../shared/catalog/catalog';
import type { SheetAsk, SheetAnswer } from '../../shared/host-protocol';
import type { RowSpec } from '../../ui/browse/BrowseTab';
import { NO_FILTERS, SHEET_TITLE, chips, describeFilters, filterOptions, filterResults, isActive, peopleIn, type ChipKey, type Filters } from '../../ui/browse/filters';
import { kindRows } from '../../ui/browse/rows';
import { COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import { FIRST_ROWS } from '../home/making';
import { Rows, type RowsProps } from '../home/Rows';
import { textStyle } from '../text';
import { Chips } from './Chips';

export interface KindTabProps extends Pick<RowsProps, 'progressOf' | 'badgesOf' | 'image' | 'prepare' | 'enabled' | 'onReady' | 'onPreview' | 'onOpen' | 'onUp'> {
  catalog: Pick<Catalog, 'list' | 'person'>;
  kind: Kind;
  /** Offers a chip's choices in a sheet; resolves with the one picked, or nothing when it was closed. */
  ask(sheet: SheetAsk): Promise<SheetAnswer | undefined>;
  /** Whether the tab is on screen: made ahead, it asks only for its first screen's lists until it first is
   * (each is parsed on the worker as it comes, up to ~0.6 MB of it). Always, when not given. */
  shown?: (() => boolean) | undefined;
}

export function KindTab(props: KindTabProps) {
  const seen = createMemo<boolean>((was) => was || (props.shown?.() ?? true), false);
  const [filters, setFilters] = createSignal<Filters>(NO_FILTERS);
  const [chip, setChip] = createSignal(0);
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
      return true;
    }
    const sub = k === 'person' ? 'People from the titles you are browsing.' : 'Pick one. Back closes without changing anything.';
    void props.ask({ title: SHEET_TITLE[k], sub, options: filterOptions(k, props.kind, peopleIn(browsed, props.kind)), current: filters()[k] }).then((answer) => answer && setFilters({ ...filters(), [k]: answer.picked } as Filters));
    return true;
  }

  return (
    <Rows
      rows={rows}
      asking={() => (seen() ? Infinity : FIRST_ROWS)}
      header={{ height: SIZE.chipsHeight, element: (focused) => <Chips keys={keys()} filters={filters()} focused={focused() ? at() : -1} />, key: chipKey }}
      empty={<Empty strong="Nothing matches these filters." line="Try another genre, a lower rating or Clear filters." />}
      enabled={props.enabled}
      progressOf={props.progressOf}
      badgesOf={props.badgesOf}
      image={props.image}
      prepare={props.prepare}
      onReady={props.onReady}
      onPreview={props.onPreview}
      onOpen={props.onOpen}
      onUp={props.onUp}
    />
  );
}

/** What a tab says when it has nothing to show (the DOM's .empty): a line in the text's colour, then a muted one. */
export function Empty(props: { strong: string; line: string }) {
  return (
    <View x={SIZE.gutter} y={SIZE.emptyPad} display="flex" flexDirection="column">
      <Text maxWidth={SIZE.emptyWidth} color={COLOR.text} {...textStyle(TYPE.emptyStrong, props.strong)}>
        {props.strong}
      </Text>
      <Text maxWidth={SIZE.emptyWidth} color={COLOR.muted} {...textStyle(TYPE.empty, props.line)}>
        {props.line}
      </Text>
    </View>
  );
}
