import { describe, expect, it, vi } from 'vitest';

const surface = { show: vi.fn(), hide: vi.fn(), on: vi.fn() };
const startSurface = vi.fn(() => Promise.resolve(surface));
const boot = vi.fn();
vi.mock('../host/main', () => ({ startSurface }));
vi.mock('./boot', () => ({ boot }));

describe('the WebGL build\'s entry point', () => {
  it('starts the canvas under the page, then the page\'s screens over it', async () => {
    // What loaded before its script is timed too.
    vi.spyOn(performance, 'getEntriesByType').mockImplementation((type: string) => (type === 'resource' ? [{ name: 'file:///app/webapis/webapis.js', responseEnd: 300 }] : type === 'paint' ? [{ name: 'first-contentful-paint', startTime: 120 }] : [{ name: '', responseEnd: 50 }]) as never);
    vi.stubGlobal('webapis', { avplay: {} }); // the TV's player API, loaded before
    vi.stubGlobal('bootFrame', 140); // when the page's launch screen was first on the screen
    await import('./main.gl');
    await vi.waitFor(() => expect(boot).toHaveBeenCalledWith(surface, expect.objectContaining({ mark: expect.any(Function) })));
    expect(startSurface).toHaveBeenCalledWith(window, false, expect.objectContaining({ report: expect.any(Function) }));
  });

  it('starts as well where the TV\'s player API is not there (a desktop browser)', async () => {
    vi.resetModules();
    vi.unstubAllGlobals();
    boot.mockClear();
    await import('./main.gl');
    await vi.waitFor(() => expect(boot).toHaveBeenCalled());
  });
});
