import { describe, expect, it, vi } from 'vitest';
import { AHEAD_AT_ONCE, decoderClient, serveDecodes, useSizedImages, type DecodeReply, type DecodeRequest } from './decoder-thread';
import type { Decoder } from './sized-texture';

/** The two threads, joined: what one posts, the other hears. */
function threads(decoder: Decoder) {
  const toClient: Array<(event: MessageEvent<DecodeReply>) => void> = [];
  const transfers: unknown[] = [];
  const imageThread = {
    onmessage: null as ((event: MessageEvent<DecodeRequest>) => void) | null,
    postMessage: (message: DecodeReply, transfer?: Transferable[]) => {
      transfers.push(transfer);
      for (const l of toClient) l({ data: message } as MessageEvent<DecodeReply>);
    },
  };
  serveDecodes(imageThread, decoder);
  const load = decoderClient({
    postMessage: (message) => imageThread.onmessage?.({ data: message } as MessageEvent<DecodeRequest>),
    addEventListener: (_type, l) => void toClient.push(l),
  });
  return { load, transfers, toClient };
}

describe('the image thread', () => {
  it('decodes there and hands the bitmap over; failures come back as errors', async () => {
    const bitmap = { width: 3 } as ImageBitmap;
    const decoder: Decoder = {
      fetch: async (url) => {
        if (url.endsWith('missing')) throw new Error('HTTP 404');
        return { type: 'image/jpeg' } as Blob;
      },
      decode: async () => bitmap,
    };
    const { load, transfers, toClient } = threads(decoder);
    expect(await load('https://x/a')).toEqual({ data: bitmap, premultiplyAlpha: false });
    expect(transfers).toEqual([[bitmap]]);
    await expect(load('https://x/missing')).rejects.toThrow('HTTP 404');
    toClient[0]?.({ data: { id: 99, error: 'unknown' } } as MessageEvent<DecodeReply>); // a reply nobody waits for
  });

  it('asks at once for an image a screen needs; those readied ahead a few at a time, the latest lot first', async () => {
    const asked: DecodeRequest[] = [];
    let reply: (event: MessageEvent<DecodeReply>) => void = () => {};
    const ahead = new Set<string>();
    let turnEnds = () => {};
    const load = decoderClient({ postMessage: (message) => void asked.push(message), addEventListener: (_type, l) => void (reply = l) }, ahead, (run) => (turnEnds = run));
    const answer = (src: string) => reply({ data: { id: (asked.find((a) => a.src === src) as DecodeRequest).id, bitmap: {} as ImageBitmap } } as MessageEvent<DecodeReply>);
    const want = (lot: string[]) => {
      lot.forEach((src) => ahead.add(src)); // as prepare.ts marks them
      const all = lot.map((src) => load(src));
      turnEnds();
      return all;
    };
    const first = Array.from({ length: AHEAD_AT_ONCE + 2 }, (_, k) => `old-${k}`);
    void want(first);
    expect(asked.map((a) => a.src)).toEqual(first.slice(0, AHEAD_AT_ONCE)); // in their order, no more at once
    expect(ahead.size).toBe(0);
    void want(['new-0', 'new-1']); // a later lot: nearer to where the viewer now is
    void load('needed'); // a screen's own: at once, whatever waits
    expect(asked.map((a) => a.src).slice(AHEAD_AT_ONCE)).toEqual(['needed']);
    answer('old-0');
    answer('needed');
    answer('old-1');
    expect(asked.map((a) => a.src).slice(AHEAD_AT_ONCE + 1)).toEqual(['new-0', 'new-1']); // the latest lot first, in its order
    answer('old-2');
    answer('old-3');
    expect(asked.map((a) => a.src).slice(AHEAD_AT_ONCE + 3)).toEqual([`old-${AHEAD_AT_ONCE}`, `old-${AHEAD_AT_ONCE + 1}`]); // then what was left of the one before
    expect(asked).toHaveLength(AHEAD_AT_ONCE + 5);
  });

  it('starts serving when its entry loads', async () => {
    const before = (self as unknown as { onmessage: unknown }).onmessage;
    await import('./decoder-main');
    expect((self as unknown as { onmessage: unknown }).onmessage).not.toBe(before);
    (self as unknown as { onmessage: unknown }).onmessage = before;
    vi.resetModules();
  });

  it('becomes the renderer\'s image texture, on its own thread; nothing without a texture manager', () => {
    const registerTextureType = vi.fn();
    const started: unknown[] = [];
    class Thread {
      constructor() {
        started.push(this);
      }
      postMessage() {}
      addEventListener() {}
    }
    useSizedImages({ txManager: { registerTextureType } }, Thread);
    expect(started.length).toBe(1);
    expect(registerTextureType).toHaveBeenCalledWith('ImageTexture', expect.any(Function));
    useSizedImages({}, Thread);
    expect(started.length).toBe(1);
  });
});
