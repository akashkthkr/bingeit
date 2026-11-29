/** @jsxImportSource @solidtv/solid */
import { Text, renderer } from '@solidtv/solid';
import { createSignal } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import type { ToHost } from '../shared/host-protocol';
import { useKeys } from './keys';
import { packFiles } from './fonts/atlas-pack';
import { encodeAtlas } from './fonts/atlas-binary';
import { CLOCK_KEY, learnClock } from '../ui/shell/clock-text';
import { useAfterDrawn, type AfterDrawn } from './frames';
import { startApp, type AppDeps } from './start';
import { screenText } from './testing/render';

function scope() {
  const frames: Array<(t: number) => void> = [];
  const sent: ToHost[] = [];
  // An atlas's data reads as one; everything else is empty.
  const fetch = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(new Response('')));
  /** Runs the frames asked for so far, and the renderer's (which tells of each: frames.ts). */
  const frame = () => {
    frames.splice(0).forEach((f) => f(0));
    (renderer as unknown as { emit(event: string): void }).emit('frameTick');
  };
  return { frames, frame, sent, fetch, s: { postMessage: (m: ToHost) => void sent.push(m), requestAnimationFrame: (f: (t: number) => void) => frames.push(f), setTimeout: (h: () => void, ms?: number) => setTimeout(h, ms), fetch } };
}

