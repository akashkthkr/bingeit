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

describe('the page entry', () => {
  it('starts the engine and hands the screens to the worker; a development build listens to the laptop and can mute', async () => {
    page();
    const launch = vi.fn();
    const registerKey = vi.fn();
    const setMute = vi.fn();
    vi.stubGlobal('tizen', { application: { launch }, tvinputdevice: { registerKey }, tvaudiocontrol: { setMute, isMute: () => true, setVolume: vi.fn(), getVolume: () => 1 } });
    let remote = true;
    const fetch = vi.fn((url: string) => (url.endsWith('/api/remote') && remote ? ((remote = false), Promise.resolve(new Response('[900001]'))) : new Promise<Response>(() => {})));
    vi.stubGlobal('fetch', fetch);
    const { main } = await import('./main');
    await vi.waitFor(() => expect(posted.length).toBeGreaterThan(0)); // the start on import
    posted.length = 0;
    page();
    await main(window, true);
    expect(launch).toHaveBeenCalled();
    expect(registerKey).toHaveBeenCalled();
    expect(posted[0]).toMatchObject({ type: 'init', screen: { width: window.innerWidth, height: window.innerHeight }, imagesThroughEngine: false, dev: true });
    const fonts = (posted[0] as { fonts: Record<string, string> }).fonts;
    expect(Object.keys(fonts)).toEqual(['Manrope', 'Bricolage Grotesque', 'Fraunces']);
    expect(fonts.Manrope).toBe('blob:manrope');
    const atlases = (posted[0] as { atlases: Record<string, string> }).atlases;
    expect(Object.keys(atlases)).toContain('manrope-700.json');
    expect(Object.keys(atlases)).toContain('bricolage-grotesque-800-80.png');
    await vi.waitFor(() => expect(setMute).toHaveBeenCalledWith(true));
    vi.unstubAllGlobals();
  });
});
