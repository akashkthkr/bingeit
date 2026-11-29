import { describe, expect, it, vi } from 'vitest';
import { drawAtOnce, drawnSource, pictureOf } from './picture';

describe('pictureOf', () => {
  it('hands over the canvas\'s picture, without reading it back, and keeps nothing of it', () => {
    const bitmap = { width: 4 } as unknown as ImageBitmap;
    const ctx = { canvas: { transferToImageBitmap: vi.fn(() => bitmap) }, getImageData: vi.fn() };
    const keep = vi.fn();
    expect(pictureOf(ctx, 4, 4, keep)).toBe(bitmap);
    expect([ctx.getImageData.mock.calls.length, keep.mock.calls.length]).toEqual([0, 0]);
  });

  it('reads the pixels where the canvas cannot hand its picture over, and they may be kept', () => {
    const pixels = { width: 2, height: 3 } as ImageData;
    const ctx = { getImageData: vi.fn(() => pixels) };
    const keep = vi.fn();
    expect(pictureOf(ctx, 2, 3, keep)).toBe(pixels);
    expect(ctx.getImageData).toHaveBeenCalledWith(0, 0, 2, 3);
    expect(keep).toHaveBeenCalledWith(pixels);
  });

  it('marks what is drawn while the screens start, to go to the GPU at once', () => {
    const later = drawnSource(() => ({ width: 1 }) as ImageData)();
    expect('atOnce' in later).toBe(false);
    drawAtOnce(true);
    expect((drawnSource(() => ({ width: 1 }) as ImageData)() as { atOnce?: boolean }).atOnce).toBe(true);
    drawAtOnce(false);
  });
});
