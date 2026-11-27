import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('screens entry point', () => {
  it('takes key presses from a laptop in a development build', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    vi.stubEnv('BINGEIT_DEV', true as unknown as string);
    const fetch = vi.fn((_url: string) => new Promise(() => {}));
    vi.stubGlobal('fetch', fetch);
    await import('./main');
    expect(fetch.mock.calls.some(([url]) => url.endsWith('/api/remote'))).toBe(true);
  });

  it('renders the app, registers media keys and starts connecting', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const registerKey = vi.fn();
    const launch = vi.fn();
    vi.stubGlobal('tizen', { tvinputdevice: { registerKey }, application: { launch } });
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    await import('./main');
    expect(document.querySelector('#root [data-testid="splash"]')?.textContent).toContain('Keep watching');
    expect(registerKey).toHaveBeenCalled();
    expect(launch).toHaveBeenCalled();
    window.dispatchEvent(new ErrorEvent('error', { message: 'boom' }));
    const rejection = new Event('unhandledrejection') as Event & { reason: unknown };
    rejection.reason = new Error('nope');
    window.dispatchEvent(rejection);
    const posted = (fetch as unknown as { mock: { calls: Array<[string, RequestInit?]> } }).mock.calls.filter(([u]) => u.endsWith('/api/log')).map(([, init]) => init?.body);
    // Listeners from the first test's module copy still fire too: each message at least once.
    expect(new Set(posted)).toEqual(new Set(['ui error: boom', 'ui rejection: Error: nope']));
    vi.unstubAllGlobals();
  });
});
