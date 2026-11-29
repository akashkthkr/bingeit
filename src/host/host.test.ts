import { describe, expect, it, vi } from 'vitest';
import type { ToHost, ToWorker } from '../shared/host-protocol';
import { snapshot, type Booted } from './bootstrap';
import { startHost } from './host';

/** A worker the page's HTML started, which said `early` before the app's script listened. */
const started = (worker: Booted['worker'], early: Array<MessageEvent<ToHost>> = [], revealedAt?: number): Booted => ({ worker, storage: JSON.stringify(snapshot(localStorage)), release: () => early.splice(0), pageMay: Promise.resolve(), times: { began: 0, made: 0, parsed: 0, transferred: 0, stored: 0, sent: 0 }, revealedAt: () => revealedAt });

function fakeWorker() {
  const sent: Array<{ message: ToWorker; transfer?: Transferable[] }> = [];
  let listener: (event: MessageEvent<ToHost>) => void = () => {};
  return {
    sent,
    worker: {
      postMessage: (message: ToWorker, transfer?: Transferable[]) => void sent.push({ message, ...(transfer ? { transfer } : {}) }),
      addEventListener: (_type: 'message', l: (event: MessageEvent<ToHost>) => void) => void (listener = l),
      removeEventListener: () => {},
    },
    say: (data: ToHost) => listener({ data } as MessageEvent<ToHost>),
  };
}

