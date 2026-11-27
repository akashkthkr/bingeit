import { describe, expect, it, vi } from 'vitest';
import type { ToHost, ToWorker } from '../shared/host-protocol';
import { startHost } from './host';

function fakeWorker() {
  const sent: Array<{ message: ToWorker; transfer?: Transferable[] }> = [];
  let listener: (event: MessageEvent<ToHost>) => void = () => {};
  return {
    sent,
    worker: {
      postMessage: (message: ToWorker, transfer?: Transferable[]) => void sent.push({ message, ...(transfer ? { transfer } : {}) }),
      addEventListener: (_type: 'message', l: (event: MessageEvent<ToHost>) => void) => void (listener = l),
    },
    say: (data: ToHost) => listener({ data } as MessageEvent<ToHost>),
  };
}

describe('startHost', () => {
  it('hands the canvas, the screen, a copy of storage and the fonts to the worker', () => {
    const offscreen = {} as OffscreenCanvas;
    const { sent, worker } = fakeWorker();
    localStorage.clear();
    localStorage.setItem('bingeit.history', '[]');
    startHost({ canvas: { transferControlToOffscreen: () => offscreen }, worker, keys: new EventTarget(), storage: localStorage, screen: { width: 1920, height: 1080 }, fonts: { Manrope: 'blob:1' }, atlases: { 'manrope-400.png': 'blob:2' }, imagesThroughEngine: true, dev: true });
    expect(sent[0]).toEqual({
      message: { type: 'init', canvas: offscreen, screen: { width: 1920, height: 1080 }, storage: { 'bingeit.history': '[]' }, fonts: { Manrope: 'blob:1' }, atlases: { 'manrope-400.png': 'blob:2' }, imagesThroughEngine: true, dev: true },
      transfer: [offscreen],
    });
  });

  it('forwards every key down and up, keeping the app\'s keys from the page', () => {
    const { sent, worker } = fakeWorker();
    const keys = new EventTarget();
    startHost({ canvas: { transferControlToOffscreen: () => ({}) as OffscreenCanvas }, worker, keys, storage: localStorage, screen: { width: 1, height: 1 }, fonts: {}, atlases: {}, imagesThroughEngine: false, dev: false });
    const right = new KeyboardEvent('keydown', { keyCode: 39, cancelable: true });
    keys.dispatchEvent(right);
    const other = new KeyboardEvent('keydown', { keyCode: 999, cancelable: true });
    keys.dispatchEvent(other);
    keys.dispatchEvent(new KeyboardEvent('keyup', { keyCode: 39 }));
    expect(right.defaultPrevented).toBe(true);
    expect(other.defaultPrevented).toBe(false);
    expect(sent.slice(1).map((s) => s.message)).toEqual([
      { type: 'key', keyCode: 39, up: false },
      { type: 'key', keyCode: 999, up: false },
      { type: 'key', keyCode: 39, up: true },
    ]);
  });

  it('saves what the worker writes to storage', () => {
    const { worker, say } = fakeWorker();
    const storage = { length: 0, key: vi.fn(), getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn(), clear: vi.fn() } as unknown as Storage;
    startHost({ canvas: { transferControlToOffscreen: () => ({}) as OffscreenCanvas }, worker, keys: new EventTarget(), storage, screen: { width: 1, height: 1 }, fonts: {}, atlases: {}, imagesThroughEngine: false, dev: false });
    say({ type: 'storage', key: 'a', value: '1' });
    say({ type: 'storage', key: 'a', value: null });
    expect(storage.setItem).toHaveBeenCalledWith('a', '1');
    expect(storage.removeItem).toHaveBeenCalledWith('a');
  });
});
