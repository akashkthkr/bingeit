/** @jsxImportSource @solidtv/solid */
// The WebGL screens, under the page (docs/tv-rendering.md): the tabs under their top bar, and the screens
// stacked over them (a title's page, a person's titles). The page says which is on screen and whether focus
// is in it; what happens here that the page acts on goes back to it. Which tab is selected, and whether
// focus is in the bar or in the tab, is kept here (the shell's state, shared with the page's Shell). A tab
// is made when first visited and kept, so coming back finds it where it was left; a stacked screen is kept
// until the page drops it. Over them, drawn here too: the sheet of choices a screen asks for, which has
// the remote while it is open, and the messages they show.
import { For, View } from '@solidtv/solid';
import { createEffect, createMemo, createSignal, onCleanup, type JSX } from 'solid-js';
import { createCatalog, type Kind, type TitleCard } from '../shared/catalog/catalog';
import { rememberLists } from '../shared/catalog/remember';
import type { PersonScreen, PreviewSpot, TitleScreen } from '../shared/host-protocol';
import { createHistory } from '../ui/history/history';
import { progressOf } from '../ui/history/progress';
import { createLibrary } from '../ui/library/library';
import { reportingCatalog, sourceErrorLogger } from '../ui/reporting';
import { jsonFetcher } from '../ui/service-client';
import { createShellState, type TabId } from '../ui/shell/shell-state';
import { createToasts } from '../ui/shell/toasts';
import { createTrailerAvailability } from '../ui/trailer/availability';
import { badgeLookup } from './browse/badges';
import { Empty, KindTab } from './browse/KindTab';
import { Home } from './home/Home';
import { Rows } from './home/Rows';
import { useKeys } from './keys';
import { Search } from './search/Search';
import { Sheet } from './sheet/Sheet';
import { createSheets } from './sheet/sheets';
import { TopBar } from './shell/TopBar';
import type { AppDeps } from './start';
import { PersonPage } from './title/PersonPage';
import { TitlePage } from './title/TitlePage';
import { Toast } from './Toast';

/** As it crosses to the page: a plain copy (the rows hold their titles in a store). */
const plain = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const KIND: Partial<Record<TabId, Kind>> = { movies: 'movie', tv: 'series', anime: 'anime' };

