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
    const watched = { 'bingeit.history': JSON.stringify([{ card: { id: 'tt9', kind: 'movie', name: 'Arrival' }, positionMs: 600000, durationMs: 6000000, at: 1 }]) };
    const stored = (items: Record<string, string>): Storage => ({ getItem: (key: string) => items[key] ?? null }) as Storage;
    const [storage, setStorage] = createSignal(stored({}));
    const [shown, setShown] = createSignal<Shown>({ tab: null, keys: false });
    const sent: SurfaceEvent[] = [];
    const keys = createKeyHub(() => 0);
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <TvApp storage={storage} shown={shown} send={(event) => sent.push(event)} fetch={fetch} image={(url) => url} prepare={() => {}} engine={{ log: vi.fn() } as never} />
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
  });
});
