/** @jsxImportSource @solidtv/solid */
// The browse tabs on the WebGL screens, under the page (docs/tv-rendering.md). The page says which tab is
// on screen and whether focus is in it; what happens here that the page acts on goes back to it. During
// the migration the tabs come over one by one: Home first.
import { View } from '@solidtv/solid';
import { createMemo } from 'solid-js';
import { createCatalog, type TitleCard } from '../shared/catalog/catalog';
import { rememberLists } from '../shared/catalog/remember';
import type { BrowseTabId } from '../shared/host-protocol';
import { createHistory } from '../ui/history/history';
import { createLibrary } from '../ui/library/library';
import { reportingCatalog, sourceErrorLogger } from '../ui/reporting';
import { jsonFetcher } from '../ui/service-client';
import { Home } from './home/Home';
import type { AppDeps } from './start';

/** As it crosses to the page: a plain copy (the rows hold their titles in a store). */
const plain = (card: TitleCard): TitleCard => JSON.parse(JSON.stringify(card)) as TitleCard;

export function TvApp(deps: AppDeps) {
  const catalog = rememberLists(reportingCatalog(createCatalog(jsonFetcher(deps.fetch), sourceErrorLogger(deps.engine.log)), deps.engine.log));
  // The page's screens write what is watched, kept and liked: read anew each time the page sends its storage.
  const mine = createMemo(() => ({ history: createHistory(deps.storage()), library: createLibrary(deps.storage()) }));
  const on = (tab: BrowseTabId) => deps.shown().tab === tab;
  return (
    <View alpha={on('home') ? 1 : 0}>
      <Home
        catalog={catalog}
        history={() => mine().history}
        library={() => mine().library}
        image={deps.image}
        prepare={deps.prepare}
        enabled={() => on('home') && deps.shown().keys}
        onReady={() => deps.send({ type: 'ready' })}
        onUp={() => deps.send({ type: 'up' })}
        onOpen={(card) => deps.send({ type: 'open', card: plain(card) })}
        onResume={(card) => deps.send({ type: 'resume', card: plain(card) })}
      />
    </View>
  );
}
