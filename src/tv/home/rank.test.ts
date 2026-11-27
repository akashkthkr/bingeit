import { describe, expect, it, vi } from 'vitest';
import { rankImage, type MakeCanvas } from './rank';

function canvas() {
  const drawn: string[] = [];
  const made: Array<[number, number]> = [];
  const make: MakeCanvas = (w, h) => {
    made.push([w, h]);
    const ctx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      lineJoin: 'miter' as CanvasLineJoin,
      measureText: (t: string) => ({ width: t === '1' ? 120 : 250 }) as TextMetrics,
      fillText: (t: string, x: number) => void drawn.push(`fill ${t}@${x}`),
      strokeText: (t: string, x: number) => void drawn.push(`stroke ${t}@${x}`),
      getImageData: vi.fn((_x: number, _y: number, sw: number, sh: number) => ({ width: sw, height: sh }) as ImageData),
    };
    return { getContext: () => ctx };
  };
  return { make, drawn, made };
}

describe('rankImage', () => {
  it('draws the number once, outlined, its digits 14 units closer, placed like the CSS', () => {
    const { make, drawn, made } = canvas();
    const ten = rankImage(10, make);
    // 120 + 250 advance, less 14 after each, the last one's given back; 8 around for the outline.
    expect(ten.w).toBe(120 + 250 - 14 + 16);
    expect(ten.x).toBe(-22);
    expect(ten.h).toBeGreaterThan(420);
    expect(ten.y).toBeCloseTo(450 + 48 - 420 + (420 - 504) / 2 - 8);
    const image = ten.src();
    expect(image).toEqual({ width: ten.w, height: ten.h });
    expect(drawn).toEqual(['fill 1@8', 'stroke 1@8', 'fill 0@114', 'stroke 0@114']);
    expect(ten.src()).toBe(image); // drawn once
    expect(made.length).toBe(2); // one to measure, one to draw
  });

  it('measures on a real canvas by default', () => {
    expect(rankImage(2).w).toBeGreaterThan(0);
  });
});
