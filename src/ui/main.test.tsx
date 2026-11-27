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
    vi.unstubAllGlobals();
  });
});
