/** @jsxImportSource @solidtv/solid */
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SurfaceEvent } from '../shared/host-protocol';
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
        ? Promise.resolve(new Response(JSON.stringify({ metas: [{ id: 'tt1', name: 'Dune', poster: 'https://images.metahub.space/poster/small/tt1/img' }] })))
        : Promise.reject(new Error('offline')),
    );
    const entry = (id: string, name: string) => ({ card: { id, kind: 'movie', name }, positionMs: 600000, durationMs: 6000000, at: 1 });
    // One film not in any list, and one that is: its tile shows how far in it is, in every tab.
    const watched = { 'bingeit.history': JSON.stringify([entry('tt9', 'Arrival'), entry('tt1', 'Dune')]) };
    const stored = (items: Record<string, string>): Storage => ({ getItem: (key: string) => items[key] ?? null }) as Storage;
    const [storage, setStorage] = createSignal(stored({}));
    const [shown, setShown] = createSignal<Shown>({ tab: null, keys: false });
    const sent: SurfaceEvent[] = [];
    const ask = vi.fn(() => Promise.resolve(undefined));
    const keys = createKeyHub(() => 0);
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <TvApp storage={storage} shown={shown} send={(event) => sent.push(event)} ask={ask} fetch={fetch} image={(url) => url} prepare={() => {}} engine={{ log: vi.fn() } as never} />
      </Keys.Provider>
    ));
    await vi.waitFor(() => expect(screenText()).toContain('Dune'));
    expect(sent).toEqual([{ type: 'ready' }]);
    keys.press(13, false); // focus is not in the tab: the page has the remote
    expect(sent).toHaveLength(1);
    setShown({ tab: 'home', keys: true });
    keys.press(13, false);
    keys.press(38, false);
    expect(sent.slice(1)).toEqual([{ type: 'open', card: { id: 'tt1', kind: 'movie', name: 'Dune', poster: 'https://images.metahub.space/poster/small/tt1/img' } }, { type: 'up' }]);
    // A film watched on the page: Continue watching comes first, and OK plays on.
    setStorage(stored(watched));
    await vi.waitFor(() => expect(screenText()).toContain('Continue watching'));
    keys.press(13, false);
    expect(sent[sent.length - 1]).toEqual({ type: 'resume', card: { id: 'tt9', kind: 'movie', name: 'Arrival' } });
    // The other tabs are made when the page first shows them, and kept.
    setShown({ tab: 'movies', keys: true });
    await vi.waitFor(() => expect(screenText()).toContain('Top 10 films right now'));
    await new Promise((done) => setTimeout(done, 20)); // its rows' lists, already fetched for Home, arrive
    keys.press(13, false); // a chip: its choices are offered on the page
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: 'Genre' }));
    keys.press(40, false);
    keys.press(13, false);
    expect(sent[sent.length - 1]).toMatchObject({ type: 'open', card: { id: 'tt1' } });
    setShown({ tab: 'mylist', keys: true });
    await vi.waitFor(() => expect(screenText()).toContain('Your list is empty.'));
    setStorage(stored({ 'bingeit.library': JSON.stringify({ list: [{ id: 'tt5', kind: 'series', name: 'Severance' }] }) }));
    await vi.waitFor(() => expect(screenText()).toContain('My List · 1 title'));
    setShown({ tab: 'movies', keys: false });
    expect(screenText()).toContain('My List'); // still there, not shown
  });

});
