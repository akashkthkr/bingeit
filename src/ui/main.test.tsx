import { describe, expect, it, vi } from 'vitest';

describe('screens entry point', () => {
  it('renders the app, registers media keys and starts connecting', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const registerKey = vi.fn();
    const launch = vi.fn();
    vi.stubGlobal('tizen', { tvinputdevice: { registerKey }, application: { launch } });
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    await import('./main');
    expect(document.querySelector('#root h1')?.textContent).toBe('BingeIt');
    expect(registerKey).toHaveBeenCalled();
    expect(launch).toHaveBeenCalled();
    window.dispatchEvent(new ErrorEvent('error', { message: 'boom' }));
    const rejection = new Event('unhandledrejection') as Event & { reason: unknown };
    rejection.reason = new Error('nope');
    window.dispatchEvent(rejection);
    const posted = (fetch as unknown as { mock: { calls: Array<[string, RequestInit?]> } }).mock.calls.filter(([u]) => u.endsWith('/api/log')).map(([, init]) => init?.body);
    expect(posted).toEqual(['ui error: boom', 'ui rejection: Error: nope']);
    vi.unstubAllGlobals();
  });
});
