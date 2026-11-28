import { describe, expect, it, vi } from 'vitest';
import { blurred, type MakeCanvas } from './blur';

const image = () => ({ width: 480, height: 270, close: vi.fn() }) as unknown as ImageBitmap & { close: ReturnType<typeof vi.fn> };

describe('a picture blurred on a canvas', () => {
  it('is drawn once through the canvas\' blur, at its own size, and the picture it was made from released', () => {
    const drawn: unknown[][] = [];
    const out = { blurred: true } as unknown as ImageBitmap;
    const made: number[][] = [];
    const makeCanvas: MakeCanvas = (w, h) => {
      made.push([w, h]);
      const ctx = { filter: 'none', drawImage: (...args: unknown[]) => void drawn.push([ctx.filter, ...args]) };
      return { getContext: () => ctx as never, transferToImageBitmap: () => out };
    };
    const from = image();
    expect(blurred(from, 1.414, makeCanvas)).toBe(out);
    expect(made).toEqual([[480, 270]]);
    expect(drawn).toEqual([['blur(1.414px)', from, 0, 0]]);
    expect(from.close).toHaveBeenCalled();
  });

  it('gives the picture back as it was where the canvas has no filters, or there is no canvas to draw on', () => {
    const transferToImageBitmap = vi.fn();
    const from = image();
    // No such property; one that does not take the value; no 2D canvas at all.
    expect(blurred(from, 2, () => ({ getContext: () => ({ drawImage: vi.fn() }) as never, transferToImageBitmap }))).toBe(from);
    const deaf = { drawImage: vi.fn() };
    Object.defineProperty(deaf, 'filter', { get: () => 'none', set: () => {} });
    expect(blurred(from, 2, () => ({ getContext: () => deaf as never, transferToImageBitmap }))).toBe(from);
    expect(blurred(from, 2, () => ({ getContext: () => null, transferToImageBitmap }))).toBe(from);
    // Nor where canvases cannot be made on this thread at all.
    expect(blurred(from, 2, () => {
      throw new ReferenceError('OffscreenCanvas is not defined');
    })).toBe(from);
    expect(deaf.drawImage).not.toHaveBeenCalled();
    expect(transferToImageBitmap).not.toHaveBeenCalled();
    expect(from.close).not.toHaveBeenCalled();
  });

  it('draws on an OffscreenCanvas of its own when none is given', () => {
    const made: number[][] = [];
    const out = {} as ImageBitmap;
    class Canvas {
      constructor(w: number, h: number) {
        made.push([w, h]);
      }
      getContext() {
        return { filter: 'none', drawImage: () => {} };
      }
      transferToImageBitmap() {
        return out;
      }
    }
    vi.stubGlobal('OffscreenCanvas', Canvas);
    expect(blurred(image(), 1)).toBe(out);
    expect(made).toEqual([[480, 270]]);
    vi.unstubAllGlobals();
  });
});
