import { describe, expect, it } from 'vitest';
import { encodeField, signedDistances, squaredDistances } from './distance';

describe('distance fields', () => {
  it('finds each cell\'s squared distance to the nearest marked cell', () => {
    // A 5x3 grid with one marked cell in the middle.
    const d = squaredDistances((i) => i === 7, 5, 3);
    expect(Array.from(d)).toEqual([5, 2, 1, 2, 5, 4, 1, 0, 1, 4, 5, 2, 1, 2, 5]);
  });

  it('is exact for a marked cell far away (the lower envelope)', () => {
    const d = squaredDistances((i) => i === 0 || i === 9, 10, 1);
    expect(Array.from(d)).toEqual([0, 1, 4, 9, 16, 16, 9, 4, 1, 0]);
  });

  it('signs distances to the edge: positive inside, negative outside, half a cell from the cells', () => {
    // A 4x1 strip: the middle two cells covered.
    const d = signedDistances([0, 255, 255, 0], 4, 1);
    expect(Array.from(d)).toEqual([-0.5, 0.5, 0.5, -0.5]);
  });

  it('averages blocks down to the atlas and encodes the edge at 128', () => {
    // Two 2x2 blocks: one on the edge, one 4 big cells (2 atlas cells, a quarter of the range) inside.
    const field = encodeField(new Float32Array([0, 0, 4, 4, 0, 0, 4, 4]), 4, 2, 2, 8);
    expect(Array.from(field)).toEqual([128, 191]);
  });
});
