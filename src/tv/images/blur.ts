// A picture blurred once, on the image thread, through a 2D canvas' filter (the backdrop while a title
// starts: the CSS's `filter: blur(6px)`). The renderer has no blur, and one worked out for every frame, or
// once at the screen's size on the TV's CPU, would hold up the thread that draws. A blurred picture has
// no fine detail left, so it is blurred small and drawn stretched (src/tv/starting/Art.tsx has the sums).
type Canvas2D = Pick<OffscreenCanvasRenderingContext2D, 'filter' | 'drawImage'>;
export type MakeCanvas = (w: number, h: number) => { getContext(type: '2d'): Canvas2D | null; transferToImageBitmap(): ImageBitmap };
const offscreen: MakeCanvas = (w, h) => new OffscreenCanvas(w, h) as never;

/**
 * `image` blurred as CSS's blur(`sigma`px) blurs an element: a Gaussian of that deviation, the picture
 * fading out towards its own edges (what lies beyond them counts as clear). The image given is released.
 * Where the canvas has no filters, or there is no canvas, the picture comes back as it was: unblurred
 * rather than missing.
 */
export function blurred(image: ImageBitmap, sigma: number, makeCanvas: MakeCanvas = offscreen): ImageBitmap {
  try {
    const canvas = makeCanvas(image.width, image.height);
    const ctx = canvas.getContext('2d');
    if (!ctx || !('filter' in ctx)) return image;
    const filter = `blur(${sigma}px)`;
    ctx.filter = filter;
    // A filter the canvas does not know is not taken: it still reads "none".
    if (ctx.filter !== filter) return image;
    ctx.drawImage(image, 0, 0);
    const soft = canvas.transferToImageBitmap();
    image.close();
    return soft;
  } catch {
    // No such canvas on this thread, or one that cannot do this.
    return image;
  }
}
