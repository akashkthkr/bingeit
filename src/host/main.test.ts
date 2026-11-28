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
    if (this.url.includes('Manrope') || (this.url.includes('atlases.pack') && FakeXhr.packReads)) {
      this.response = new Blob([this.url]);
      this.onload?.();
    } else this.onerror?.();
  }
  static packReads = true;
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
    // The atlases, in the one file they are packed in, handed over as it is.
    const pack = (posted[0] as { atlasPack?: Blob }).atlasPack as Blob;
    expect(pack.size).toBe('./assets/atlases.pack'.length);
    surface.show({ kind: 'tabs' }, true);
    expect(posted[1]).toMatchObject({ type: 'show', screen: { kind: 'tabs' }, keys: true });
    // On the TV the worker reads images itself.
    posted.length = 0;
    page();
    vi.stubGlobal('tizen', {});
    FakeXhr.packReads = false; // and should the pack be unreadable, the worker draws without atlases
    await startSurface(window, false);
    expect(posted[0]).toMatchObject({ imagesThroughEngine: false, dev: false, atlases: {} });
    expect('atlasPack' in (posted[0] as object)).toBe(false);
    vi.unstubAllGlobals();
  });
});
