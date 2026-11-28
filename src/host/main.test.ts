import { describe, expect, it, vi } from 'vitest';
import type { ToWorker } from '../shared/host-protocol';

const posted: ToWorker[] = [];
vi.mock('./worker', () => ({
  AppWorker: class {
    postMessage(message: ToWorker) {
      posted.push(message);
    }
    addEventListener() {}
  },
}));

/** The body font reads; the others fail (the worker then gets their file URLs). */
class FakeXhr {
  url = '';
  responseType = '';
  response: Blob | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  open(_method: string, url: string) {
    this.url = url;
  }
  send() {
    if (this.url.includes('Manrope')) {
      this.response = new Blob(['font']);
      this.onload?.();
    } else this.onerror?.();
  }
}

function page() {
  document.body.innerHTML = '<canvas id="screen"></canvas>';
  const canvas = document.getElementById('screen') as HTMLCanvasElement & { transferControlToOffscreen(): OffscreenCanvas };
  canvas.transferControlToOffscreen = () => ({}) as OffscreenCanvas;
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
  URL.createObjectURL = () => 'blob:manrope';
}

describe('the canvas under the page', () => {
  it('reads the fonts and text atlases and hands the canvas to the worker', async () => {
    page();
    const { startSurface } = await import('./main');
    const surface = await startSurface(window, true);
    expect(posted[0]).toMatchObject({ type: 'init', screen: { width: window.innerWidth, height: window.innerHeight }, imagesThroughEngine: true, dev: true });
    const fonts = (posted[0] as { fonts: Record<string, string> }).fonts;
    expect(Object.keys(fonts)).toEqual(['Manrope', 'Bricolage Grotesque', 'Fraunces', 'Fraunces Italic']); // the logo's italics are a file of their own
    expect(fonts.Manrope).toBe('blob:manrope');
    const atlases = (posted[0] as { atlases: Record<string, string> }).atlases;
    expect(Object.keys(atlases)).toContain('manrope-700.json');
    expect(Object.keys(atlases)).toContain('bricolage-grotesque-800-80.png');
    surface.show({ kind: 'tabs' }, true);
    expect(posted[1]).toMatchObject({ type: 'show', screen: { kind: 'tabs' }, keys: true });
    // On the TV the worker reads images itself.
    posted.length = 0;
    page();
    vi.stubGlobal('tizen', {});
    await startSurface(window, false);
    expect(posted[0]).toMatchObject({ imagesThroughEngine: false, dev: false });
    vi.unstubAllGlobals();
  });
});
