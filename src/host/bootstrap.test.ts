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
  const keyListeners = new Map<string, (event: Event) => void>();
  const later: Array<() => void> = [];
  const splash = { classList: new Set<string>(), removed: false, remove() { this.removed = true; } };
  const win: BootWindow = {
    document: {
      getElementById: (id: string) => (id === 'screen' ? { transferControlToOffscreen: () => offscreen, style } : id === 'boot-splash' ? { classList: { add: (name: string) => void splash.classList.add(name) }, remove: () => splash.remove() } : null),
      addEventListener: (type: string, listener: (event: Event) => void) => void keyListeners.set(type, listener),
      removeEventListener: (type: string) => void keyListeners.delete(type),
    },
    // The launch screen's fade and the page's scripts after Home run at once here; their latest time waits.
    setTimeout: (handler: () => void, ms: number) => (ms <= 1000 ? handler() : later.push(handler)),
    localStorage: storage,
    innerWidth: 1920,
    innerHeight: 1080,
    performance: { timeOrigin: 1000, now: () => 2500 },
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
  return { win, posted, offscreen, style, removed, splash, keyListeners, later, say: (data: ToHost) => say({ data } as MessageEvent<ToHost>) };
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

  it('shows Home itself once the worker has it ready, and gives it the remote, until the app\'s script takes over', async () => {
    const { win, posted, style, splash, keyListeners, say } = page();
    const booted = await bootstrap(win, { worker: './w.js', fonts: {}, pack: './p', dev: false });
    expect(booted.revealedAt()).toBeUndefined();
    say({ type: 'ready' });
    expect(booted.revealedAt()).toBe(2500);
    expect(posted.map((p) => p.message)).toContainEqual({ type: 'show', screen: { kind: 'tabs' }, keys: true });
    expect(style.visibility).toBe('visible');
    expect([...splash.classList, splash.removed]).toEqual(['gone', true]);
    say({ type: 'ready' }); // once
    expect(posted.filter((p) => (p.message as { type: string }).type === 'show')).toHaveLength(1);
    const prevented = vi.fn();
    keyListeners.get('keydown')?.({ keyCode: 39, timeStamp: 5, preventDefault: prevented } as unknown as Event);
    keyListeners.get('keyup')?.({ keyCode: 12345, timeStamp: 6, preventDefault: prevented } as unknown as Event);
    expect(posted.slice(-2).map((p) => p.message)).toEqual([
      { type: 'key', keyCode: 39, up: false, pressed: 1005 },
      { type: 'key', keyCode: 12345, up: true, pressed: 1006 },
    ]);
    expect(prevented).toHaveBeenCalledTimes(1); // an app key: not the page's
    let may = false;
    void booted.pageMay.then(() => (may = true));
    await Promise.resolve();
    expect(may).toBe(true); // Home shown a second: the app's script is read (or once its pictures are in)
    booted.release();
    expect(keyListeners.size).toBe(0);
  });

  it('lets the page\'s scripts be read once Home\'s first screen has its pictures', async () => {
    const { win, say } = page();
    const booted = await bootstrap(win, { worker: './w.js', fonts: {}, pack: './p', dev: false });
    let may = false;
    void booted.pageMay.then(() => (may = true));
    say({ type: 'settled' });
    await Promise.resolve();
    expect(may).toBe(true);
  });

  it('lets the page\'s scripts be read after PAGE_SCRIPTS_MAX_MS at the latest, should the worker never be ready', async () => {
    const { win, later } = page();
    const booted = await bootstrap(win, { worker: './w.js', fonts: {}, pack: './p', dev: false });
    let may = false;
    void booted.pageMay.then(() => (may = true));
    later.forEach((run) => run());
    await Promise.resolve();
    expect(may).toBe(true);
    expect(booted.revealedAt()).toBeUndefined();
  });

  it('started before the page has been read, hands the canvas over once it has', async () => {
    const { win, posted, keyListeners } = page();
    (win.document as { readyState?: string }).readyState = 'loading';
    const booting = bootstrap(win, { worker: './w.js', fonts: {}, pack: './p', dev: false });
    await new Promise((r) => setTimeout(r, 0));
    expect(posted).toEqual([]); // the worker is made; the canvas is not there yet
    keyListeners.get('DOMContentLoaded')?.(new Event('DOMContentLoaded'));
    await booting;
    expect((posted[0]?.message as { type: string }).type).toBe('init');
  });

  it('fails plainly when the worker\'s own file does not read', async () => {
    const { win } = page(['./w.js']);
    await expect(workerFrom('./w.js', win)).rejects.toThrow('the worker\'s script did not load: ./w.js');
  });
});
