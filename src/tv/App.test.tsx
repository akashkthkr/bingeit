/** @jsxImportSource @solidtv/solid */
import { Config, type ElementNode } from '@solidtv/solid';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilmStatus, PersonScreen, StackedScreen, SurfaceEvent, TitleScreen } from '../shared/host-protocol';
import { PREVIEW_REST_MS } from '../ui/design/motion';
import { COLOR, SIZE } from '../ui/design/tokens';
import { TAB_AHEAD_QUIET_MS, TvApp } from './App';
import { Keys, createKeyHub } from './keys';
import type { Shown } from './start';
import { nodes, renderTv, sayLoaded, screenText, textNode } from './testing/render';
import { OVER } from './text';

const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
/** The top bar's tabs, as they read on screen. */
const BAR = 'HomeMoviesTVAnimeMy List';

let dispose = () => {};
// What changes in the top bar is set at once: the test reads where things end up.
beforeEach(() => void (Config.animationsEnabled = false));
afterEach(() => {
  Config.animationsEnabled = true;
  dispose();
});

describe('TvApp', () => {
  it('asks the page for no preview while trailers do not play by themselves (AUTOPLAY_TRAILERS, HOME_PREVIEWS off)', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn((url: string) => (url.includes('/catalog/movie/top') ? Promise.resolve(new Response(JSON.stringify({ metas: [{ id: 'tt7', name: 'Tenet', trailers: [{ source: 'yt7' }] }] }))) : Promise.reject(new Error('offline'))));
    const all: SurfaceEvent[] = [];
    dispose = renderTv(() => (
      <Keys.Provider value={createKeyHub(() => 0)}>
        <TvApp homePreviews={false} storage={() => ({ getItem: () => null }) as never} shown={() => ({ screen: { kind: 'tabs' }, keys: true })} stacked={() => []} film={() => ({})} previewing={() => false} said={() => undefined} send={(event) => all.push(event)} request={vi.fn()} fetch={fetch} image={(url) => url} prepare={Object.assign(() => {}, { ready: () => false })} engine={{ log: vi.fn() } as never} />
      </Keys.Provider>
    ));
    await vi.advanceTimersByTimeAsync(PREVIEW_REST_MS + 1000);
    expect(screenText()).toContain('Tenet');
    expect(all.filter((event) => event.type === 'preview' && event.spot)).toEqual([]);
    vi.useRealTimers();
  });

  it("asks for Home's previews alone when only they play by themselves (HOME_PREVIEWS)", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn((url: string) => (url.includes('/catalog/movie/top') ? Promise.resolve(new Response(JSON.stringify({ metas: [{ id: 'tt7', name: 'Tenet', trailers: [{ source: 'yt7' }] }] }))) : Promise.reject(new Error('offline'))));
    const all: SurfaceEvent[] = [];
    dispose = renderTv(() => (
      <Keys.Provider value={createKeyHub(() => 0)}>
        <TvApp storage={() => ({ getItem: () => null }) as never} shown={() => ({ screen: { kind: 'tabs' }, keys: true })} stacked={() => []} film={() => ({})} previewing={() => false} said={() => undefined} send={(event) => all.push(event)} request={vi.fn()} fetch={fetch} image={(url) => url} prepare={Object.assign(() => {}, { ready: () => false })} engine={{ log: vi.fn() } as never} />
      </Keys.Provider>
    ));
    await vi.advanceTimersByTimeAsync(PREVIEW_REST_MS + 1000);
    expect(screenText()).toContain('Tenet');
    expect(all.filter((event) => event.type === 'preview' && event.spot)).toContainEqual(expect.objectContaining({ spot: expect.objectContaining({ card: expect.objectContaining({ id: 'tt7' }) }) }));
    vi.useRealTimers();
  });

  it('holds a preview back as long as the viewer has taught it to wait (preview-pace.ts)', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn((url: string) => (url.includes('/catalog/movie/top') ? Promise.resolve(new Response(JSON.stringify({ metas: [{ id: 'tt7', name: 'Tenet', trailers: [{ source: 'yt7' }] }] }))) : Promise.reject(new Error('offline'))));
    const all: SurfaceEvent[] = [];
    dispose = renderTv(() => (
      <Keys.Provider value={createKeyHub(() => 0)}>
        <TvApp previewPace={{ hold: () => 1000, started: vi.fn(), key: vi.fn() }} storage={() => ({ getItem: () => null }) as never} shown={() => ({ screen: { kind: 'tabs' }, keys: true })} stacked={() => []} film={() => ({})} previewing={() => false} said={() => undefined} send={(event) => all.push(event)} request={vi.fn()} fetch={fetch} image={(url) => url} prepare={Object.assign(() => {}, { ready: () => false })} engine={{ log: vi.fn() } as never} />
      </Keys.Provider>
    ));
    await vi.advanceTimersByTimeAsync(PREVIEW_REST_MS + 500);
    expect(screenText()).toContain('Tenet');
    expect(all.filter((event) => event.type === 'preview' && event.spot)).toEqual([]); // rested, and still held
    await vi.advanceTimersByTimeAsync(1000);
    expect(all.filter((event) => event.type === 'preview' && event.spot)).toContainEqual(expect.objectContaining({ spot: expect.objectContaining({ card: expect.objectContaining({ id: 'tt7' }) }) }));
    vi.useRealTimers();
  });

  it('makes the tabs not yet visited ahead, one at a time, once Home is up and the remote is still', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn((url: string) => (url.includes('/catalog/movie/top') ? Promise.resolve(new Response(JSON.stringify({ metas: [{ id: 'tt7', name: 'Tenet' }] }))) : Promise.reject(new Error('offline'))));
    const keys = createKeyHub(() => 0);
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <TvApp storage={() => ({ getItem: () => null }) as never} shown={() => ({ screen: { kind: 'tabs' }, keys: true })} stacked={() => []} film={() => ({})} previewing={() => false} said={() => undefined} send={() => {}} request={vi.fn()} fetch={fetch} image={(url) => url} prepare={Object.assign(() => {}, { ready: () => false })} engine={{ log: vi.fn() } as never} />
      </Keys.Provider>
    ));
    await vi.advanceTimersByTimeAsync(0); // Home is up
    expect(screenText()).not.toContain('All genres'); // the Movies tab's first filter
    await vi.advanceTimersByTimeAsync(TAB_AHEAD_QUIET_MS - 100);
    keys.press(39, false); // the remote moves: wait again
    await vi.advanceTimersByTimeAsync(TAB_AHEAD_QUIET_MS - 100);
    expect(screenText()).not.toContain('All genres');
    try {
      await vi.advanceTimersByTimeAsync(2000); // focus settles again, then the remote is still long enough
      expect(screenText()).toContain('All genres'); // made, while Home is still shown
      await vi.advanceTimersByTimeAsync(10 * TAB_AHEAD_QUIET_MS); // and the rest, until none is left
      expect(screenText()).toContain('Your list is empty.'); // My List, the last
    } finally {
      vi.useRealTimers();
    }
  });

  it('draws the tabs under their top bar while the page shows them, keeps which is selected and where focus is, and tells the page what happens; a screen\'s sheet and its messages are drawn here too', async () => {
    const fetch = vi.fn((url: string) =>
      url.includes('/catalog/movie/top')
        ? Promise.resolve(new Response(JSON.stringify({ metas: [{ id: 'tt1', name: 'Dune', poster: 'https://images.metahub.space/poster/small/tt1/img' }, { id: 'tt7', name: 'Tenet', trailers: [{ source: 'yt7' }] }] })))
        : url.includes('/meta/movie/tt1')
          ? Promise.resolve(new Response(JSON.stringify({ meta: { id: 'tt1', name: 'Dune', cast: ['Zendaya'], trailers: [{ source: 'yt1' }] } })))
          : url.includes('/stream/movie/tt1')
            ? Promise.resolve(new Response(JSON.stringify({ streams: [{ infoHash: 'ABC', title: 'Dune.1080p\n👤 300 💾 2 GB' }, { infoHash: 'DEF', title: 'Dune.1080p.DTS\n👤 30 💾 9 GB' }] })))
            : Promise.reject(new Error('offline')),
    );
    const entry = (id: string, name: string) => ({ card: { id, kind: 'movie', name }, positionMs: 600000, durationMs: 6000000, at: 1 });
    // One film not in any list, and one that is: its tile shows how far in it is, in every tab.
    const watched = { 'bingeit.history': JSON.stringify([entry('tt9', 'Arrival'), entry('tt1', 'Dune')]) };
    // What the worker's screens write (a search that led somewhere) goes back through storage.
    const saved: Array<[string, string]> = [];
    const stored = (items: Record<string, string>): Storage => ({ getItem: (key: string) => items[key] ?? null, setItem: (key: string, value: string) => void saved.push([key, value]) }) as Storage;
    const [storage, setStorage] = createSignal(stored({}));
    const [shown, setShown] = createSignal<Shown>({ screen: null, keys: false });
    const tabs = (keys: boolean): Shown => ({ screen: { kind: 'tabs' }, keys });
    const [stacked, setStacked] = createSignal<StackedScreen[]>([]);
    const [film, setFilm] = createSignal<Partial<FilmStatus>>({});
    const [previewing] = createSignal(false);
    const request = vi.fn(() => Promise.resolve<{ picked: string } | undefined>(undefined));
    const all: SurfaceEvent[] = [];
    // Where previews play is told apart, below.
    const sent = { get list() { return all.filter((event) => event.type !== 'preview'); } };
    const log = vi.fn();
    const seekHint = vi.fn();
    const keys = createKeyHub(() => 0);
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <TvApp autoplayTrailers previewPace={{ hold: () => 0, started: () => {}, key: () => {} }} storage={storage} shown={shown} stacked={stacked} film={film} previewing={previewing} said={() => undefined} send={(event) => all.push(event)} request={request} fetch={fetch} image={(url) => url} prepare={Object.assign(() => {}, { ready: () => false })} engine={{ log: vi.fn() } as never} now={() => new Date(2026, 10, 27, 14, 5)} />
      </Keys.Provider>
    ));
    const press = (...codes: number[]) => codes.forEach((code) => keys.press(code, false));
    // The top bar: the tab focus is on is a white pill; the selected one's name is in the text's colour.
    const bar = () => nodes((node) => node.colorTop === COLOR.navShade)[0] as ElementNode;
    const focusedTab = () => nodes((node) => node.color === COLOR.text && node.parent === bar()).map((pill) => ((pill.children as ElementNode[])[0] as { text?: string }).text ?? 'Search');
    const selectedTab = () => nodes((node) => node.h === SIZE.tabLine && node.color === COLOR.accent && node.alpha === 1 && node.parent?.parent === bar()).map((line) => ((line.parent?.children as ElementNode[])[0] as { text?: string }).text ?? 'Search');
    await vi.waitFor(() => expect(screenText()).toContain('Dune'));
    expect(sent.list).toEqual([{ type: 'ready' }]);
    expect(bar().parent?.alpha).toBe(0); // nothing is shown until the page says so
    press(OK); // the page has the remote (its launch screen is still up)
    expect(sent.list).toHaveLength(1);
    setShown(tabs(false));
    expect(bar().parent?.alpha).toBe(1);
    expect(screenText()).toMatch(/\d\d\D\d\d/); // the clock
    press(OK);
    expect(sent.list).toHaveLength(1);
    setShown(tabs(true));
    expect([selectedTab(), focusedTab()]).toEqual([['Home'], []]); // focus starts in Home's content
    press(OK);
    expect(sent.list.slice(1)).toEqual([{ type: 'open', card: { id: 'tt1', kind: 'movie', name: 'Dune', poster: 'https://images.metahub.space/poster/small/tt1/img' } }]);
    // Up from the top of a tab: focus goes to the bar, which is the worker's own. The page hears nothing of it.
    press(UP);
    expect([selectedTab(), focusedTab()]).toEqual([[], ['Home']]);
    press(OK); // into the tab again, by the key that brought focus there and no further
    expect([selectedTab(), focusedTab(), sent.list.length]).toEqual([['Home'], [], 2]);
    // A film watched on the page: Continue watching comes first, and OK plays on.
    setStorage(stored(watched));
    await vi.waitFor(() => expect(screenText()).toContain('Continue watching'));
    press(OK);
    expect(sent.list[sent.list.length - 1]).toEqual({ type: 'resume', card: { id: 'tt9', kind: 'movie', name: 'Arrival' } });
    // The other tabs are made when focus first moves onto them in the bar, and kept.
    expect(screenText()).not.toContain('All genres'); // Movies' chips
    press(UP, RIGHT);
    expect(screenText()).toContain('All genres');
    // A tab made later is still drawn under the bar (what is on screen reads in the order it is drawn).
    expect(screenText().indexOf('All genres')).toBeLessThan(screenText().indexOf(BAR));
    expect(focusedTab()).toEqual(['Movies']);
    setShown(tabs(false)); // the page has the remote: the bar hears nothing
    press(RIGHT);
    setShown(tabs(true));
    expect(focusedTab()).toEqual(['Movies']);
    press(DOWN); // into Movies, on its chips: the tab does not hear the key that brought focus to it
    await vi.waitFor(() => expect(screenText()).toContain('Top 10 films right now'));
    await new Promise((done) => setTimeout(done, 20)); // its rows' lists, already fetched for Home, arrive
    // A chip: its choices in a sheet over the tab. The sheet alone hears the remote, while focus is in its tab.
    const told = sent.list.length;
    const sheetIsOpen = () => screenText().includes('Pick one. Back closes without changing anything.');
    press(OK);
    expect(sheetIsOpen()).toBe(true);
    press(DOWN); // down the sheet, not into the tab's rows
    press(BACK); // Back: closed without a choice
    await vi.waitFor(() => expect(sheetIsOpen()).toBe(false));
    expect(focusedTab()).toEqual([]); // nor did the tab under it hear that Back: focus is still on its chip
    press(OK); // its sheet again
    expect(sheetIsOpen()).toBe(true);
    // The sheet dims the top bar too: the bar comes before it, and its dimming draws the text met so far first.
    expect(nodes((node) => node.color === COLOR.scrim).map((scrim) => scrim.zIndex)).toEqual([OVER]);
    expect(screenText().indexOf(BAR)).toBeLessThan(screenText().indexOf('Pick one.'));
    const over = (textNode('Genre').parent as ElementNode).parent as ElementNode;
    setShown(tabs(false)); // the page has the remote: the sheet waits
    press(BACK);
    setShown({ screen: null, keys: false }); // one of the page's screens covers the canvas: the sheet stays with its tab, out of sight
    expect([sheetIsOpen(), over.alpha]).toEqual([true, 0]);
    setShown(tabs(true));
    expect(over.alpha).toBe(1);
    press(BACK);
    await vi.waitFor(() => expect(sheetIsOpen()).toBe(false));
    expect(sent.list).toHaveLength(told); // none of it is the page's to act on
    press(DOWN, OK);
    expect(sent.list[sent.list.length - 1]).toMatchObject({ type: 'open', card: { id: 'tt1' } });
    // Along the bar to My List: the tabs passed on the way are made too. It stops at the last tab.
    press(UP, UP);
    expect(focusedTab()).toEqual(['Movies']);
    press(RIGHT, RIGHT, RIGHT, RIGHT);
    expect(focusedTab()).toEqual(['My List']);
    press(DOWN);
    expect([selectedTab(), focusedTab()]).toEqual([['My List'], []]);
    await vi.waitFor(() => expect(screenText()).toContain('Your list is empty.'));
    setStorage(stored({ 'bingeit.library': JSON.stringify({ list: [{ id: 'tt5', kind: 'series', name: 'Severance' }] }) }));
    await vi.waitFor(() => expect(screenText()).toContain('My List · 1 title'));
    // Back in a tab gives focus to the bar, and that Back does no more; Back in the bar returns Home, and
    // stays there.
    press(BACK);
    expect(focusedTab()).toEqual(['My List']);
    press(BACK);
    expect(focusedTab()).toEqual(['Home']);
    press(BACK, LEFT, LEFT, LEFT); // it stops at the first tab
    expect(focusedTab()).toEqual(['Search']);
    press(RIGHT, DOWN);
    expect([selectedTab(), focusedTab()]).toEqual([['Home'], []]);
    // Where a preview plays: the selected tab's, once focus has rested there; none while the page covers the canvas.
    await vi.waitFor(() => expect(all[all.length - 1]).toMatchObject({ type: 'preview', spot: { card: { kind: 'movie' }, x: expect.any(Number) } }), { timeout: PREVIEW_REST_MS + 1500 });
    setShown({ screen: null, keys: false });
    expect(all[all.length - 1]).toEqual({ type: 'preview' });
    expect(bar().parent?.alpha).toBe(0);
    expect(screenText()).toContain('My List · 1 title'); // still there, not shown
    // A title's page, stacked over the tabs: what it asks for goes to the page.
    const title: TitleScreen = { kind: 'title', key: 'title-1', card: { id: 'tt1', kind: 'movie', name: 'Dune', trailers: ['yt1'] }, bandwidthBps: 40e6 };
    setStorage(stored({ 'bingeit.history': JSON.stringify([entry('tt9', 'Arrival')]) })); // another title is being watched, not this one
    setStacked([title]);
    setShown({ screen: title, keys: true });
    expect(bar().parent?.alpha).toBe(0); // a stacked screen has no top bar
    await vi.waitFor(() => expect(screenText()).toContain('More like this'));
    await vi.waitFor(() => expect(screenText()).toContain('Starring'));
    keys.press(39, false); // Trailer
    request.mockResolvedValueOnce({ picked: 'play' });
    keys.press(13, false);
    expect(request).toHaveBeenLastCalledWith({ type: 'trailer', title: expect.objectContaining({ id: 'tt1' }), playLabel: 'Play the film' });
    await vi.waitFor(() => expect(sent.list[sent.list.length - 1]).toMatchObject({ type: 'play', request: { playKey: 'tt1', magnet: expect.stringContaining('btih:abc') } })); // its Play button
    keys.press(13, false); // the trailer again, closed without playing
    keys.press(39, false); // My List: the message is drawn here
    keys.press(13, false);
    expect(screenText()).toContain('Added Dune to My List');
    keys.press(39, false);
    keys.press(39, false); // Versions: in a sheet over the title's page
    keys.press(13, false);
    await vi.waitFor(() => expect(screenText()).toContain('Green dots'));
    keys.press(40, false);
    keys.press(40, false);
    keys.press(13, false); // the version with DTS sound: a message says why, and the sheet stays
    expect(nodes((node) => (node as { text?: string }).text === 'DTS sound: this TV plays it silently')).toHaveLength(2); // its own line, and the message
    expect(screenText()).toContain('Green dots');
    const played = () => sent.list.filter((event) => event.type === 'play');
    expect(played()).toHaveLength(1);
    keys.press(38, false);
    keys.press(13, false); // the one above it: picked, and played
    await vi.waitFor(() => expect(played()).toHaveLength(2));
    expect(played()[1]).toMatchObject({ request: { magnet: expect.stringContaining('btih:abc'), label: expect.any(String) } });
    await vi.waitFor(() => expect(screenText()).not.toContain('Green dots'));
    keys.press(40, false); // Cast & crew
    keys.press(13, false);
    expect(sent.list[sent.list.length - 1]).toEqual({ type: 'person', person: { name: 'Zendaya', role: 'Actor' } });
    keys.press(40, false); // More like this
    await vi.waitFor(() => expect(all[all.length - 1]).toMatchObject({ type: 'preview', spot: { card: { id: 'tt7' } } }), { timeout: PREVIEW_REST_MS + 1500 });
    keys.press(13, false);
    expect(sent.list[sent.list.length - 1]).toMatchObject({ type: 'open', card: { id: 'tt7' } });
    keys.press(10009, false);
    expect(sent.list[sent.list.length - 1]).toEqual({ type: 'back' });
    // A person's titles, stacked over the title's page: one chosen, and Back, go to the page.
    const person: PersonScreen = { kind: 'person', key: 'person-1', person: { name: 'Zendaya', role: 'Actor' } };
    setStacked([title, person]);
    setShown({ screen: person, keys: true });
    await vi.waitFor(() => expect(screenText()).toContain('2 titles'));
    expect(screenText()).toContain('ACTOR');
    keys.press(39, false);
    keys.press(13, false);
    expect(sent.list[sent.list.length - 1]).toMatchObject({ type: 'open', card: { id: 'tt7' } });
    keys.press(10009, false);
    expect(sent.list[sent.list.length - 1]).toEqual({ type: 'back' });
    setShown(tabs(true)); // back to the tabs: as they were left
    expect([selectedTab(), focusedTab(), bar().parent?.alpha]).toEqual([['Home'], [], 1]);
    setStacked([]); // dropped by the page
    await new Promise((done) => setTimeout(done, 20));
    expect(screenText()).not.toContain('More like this');
    expect(screenText()).not.toContain('ACTOR');
    // Search: what is popular before anything is typed; a search that led somewhere is remembered through
    // the worker's storage, and offered again once the field is empty.
    press(UP, LEFT, DOWN);
    expect([selectedTab(), focusedTab()]).toEqual([['Search'], []]);
    await vi.waitFor(() => expect(screenText()).toContain('Popular right now'));
    expect(screenText()).not.toContain('Recent searches');
    const told2 = sent.list.length;
    press(UP); // from its keyboard's first line to the bar, and back
    expect(focusedTab()).toEqual(['Search']);
    press(DOWN);
    expect(sent.list).toHaveLength(told2);
    keys.press(13, false); // a
    await vi.waitFor(() => expect(screenText()).toContain('Results for “a” · 2 titles'));
    for (let i = 0; i < 6; i++) keys.press(39, false); // off the keyboard, into the results
    keys.press(13, false);
    expect(sent.list[sent.list.length - 1]).toMatchObject({ type: 'open', card: { id: 'tt1' } });
    expect(saved[saved.length - 1]).toEqual(['bingeit.library', expect.stringContaining('"searches":["a"]')]);
    keys.press(37, false); // back to the keyboard, down to Clear
    for (let i = 0; i < 6; i++) keys.press(40, false);
    keys.press(13, false);
    await vi.waitFor(() => expect(screenText()).toContain('Recent searches'));
    // The page's storage, sent anew, is read anew.
    setStorage(stored({ 'bingeit.library': JSON.stringify({ searches: ['severance', 'a'] }) }));
    await vi.waitFor(() => expect(screenText()).toContain('severance'));
  }, 4 * PREVIEW_REST_MS + 5000); // real time: it waits twice for a preview's rest

  it('draws the player\'s interface over the film the page plays, and sends back what it asks of it', async () => {
    const videos = [{ id: 'tt5:1:1', season: 1, episode: 1, name: 'One' }, { id: 'tt5:1:2', season: 1, episode: 2, name: 'Two' }];
    const fetch = vi.fn((url: string) =>
      url.includes('/meta/series/tt5')
        ? Promise.resolve(new Response(JSON.stringify({ meta: { id: 'tt5', name: 'Severance', videos } })))
        : url.includes('/stream/')
          ? Promise.resolve(new Response(JSON.stringify({ streams: [{ infoHash: 'ABC', title: 'Sev.1080p\n👤 300 💾 2 GB' }] })))
          : Promise.reject(new Error('offline')),
    );
    const [shown, setShown] = createSignal<Shown>({ screen: null, keys: false });
    const [stacked, setStacked] = createSignal<StackedScreen[]>([]);
    const [films, setFilms] = createSignal<Record<string, Partial<FilmStatus>>>({});
    const all: SurfaceEvent[] = [];
    const asks = () => all.flatMap((event) => (event.type === 'film' ? [event.ask] : []));
    const seekHint = vi.fn();
    const log = vi.fn();
    const keys = createKeyHub(() => 0);
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <TvApp storage={() => ({ getItem: () => null }) as never} shown={shown} stacked={stacked} film={(key) => films()[key] ?? {}} previewing={() => false} said={() => undefined} send={(event) => all.push(event)} request={() => Promise.resolve(undefined)} fetch={fetch} image={(url) => url} prepare={Object.assign(() => {}, { ready: () => false })} engine={{ log, seekHint } as never} />
      </Keys.Provider>
    ));
    const press = (...codes: number[]) => codes.forEach((code) => keys.press(code, false));
    const rolling = { started: true, rolling: true, playing: true, duration: 600_000, position: 65_000 };
    const card = { id: 'tt5', kind: 'series' as const, name: 'Severance', logo: 'l/5', background: 'b/5' };
    const episode: StackedScreen = { kind: 'player', key: 'player-1', request: { card, playKey: 'tt5:1:1', title: 'Severance · S1:E1 · One', episodeTitle: 'S1:E1 · One', magnet: 'm', release: 'R', label: '1080p · WEB', subtitles: { kind: 'series', id: 'tt5:1:1' } } };
    setStacked([episode]);
    setShown({ screen: episode, keys: true });
    setFilms({ 'player-1': rolling });
    await vi.waitFor(() => expect(screenText()).toContain('Next episode')); // its episodes, looked up here
    for (const text of ['1:05', 'Audio & Subtitles', 'Episodes', 'Version', '· 1080p']) expect(screenText()).toContain(text);
    press(13);
    expect(asks().at(-1)).toEqual({ do: 'pause' });
    press(39); // a skip: the engine hears where it is heading, straight from here
    expect(seekHint).toHaveBeenCalledWith(75 / 600);
    press(40, 13); // Audio & Subtitles: what the film has is noted in the engine's log
    expect(log).toHaveBeenLastCalledWith('player: panel: audio none listed; subtitles 0');
    press(10009, 39, 13); // Episodes
    expect(screenText()).toContain('Season 1');
    press(10009, 39, 13); // Next episode
    expect(asks().at(-1)).toEqual({ do: 'episode', episode: videos[1] });
    press(39, 13); // Version: looked up here, offered in a sheet over the film
    await vi.waitFor(() => expect(screenText()).toContain('Best automatically'));
    press(40, 13); // the first version listed
    await vi.waitFor(() => expect(asks().at(-1)).toMatchObject({ do: 'version', choice: { kind: 'torrent', stream: { infoHash: 'abc' } }, atMs: 75_000 })); // while the skip settles: from its target
    press(10009);
    expect(asks().at(-1)).toEqual({ do: 'close' });
    // A free copy of a film: no episodes, nothing downloading; where the film is, is the page's to say.
    const film: StackedScreen = { kind: 'player', key: 'player-2', request: { card: { id: 'tt1', kind: 'movie', name: 'Dune' }, playKey: 'tt1', title: 'Dune', magnet: '', release: 'R', directUrl: 'https://free/dune.mp4', subtitles: { kind: 'movie', id: 'tt1' } } };
    setStacked([film]);
    setShown({ screen: film, keys: true });
    setFilms({ 'player-2': rolling });
    await vi.waitFor(() => expect(screenText()).toContain('Dune'));
    expect(screenText()).not.toContain('Severance');
    await vi.waitFor(() => expect(screenText()).not.toContain('Best automatically'));
    press(40, 39, 13);
    await vi.waitFor(() => expect(screenText()).toContain('Best automatically'));
    press(40, 13);
    await vi.waitFor(() => expect(asks().at(-1)).toMatchObject({ do: 'version', choice: { kind: 'torrent' } }));
    expect(asks().at(-1)).not.toHaveProperty('atMs');
    seekHint.mockClear();
    press(38, 39); // a skip: the engine has no part in a free copy
    expect(seekHint).not.toHaveBeenCalled();
    // A series whose episodes cannot be looked up plays on without them.
    const lone: StackedScreen = { kind: 'player', key: 'player-3', request: { card: { id: 'tt6', kind: 'series', name: 'Lost' }, playKey: 'tt6:1:1', title: 'Lost · S1:E1', magnet: 'm', release: 'R', subtitles: { kind: 'series', id: 'tt6:1:1' } } };
    setStacked([lone]);
    setShown({ screen: lone, keys: false });
    setFilms({ 'player-3': rolling });
    await vi.waitFor(() => expect(screenText()).toContain('Lost · S1:E1'));
    await new Promise((done) => setTimeout(done, 20));
    expect(screenText()).not.toContain('Episodes');
  });
  it('draws a title starting (asking the engine itself), the full trailer\'s interface, a plain message, and what the page has to say', async () => {
    const [shown, setShown] = createSignal<Shown>({ screen: null, keys: false });
    const [stacked, setStacked] = createSignal<StackedScreen[]>([]);
    const [films, setFilms] = createSignal<Record<string, Partial<FilmStatus>>>({});
    const [said, setSaid] = createSignal<{ text: string } | undefined>(undefined);
    const all: SurfaceEvent[] = [];
    const sent = () => all.filter((event) => event.type !== 'preview');
    const stats = { peers: 3, discovered: 9, verifiedPieces: 0, badPieces: 0, evictedPieces: 0, downloadedBytes: 0, downloadBps: 2 * 1048576, errors: 0 };
    const answers = [
      { phase: 'finding', id: 'abc', stats },
      { phase: 'ready', id: 'abc', name: 'Dune.2021.1080p', stats, files: [], fileIndex: 2, fileLength: 1e9, bufferedBytes: 1e9 },
    ];
    const status = vi.fn(() => Promise.resolve(answers.length > 1 ? answers.shift() : answers[0]));
    const prepare = Object.assign(vi.fn(), { ready: () => false });
    const keys = createKeyHub(() => 0);
    vi.useFakeTimers();
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <TvApp storage={() => ({ getItem: () => null }) as never} shown={shown} stacked={stacked} film={(key) => films()[key] ?? {}} previewing={() => false} said={said} send={(event) => all.push(event)} request={() => Promise.resolve(undefined)} fetch={() => Promise.reject(new Error('offline'))} image={(url) => url} prepare={prepare} engine={{ log: vi.fn(), status } as never} />
      </Keys.Provider>
    ));
    const on = (screen: StackedScreen, hasKeys = true) => {
      setStacked([screen]);
      setShown({ screen, keys: hasKeys });
    };
    // A title starting: the worker asks the engine, and tells the page when the film can play.
    on({ kind: 'starting', key: 'starting-1', title: 'Dune', logo: undefined, subtitle: undefined, backdrop: 'b/1', resumeAtMs: 0, label: '1080p · 2 GB' });
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).toContain('Connecting to 1080p · 2 GB…');
    expect(prepare).toHaveBeenCalledWith([expect.stringContaining('b/1')]);
    await vi.advanceTimersByTimeAsync(500);
    expect(sent().at(-1)).toEqual({ type: 'started', id: 'abc', release: 'Dune.2021.1080p', fileIndex: 2 });
    keys.press(10009, false); // Back: the page stops it
    expect(sent().at(-1)).toEqual({ type: 'back' });
    // The full trailer: its player is the page's, a film to the worker.
    on({ kind: 'trailer', key: 'trailer-1', name: 'Dune', logo: 'l/1', playLabel: 'Resume S1:E3' });
    setFilms({ 'trailer-1': { started: true, rolling: true, playing: true, duration: 120_000, position: 30_000 } });
    await vi.advanceTimersByTimeAsync(0);
    // The title's logo in place of its name; "Trailer" sits under it once it is there.
    sayLoaded(nodes((node) => node.src === 'l/1')[0] as ElementNode, 300, 70);
    for (const text of ['Trailer', '0:30', 'Resume S1:E3', 'Watch again']) expect(screenText()).toContain(text);
    const asks = () => all.flatMap((event) => (event.type === 'film' ? [event.ask] : []));
    keys.press(13, false);
    expect(asks().at(-1)).toEqual({ do: 'pause' });
    keys.press(40, false);
    keys.press(13, false);
    expect(asks().at(-1)).toEqual({ do: 'title' });
    keys.press(10009, false);
    expect(asks().at(-1)).toEqual({ do: 'close' });
    // A title without a logo: its name, while its trailer loads.
    on({ kind: 'trailer', key: 'trailer-2', name: 'Tenet', logo: undefined, playLabel: 'Play the film' });
    await vi.advanceTimersByTimeAsync(0);
    for (const text of ['Tenet', 'Loading trailer…']) expect(screenText()).toContain(text);
    // A plain message: OK or Back goes back, which is the page's to do. Not while the page has the remote.
    const told = sent().length;
    on({ kind: 'problem', key: 'problem-1', message: 'The torrent has no video file' }, false);
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).toContain('Something went wrong');
    keys.press(13, false);
    expect(sent()).toHaveLength(told);
    setShown({ ...shown(), keys: true });
    keys.press(13, false);
    expect(sent().at(-1)).toEqual({ type: 'back' });
    // What the page has to say shows as the worker's own messages do.
    setSaid({ text: 'Nobody is sharing S1:E2 right now' });
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).toContain('Nobody is sharing S1:E2 right now');
    vi.useRealTimers();
  });
});