describe('startHost', () => {
  it('hears what the worker said before the app\'s script listened once the screens are drawn, in order, before what it says since', async () => {
    const { worker, say } = fakeWorker();
    const early = [{ data: { type: 'ready' } } as MessageEvent<ToHost>];
    const surface = startHost({ canvas: { style: { visibility: '' } }, booted: started(worker, early), keys: new EventTarget(), storage: localStorage });
    const heard: string[] = [];
    surface.on((event) => heard.push(event.type)); // the screens listen as they are drawn
    say({ type: 'back' }); // said since: after the early one
    expect(heard).toEqual([]);
    await new Promise((r) => setTimeout(r, 0));
    expect(heard).toEqual(['ready', 'back']);
  });

  it('takes over a Home the page\'s loader already showed: the remote stays the worker\'s, the canvas shown', () => {
    const { sent, worker } = fakeWorker();
    const keys = new EventTarget();
    const canvas = { style: { visibility: 'hidden' } };
    const surface = startHost({ canvas, booted: started(worker, [], 1234), keys, storage: localStorage });
    expect(surface.revealedAt).toBe(1234);
    expect(canvas.style.visibility).toBe('visible');
    keys.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 40 }));
    expect(sent.at(-1)?.message).toMatchObject({ type: 'key', keyCode: 40, up: false });
  });

  it('forwards the remote only while focus is in a screen the worker draws, keeping the app\'s keys from the page', () => {
    const { sent, worker } = fakeWorker();
    const keys = new EventTarget();
    const surface = startHost({ canvas: { style: { visibility: '' } }, booted: started(worker), keys, storage: localStorage });
    const early = new KeyboardEvent('keydown', { keyCode: 39, cancelable: true });
    keys.dispatchEvent(early); // the page's own screens have the remote
    keys.dispatchEvent(new KeyboardEvent('keyup', { keyCode: 39 }));
    expect(early.defaultPrevented).toBe(false);
    surface.show({ kind: 'tabs' }, true);
    const right = new KeyboardEvent('keydown', { keyCode: 39, cancelable: true });
    keys.dispatchEvent(right);
    const other = new KeyboardEvent('keydown', { keyCode: 999, cancelable: true });
    keys.dispatchEvent(other);
    keys.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 39 })); // not released since: the remote repeating a key held
    keys.dispatchEvent(Object.assign(new KeyboardEvent('keyup', { keyCode: 39 }), { pressed: 77 })); // from the laptop
    surface.show({ kind: 'tabs' }, false); // one of the page's own screens has the remote (the launch screen)
    keys.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 37 }));
    expect(right.defaultPrevented).toBe(true);
    expect(other.defaultPrevented).toBe(false);
    expect(sent.map((s) => s.message)).toEqual([
      { type: 'show', screen: { kind: 'tabs' }, keys: true },
      { type: 'key', keyCode: 39, up: false, pressed: performance.timeOrigin + right.timeStamp, sent: expect.any(Number) },
      { type: 'key', keyCode: 999, up: false, pressed: expect.any(Number), sent: expect.any(Number) },
      { type: 'key', keyCode: 39, up: false, pressed: expect.any(Number), sent: expect.any(Number), repeat: true },
      { type: 'key', keyCode: 39, up: true, pressed: 77, sent: expect.any(Number) },
      { type: 'show', screen: { kind: 'tabs' }, keys: false },
    ]);
  });

  it('shows the canvas only while a screen is on it, and sends storage along when the page has changed it', async () => {
    const { sent, worker } = fakeWorker();
    const style = { visibility: '' };
    localStorage.clear();
    const surface = startHost({ canvas: { style }, booted: started(worker), keys: new EventTarget(), storage: localStorage });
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
    expect(sent.map((s) => s.message)).toEqual([
      { type: 'show', screen: { kind: 'tabs' }, keys: true },
      { type: 'show', screen: null, keys: false },
      { type: 'show', screen: { kind: 'tabs' }, keys: true, storage: { 'bingeit.list': '[1]' } },
      { type: 'show', screen: { kind: 'tabs' }, keys: true },
    ]);
  });

  it('tells the worker of a title\'s page stacked over the tabs, when it is dropped, and whether its trailer plays', async () => {
    const { sent, worker } = fakeWorker();
    const style = { visibility: '' };
    const surface = startHost({ canvas: { style }, booted: started(worker), keys: new EventTarget(), storage: localStorage });
    const title = { kind: 'title' as const, key: 'title-1', card: { id: 'tt1', kind: 'movie' as const, name: 'Dune' }, bandwidthBps: 1 };
    surface.show(title, true);
    expect(style.visibility).toBe('visible');
    surface.previewing(true);
    surface.hide({ kind: 'tabs' }); // not the one on top
    surface.hide(title);
    surface.drop('title-1');
    await Promise.resolve();
    expect(sent.map((s) => s.message)).toEqual([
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
    const surface = startHost({ canvas: { style }, booted: started(worker), keys, storage: localStorage });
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
    expect(sent.map((s) => s.message)).toEqual([
      { type: 'show', screen: starting, keys: true },
      { type: 'show', screen: problem, keys: true },
      { type: 'drop', key: 'starting-1' },
    ]);
    surface.say('Nobody is sharing S1:E2 right now');
    expect(sent.at(-1)?.message).toEqual({ type: 'say', text: 'Nobody is sharing S1:E2 right now' });
  });

  it('tells the worker of a player\'s interface over the film, and what changes in the film', async () => {
    const { sent, worker } = fakeWorker();
    const surface = startHost({ canvas: { style: { visibility: '' } }, booted: started(worker), keys: new EventTarget(), storage: localStorage });
    const card = { id: 'tt1', kind: 'movie' as const, name: 'Dune' };
    const player = { kind: 'player' as const, key: 'player-1', request: { card, playKey: 'tt1', title: 'Dune', magnet: 'm', release: 'r', subtitles: { kind: 'movie' as const, id: 'tt1' } } };
    surface.show(player, true);
    surface.film('player-1', { playing: true, position: 1000 });
    surface.hide(player);
    surface.drop('player-1');
    await Promise.resolve();
    expect(sent.map((s) => s.message)).toEqual([
      { type: 'show', screen: player, keys: true },
      { type: 'film', key: 'player-1', status: { playing: true, position: 1000 } },
      { type: 'show', screen: null, keys: false },
      { type: 'drop', key: 'player-1' },
    ]);
  });

  it('sends the answer to what the worker asked for (the full trailer\'s Play), or its closing, back to it', () => {
    const { sent, worker } = fakeWorker();
    const surface = startHost({ canvas: { style: { visibility: '' } }, booted: started(worker), keys: new EventTarget(), storage: localStorage });
    surface.answer({ picked: 'play' });
    surface.answer();
    expect(sent.map((s) => s.message)).toEqual([{ type: 'answer', answer: { picked: 'play' } }, { type: 'answer' }]);
  });

  it('passes on what happens in a screen to those listening', () => {
    const { worker, say } = fakeWorker();
    const surface = startHost({ canvas: { style: { visibility: '' } }, booted: started(worker), keys: new EventTarget(), storage: localStorage });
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
    startHost({ canvas: { style: { visibility: '' } }, booted: started(worker), keys: new EventTarget(), storage });
    say({ type: 'storage', key: 'a', value: '1' });
    say({ type: 'storage', key: 'a', value: null });
    expect(storage.setItem).toHaveBeenCalledWith('a', '1');
    expect(storage.removeItem).toHaveBeenCalledWith('a');
  });
});
