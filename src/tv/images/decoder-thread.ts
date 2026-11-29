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

/** Images readied ahead (prepare.ts) are asked of the image thread this many at once at most, counting
 * every image it is at. */
export const AHEAD_AT_ONCE = 6;

/**
 * The drawing thread's side: a loader for the sized image texture that asks the image thread.
 * An image a screen needs now (its node is in reach of the screen) is asked for at once. One readied ahead
 * (`ahead` holds its address: prepare.ts) waits its turn: the image thread takes them in the order they come,
 * and a held key readies a row's next pictures at every step; those asked for last are the nearest to where
 * the viewer now is, so the latest lot goes first (in its own order), a few at a time.
 */
export function decoderClient(thread: ThreadLike, ahead: Set<string> = new Set(), soon: (run: () => void) => unknown = queueMicrotask): (src: string) => Promise<{ data: ImageBitmap; premultiplyAlpha: boolean }> {
  let next = 0;
  let active = 0;
  /** The lots readied ahead, oldest first; the lot being asked for in this turn, while there is one. */
  const lots: DecodeRequest[][] = [];
  let lot: DecodeRequest[] | undefined;
  const waiting = new Map<number, { resolve(bitmap: ImageBitmap): void; reject(error: Error): void }>();
  const ask = (request: DecodeRequest) => {
    active++;
    thread.postMessage(request);
  };
  const pump = () => {
    while (active < AHEAD_AT_ONCE && lots.length > 0) {
      const latest = lots[lots.length - 1] as DecodeRequest[];
      ask(latest.shift() as DecodeRequest);
      if (latest.length === 0) lots.pop();
    }
  };
  thread.addEventListener('message', ({ data }) => {
    const job = waiting.get(data.id);
    if (!job) return;
    waiting.delete(data.id);
    active--;
    if ('bitmap' in data) job.resolve(data.bitmap);
    else job.reject(new Error(data.error));
    pump();
  });
  return (src) =>
    new Promise((resolve, reject) => {
      const id = ++next;
      waiting.set(id, { resolve: (data) => resolve({ data, premultiplyAlpha: false }), reject });
      if (!ahead.delete(src)) return ask({ id, src });
      if (!lot) {
        const asked: DecodeRequest[] = (lot = []);
        soon(() => {
          lot = undefined;
          lots.push(asked);
          pump();
        });
      }
      lot.push({ id, src });
    });
}

/** Every image texture of the renderer, decoded at its size on a new image thread. The DOM renderer (under test) has no textures. */
export function useSizedImages(stage: { txManager?: { registerTextureType(name: string, type: unknown): void } }, Thread: new () => ThreadLike, ahead?: Set<string>): void {
  stage.txManager?.registerTextureType('ImageTexture', sizedTextureType(decoderClient(new Thread(), ahead)));
}
