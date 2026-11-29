/** @jsxImportSource @solidtv/solid */
// A face whose atlas does not load: Home is shown all the same (start.tsx), with the text it can draw.
import { Text } from '@solidtv/solid';
import { describe, expect, it, vi } from 'vitest';
import type { ToHost } from '../shared/host-protocol';
import { loadFonts } from '@solidtv/solid';
import { SDF_FACES, isLaterFace } from '../ui/design/tokens';
import { encodeAtlas } from './fonts/atlas-binary';
import { packFiles } from './fonts/atlas-pack';
import { TABULAR } from './text';
import { startApp } from './start';

vi.mock('@solidtv/solid', async (original) => ({ ...(await original<typeof import('@solidtv/solid')>()), loadFonts: vi.fn(() => Promise.reject(new Error('no atlas'))) }));

describe('startApp, a face that does not load', () => {
  it('still tells the page Home is ready', async () => {
    document.body.insertAdjacentHTML('beforeend', '<div id="app"></div>');
    const sent: ToHost[] = [];
    const s = { postMessage: (m: ToHost) => void sent.push(m), requestAnimationFrame: (f: (t: number) => void) => setTimeout(() => f(0), 0), setTimeout: (h: () => void, ms?: number) => setTimeout(h, ms), fetch: vi.fn(() => Promise.resolve(new Response(''))) };
    await startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: {}, files: { fonts: {}, atlases: { first: 'file:///first.pack', later: 'file:///later.pack' } }, imagesThroughEngine: true, dev: false }, s, (d) => {
      d.send({ type: 'ready' });
      return <Text>x</Text>;
    }, { shown: () => ({ screen: null, keys: false }), stacked: () => [], film: () => ({}), previewing: () => false, said: () => undefined, stored: () => undefined, request: () => Promise.resolve(undefined) });
    await vi.waitFor(async () => {
      // The renderer's frames (frames.ts), from the module as it is (this file's mock copied its exports).
      const { renderer } = await vi.importActual<{ renderer: { emit(event: string): void } }>('@solidtv/solid');
      renderer.emit('frameTick');
      expect(sent).toContainEqual({ type: 'ready' });
    });
    // Settled, the later faces load, and do not either: nothing comes of it.
    await vi.waitFor(() => expect(sent).toContainEqual({ type: 'settled' }));
    await vi.waitFor(() => expect(vi.mocked(loadFonts).mock.calls.length).toBeGreaterThanOrEqual(2));
  });

  it('hands the renderer each of Home\'s faces ready, its twin on the same texture', async () => {
    const face = SDF_FACES.find((f) => !isLaterFace(f)) as (typeof SDF_FACES)[number];
    const glyphs = encodeAtlas({ chars: [{ id: 48, x: 0, y: 0, width: 2, height: 3, xoffset: 0, yoffset: 0, xadvance: 29 }], kernings: [], info: { size: 48 }, common: { scaleW: 4, scaleH: 2 }, distanceField: {} });
    const l8 = Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]);
    const pack = packFiles([[`${face.file}.glyphs`, glyphs], [`${face.file}.l8`, l8], [`${face.file}.tnum.glyphs`, glyphs]]).buffer;
    const s0 = vi.fn((url: string) => Promise.resolve(new Response(url === 'file:///first.pack' ? pack : '')));
    vi.mocked(loadFonts).mockClear();
    const s = { postMessage: () => {}, requestAnimationFrame: () => {}, setTimeout: (h: () => void, ms?: number) => setTimeout(h, ms), fetch: s0 };
    await startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: {}, files: { fonts: {}, atlases: { first: 'file:///first.pack', later: 'file:///later.pack' } }, imagesThroughEngine: true, dev: false }, s, () => <Text>x</Text>, { shown: () => ({ screen: null, keys: false }), stacked: () => [], film: () => ({}), previewing: () => false, said: () => undefined, stored: () => undefined, request: () => Promise.resolve(undefined) });
    // (The test before may still load its later faces, none: its call is not this one.)
    const fonts = vi.mocked(loadFonts).mock.calls.map(([some]) => some).find((some) => some.length > 0) as unknown as Array<{ fontFamily: string; atlasUrl: string; atlasData: { chars: unknown[] }; atlasPixels(): { luminance: Uint8Array; width: number; height: number } }>;
    expect(fonts.map((f) => [f.fontFamily, f.atlasUrl])).toEqual([[face.name, `atlas:${face.file}`], [face.name + TABULAR, `atlas:${face.file}`]]);
    expect(fonts[0]?.atlasData.chars).toHaveLength(1);
    const pixels = fonts[0]?.atlasPixels();
    expect([[...(pixels?.luminance ?? [])], pixels?.width, pixels?.height]).toEqual([[...l8], 4, 2]);
    expect(fonts[1]?.atlasPixels()).toBe(pixels); // one texture for both
  });
});
