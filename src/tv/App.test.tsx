/** @jsxImportSource @solidtv/solid */
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FilmStatus, StackedScreen, SurfaceEvent, TitleScreen } from '../shared/host-protocol';
import { TvApp } from './App';
import { Keys, createKeyHub } from './keys';
import type { Shown } from './start';
import { renderTv, screenText } from './testing/render';

let dispose = () => {};
afterEach(() => dispose());

describe('TvApp', () => {
  it('draws Home while the page shows it, takes the remote while focus is in it, and tells the page what happens', async () => {
    const fetch = vi.fn((url: string) =>
      url.includes('/catalog/movie/top')
        ? Promise.resolve(new Response(JSON.stringify({ metas: [{ id: 'tt1', name: 'Dune', poster: 'https://images.metahub.space/poster/small/tt1/img' }, { id: 'tt7', name: 'Tenet', trailers: [{ source: 'yt7' }] }] })))
        : url.includes('/meta/movie/tt1')
          ? Promise.resolve(new Response(JSON.stringify({ meta: { id: 'tt1', name: 'Dune', cast: ['Zendaya'], trailers: [{ source: 'yt1' }] } })))
          : url.includes('/stream/movie/tt1')
            ? Promise.resolve(new Response(JSON.stringify({ streams: [{ infoHash: 'ABC', title: 'Dune.1080p\n👤 300 💾 2 GB' }] })))
            : Promise.reject(new Error('offline')),
    );
    const entry = (id: string, name: string) => ({ card: { id, kind: 'movie', name }, positionMs: 600000, durationMs: 6000000, at: 1 });
    // One film not in any list, and one that is: its tile shows how far in it is, in every tab.
    const watched = { 'bingeit.history': JSON.stringify([entry('tt9', 'Arrival'), entry('tt1', 'Dune')]) };
    const stored = (items: Record<string, string>): Storage => ({ getItem: (key: string) => items[key] ?? null }) as Storage;
    const [storage, setStorage] = createSignal(stored({}));
    const [shown, setShown] = createSignal<Shown>({ screen: null, keys: false });
    const tab = (id: 'home' | 'movies' | 'mylist', keys: boolean): Shown => ({ screen: { kind: 'tab', tab: id }, keys });
    const [stacked, setStacked] = createSignal<StackedScreen[]>([]);
    const [film, setFilm] = createSignal<Partial<FilmStatus>>({});
    const [previewing] = createSignal(false);
    const request = vi.fn(() => Promise.resolve<{ picked: string } | undefined>(undefined));
    const all: SurfaceEvent[] = [];
    // Where previews play is told apart, below.
    const sent = { get list() { return all.filter((event) => event.type !== 'preview'); } };
    const ask = vi.fn(() => Promise.resolve(undefined));
    const log = vi.fn();
    const seekHint = vi.fn();
    const keys = createKeyHub(() => 0);
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <TvApp storage={storage} shown={shown} stacked={stacked} film={film} previewing={previewing} send={(event) => all.push(event)} ask={ask} request={request} fetch={fetch} image={(url) => url} prepare={() => {}} engine={{ log, seekHint } as never} />
      </Keys.Provider>
    ));
    await vi.waitFor(() => expect(screenText()).toContain('Dune'));
    expect(sent.list).toEqual([{ type: 'ready' }]);
    keys.press(13, false); // focus is not in the tab: the page has the remote
    expect(sent.list).toHaveLength(1);
    setShown(tab('home', true));
    keys.press(13, false);
    keys.press(38, false);
    expect(sent.list.slice(1)).toEqual([{ type: 'open', card: { id: 'tt1', kind: 'movie', name: 'Dune', poster: 'https://images.metahub.space/poster/small/tt1/img' } }, { type: 'up' }]);
    // A film watched on the page: Continue watching comes first, and OK plays on.
    setStorage(stored(watched));
    await vi.waitFor(() => expect(screenText()).toContain('Continue watching'));
    keys.press(13, false);
    expect(sent.list[sent.list.length - 1]).toEqual({ type: 'resume', card: { id: 'tt9', kind: 'movie', name: 'Arrival' } });
    // The other tabs are made when the page first shows them, and kept.
    setShown(tab('movies', true));
    await vi.waitFor(() => expect(screenText()).toContain('Top 10 films right now'));
    await new Promise((done) => setTimeout(done, 20)); // its rows' lists, already fetched for Home, arrive
    keys.press(13, false); // a chip: its choices are offered on the page
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Genre' }));
    keys.press(40, false);
    keys.press(13, false);
    expect(sent.list[sent.list.length - 1]).toMatchObject({ type: 'open', card: { id: 'tt1' } });
    setShown(tab('mylist', true));
    await vi.waitFor(() => expect(screenText()).toContain('Your list is empty.'));
    setStorage(stored({ 'bingeit.library': JSON.stringify({ list: [{ id: 'tt5', kind: 'series', name: 'Severance' }] }) }));
    await vi.waitFor(() => expect(screenText()).toContain('My List · 1 title'));
    // Where a preview plays: the shown tab's, once focus has rested there; none while the page covers the canvas.
    setShown(tab('home', true));
    await vi.waitFor(() => expect(all[all.length - 1]).toMatchObject({ type: 'preview', spot: { card: { kind: 'movie' }, x: expect.any(Number) } }), { timeout: 3000 });
    setShown({ screen: null, keys: false });
    expect(all[all.length - 1]).toEqual({ type: 'preview' });
    setShown(tab('movies', false));
    expect(screenText()).toContain('My List'); // still there, not shown
    // A title's page, stacked over the tabs: what it asks for goes to the page.
    const title: TitleScreen = { kind: 'title', key: 'title-1', card: { id: 'tt1', kind: 'movie', name: 'Dune', trailers: ['yt1'] }, bandwidthBps: 40e6 };
    setStorage(stored({ 'bingeit.history': JSON.stringify([entry('tt9', 'Arrival')]) })); // another title is being watched, not this one
    setStacked([title]);
    setShown({ screen: title, keys: true });
    await vi.waitFor(() => expect(screenText()).toContain('More like this'));
    await vi.waitFor(() => expect(screenText()).toContain('Starring'));
    keys.press(39, false); // Trailer
    request.mockResolvedValueOnce({ picked: 'play' });
    keys.press(13, false);
    expect(request).toHaveBeenLastCalledWith({ type: 'trailer', title: expect.objectContaining({ id: 'tt1' }), playLabel: 'Play the film' });
    await vi.waitFor(() => expect(sent.list[sent.list.length - 1]).toMatchObject({ type: 'play', request: { playKey: 'tt1', magnet: expect.stringContaining('btih:abc') } })); // its Play button
    keys.press(13, false); // the trailer again, closed without playing
    keys.press(39, false); // My List
    keys.press(13, false);
    expect(sent.list[sent.list.length - 1]).toEqual({ type: 'toast', message: 'Added Dune to My List' });
    keys.press(39, false);
    keys.press(39, false); // Versions: offered on the page
    keys.press(13, false);
    await vi.waitFor(() => expect(ask).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Versions' })));
    keys.press(40, false); // Cast & crew
    keys.press(13, false);
    expect(sent.list[sent.list.length - 1]).toEqual({ type: 'person', person: { name: 'Zendaya', role: 'Actor' } });
    keys.press(40, false); // More like this
    await vi.waitFor(() => expect(all[all.length - 1]).toMatchObject({ type: 'preview', spot: { card: { id: 'tt7' } } }), { timeout: 3000 });
    keys.press(13, false);
    expect(sent.list[sent.list.length - 1]).toMatchObject({ type: 'open', card: { id: 'tt7' } });
    keys.press(10009, false);
    expect(sent.list[sent.list.length - 1]).toEqual({ type: 'back' });
    setShown(tab('home', true));
    setStacked([]); // dropped by the page
    await new Promise((done) => setTimeout(done, 20));
    expect(screenText()).not.toContain('More like this');
  });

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
    const ask = vi.fn(() => Promise.resolve<{ picked: number } | undefined>({ picked: 1 }));
    const seekHint = vi.fn();
    const log = vi.fn();
    const keys = createKeyHub(() => 0);
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <TvApp storage={() => ({ getItem: () => null }) as never} shown={shown} stacked={stacked} film={(key) => films()[key] ?? {}} previewing={() => false} send={(event) => all.push(event)} ask={ask} request={() => Promise.resolve(undefined)} fetch={fetch} image={(url) => url} prepare={() => {}} engine={{ log, seekHint } as never} />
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
    press(39, 13); // Version: looked up here, offered on the page over the film
    await vi.waitFor(() => expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Versions', overVideo: true })));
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
    press(40, 39, 13);
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(2));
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
});
