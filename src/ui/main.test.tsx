// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

describe('screens entry point', () => {
  it('renders the app into #root and starts connecting', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    await import('./main');
    expect(document.querySelector('#root h1')?.textContent).toBe('BingeIt');
    expect(fetch).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
