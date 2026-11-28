import { describe, expect, it, vi } from 'vitest';
import type { ToHost } from '../shared/host-protocol';
import { bootstrap, workerFrom, type BootWindow } from './bootstrap';

/** Package files: each reads as its own name, unless it is missing. */
function files(missing: string[] = []) {
  return class {
    url = '';
    responseType = '';
    response: Blob | null = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    open(_method: string, url: string) {
      this.url = url;
    }
    send() {
      if (missing.includes(this.url)) return this.onerror?.();
      this.response = new Blob([this.url]);
      this.onload?.();
    }
  };
}

function page(missing: string[] = []) {
  const posted: Array<{ message: unknown; transfer?: Transferable[] }> = [];
  let say: (event: MessageEvent<ToHost>) => void = () => {};
  const removed = vi.fn();
  const offscreen = {} as OffscreenCanvas;
  const style = { visibility: '' };
  const storage = { length: 1, key: () => 'bingeit.list', getItem: () => '[]' } as unknown as Storage;
  const made: string[] = [];
  const win: BootWindow = {
    document: { getElementById: (id: string) => (id === 'screen' ? { transferControlToOffscreen: () => offscreen, style } : null) },
    localStorage: storage,
    innerWidth: 1920,
    innerHeight: 1080,
    performance: { timeOrigin: 1000 },
    URL: { createObjectURL: (blob: Blob) => `blob:${made.push(String(blob.size))}` },
    XMLHttpRequest: files(missing),
    Worker: class {
      constructor(public url: string) {}
      postMessage(message: unknown, transfer?: Transferable[]) {
        posted.push({ message, ...(transfer ? { transfer } : {}) });
      }
      addEventListener(_type: 'message', listener: (event: MessageEvent<ToHost>) => void) {
        say = listener;
      }
      removeEventListener = removed;
    },
  };
  return { win, posted, offscreen, style, removed, say: (data: ToHost) => say({ data } as MessageEvent<ToHost>) };
}

describe('bootstrap', () => {
  it('makes the worker from its file, hands it the canvas and its start at once, the fonts and the atlas pack once read, and keeps what it says until taken', async () => {
    const { win, posted, offscreen, style, removed, say } = page();
    const booted = await bootstrap(win, { worker: './assets/main.js', fonts: { Manrope: './assets/Manrope.woff2' }, pack: './assets/atlases.pack', dev: true });
    expect(style.visibility).toBe('hidden'); // until one of its screens is shown
    await vi.waitFor(() => expect(posted).toHaveLength(2));
    expect(posted).toEqual([
      {
        message: { type: 'init', canvas: offscreen, screen: { width: 1920, height: 1080 }, storage: { 'bingeit.list': '[]' }, fonts: {}, atlases: {}, assetsFollow: true, fontFamilies: ['Manrope'], imagesThroughEngine: true, dev: true, launchedAt: 1000 },
        transfer: [offscreen],
      },
      { message: { type: 'assets', fonts: { Manrope: expect.stringMatching(/^blob:/) }, atlases: {}, atlasPack: expect.any(Blob) } },
    ]);
    expect(booted.storage).toBe('{"bingeit.list":"[]"}');
    say({ type: 'ready' });
    expect(booted.release().map((event) => event.data)).toEqual([{ type: 'ready' }]);
    expect(removed).toHaveBeenCalled();
  });

  it('starts without the atlases should their pack not read, and reads posters itself on the TV, where it launches the engine first', async () => {
    const { win, posted } = page(['./assets/atlases.pack']);
    const launch = vi.fn();
    win.tizen = { application: { launch } };
    await bootstrap(win, { worker: './w.js', fonts: {}, pack: './assets/atlases.pack', dev: false, service: 'BingeItWGL.Engine' });
    expect(launch).toHaveBeenCalledWith('BingeItWGL.Engine', expect.any(Function), expect.any(Function));
    launch.mock.calls[0]?.[1](); // launched, or failed: nothing to do
    launch.mock.calls[0]?.[2]();
    win.tizen = { application: { launch: () => { throw new Error('not allowed'); } } };
    await bootstrap(win, { worker: './w.js', fonts: {}, pack: './assets/atlases.pack', dev: false, service: 'BingeItWGL.Engine' }); // the app's script tries again
    expect(posted[0]?.message).toMatchObject({ atlases: {}, imagesThroughEngine: false, dev: false });
    await vi.waitFor(() => expect(posted.some((p) => (p.message as { type: string }).type === 'assets')).toBe(true));
    const assets = posted.find((p) => (p.message as { type: string }).type === 'assets')?.message as object;
    expect('atlasPack' in assets).toBe(false);
  });

  it('fails plainly when the worker\'s own file does not read', async () => {
    const { win } = page(['./w.js']);
    await expect(workerFrom('./w.js', win)).rejects.toThrow('the worker\'s script did not load: ./w.js');
  });
});
