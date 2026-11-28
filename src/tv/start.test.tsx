/** @jsxImportSource @solidtv/solid */
import { Text } from '@solidtv/solid';
import { createSignal } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';
import type { AssetsMessage, ToHost } from '../shared/host-protocol';
import { useKeys } from './keys';
import { packFiles } from './fonts/atlas-pack';
import { startApp, type AppDeps } from './start';
import { screenText } from './testing/render';

function scope() {
  const frames: Array<(t: number) => void> = [];
  const sent: ToHost[] = [];
  // An atlas's data reads as one; everything else is empty.
  const fetch = vi.fn((url: string, _init?: RequestInit) => Promise.resolve(new Response(url === 'blob:json' ? JSON.stringify({ info: { size: 48 }, chars: [{ id: 48, xoffset: 0, xadvance: 29 }], kernings: [] }) : '')));
  return { frames, sent, fetch, s: { postMessage: (m: ToHost) => void sent.push(m), requestAnimationFrame: (f: (t: number) => void) => frames.push(f), setTimeout: (h: () => void, ms?: number) => setTimeout(h, ms), fetch } };
}

describe('startApp', () => {
  it('renders the app with storage, the engine and the remote; storage writes go to the page', async () => {
    document.body.insertAdjacentHTML('beforeend', '<div id="app"></div>');
    const { sent, s } = scope();
    let deps: AppDeps | undefined;
    const heard: string[] = [];
    const [stored, setStored] = createSignal<Record<string, string> | undefined>(undefined);
    const shown = () => ({ screen: { kind: 'tabs' as const }, keys: true });
    const request = vi.fn(() => Promise.resolve({ picked: 7 }));
    const keys = await startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: { a: '1' }, fonts: { Manrope: 'blob:manrope' }, atlases: { 'manrope-700.png': 'blob:png', 'manrope-700.json': 'blob:json', 'manrope-400.png': 'blob:only-png' }, imagesThroughEngine: false, dev: false }, s, (d) => {
      deps = d;
      useKeys((action) => heard.push(action));
      return <Text>Hello from the worker</Text>;
    }, { shown, stacked: () => [], film: () => ({}), previewing: () => false, said: () => ({ text: 'Hello' }), stored, request });
    expect(screenText()).toContain('Hello from the worker');
    expect(deps?.storage().getItem('a')).toBe('1');
    expect(deps?.film('player-1')).toEqual({}); // what the page says of a film reaches the screens
    expect(deps?.said()).toEqual({ text: 'Hello' }); // and what it has to say over them
    deps?.storage().setItem('b', '2');
    deps?.send({ type: 'ready' });
    deps?.send({ type: 'ready' }); // the faces of later screens are loaded once
    await new Promise((r) => setTimeout(r, 0));
    expect(sent).toEqual([{ type: 'storage', key: 'b', value: '2' }, { type: 'ready' }, { type: 'ready' }]);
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

  it('cuts the atlases from the one file the page read', async () => {
    const { s, fetch } = scope();
    const made: string[] = [];
    vi.stubGlobal('URL', Object.assign(Object.create(URL), { createObjectURL: (blob: Blob) => `blob:${made.push(blob.type)}` }));
    const json = new TextEncoder().encode('{}');
    // With manrope-700's tabular twin made by the build: the worker uses it as it is.
    const atlasPack = new Blob([packFiles([['manrope-700.json', json], ['manrope-700.png', Uint8Array.from([1])], ['manrope-700.tnum.json', json]])]);
    await startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: {}, fonts: {}, atlases: {}, atlasPack, imagesThroughEngine: true, dev: false }, s, () => <Text>x</Text>, { shown: () => ({ screen: null, keys: false }), stacked: () => [], film: () => ({}), previewing: () => false, said: () => undefined, stored: () => undefined, request: () => Promise.resolve(undefined) });
    expect(made).toEqual(['application/json', 'image/png', 'application/json']);
    expect(fetch.mock.calls.some(([url]) => String(url).startsWith('blob:'))).toBe(false); // no twin made here
    vi.unstubAllGlobals();
  });

  it('takes the fonts and atlases when the page sends them after the start, and shows Home should a face not load', async () => {
    const scopeFrames = scope();
    const { s, sent } = scopeFrames;
    // The tabular twin is made here from the face's data, which does not read: the face fails.
    s.fetch.mockImplementation(() => Promise.reject(new Error('unreadable')));
    let came: (assets: AssetsMessage) => void = () => {};
    const assets = new Promise<AssetsMessage>((resolve) => (came = resolve));
    const started = startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: {}, fonts: {}, atlases: {}, assetsFollow: true, fontFamilies: ['Manrope'], imagesThroughEngine: true, dev: false }, s, (d) => {
      d.send({ type: 'ready' });
      return <Text>x</Text>;
    }, { shown: () => ({ screen: null, keys: false }), stacked: () => [], film: () => ({}), previewing: () => false, said: () => undefined, stored: () => undefined, request: () => Promise.resolve(undefined), assets });
    await Promise.resolve();
    expect(sent).toEqual([]); // nothing made before the atlases come
    came({ type: 'assets', fonts: {}, atlases: { 'manrope-700.png': 'blob:png', 'manrope-700.json': 'blob:json' } });
    await started;
    await vi.waitFor(() => expect(sent).toContainEqual({ type: 'ready' })); // Home is shown all the same
    // Two frames on, nothing left loading (no textures here): its first screen is settled.
    const { frames } = scopeFrames;
    frames.splice(0).forEach((f) => f(0));
    await Promise.resolve();
    frames.splice(0).forEach((f) => f(0));
    await vi.waitFor(() => expect(sent).toContainEqual({ type: 'settled' }));
  });

  it('in a development build, logs how smooth each burst of keys was, timed on one clock', async () => {
    const { frames, fetch, s } = scope();
    let clock = 0;
    let deps: AppDeps | undefined;
    const app = (d: AppDeps) => {
      deps = d;
      return <Text>x</Text>;
    };
    const keys = await startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: {}, fonts: {}, atlases: {}, imagesThroughEngine: true, dev: true, launchedAt: performance.timeOrigin }, s, app, { shown: () => ({ screen: null, keys: false }), stacked: () => [], film: () => ({}), previewing: () => false, said: () => undefined, stored: () => undefined, request: () => Promise.resolve(undefined) }, () => clock);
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
    const lines = fetch.mock.calls.filter(([url]) => String(url).endsWith('/api/log')).map(([, init]) => String(init?.body));
    expect(lines.at(-1)).toMatch(/^start \(worker, ms since launch\): created -?\d+, evaluated -?\d+, worker \d+, renderer \d+, assets \d+, unpacked \d+, (fonts \d+, atlases|atlases \d+, fonts) \d+, home \d+$/);
  });
});
