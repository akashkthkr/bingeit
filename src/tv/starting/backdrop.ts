// The backdrop of the screen a title starts on. The CSS is `filter: blur(6px) brightness(0.4)` on a
// picture that fills the screen, then `transform: scale(1.05)`. The renderer has no blur, and needs none
// per frame: the picture is blurred once, on the image thread (images/blur.ts), and not at the screen's
// size. A Gaussian of 6 units leaves nothing finer than a quarter of the screen's grid can hold (at that
// grid's limit, a wave every 8 units, it lets through exp(-2 pi^2 36/64): some 15 millionths), so:
// - the picture is made a quarter of the screen each way, 480x270, on the image thread (from the decoded
//   backdrop a title's page already holds), and blurred there;
// - it is drawn stretched by 4 x 1.05 about the screen's middle, as the CSS's scale places and cuts it;
// - it is darkened by the node's own tint, 102/255 = 0.4, which is brightness(0.4) exactly (and what is
//   left where the canvas has no filter: the picture only darkened).
// Making it small and stretching it back blur it a little themselves: averaging 4 units into one spreads
// it by a variance of 16/12, drawing it back with straight lines between samples by 16/6. The canvas'
// blur is the rest of 6 squared: sqrt(36 - 4) / 4 = 1.414 of the small picture's pixels.
// Against the page's picture that leaves, on an 8-bit screen: within 1 level nearly everywhere (it is
// rounded twice, as the page's is), 2 at most across a hard black-to-white edge at the right of the
// screen, where the shade over it is thinnest. Towards its own edges the blurred picture fades, as
// the page's does; that part is off the screen in both (the scale pushes 27 units out, the fade reaches 19).
import { CANVAS, SIZE } from '../../ui/design/tokens';
import type { Hint } from '../images/hint';

/** The blurred picture is a quarter of the screen each way. */
const SMALL = 4;
/** The CSS's scale, about the screen's middle. */
const GROW = 1.05;
/** The canvas' blur, in the small picture's pixels (see above), to a thousandth. */
export const SOFT_BLUR = Math.round((1000 * Math.sqrt(SIZE.startBlur ** 2 - SMALL ** 2 / 4)) / SMALL) / 1000;
/** Where the blurred picture is drawn: larger than the screen by the scale, and centred on it. */
const [W, H] = [Math.round(CANVAS.width * GROW), Math.round(CANVAS.height * GROW)];
export const SOFT_BOX = { x: (CANVAS.width - W) / 2, y: (CANVAS.height - H) / 2, w: W, h: H };

/**
 * A title's backdrop as the starting screen asks for it (and as a title's page readies it ahead). From the
 * backdrop itself, sized down on the image thread: the catalogue's own small one is not the same picture
 * made smaller, but another framing of it (wider at the left and top), and the page shows this one.
 */
export function softBackdrop(background: string | undefined, image: (url: string, hint?: Hint) => string): string | undefined {
  return background ? image(background, { size: [CANVAS.width / SMALL, CANVAS.height / SMALL], blur: SOFT_BLUR }) : undefined;
}
