/** @jsxImportSource @solidtv/solid */
// A face whose atlas does not load: Home is shown all the same (start.tsx), with the text it can draw.
import { Text } from '@solidtv/solid';
import { describe, expect, it, vi } from 'vitest';
import type { ToHost } from '../shared/host-protocol';
import { startApp } from './start';

vi.mock('@solidtv/solid', async (original) => ({ ...(await original<typeof import('@solidtv/solid')>()), loadFonts: vi.fn(() => Promise.reject(new Error('no atlas'))) }));

describe('startApp, a face that does not load', () => {
  it('still tells the page Home is ready', async () => {
    document.body.insertAdjacentHTML('beforeend', '<div id="app"></div>');
    const sent: ToHost[] = [];
    const s = { postMessage: (m: ToHost) => void sent.push(m), requestAnimationFrame: () => {}, setTimeout: (h: () => void, ms?: number) => setTimeout(h, ms), fetch: vi.fn(() => Promise.resolve(new Response(''))) };
    await startApp({ type: 'init', canvas: {} as OffscreenCanvas, screen: { width: 1920, height: 1080 }, storage: {}, fonts: {}, atlases: { 'manrope-700.png': 'blob:png', 'manrope-700.json': 'blob:json' }, imagesThroughEngine: true, dev: false }, s, (d) => {
      d.send({ type: 'ready' });
      return <Text>x</Text>;
    }, { shown: () => ({ screen: null, keys: false }), stacked: () => [], film: () => ({}), previewing: () => false, said: () => undefined, stored: () => undefined, request: () => Promise.resolve(undefined) });
    await vi.waitFor(() => expect(sent).toContainEqual({ type: 'ready' }));
  });
});