export function TvApp(deps: AppDeps) {
  const catalog = rememberLists(reportingCatalog(createCatalog(jsonFetcher(deps.fetch), sourceErrorLogger(deps.engine.log)), deps.engine.log));
  // The page's screens write what is watched, kept and liked: read anew each time the page sends its storage.
  const mine = createMemo(() => ({ history: createHistory(deps.storage()), library: createLibrary(deps.storage()) }));
  // The tabs under their top bar: which is selected, and whether focus is in the bar or in the tab.
  const shell = createShellState();
  const tabsOn = () => deps.shown().screen?.kind === 'tabs';
  const inBar = () => tabsOn() && shell.zone() === 'nav';
  useKeys(shell.key, () => inBar() && deps.shown().keys);
  /** The screen on top, by what tells it apart: the selected tab's name, a stacked screen's key. */
  const shown = createMemo(() => {
    const screen = deps.shown().screen;
    return screen?.kind === 'tabs' ? shell.tab() : screen?.key;
  });
  const on = (id: string) => shown() === id;
  /** Whether the remote is this screen's or its sheet's: it is on top, the page says focus is in it, and
   * (for a tab) focus is not in the bar. */
  const focusIn = (id: string) => on(id) && deps.shown().keys && !inBar();
  // A screen's sheet of choices, and the messages: drawn here, over the screens. While its sheet is open a
  // screen hears no keys: the sheet alone does.
  const sheets = createSheets();
  const toasts = createToasts();
  const hasKeys = (id: string) => focusIn(id) && !sheets.of(id);
  // Trailers found not to play on this TV, as the page remembers them.
  const trailers = createMemo(() => createTrailerAvailability(deps.storage()));
  const badgesOf = badgeLookup(catalog);
  const progress = (card: TitleCard) => {
    const entry = mine().history.continueWatching().find((e) => e.card.id === card.id);
    return entry ? progressOf(entry) : undefined;
  };
  const listed = () => mine().library.myList();
  // Recent searches change here, when one leads somewhere: read anew then, and whenever the page sends its storage.
  const [searched, setSearched] = createSignal(0);
  const recent = () => (searched(), mine().library.recentSearches());
  // Each screen says where its preview would play; the page hears of the shown one's (none while covered).
  const [spots, setSpots] = createSignal<Record<string, PreviewSpot | undefined>>({});
  createEffect(() => {
    const spot = spots()[shown() as string];
    deps.send({ type: 'preview', ...(spot ? { spot: { ...spot, card: plain(spot.card) } } : {}) });
  });

  function tab(id: TabId): JSX.Element {
    const here = {
      image: deps.image,
      prepare: deps.prepare,
      enabled: () => hasKeys(id),
      onUp: shell.toBar,
      onOpen: (card: TitleCard) => deps.send({ type: 'open', card: plain(card) }),
      onPreview: (spot: PreviewSpot | undefined) => setSpots((was) => ({ ...was, [id]: spot })),
    };
    if (id === 'search') {
      const remember = (query: string) => {
        mine().library.addSearch(query); // written through the worker's storage, so the page saves it
        setSearched(searched() + 1);
      };
      return <Search catalog={catalog} recent={recent} image={deps.image} enabled={here.enabled} shown={() => on(id)} onSearched={remember} onOpen={here.onOpen} onUp={here.onUp} />;
    }
    const kind = KIND[id];
    if (kind) return <KindTab {...here} catalog={catalog} kind={kind} progressOf={progress} badgesOf={badgesOf} ask={(sheet) => sheets.ask(id, sheet)} />;
    if (id === 'mylist') {
      const rows = () => [{ id: 'mylist', title: `My List · ${listed().length} ${listed().length === 1 ? 'title' : 'titles'}`, type: 'grid' as const, items: listed() }];
      return <Rows {...here} rows={rows} kindChips empty={<Empty strong="Your list is empty." line="On a title's page, choose ＋ My List to keep it here." />} />;
    }
    return <Home {...here} catalog={catalog} history={() => mine().history} library={() => mine().library} onReady={() => deps.send({ type: 'ready' })} onResume={(card) => deps.send({ type: 'resume', card: plain(card) })} />;
  }

  /** A title's page: what it asks of the app goes to the page, which plays and keeps the stack. */
  function titlePage(screen: TitleScreen): JSX.Element {
    // Dropped by the page with its sheet still open: the sheet goes with it.
    onCleanup(() => sheets.close(screen.key));
    return (
      <TitlePage
        catalog={catalog}
        card={screen.card}
        bandwidthBps={screen.bandwidthBps}
        watching={mine().history.continueWatching().find((e) => e.card.id === screen.card.id)}
        library={mine().library}
        trailers={trailers()}
        image={deps.image}
        prepare={deps.prepare}
        enabled={() => hasKeys(screen.key)}
        previewing={deps.previewing}
        ask={(sheet) => sheets.ask(screen.key, sheet)}
        progressOf={progress}
        toast={toasts.show}
        onPreview={(spot) => setSpots((was) => ({ ...was, [screen.key]: spot }))}
        onPlay={(request) => deps.send({ type: 'play', request: plain(request) })}
        onTrailer={(title, playLabel, play) => void deps.request({ type: 'trailer', title: plain(title), playLabel }).then((answer) => answer && play())}
        onPerson={(person) => deps.send({ type: 'person', person })}
        onOpen={(card) => deps.send({ type: 'open', card: plain(card) })}
        onBack={() => deps.send({ type: 'back' })}
      />
    );
  }

  /** A person's titles: one chosen, or Back, goes to the page, which keeps the stack. */
  function personPage(screen: PersonScreen): JSX.Element {
    return (
      <PersonPage
        catalog={catalog}
        person={screen.person}
        image={deps.image}
        enabled={() => on(screen.key) && deps.shown().keys}
        onOpen={(card) => deps.send({ type: 'open', card: plain(card) })}
        onBack={() => deps.send({ type: 'back' })}
      />
    );
  }

  return (
    <>
      {/* A container made once, so a tab made later is still drawn under the top bar: what is made later is
          otherwise drawn later, over what is there. */}
      <View>
        <For each={shell.visited()}>{(id) => <View alpha={on(id) ? 1 : 0}>{tab(id)}</View>}</For>
      </View>
      {/* The top bar, over the tabs and with them. Sheets are made after it: a sheet's dimming lies over it too. */}
      <View alpha={tabsOn() ? 1 : 0}>
        <TopBar active={shell.tab()} focused={shell.zone() === 'nav'} now={deps.now} />
      </View>
      <For each={deps.stacked()}>{(screen) => <View alpha={on(screen.key) ? 1 : 0}>{screen.kind === 'title' ? titlePage(screen) : personPage(screen)}</View>}</For>
      {/* Each sheet over the screen that asked for it, with it; an option that cannot be picked says why. */}
      <For each={sheets.open()}>
        {(asked) => (
          <View alpha={on(asked.owner) ? 1 : 0}>
            <Sheet sheet={asked.sheet} enabled={() => focusIn(asked.owner)} onPick={(picked) => asked.answer({ picked })} onBlocked={toasts.show} onClose={() => asked.answer()} />
          </View>
        )}
      </For>
      <Toast toasts={toasts} />
    </>
  );
}
