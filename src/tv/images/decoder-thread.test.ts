import { describe, expect, it, vi } from 'vitest';
import { decoderClient, serveDecodes, useSizedImages, type DecodeReply, type DecodeRequest } from './decoder-thread';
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
