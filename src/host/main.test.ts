import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Booted } from './bootstrap';

const bootstrap = vi.fn();
vi.mock('./worker', () => ({ APP_WORKER_URL: './assets/main.js' }));
vi.mock('./bootstrap', async (load) => ({ ...(await load<typeof import('./bootstrap')>()), bootstrap }));

afterEach(() => {
  delete (window as { bootSurface?: unknown }).bootSurface;
  bootstrap.mockReset();
});

function booted(): Booted {
  const posted: unknown[] = [];
  return { worker: { postMessage: (m: unknown) => void posted.push(m), addEventListener: () => {}, removeEventListener: () => {} }, storage: '{}', release: () => [], pageMay: Promise.resolve(), times: { began: 0, made: 0, parsed: 0, transferred: 0, stored: 0, sent: 0 }, revealedAt: () => undefined };
}

describe('the canvas under the page', () => {
  it('takes the worker the page\'s HTML started', async () => {
    document.body.innerHTML = '<canvas id="screen"></canvas>';
    const started = booted();
    (window as { bootSurface?: Promise<Booted> }).bootSurface = Promise.resolve(started);
    const mark = vi.fn();
    const { startSurface } = await import('./main');
    const surface = await startSurface(window, true, { mark, report: vi.fn() });
    expect(bootstrap).not.toHaveBeenCalled();
    expect(mark).toHaveBeenCalledWith('files (read from the start)');
    const sent = vi.spyOn(started.worker, 'postMessage');
    surface.show({ kind: 'tabs' }, true);
    expect(sent).toHaveBeenCalledWith({ type: 'show', screen: { kind: 'tabs' }, keys: true });
    expect((document.getElementById('screen') as HTMLCanvasElement).style.visibility).toBe('visible');
  });

  it('starts the worker itself on a page that did not', async () => {
    document.body.innerHTML = '<canvas id="screen"></canvas>';
    bootstrap.mockResolvedValue(booted());
    const { ATLAS_PACKS, FONT_FILES, startSurface } = await import('./main');
    const mark = vi.fn();
    await startSurface(window, false, { mark, report: vi.fn() });
    expect(mark).toHaveBeenCalledWith('files');
    expect(bootstrap).toHaveBeenCalledWith(window, { worker: './assets/main.js', fonts: FONT_FILES, atlases: ATLAS_PACKS, dev: false });
    expect(Object.keys(FONT_FILES)).toEqual(['Manrope', 'Bricolage Grotesque', 'Fraunces', 'Fraunces Italic']); // the logo's italics are a file of their own
  });
});
