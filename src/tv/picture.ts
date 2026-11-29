// What the screens draw on a canvas in the worker reaches the GPU as the canvas's own picture
// (transferToImageBitmap), not read back pixel by pixel (getImageData): on the TV each read-back waited on
// the GPU 17-165 ms, as a row of ranks slid in or a title page opened (measured 2026-11-28). The renderer
// closes a bitmap once it is uploaded, so a drawing is kept only as pixels (where a canvas cannot hand its
// picture over, as under test); a bitmap is drawn anew for each texture, which costs little.

export type Picture = ImageBitmap | ImageData;

interface Context {
  canvas?: unknown;
  getImageData(x: number, y: number, w: number, h: number): ImageData;
}

/** The picture on `ctx`'s canvas, `w` by `h`; `keep` is handed it when it may be kept (pixels). */
export function pictureOf(ctx: Context, w: number, h: number, keep: (pixels: ImageData) => void): Picture {
  const canvas = ctx.canvas as { transferToImageBitmap?: () => ImageBitmap } | undefined;
  if (typeof canvas?.transferToImageBitmap === 'function') return canvas.transferToImageBitmap();
  const pixels = ctx.getImageData(0, 0, w, h);
  keep(pixels);
  return pixels;
}

/** While the screens start (start.tsx), what is drawn goes to the GPU as soon as it is drawn (the renderer's
 * patch: `atOnce`), not paced a frame at a time with the posters. */
let atOnce = false;
export function drawAtOnce(on: boolean): void {
  atOnce = on;
}

/**
 * A drawing as the renderer's image texture takes it: its type says pixels, but the texture hands what the
 * function returns straight to the GPU upload, which takes a bitmap as well (WebGlCtxTexture).
 */
export const drawnSource =
  (draw: () => Picture): (() => ImageData) =>
  () => {
    const picture = draw();
    if (atOnce) (picture as Picture & { atOnce?: boolean }).atOnce = true;
    return picture as ImageData;
  };
