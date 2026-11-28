import { describe, expect, it, vi } from 'vitest';
import type { ToHost, ToWorker } from '../shared/host-protocol';
import { startHost } from './host';

function fakeWorker() {
  const sent: Array<{ message: ToWorker; transfer?: Transferable[] }> = [];
  let listener: (event: MessageEvent<ToHost>) => void = () => {};
  return {
    sent,
    worker: {
      postMessage: (message: ToWorker, transfer?: Transferable[]) => void sent.push({ message, ...(transfer ? { transfer } : {}) }),
      addEventListener: (_type: 'message', l: (event: MessageEvent<ToHost>) => void) => void (listener = l),
    },
    say: (data: ToHost) => listener({ data } as MessageEvent<ToHost>),
  };
}

describe('startHost', () => {
  it('hands the canvas, the screen, a copy of storage and the fonts to the worker', () => {
    const offscreen = {} as OffscreenCanvas;
    const { sent, worker } = fakeWorker();
    localStorage.clear();
    localStorage.setItem('bingeit.history', '[]');
    startHost({ canvas: { transferControlToOffscreen: () => offscreen, style: { visibility: '' } }, worker, keys: new EventTarget(), storage: localStorage, screen: { width: 1920, height: 1080 }, fonts: { Manrope: 'blob:1' }, atlases: { 'manrope-400.png': 'blob:2' }, imagesThroughEngine: true, dev: true });
    expect(sent[0]).toEqual({
      message: { type: 'init', canvas: offscreen, screen: { width: 1920, height: 1080 }, storage: { 'bingeit.history': '[]' }, fonts: { Manrope: 'blob:1' }, atlases: { 'manrope-400.png': 'blob:2' }, imagesThroughEngine: true, dev: true },
      transfer: [offscreen],
    });
  });

  it('forwards the remote only while focus is in a screen the worker draws, keeping the app\'s keys from the page', () => {
    const { sent, worker } = fakeWorker();
    const keys = new EventTarget();
    const surface = startHost({ canvas: { transferControlToOffscreen: () => ({}) as OffscreenCanvas, style: { visibility: '' } }, worker, keys, storage: localStorage, screen: { width: 1, height: 1 }, fonts: {}, atlases: {}, imagesThroughEngine: false, dev: false });
    const early = new KeyboardEvent('keydown', { keyCode: 39, cancelable: true });
    keys.dispatchEvent(early); // the page's own screens have the remote
    expect(early.defaultPrevented).toBe(false);
    surface.show({ kind: 'tabs' }, true);
    const right = new KeyboardEvent('keydown', { keyCode: 39, cancelable: true });
    keys.dispatchEvent(right);
    const other = new KeyboardEvent('keydown', { keyCode: 999, cancelable: true });
    keys.dispatchEvent(other);
    keys.dispatchEvent(Object.assign(new KeyboardEvent('keyup', { keyCode: 39 }), { pressed: 77 })); // from the laptop
    surface.show({ kind: 'tabs' }, false); // one of the page's own screens has the remote (the launch screen)
    keys.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 37 }));
    expect(right.defaultPrevented).toBe(true);
    expect(other.defaultPrevented).toBe(false);
    expect(sent.slice(1).map((s) => s.message)).toEqual([
      { type: 'show', screen: { kind: 'tabs' }, keys: true },
      { type: 'key', keyCode: 39, up: false, pressed: performance.timeOrigin + right.timeStamp },
      { type: 'key', keyCode: 999, up: false, pressed: expect.any(Number) },
      { type: 'key', keyCode: 39, up: true, pressed: 77 },
      { type: 'show', screen: { kind: 'tabs' }, keys: false },
    ]);
  });

  it('shows the canvas only while a screen is on it, and sends storage along when the page has changed it', async () => {
    const { sent, worker } = fakeWorker();
    const style = { visibility: '' };
    localStorage.clear();
    const surface = startHost({ canvas: { transferControlToOffscreen: () => ({}) as OffscreenCanvas, style }, worker, keys: new EventTarget(), storage: localStorage, screen: { width: 1, height: 1 }, fonts: {}, atlases: {}, imagesThroughEngine: false, dev: false });
    expect(style.visibility).toBe('hidden');
    surface.show({ kind: 'tabs' }, true);
    expect(style.visibility).toBe('visible');
    surface.hide({ kind: 'person', key: 'person-1', person: { name: 'Zendaya', role: 'Actor' } }); // another screen's leaving does not hide this one
    await Promise.resolve();
    expect(style.visibility).toBe('visible');
    localStorage.setItem('bingeit.list', '[1]'); // a title kept while it played, which covers the canvas
    surface.hide({ kind: 'tabs' });
    expect(style.visibility).toBe('visible'); // told at the end of the turn: another screen may take its place
    await Promise.resolve();
    expect(style.visibility).toBe('hidden');
    surface.show({ kind: 'tabs' }, true);
    surface.show({ kind: 'tabs' }, true);
    expect(sent.slice(1).map((s) => s.message)).toEqual([
      { type: 'show', screen: { kind: 'tabs' }, keys: true },
      { type: 'show', screen: null, keys: false },
      { type: 'show', screen: { kind: 'tabs' }, keys: true, storage: { 'bingeit.list': '[1]' } },
      { type: 'show', screen: { kind: 'tabs' }, keys: true },
    ]);
  });

  it('tells the worker of a title\'s page stacked over the tabs, when it is dropped, and whether its trailer plays', async () => {
    const { sent, worker } = fakeWorker();
    const style = { visibility: '' };
    const surface = startHost({ canvas: { transferControlToOffscreen: () => ({}) as OffscreenCanvas, style }, worker, keys: new EventTarget(), storage: localStorage, screen: { width: 1, height: 1 }, fonts: {}, atlases: {}, imagesThroughEngine: false, dev: false });
    const title = { kind: 'title' as const, key: 'title-1', card: { id: 'tt1', kind: 'movie' as const, name: 'Dune' }, bandwidthBps: 1 };
    surface.show(title, true);
    expect(style.visibility).toBe('visible');
    surface.previewing(true);
    surface.hide({ kind: 'tabs' }); // not the one on top
    surface.hide(title);
    surface.drop('title-1');
    await Promise.resolve();
    expect(sent.slice(1).map((s) => s.message)).toEqual([
      { type: 'show', screen: title, keys: true },
      { type: 'previewing', on: true },
      { type: 'show', screen: null, keys: false },
      { type: 'drop', key: 'title-1' },
    ]);
  });

  it('tells the worker of the screen that takes another\'s place before the one that left, so nothing is drawn between them', async () => {
    const { sent, worker } = fakeWorker();
    const style = { visibility: '' };
    const keys = new EventTarget();
    const surface = startHost({ canvas: { transferControlToOffscreen: () => ({}) as OffscreenCanvas, style }, worker, keys, storage: localStorage, screen: { width: 1, height: 1 }, fonts: {}, atlases: {}, imagesThroughEngine: false, dev: false });
    const starting = { kind: 'starting' as const, key: 'starting-1', title: 'Dune' };
    const problem = { kind: 'problem' as const, key: 'problem-1', message: 'No peers' };
    surface.show(starting, true);
    // The start failed: its screen leaves the stack and the message takes its place, in one turn.
    surface.hide(starting);
    surface.drop('starting-1');
    keys.dispatchEvent(Object.assign(new Event('keydown'), { keyCode: 13 })); // between the two, the remote is nobody's
    surface.show(problem, true);
    await Promise.resolve();
    expect(style.visibility).toBe('visible');
    expect(sent.slice(1).map((s) => s.message)).toEqual([
      { type: 'show', screen: starting, keys: true },
      { type: 'show', screen: problem, keys: true },
      { type: 'drop', key: 'starting-1' },
    ]);
    surface.say('Nobody is sharing S1:E2 right now');
    expect(sent.at(-1)?.message).toEqual({ type: 'say', text: 'Nobody is sharing S1:E2 right now' });
  });

  it('tells the worker of a player\'s interface over the film, and what changes in the film', async () => {
    const { sent, worker } = fakeWorker();
    const surface = startHost({ canvas: { transferControlToOffscreen: () => ({}) as OffscreenCanvas, style: { visibility: '' } }, worker, keys: new EventTarget(), storage: localStorage, screen: { width: 1, height: 1 }, fonts: {}, atlases: {}, imagesThroughEngine: false, dev: false });
    const card = { id: 'tt1', kind: 'movie' as const, name: 'Dune' };
    const player = { kind: 'player' as const, key: 'player-1', request: { card, playKey: 'tt1', title: 'Dune', magnet: 'm', release: 'r', subtitles: { kind: 'movie' as const, id: 'tt1' } } };
    surface.show(player, true);
    surface.film('player-1', { playing: true, position: 1000 });
    surface.hide(player);
    surface.drop('player-1');
    await Promise.resolve();
    expect(sent.slice(1).map((s) => s.message)).toEqual([
      { type: 'show', screen: player, keys: true },
      { type: 'film', key: 'player-1', status: { playing: true, position: 1000 } },
      { type: 'show', screen: null, keys: false },
      { type: 'drop', key: 'player-1' },
    ]);
  });

  it('sends the answer to what the worker asked for (the full trailer\'s Play), or its closing, back to it', () => {
    const { sent, worker } = fakeWorker();
    const surface = startHost({ canvas: { transferControlToOffscreen: () => ({}) as OffscreenCanvas, style: { visibility: '' } }, worker, keys: new EventTarget(), storage: localStorage, screen: { width: 1, height: 1 }, fonts: {}, atlases: {}, imagesThroughEngine: false, dev: false });
    surface.answer({ picked: 'play' });
    surface.answer();
    expect(sent.slice(1).map((s) => s.message)).toEqual([{ type: 'answer', answer: { picked: 'play' } }, { type: 'answer' }]);
  });

  it('passes on what happens in a screen to those listening', () => {
    const { worker, say } = fakeWorker();
    const surface = startHost({ canvas: { transferControlToOffscreen: () => ({}) as OffscreenCanvas, style: { visibility: '' } }, worker, keys: new EventTarget(), storage: localStorage, screen: { width: 1, height: 1 }, fonts: {}, atlases: {}, imagesThroughEngine: false, dev: false });
    const heard = vi.fn();
    const stop = surface.on(heard);
    say({ type: 'ready' });
    stop();
    say({ type: 'back' });
    expect(heard.mock.calls).toEqual([[{ type: 'ready' }]]);
  });

  it('saves what the worker writes to storage', () => {
    const { worker, say } = fakeWorker();
    const storage = { length: 0, key: vi.fn(), getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn() } as unknown as Storage;
    startHost({ canvas: { transferControlToOffscreen: () => ({}) as OffscreenCanvas, style: { visibility: '' } }, worker, keys: new EventTarget(), storage, screen: { width: 1, height: 1 }, fonts: {}, atlases: {}, imagesThroughEngine: false, dev: false });
    say({ type: 'storage', key: 'a', value: '1' });
    say({ type: 'storage', key: 'a', value: null });
    expect(storage.setItem).toHaveBeenCalledWith('a', '1');
    expect(storage.removeItem).toHaveBeenCalledWith('a');
  });
});
