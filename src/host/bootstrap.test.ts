import { describe, expect, it, vi } from 'vitest';
import type { ToHost } from '../shared/host-protocol';
import { bootstrap, type BootWindow } from './bootstrap';

function page() {
  const posted: Array<{ message: unknown; transfer?: Transferable[] }> = [];
  let say: (event: MessageEvent<ToHost>) => void = () => {};
  const removed = vi.fn();
  const offscreen = {} as OffscreenCanvas;
  const style = { visibility: '' };
  const storage = { length: 1, key: () => 'bingeit.list', getItem: () => '[]' } as unknown as Storage;
  const blobs: Blob[] = [];
  const workers: string[] = [];
  const texts: string[] = [];
  const frames: Array<() => void> = [];
  const toReader: Array<{ message: unknown; transfer?: Transferable[] }> = [];
  const ports = { port1: { name: 'port1' } as unknown as MessagePort, port2: { name: 'port2' } as unknown as MessagePort };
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
    requestAnimationFrame: (callback: () => void) => void frames.push(callback),
    localStorage: storage,
    innerWidth: 1920,
    innerHeight: 1080,
    performance: { timeOrigin: 1000, now: () => 2500 },
    location: { href: 'file:///index.html' },
    URL: Object.assign(class extends URL {}, { createObjectURL: (blob: Blob) => `blob:${blobs.push(blob)}` }),
    // What each blob is made of, as written.
    Blob: class extends Blob {
      constructor(parts: BlobPart[], options?: BlobPropertyBag) {
        super(parts, options);
        texts.push(parts.join(''));
      }
    },
    MessageChannel: class {
      port1 = ports.port1;
      port2 = ports.port2;
    },
    Worker: class {
      constructor(public url: string) {
        workers.push(url);
      }
      postMessage(message: unknown, transfer?: Transferable[]) {
        // The second worker made reads the atlases (worker-prelude.ts).
        (this.url === 'blob:2' ? toReader : posted).push({ message, ...(transfer ? { transfer } : {}) });
      }
      addEventListener(_type: 'message', listener: (event: MessageEvent<ToHost>) => void) {
        say = listener;
      }
      removeEventListener = removed;
    },
  };
  return { win, posted, offscreen, style, removed, splash, keyListeners, later, texts, workers, frames, toReader, ports, say: (data: ToHost) => say({ data } as MessageEvent<ToHost>) };
}

describe('bootstrap', () => {
  it('makes the worker at once from its prelude, which reads its own files; hands it the canvas and its start, and keeps what it says until taken', async () => {
    const { win, posted, offscreen, style, removed, say, texts, workers, frames, toReader, ports } = page();
    const booted = await bootstrap(win, { worker: './assets/main.js', fonts: { Manrope: './assets/Manrope.woff2' }, atlases: { first: './assets/a-first.pack', later: './assets/a-later.pack' }, dev: true });
    expect(workers).toEqual(['blob:1', 'blob:2']); // the drawing worker, and the atlases' reader
    expect(texts[0]).toContain('(self, "file:///assets/main.js")');
    expect(texts[1]).toContain('(self, "file:///assets/a-first.pack")');
    expect(toReader).toEqual([{ message: null, transfer: [ports.port1] }]);
    expect(style.visibility).toBe('hidden'); // until one of its screens is shown
    expect(posted).toEqual([
      {
        message: { type: 'init', canvas: offscreen, screen: { width: 1920, height: 1080 }, storage: { 'bingeit.list': '[]' }, files: { fonts: { Manrope: 'file:///assets/Manrope.woff2' }, atlases: { first: 'file:///assets/a-first.pack', later: 'file:///assets/a-later.pack' } }, imagesThroughEngine: true, dev: true, launchedAt: 1000, atlasPort: ports.port2 },
        transfer: [offscreen, ports.port2],
      },
    ]);
    // Its first frame drawn, the page reads the time for Home's top bar.
    frames.splice(0).forEach((frame) => frame());
    expect(posted[1]?.message).toEqual({ type: 'clock', reading: { minute: expect.any(Number), text: expect.stringMatching(/\d/) } });
    posted.splice(1);
    expect(booted.storage).toBe('{"bingeit.list":"[]"}');
    expect(booted.times).toEqual({ began: 2500, made: 2500 });
    say({ type: 'ready' });
    expect(booted.release().map((event) => event.data)).toEqual([{ type: 'ready' }]);
    expect(removed).toHaveBeenCalled();
  });

  it('launches the engine on the TV once the page\'s scripts may be read, not before; and reads posters itself there', async () => {
    const { win, posted, say } = page();
    const launch = vi.fn();
    win.tizen = { application: { launch } };
    const booted = await bootstrap(win, { ...{ worker: './w.js', fonts: {}, atlases: { first: './a1', later: './a2' }, dev: false }, service: 'BingeItWGL.Engine' });
    expect(posted[0]?.message).toMatchObject({ imagesThroughEngine: false, dev: false });
    expect(launch).not.toHaveBeenCalled();
    say({ type: 'settled' });
    await booted.pageMay;
    await Promise.resolve();
    expect(launch).toHaveBeenCalledWith('BingeItWGL.Engine', expect.any(Function), expect.any(Function));
    launch.mock.calls[0]?.[1](); // launched, or failed: nothing to do
    launch.mock.calls[0]?.[2]();
    // Tizen's APIs refusing: the app's script tries again.
    const refused = page();
    refused.win.tizen = { application: { launch: () => { throw new Error('not allowed'); } } };
    const again = await bootstrap(refused.win, { ...{ worker: './w.js', fonts: {}, atlases: { first: './a1', later: './a2' }, dev: false }, service: 'BingeItWGL.Engine' });
    again.release();
    await again.pageMay;
    // No engine to launch (a desktop browser's page): nothing.
    const none = await bootstrap(page().win, { worker: './w.js', fonts: {}, atlases: { first: './a1', later: './a2' }, dev: false });
    none.release();
    await none.pageMay;
  });

  it('shows Home itself once the worker has it ready, and gives it the remote, until the app\'s script takes over', async () => {
    const { win, posted, style, splash, keyListeners, say } = page();
    const booted = await bootstrap(win, { worker: './w.js', fonts: {}, atlases: { first: './a1', later: './a2' }, dev: false });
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
    const booted = await bootstrap(win, { worker: './w.js', fonts: {}, atlases: { first: './a1', later: './a2' }, dev: false });
    let may = false;
    void booted.pageMay.then(() => (may = true));
    say({ type: 'settled' });
    await Promise.resolve();
    expect(may).toBe(true);
  });

  it('lets the page\'s scripts be read after PAGE_SCRIPTS_MAX_MS at the latest, should the worker never be ready', async () => {
    const { win, later } = page();
    const booted = await bootstrap(win, { worker: './w.js', fonts: {}, atlases: { first: './a1', later: './a2' }, dev: false });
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
    const booting = bootstrap(win, { worker: './w.js', fonts: {}, atlases: { first: './a1', later: './a2' }, dev: false });
    await new Promise((r) => setTimeout(r, 0));
    expect(posted).toEqual([]); // the worker is made; the canvas is not there yet
    keyListeners.get('DOMContentLoaded')?.(new Event('DOMContentLoaded'));
    await booting;
    expect((posted[0]?.message as { type: string }).type).toBe('init');
  });
});
