import { describe, expect, it, vi } from 'vitest';
import type { SurfaceEvent } from '../shared/host-protocol';
import type { PageLink } from './start';

const press = vi.fn();
let start: (hub: { press: typeof press }) => void = () => {};
vi.mock('./start', () => ({ startApp: vi.fn(() => new Promise((resolve) => (start = resolve))) }));
vi.mock('./App', () => ({ TvApp: () => null }));

describe('the worker entry', () => {
  it('starts the app on init, and passes keys on, keeping those that come before it is up', async () => {
    const { listen } = await import('./main');
    const { startApp } = await import('./start');
    const scope = { onmessage: null as ((e: MessageEvent) => void) | null, postMessage: vi.fn(), requestAnimationFrame: vi.fn(), fetch: vi.fn() };
    listen(scope as never);
    const send = (data: unknown) => scope.onmessage?.({ data } as MessageEvent);
    send({ type: 'init', canvas: {}, screen: { width: 1, height: 1 }, storage: {}, fonts: {}, atlases: {}, imagesThroughEngine: false, dev: false });
    send({ type: 'key', keyCode: 39, up: false, pressed: 5 }); // before the app is up
    expect(startApp).toHaveBeenCalled();
    start({ press });
    await Promise.resolve();
    send({ type: 'key', keyCode: 37, up: true });
    expect(press.mock.calls).toEqual([
      [39, false, 5],
      [37, true, undefined],
    ]);
    // What the page shows, and its storage when it has changed, reach the app as they come.
    const link = vi.mocked(startApp).mock.calls[0]?.[3] as PageLink;
    const tabs = { kind: 'tabs' };
    expect([link.shown(), link.stored()]).toEqual([{ screen: null, keys: false }, undefined]);
    send({ type: 'show', screen: tabs, keys: true });
    expect([link.shown(), link.stored()]).toEqual([{ screen: tabs, keys: true }, undefined]);
    expect(link.stacked()).toEqual([]); // the tabs are not stacked: they are always there
    send({ type: 'show', screen: null, keys: false, storage: { a: '1' } });
    expect([link.shown(), link.stored()]).toEqual([{ screen: null, keys: false }, { a: '1' }]);
    // A title's page is stacked from when the page first shows it until it drops it.
    const title = { kind: 'title', key: 'title-1', card: { id: 'tt1', kind: 'movie', name: 'Dune' }, bandwidthBps: 1 };
    expect(link.stacked()).toEqual([]);
    send({ type: 'show', screen: title, keys: true });
    send({ type: 'show', screen: title, keys: false }); // shown again: still one
    expect(link.stacked()).toEqual([title]);
    expect(link.shown()).toEqual({ screen: title, keys: false });
    // So is a person's titles, over it.
    const person = { kind: 'person', key: 'person-1', person: { name: 'Zendaya', role: 'Actor' } };
    send({ type: 'show', screen: person, keys: true });
    expect(link.stacked()).toEqual([title, person]);
    send({ type: 'drop', key: 'person-1' });
    send({ type: 'drop', key: 'title-1' });
    expect(link.stacked()).toEqual([]);
    // What the page says of a film adds up under its player's key, until the player is dropped.
    expect(link.film('player-1')).toEqual({});
    send({ type: 'film', key: 'player-1', status: { started: true, position: 0 } });
    send({ type: 'film', key: 'player-1', status: { position: 500, cue: 'Hello' } });
    send({ type: 'film', key: 'player-2', status: { started: false } });
    expect([link.film('player-1'), link.film('player-2')]).toEqual([{ started: true, position: 500, cue: 'Hello' }, { started: false }]);
    send({ type: 'drop', key: 'player-1' });
    expect([link.film('player-1'), link.film('player-2')]).toEqual([{}, { started: false }]);
    // Whether the trailer preview asked for is playing.
    expect(link.previewing()).toBe(false);
    send({ type: 'previewing', on: true });
    expect(link.previewing()).toBe(true);
    // What the page has to say over the screens: each time anew, also the same words twice.
    expect(link.said()).toBeUndefined();
    send({ type: 'say', text: 'Nobody is sharing S1:E2 right now' });
    const said = link.said();
    expect(said).toEqual({ text: 'Nobody is sharing S1:E2 right now' });
    send({ type: 'say', text: 'Nobody is sharing S1:E2 right now' });
    expect(link.said()).not.toBe(said);
    // Something is asked of the page (the full trailer), and its answer (or its closing) comes back.
    const trailer: SurfaceEvent = { type: 'trailer', title: { id: 'tt1', kind: 'movie', name: 'Dune', genres: [], cast: [], episodes: [] }, playLabel: 'Play the film' };
    const first = link.request(trailer);
    expect(scope.postMessage).toHaveBeenCalledWith(trailer);
    send({ type: 'answer', answer: { picked: 'play' } });
    expect(await first).toEqual({ picked: 'play' });
    const second = link.request(trailer);
    send({ type: 'answer' });
    expect(await second).toBeUndefined();
    send({ type: 'answer' }); // none asked: ignored
  });

  it('hands the app the fonts and atlases the page sends after the start', async () => {
    vi.resetModules();
    const { listen } = await import('./main');
    const { startApp } = await import('./start');
    vi.mocked(startApp).mockClear();
    const scope = { onmessage: null as ((e: MessageEvent) => void) | null, postMessage: vi.fn(), requestAnimationFrame: vi.fn(), fetch: vi.fn() };
    listen(scope as never);
    const send = (data: unknown) => scope.onmessage?.({ data } as MessageEvent);
    send({ type: 'init', canvas: {}, screen: { width: 1, height: 1 }, storage: {}, fonts: {}, atlases: {}, assetsFollow: true, fontFamilies: [], imagesThroughEngine: false, dev: false });
    const link = vi.mocked(startApp).mock.calls[0]?.[3] as PageLink;
    const assets = { type: 'assets', fonts: { Manrope: 'blob:m' }, atlases: {} };
    send(assets);
    expect(await link.assets).toEqual(assets);
  });
});
