import { describe, expect, it, vi } from 'vitest';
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
    send({ type: 'key', keyCode: 39, up: false }); // before the app is up
    expect(startApp).toHaveBeenCalled();
    start({ press });
    await Promise.resolve();
    send({ type: 'key', keyCode: 37, up: true });
    expect(press.mock.calls).toEqual([
      [39, false],
      [37, true],
    ]);
    // What the page shows, and its storage when it has changed, reach the app as they come.
    const link = vi.mocked(startApp).mock.calls[0]?.[3] as PageLink;
    expect([link.shown(), link.stored()]).toEqual([{ tab: null, keys: false }, undefined]);
    send({ type: 'show', tab: 'home', keys: true });
    expect([link.shown(), link.stored()]).toEqual([{ tab: 'home', keys: true }, undefined]);
    send({ type: 'show', tab: null, keys: false, storage: { a: '1' } });
    expect([link.shown(), link.stored()]).toEqual([{ tab: null, keys: false }, { a: '1' }]);
    // A sheet of choices is asked of the page, and its answer (or its closing) comes back.
    const sheet = { title: 'Genre', sub: '', options: [], current: null };
    const first = link.ask(sheet);
    expect(scope.postMessage).toHaveBeenCalledWith({ type: 'sheet', sheet });
    send({ type: 'answer', answer: { picked: 'Drama' } });
    expect(await first).toEqual({ picked: 'Drama' });
    const second = link.ask(sheet);
    send({ type: 'answer' });
    expect(await second).toBeUndefined();
    send({ type: 'answer' }); // none asked: ignored
  });
});