describe('startApp', () => {
  it('renders the app with storage, the engine and the remote; storage writes go to the page', async () => {
    document.body.insertAdjacentHTML('beforeend', '<div id="app"></div>');
    const { sent, s, frame } = scope();
    let deps: AppDeps | undefined;
    const heard: string[] = [];
    const [stored, setStored] = createSignal<Record<string, string> | undefined>(undefined);
    const shown = () => ({ screen: { kind: 'tabs' as const }, keys: true });
    const request = vi.fn(() => Promise.resolve({ picked: 7 }));
    const keys = await startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: { a: '1' }, files: { fonts: { Manrope: 'file:///assets/Manrope.woff2' }, atlases: { first: 'file:///first.pack', later: 'file:///later.pack' } }, imagesThroughEngine: false, dev: false }, s, (d) => {
      deps = d;
      useKeys((action) => heard.push(action));
      return <Text>Hello from the worker</Text>;
    }, { shown, stacked: () => [], film: () => ({}), previewing: () => false, said: () => ({ text: 'Hello' }), stored, request });
    expect(screenText()).toContain('Hello from the worker');
    expect(deps?.storage().getItem('a')).toBe('1');
    expect(deps?.warmed).toBeInstanceOf(Map); // Home's first lists, by row, as they come
    expect(deps?.film('player-1')).toEqual({}); // what the page says of a film reaches the screens
    expect(deps?.said()).toEqual({ text: 'Hello' }); // and what it has to say over them
    deps?.storage().setItem('b', '2');
    deps?.send({ type: 'ready' });
    deps?.send({ type: 'ready' }); // once
    expect(sent).toEqual([{ type: 'storage', key: 'b', value: '2' }]); // not before Home is drawn
    frame(); // drawn
    frame(); // then told
    expect(sent).toEqual([{ type: 'storage', key: 'b', value: '2' }, { type: 'ready' }]);
    expect(deps?.shown()).toEqual({ screen: { kind: 'tabs' }, keys: true });
    expect([deps?.stacked(), deps?.previewing()]).toEqual([[], false]);
    expect(await deps?.request({ type: 'back' })).toEqual({ picked: 7 });
    expect(request).toHaveBeenCalledWith({ type: 'back' });
    setStored({ a: '9' }); // the page sent its storage anew
    expect(deps?.storage().getItem('a')).toBe('9');
    keys.press(39, false);
    expect(heard).toEqual(['right']);
    expect(deps?.image('https://images.metahub.space/a')).toBe('https://images.metahub.space/a');
    expect(deps?.image('https://images.metahub.space/a', { size: [1, 2] })).toBe('https://images.metahub.space/a#size=1x2');
    deps?.prepare(['https://images.metahub.space/a']); // nothing to ready under test
    await deps?.fetch('http://x/');
    expect(s.fetch).toHaveBeenCalledWith('http://x/', undefined);
  });

  it('takes Home\'s atlases whole from their reader, and reads the others once Home is up', async () => {
    const { s, fetch, frame } = scope();
    const glyphs = encodeAtlas({ chars: [], kernings: [], info: { size: 48 }, common: { scaleW: 1, scaleH: 1 }, distanceField: {} });
    const atlasPort = { onmessage: null } as unknown as MessagePort;
    const started = startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: {}, files: { fonts: {}, atlases: { first: 'file:///first.pack', later: 'file:///later.pack' } }, imagesThroughEngine: true, dev: false, atlasPort }, s, (d) => {
      d.send({ type: 'ready' });
      return <Text>x</Text>;
    }, { shown: () => ({ screen: null, keys: false }), stacked: () => [], film: () => ({}), previewing: () => false, said: () => undefined, stored: () => undefined, request: () => Promise.resolve(undefined) });
    await vi.waitFor(() => expect(atlasPort.onmessage).toBeTypeOf('function'));
    atlasPort.onmessage?.({ data: packFiles([['manrope-700.glyphs', glyphs], ['manrope-700.l8', Uint8Array.from([1])]]).buffer } as MessageEvent);
    await started;
    expect(fetch).not.toHaveBeenCalledWith('file:///first.pack');
    // Once Home is drawn and its first screen settled (no textures here), the later faces are read.
    await vi.waitFor(() => {
      frame();
      expect(fetch).toHaveBeenCalledWith('file:///later.pack');
    });
  });

  it('waits for Home\'s atlases, and shows Home should they not read', async () => {
    const scopeFrames = scope();
    const { s, sent } = scopeFrames;
    const atlasPort = { onmessage: null } as unknown as MessagePort;
    // The later atlases do not read either.
    s.fetch.mockImplementation((url: string) => (url.endsWith('.pack') ? Promise.reject(new Error('unreadable')) : Promise.resolve(new Response(''))));
    const started = startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: {}, files: { fonts: {}, atlases: { first: 'file:///first.pack', later: 'file:///later.pack' } }, imagesThroughEngine: true, dev: false, atlasPort }, s, (d) => {
      d.send({ type: 'ready' });
      return <Text>x</Text>;
    }, { shown: () => ({ screen: null, keys: false }), stacked: () => [], film: () => ({}), previewing: () => false, said: () => undefined, stored: () => undefined, request: () => Promise.resolve(undefined) });
    await Promise.resolve();
    expect(sent).toEqual([]); // nothing made before the atlases come
    atlasPort.onmessage?.({ data: null } as MessageEvent); // they did not read
    await started;
    const { frame } = scopeFrames;
    await vi.waitFor(() => {
      frame();
      expect(sent).toContainEqual({ type: 'ready' }); // Home is shown all the same
    });
    // Frames on, nothing left loading (no textures here): its first screen is settled, and the way the clock
    // writes the time is kept for the next start (ui/shell/clock-text.ts).
    await vi.waitFor(() => {
      frame();
      expect(sent).toContainEqual({ type: 'settled' });
    });
    expect(sent).toContainEqual({ type: 'storage', key: CLOCK_KEY, value: learnClock() });
  });

  it('reads Home\'s atlases itself without the prelude, and starts without them should the pack be no pack', async () => {
    const { s, fetch, sent, frame } = scope();
    fetch.mockImplementation((url: string) => Promise.resolve(new Response(url === 'file:///first.pack' ? new Uint8Array([0, 0]) : '', { status: url === 'file:///later.pack' ? 404 : 200 })));
    // The clock's way kept from a start before: written from it, and not kept again.
    await startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: { [CLOCK_KEY]: learnClock() }, files: { fonts: {}, atlases: { first: 'file:///first.pack', later: 'file:///later.pack' } }, imagesThroughEngine: true, dev: false }, s, (d) => {
      d.send({ type: 'ready' });
      return <Text>x</Text>;
    }, { shown: () => ({ screen: null, keys: false }), stacked: () => [], film: () => ({}), previewing: () => false, said: () => undefined, stored: () => undefined, request: () => Promise.resolve(undefined) });
    expect(fetch).toHaveBeenCalledWith('file:///first.pack');
    await vi.waitFor(() => {
      frame();
      expect(sent).toContainEqual({ type: 'ready' });
    });
    await vi.waitFor(() => {
      frame();
      expect(fetch).toHaveBeenCalledWith('file:///later.pack'); // not there: no faces
    });
    expect(sent.some((m) => m.type === 'storage')).toBe(false);
  });

  it("tells the screens a frame is drawn by the renderer's own frames", async () => {
    const { s } = scope();
    let after: AfterDrawn | undefined;
    await startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: {}, files: { fonts: {}, atlases: { first: 'file:///first.pack', later: 'file:///later.pack' } }, imagesThroughEngine: true, dev: false }, s, () => {
      after = useAfterDrawn();
      return <Text>x</Text>;
    }, { shown: () => ({ screen: null, keys: false }), stacked: () => [], film: () => ({}), previewing: () => false, said: () => undefined, stored: () => undefined, request: () => Promise.resolve(undefined) });
    const run = vi.fn();
    after?.(run);
    const ticks = renderer as unknown as { emit(event: string, data: unknown): void };
    ticks.emit('frameTick', {}); // the frame that draws what was made
    expect(run).not.toHaveBeenCalled();
    ticks.emit('frameTick', {});
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('in a development build, logs how smooth each burst of keys was, timed on one clock', async () => {
    const { frames, frame, fetch, s } = scope();
    let clock = 0;
    let deps: AppDeps | undefined;
    const app = (d: AppDeps) => {
      deps = d;
      return <Text>x</Text>;
    };
    const keys = await startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: {}, files: { fonts: {}, atlases: { first: 'file:///first.pack', later: 'file:///later.pack' } }, imagesThroughEngine: true, dev: true, launchedAt: performance.timeOrigin }, s, app, { shown: () => ({ screen: null, keys: false }), stacked: () => [], film: () => ({}), previewing: () => false, said: () => undefined, stored: () => undefined, request: () => Promise.resolve(undefined) }, () => clock);
    // Pressed 40 ms before it reached the worker (ms since 1970, as the page sends it).
    keys.press(39, false, performance.timeOrigin + clock - 40);
    const perf = () => fetch.mock.calls.find(([url, init]) => String(url).endsWith('/api/log') && String(init?.body).startsWith('perf:'));
    while (!perf()) {
      clock += 16;
      const f = frames.shift();
      if (!f) break;
      f(123456789); // the worker's own frame time is ignored
    }
    const posted = perf()?.[1]?.body;
    expect(String(posted)).toMatch(/^perf: 1 key, .*moving 18 frames, p50 16 ms.*; press to frame p50 56 ms, p95 56 ms, max 56 ms$/);
    keys.press(39, false); // a key without its press time (one from before the app was up) is not timed
    // Home's first row: this thread's starting, step by step, in one line.
    deps?.send({ type: 'ready' });
    frame();
    frame();
    await vi.waitFor(() => expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/api/log')).map(([, init]) => String(init?.body)).at(-1)).toMatch(/^start \(worker, ms since launch at \d+\): created -?\d+, evaluated -?\d+, worker \d+, renderer \d+, (?=.*assets \d+)(?=.*fonts \d+)(?=.*atlases \d+).*home \d+, drawn \d+$/));
  });
});
