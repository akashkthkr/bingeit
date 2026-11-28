import { cleanup, render } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Surface } from '../../host/host';
import { screenId, type SurfaceEvent } from '../../shared/host-protocol';
import { KeysActive } from '../remote/use-keys';
import { OnScreen } from '../trailer/on-screen';
import { SurfaceScreen } from './SurfaceScreen';

afterEach(cleanup);

function surface() {
  let listener: (event: SurfaceEvent) => void = () => {};
  const calls: string[] = [];
  const it: Surface = {
    show: (screen, keys) => void calls.push(`show ${screenId(screen)} ${keys}`),
    hide: (screen) => void calls.push(`hide ${screenId(screen)}`),
    drop: (key) => void calls.push(`drop ${key}`),
    previewing: () => {},
    film: () => {},
    say: () => {},
    on: (l) => ((listener = l), () => void calls.push('stopped')),
    answer: (answer) => void calls.push(`answer ${JSON.stringify(answer)}`),
  };
  return { it, calls, say: (event: SurfaceEvent) => listener(event) };
}

const tab = (id: 'home' | 'movies') => ({ kind: 'tab' as const, tab: id });

describe('SurfaceScreen', () => {
  it('tells the worker when its tab is on screen and whether focus is in it, and when it leaves', () => {
    const { it: s, calls } = surface();
    const [shown, setShown] = createSignal(false);
    const [focused, setFocused] = createSignal(false);
    const { unmount } = render(() => (
      <OnScreen.Provider value={shown}>
        <KeysActive.Provider value={focused}>
          <SurfaceScreen screen={tab('home')} surface={s} onUp={() => {}} onOpen={() => {}} onResume={() => {}} />
        </KeysActive.Provider>
      </OnScreen.Provider>
    ));
    expect(calls).toEqual([]); // not on screen yet
    setShown(true);
    setFocused(true);
    setFocused(false);
    setShown(false);
    expect(calls).toEqual(['show home false', 'show home true', 'show home false', 'hide home']);
    unmount();
    expect(calls.slice(4)).toEqual(['stopped', 'hide home']);
  });

  it('acts on what happens in its tab, while it is the one on screen', () => {
    const { it: s, say } = surface();
    const [shown, setShown] = createSignal(true);
    const heard = { onUp: vi.fn(), onOpen: vi.fn(), onResume: vi.fn(), onReady: vi.fn() };
    const card = { id: '1', kind: 'movie' as const, name: 'One' };
    render(() => (
      <OnScreen.Provider value={shown}>
        <SurfaceScreen screen={tab('home')} surface={s} {...heard} />
        <SurfaceScreen screen={tab('movies')} surface={surface().it} onUp={() => {}} onOpen={() => {}} onResume={() => {}} />
      </OnScreen.Provider>
    ));
    say({ type: 'up' });
    say({ type: 'open', card });
    say({ type: 'resume', card });
    say({ type: 'ready' });
    expect([heard.onUp.mock.calls, heard.onOpen.mock.calls, heard.onResume.mock.calls, heard.onReady.mock.calls]).toEqual([[[]], [[card]], [[card]], [[]]]);
    setShown(false);
    say({ type: 'up' }); // another tab's: not this one's to act on
    expect(heard.onUp).toHaveBeenCalledTimes(1);
  });

  it('for a title\'s page: passes on what it asks for, and drops it when it leaves the stack', () => {
    const { it: s, calls, say } = surface();
    const heard = { onOpen: vi.fn(), onBack: vi.fn(), onPlay: vi.fn(), onPerson: vi.fn(), onTrailer: vi.fn() };
    const card = { id: 'tt1', kind: 'movie' as const, name: 'Dune' };
    const { unmount } = render(() => (
      <KeysActive.Provider value={() => true}>
        <SurfaceScreen screen={{ kind: 'title', key: 'title-1', card, bandwidthBps: 1 }} surface={s} {...heard} />
      </KeysActive.Provider>
    ));
    expect(calls).toEqual(['show title-1 true']);
    const request = { card, playKey: 'tt1', title: 'Dune', magnet: 'm', release: 'r', subtitles: { kind: 'movie' as const, id: 'tt1' } };
    const title = { ...card, genres: [], cast: [], episodes: [] };
    say({ type: 'back' });
    say({ type: 'play', request });
    say({ type: 'person', person: { name: 'Zendaya', role: 'Actor' } });
    say({ type: 'trailer', title, playLabel: 'Play the film' });
    say({ type: 'up' }); // a tab's: nothing here hears it
    say({ type: 'resume', card });
    say({ type: 'ready' });
    say({ type: 'preview' }); // the preview layer's
    expect([heard.onBack.mock.calls, heard.onPlay.mock.calls, heard.onPerson.mock.calls]).toEqual([[[]], [[request]], [[{ name: 'Zendaya', role: 'Actor' }]]]);
    expect(heard.onTrailer.mock.calls[0]?.slice(0, 2)).toEqual([title, 'Play the film']);
    (heard.onTrailer.mock.calls[0]?.[2] as () => void)(); // the trailer's Play button
    expect(calls[calls.length - 1]).toBe('answer {"picked":"play"}');
    expect(document.body.textContent).toBe(''); // the page draws nothing for it: its sheets and messages are the worker's
    unmount();
    expect(calls.slice(-3)).toEqual(['stopped', 'hide title-1', 'drop title-1']);
  });

  it('for a person\'s titles: passes on the title chosen and Back, and drops it when it leaves the stack', () => {
    const { it: s, calls, say } = surface();
    const heard = { onOpen: vi.fn(), onBack: vi.fn() };
    const card = { id: 'tt1', kind: 'movie' as const, name: 'Dune' };
    const { unmount } = render(() => (
      <KeysActive.Provider value={() => true}>
        <SurfaceScreen screen={{ kind: 'person', key: 'person-1', person: { name: 'Zendaya', role: 'Actor' } }} surface={s} {...heard} />
      </KeysActive.Provider>
    ));
    expect(calls).toEqual(['show person-1 true']);
    say({ type: 'open', card });
    say({ type: 'back' });
    expect([heard.onOpen.mock.calls, heard.onBack.mock.calls]).toEqual([[[card]], [[]]]);
    unmount();
    expect(calls.slice(-3)).toEqual(['stopped', 'hide person-1', 'drop person-1']);
  });

  it('for the player: passes on what its interface asks of the film, and drops it when it leaves', () => {
    const { it: s, calls, say } = surface();
    const onFilm = vi.fn();
    const card = { id: 'tt1', kind: 'movie' as const, name: 'Dune' };
    const request = { card, playKey: 'tt1', title: 'Dune', magnet: 'm', release: 'r', subtitles: { kind: 'movie' as const, id: 'tt1' } };
    const { unmount } = render(() => (
      <KeysActive.Provider value={() => true}>
        <SurfaceScreen screen={{ kind: 'player', key: 'player-1', request }} surface={s} onFilm={onFilm} />
      </KeysActive.Provider>
    ));
    expect(calls).toEqual(['show player-1 true']);
    say({ type: 'film', ask: { do: 'pause' } });
    say({ type: 'open', card }); // nothing to open from a player
    expect(onFilm.mock.calls).toEqual([[{ do: 'pause' }]]);
    unmount();
    expect(calls.slice(-3)).toEqual(['stopped', 'hide player-1', 'drop player-1']);
  });

  it('for a title starting: passes on the torrent that will play, and Back; then drops it', () => {
    const { it: s, calls, say } = surface();
    const onStarted = vi.fn();
    const onBack = vi.fn();
    const { unmount } = render(() => (
      <KeysActive.Provider value={() => true}>
        <SurfaceScreen screen={{ kind: 'starting', key: 'starting-1', title: 'Dune' }} surface={s} onStarted={onStarted} onBack={onBack} />
      </KeysActive.Provider>
    ));
    expect(calls).toEqual(['show starting-1 true']);
    say({ type: 'started', id: 'abc', release: 'Dune.2021', fileIndex: 3 });
    expect(onStarted).toHaveBeenCalledWith('abc', 'Dune.2021', 3);
    say({ type: 'back' });
    expect(onBack).toHaveBeenCalled();
    unmount();
    expect(calls.slice(-3)).toEqual(['stopped', 'hide starting-1', 'drop starting-1']);
  });

  it('for a screen that hears of nothing but titles opened: ignores the rest', () => {
    const { it: s, say } = surface();
    const onOpen = vi.fn();
    render(() => <SurfaceScreen screen={tab('home')} surface={s} onOpen={onOpen} />);
    const card = { id: 'tt1', kind: 'movie' as const, name: 'Dune' };
    for (const event of [{ type: 'up' }, { type: 'resume', card }, { type: 'ready' }, { type: 'back' }, { type: 'person', person: { name: 'Zendaya', role: 'Actor' } }, { type: 'trailer', title: { ...card, genres: [], cast: [], episodes: [] }, playLabel: 'Play' }, { type: 'started', id: 'abc', release: undefined, fileIndex: 0 }, { type: 'film', ask: { do: 'close' } }] as SurfaceEvent[]) say(event);
    say({ type: 'play', request: { card, playKey: 'tt1', title: 'Dune', magnet: 'm', release: 'r', subtitles: { kind: 'movie', id: 'tt1' } } });
    say({ type: 'open', card });
    expect(onOpen).toHaveBeenCalledWith(card);
  });
});
