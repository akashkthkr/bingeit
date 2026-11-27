import { describe, expect, it, vi } from 'vitest';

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
  });
});
