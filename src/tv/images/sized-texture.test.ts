import { afterEach, describe, expect, it, vi } from 'vitest';
import { createImageLoader, sizedTextureType, workerDecoder, type Decoder } from './sized-texture';

/** A decoder whose files are `w`x`h` images of a type; it records what it decodes. */
function decoder(type: string, w: number, h: number) {
  const decoded: Array<{ from: string; crop: unknown; options: ImageBitmapOptions }> = [];
  const closed: string[] = [];
  const d: Decoder & { fetched: string[] } = {
    fetched: [],
    fetch: async (url) => (d.fetched.push(url), { type, name: url } as unknown as Blob),
    decode: async (source, crop, options) => {
      const from = 'name' in source ? 'file' : 'bitmap';
      decoded.push({ from, crop, options });
      const bitmap = { width: options.resizeWidth ?? w, height: options.resizeHeight ?? h, close: () => closed.push(`${w}x${h}`) };
      return bitmap as unknown as ImageBitmap;
    },
  };
  return { d, decoded, closed };
}

describe('the sized image loader', () => {
  it('decodes a file once, and cuts each size and piece from it', async () => {
    const { d, decoded } = decoder('image/jpeg', 1920, 1080);
    const load = createImageLoader(d);
    await load('https://x/b#size=800x450');
    await load('https://x/b#crop=0.5,0.5,0.5,0.5&size=750x422');
    await load('https://x/b#crop=0,0,0.5,0.5');
    expect(d.fetched).toEqual(['https://x/b']);
    expect(decoded).toEqual([
      { from: 'file', crop: undefined, options: { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' } },
      { from: 'bitmap', crop: [0, 0, 1920, 1080], options: { resizeWidth: 800, resizeHeight: 450, resizeQuality: 'medium' } },
      { from: 'bitmap', crop: [960, 540, 960, 540], options: { resizeWidth: 750, resizeHeight: 422, resizeQuality: 'medium' } },
      { from: 'bitmap', crop: [0, 0, 960, 540], options: {} }, // a piece at its own size
    ]);
  });

  it('fits within a box keeping the shape, never enlarging; premultiplies PNGs', async () => {
    const { d, decoded } = decoder('image/png', 800, 310);
    const load = createImageLoader(d);
    expect(await load('https://x/logo#fit=480x100')).toEqual({ data: expect.objectContaining({ width: 258, height: 100 }), premultiplyAlpha: false });
    await load('https://x/logo#fit=2000x2000');
    expect(decoded.map((x) => [x.from, x.options.resizeWidth, x.options.premultiplyAlpha])).toEqual([
      ['file', undefined, 'premultiply'],
      ['bitmap', 258, undefined],
      ['bitmap', undefined, undefined],
    ]);
  });

  it('blurs a picture asked for blurred, once cut to its size', async () => {
    const { d, decoded } = decoder('image/jpeg', 480, 270);
    const soft = { soft: true } as unknown as ImageBitmap;
    const blur = vi.fn(() => soft);
    const load = createImageLoader(d, () => {}, blur);
    expect(await load('https://x/small#size=480x270&blur=1.414')).toEqual({ data: soft, premultiplyAlpha: false });
    expect(blur).toHaveBeenCalledWith(expect.objectContaining({ width: 480, height: 270 }), 1.414);
    // A file of that size already is cut from as it is; one with nothing but a blur asked of it, too.
    expect(decoded.map((x) => [x.from, x.options.resizeWidth])).toEqual([['file', undefined], ['bitmap', undefined]]);
    expect((await load('https://x/small#blur=2')).data).toBe(soft);
    expect(blur).toHaveBeenLastCalledWith(expect.anything(), 2);
  });

  it('decodes posters as they are', async () => {
    const { d, decoded } = decoder('image/jpeg', 300, 450);
    await createImageLoader(d)('https://x/p');
    expect(decoded.map((x) => x.from)).toEqual(['file']);
  });

  it('keeps the last 8 files and 3 decoded images, releasing those it drops a moment later', async () => {
    const { d, closed } = decoder('image/jpeg', 10, 10);
    const timers: Array<() => void> = [];
    const load = createImageLoader(d, (f) => timers.push(f));
    for (let i = 0; i < 9; i++) await load(`https://x/${i}#size=5x5`);
    await load('https://x/8#size=5x5'); // kept
    await load('https://x/0#size=5x5'); // dropped: fetched again
    expect(d.fetched).toEqual([...Array.from({ length: 9 }, (_, i) => `https://x/${i}`), 'https://x/0']);
    await Promise.resolve();
    expect(closed).toEqual([]);
    for (const t of timers) t();
    expect(closed.length).toBe(7); // 10 decodes, 3 kept
  });

  it('becomes Lightning\'s image texture\'s loader', async () => {
    const load = vi.fn(async () => ({ data: {} as ImageBitmap, premultiplyAlpha: false }));
    const Texture = sizedTextureType(load);
    await Texture.prototype.loadImage.call({}, 'https://x/a#size=1x1');
    expect(load).toHaveBeenCalledWith('https://x/a#size=1x1');
  });

  it('lets a failed decode fall out of the cache quietly', async () => {
    const d: Decoder = { fetch: async () => ({ type: 'image/jpeg' }) as Blob, decode: async () => Promise.reject(new Error('corrupt')) };
    const load = createImageLoader(d, () => {});
    for (let i = 0; i < 4; i++) await expect(load(`https://x/${i}#size=1x1`)).rejects.toThrow('corrupt');
  });
});

describe('the worker decoder', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fetches, and fails on a bad answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url.endsWith('ok') ? new Response('x') : new Response('', { status: 404 }))));
    expect((await workerDecoder.fetch('https://x/ok')).size).toBe(1);
    await expect(workerDecoder.fetch('https://x/missing')).rejects.toThrow('HTTP 404 loading https://x/missing');
  });

  it('decodes whole or cropped', async () => {
    const create = vi.fn(async () => ({}) as ImageBitmap);
    vi.stubGlobal('createImageBitmap', create);
    const blob = new Blob(['x']);
    await workerDecoder.decode(blob, undefined, { resizeWidth: 1 });
    await workerDecoder.decode(blob, [1, 2, 3, 4], { resizeWidth: 1 });
    expect(create.mock.calls).toEqual([
      [blob, { resizeWidth: 1 }],
      [blob, 1, 2, 3, 4, { resizeWidth: 1 }],
    ]);
  });
});
