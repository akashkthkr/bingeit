// The image thread: images are fetched, decoded, cropped and resized here, never on the thread that
// draws. On the TV's Chromium, createImageBitmap's resize runs on the thread that asks for it, and
// resizing one backdrop took that thread up to a second. The finished bitmap is handed over, not copied.
import { createImageLoader, sizedTextureType, type Decoder } from './sized-texture';

export interface DecodeRequest {
  id: number;
  src: string;
}

export type DecodeReply = { id: number; bitmap: ImageBitmap } | { id: number; error: string };

interface Scope {
  onmessage: ((event: MessageEvent<DecodeRequest>) => void) | null;
  postMessage(message: DecodeReply, transfer?: Transferable[]): void;
}

/** The image thread's side: decodes what it is asked for, one reply per request. */
export function serveDecodes(scope: Scope, decoder: Decoder): void {
  const load = createImageLoader(decoder);
  scope.onmessage = (event) => {
    const { id, src } = event.data;
    load(src).then(
      ({ data }) => scope.postMessage({ id, bitmap: data }, [data]),
      (error: Error) => scope.postMessage({ id, error: error.message }),
    );
  };
}

interface ThreadLike {
  postMessage(message: DecodeRequest): void;
  addEventListener(type: 'message', listener: (event: MessageEvent<DecodeReply>) => void): void;
}

/** The drawing thread's side: a loader for the sized image texture that asks the image thread. */
export function decoderClient(thread: ThreadLike): (src: string) => Promise<{ data: ImageBitmap; premultiplyAlpha: boolean }> {
  let next = 0;
  const waiting = new Map<number, { resolve(bitmap: ImageBitmap): void; reject(error: Error): void }>();
  thread.addEventListener('message', ({ data }) => {
    const job = waiting.get(data.id);
    if (!job) return;
    waiting.delete(data.id);
    if ('bitmap' in data) job.resolve(data.bitmap);
    else job.reject(new Error(data.error));
  });
  return (src) =>
    new Promise((resolve, reject) => {
      const id = ++next;
      waiting.set(id, { resolve: (data) => resolve({ data, premultiplyAlpha: false }), reject });
      thread.postMessage({ id, src });
    });
}

/** Every image texture of the renderer, decoded at its size on a new image thread. The DOM renderer (under test) has no textures. */
export function useSizedImages(stage: { txManager?: { registerTextureType(name: string, type: unknown): void } }, Thread: new () => ThreadLike): void {
  stage.txManager?.registerTextureType('ImageTexture', sizedTextureType(decoderClient(new Thread())));
}
