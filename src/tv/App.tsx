/** @jsxImportSource @solidtv/solid */
// The browse tabs on the WebGL screens, under the page (docs/tv-rendering.md). The page says which tab is
// on screen and whether focus is in it; what happens here that the page acts on goes back to it. A tab is
// made when first shown and kept, so coming back finds it where it was left.
import { For, View } from '@solidtv/solid';
import { createEffect, createMemo, createSignal, type JSX } from 'solid-js';
import { createCatalog, type Kind, type TitleCard } from '../shared/catalog/catalog';
import { rememberLists } from '../shared/catalog/remember';
import type { BrowseTabId, PreviewSpot } from '../shared/host-protocol';
import { createHistory } from '../ui/history/history';
import { progressOf } from '../ui/history/progress';
import { createLibrary } from '../ui/library/library';
import { reportingCatalog, sourceErrorLogger } from '../ui/reporting';
import { jsonFetcher } from '../ui/service-client';
import { badgeLookup } from './browse/badges';
import { Empty, KindTab } from './browse/KindTab';
import { Home } from './home/Home';
import { Rows } from './home/Rows';
import type { AppDeps } from './start';

/** As it crosses to the page: a plain copy (the rows hold their titles in a store). */
const plain = (card: TitleCard): TitleCard => JSON.parse(JSON.stringify(card)) as TitleCard;
const KIND: Partial<Record<BrowseTabId, Kind>> = { movies: 'movie', tv: 'series', anime: 'anime' };

export function TvApp(deps: AppDeps) {
  const catalog = rememberLists(reportingCatalog(createCatalog(jsonFetcher(deps.fetch), sourceErrorLogger(deps.engine.log)), deps.engine.log));
  // The page's screens write what is watched, kept and liked: read anew each time the page sends its storage.
  const mine = createMemo(() => ({ history: createHistory(deps.storage()), library: createLibrary(deps.storage()) }));
  const on = (tab: BrowseTabId) => deps.shown().tab === tab;
  const [visited, setVisited] = createSignal<BrowseTabId[]>(['home']);
  // Before anything draws it: a tab is there from the moment the page first shows it.
  createMemo(() => {
    const tab = deps.shown().tab;
    if (tab && !visited().includes(tab)) setVisited([...visited(), tab]);
  });
  const badgesOf = badgeLookup(catalog);
  const progress = (card: TitleCard) => {
    const entry = mine().history.continueWatching().find((e) => e.card.id === card.id);
    return entry ? progressOf(entry) : undefined;
  };
  const listed = () => mine().library.myList();
  // Each tab says where its preview would play; the page hears of the shown tab's (none while covered).
  const [spots, setSpots] = createSignal<Partial<Record<BrowseTabId, PreviewSpot>>>({});
  createEffect(() => {
    const spot = spots()[deps.shown().tab as BrowseTabId];
    deps.send({ type: 'preview', ...(spot ? { spot: { ...spot, card: plain(spot.card) } } : {}) });
  });

  function tab(id: BrowseTabId): JSX.Element {
    const here = {
      image: deps.image,
      prepare: deps.prepare,
      enabled: () => on(id) && deps.shown().keys,
      onUp: () => deps.send({ type: 'up' }),
      onOpen: (card: TitleCard) => deps.send({ type: 'open', card: plain(card) }),
      onPreview: (spot: PreviewSpot | undefined) => setSpots({ ...spots(), [id]: spot }),
    };
    const kind = KIND[id];
    if (kind) return <KindTab {...here} catalog={catalog} kind={kind} progressOf={progress} badgesOf={badgesOf} ask={deps.ask} />;
    if (id === 'mylist') {
      const rows = () => [{ id: 'mylist', title: `My List · ${listed().length} ${listed().length === 1 ? 'title' : 'titles'}`, type: 'grid' as const, items: listed() }];
      return <Rows {...here} rows={rows} kindChips empty={<Empty strong="Your list is empty." line="On a title's page, choose ＋ My List to keep it here." />} />;
    }
    return <Home {...here} catalog={catalog} history={() => mine().history} library={() => mine().library} onReady={() => deps.send({ type: 'ready' })} onResume={(card) => deps.send({ type: 'resume', card: plain(card) })} />;
  }

  return <For each={visited()}>{(id) => <View alpha={on(id) ? 1 : 0}>{tab(id)}</View>}</For>;
}
