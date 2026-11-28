import { describe, expect, it, vi } from 'vitest';

const surface = { show: vi.fn(), hide: vi.fn(), on: vi.fn() };
const startSurface = vi.fn(() => Promise.resolve(surface));
const boot = vi.fn();
vi.mock('../host/main', () => ({ startSurface }));
vi.mock('./boot', () => ({ boot }));

describe('the WebGL build\'s entry point', () => {
  it('starts the canvas under the page, then the page\'s screens over it', async () => {
    await import('./main.gl');
    await vi.waitFor(() => expect(boot).toHaveBeenCalledWith(surface, expect.objectContaining({ mark: expect.any(Function) })));
    expect(startSurface).toHaveBeenCalledWith(window, false, expect.objectContaining({ report: expect.any(Function) }));
  });
});
