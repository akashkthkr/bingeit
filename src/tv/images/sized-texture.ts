// Images decoded at the size the screens show them (hint.ts), so each upload to the GPU fits in a frame
// on the TV (about 5 ms per MB there: a full 1920x1080 backdrop took 38-48 ms). A screen can also cut a
// big image into pieces (crop), each its own texture: Lightning uploads one texture per frame while
// anything moves, so the pieces spread over frames. All of it runs on the image thread (decoder-thread.ts);
// an image is decoded once and every size and piece is cut from that.
import { ImageTexture } from '@solidtv/renderer';
import { blurred } from './blur';
import { readHint } from './hint';

export interface Decoder {
  fetch(url: string): Promise<Blob>;
  decode(source: Blob | ImageBitmap, crop: [number, number, number, number] | undefined, options: ImageBitmapOptions): Promise<ImageBitmap>;
}

/** The files kept, so the pieces of one image download once; and the images kept decoded, so they decode once. */
const KEEP_FILES = 8;
const KEEP_DECODED = 3;
/** A decoded image is released this long after it leaves the cache, once its last piece has been cut. */
const RELEASE_MS = 2000;

/** A small cache, most recently used last; `drop` is told of what falls out. */
function lru<T>(keep: number, drop: (value: T) => void = () => {}) {
  const items = new Map<string, T>();
  return (key: string, make: () => T): T => {
    const found = items.get(key);
    const value = found ?? make();
    items.delete(key);
    items.set(key, value);
    if (items.size > keep) {
      const [oldest, old] = items.entries().next().value as [string, T];
      items.delete(oldest);
      drop(old);
    }
    return value;
  };
}

export function createImageLoader(decoder: Decoder, later: (f: () => void, ms: number) => unknown = setTimeout, blur: (image: ImageBitmap, sigma: number) => ImageBitmap = blurred) {
  const files = lru<Promise<Blob>>(KEEP_FILES);
  const decoded = lru<Promise<ImageBitmap>>(KEEP_DECODED, (old) => void old.then((bitmap) => later(() => bitmap.close(), RELEASE_MS), () => {}));
  return async (src: string): Promise<{ data: ImageBitmap; premultiplyAlpha: boolean }> => {
    const { url, hint } = readHint(src);
    const blob = await files(url, () => decoder.fetch(url));
    const options: ImageBitmapOptions = { premultiplyAlpha: blob.type.includes('png') ? 'premultiply' : 'none', colorSpaceConversion: 'none', imageOrientation: 'none' };
    // Without a hint, the image as it is (posters). With one, every size and piece is cut from one decode.
    if (!hint.size && !hint.fit && !hint.crop && !hint.blur) return { data: await decoder.decode(blob, undefined, options), premultiplyAlpha: false };
    const whole = await decoded(url, () => decoder.decode(blob, undefined, options));
    const [cx, cy, cw, ch] = hint.crop ?? [0, 0, 1, 1];
    const crop: [number, number, number, number] = [Math.round(cx * whole.width), Math.round(cy * whole.height), Math.round(cw * whole.width), Math.round(ch * whole.height)];
    let [w, h] = hint.size ?? [crop[2], crop[3]];
    if (hint.fit) {
      const scale = Math.min(1, hint.fit[0] / crop[2], hint.fit[1] / crop[3]);
      [w, h] = [Math.max(1, Math.round(crop[2] * scale)), Math.max(1, Math.round(crop[3] * scale))];
    }
    const sized: ImageBitmapOptions = w === crop[2] && h === crop[3] ? {} : { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' };
    const cut = await decoder.decode(whole, crop, sized);
    // Blurred here, once, at the size it was asked for (blur.ts): never on the thread that draws.
    return { data: hint.blur ? blur(cut, hint.blur) : cut, premultiplyAlpha: false };
  };
}

/** Lightning's image texture, loading through `load`: registered in its place, for every image. */
export function sizedTextureType(load: ReturnType<typeof createImageLoader>): typeof ImageTexture {
  return class SizedImageTexture extends ImageTexture {
    override async loadImage(src: string) {
      return load(src);
    }
  };
}

/** The worker's decoder: fetch, and createImageBitmap (cropped and resized as asked). */
export const workerDecoder: Decoder = {
  fetch: async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
    return res.blob();
  },
  decode: (source, crop, options) => (crop ? createImageBitmap(source, crop[0], crop[1], crop[2], crop[3], options) : createImageBitmap(source, options)),
};
