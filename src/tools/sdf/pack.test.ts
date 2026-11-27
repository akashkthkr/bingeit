import { describe, expect, it } from 'vitest';
import { pack } from './pack';

describe('pack', () => {
  it('fills shelves tallest first, keeping each cell where it was asked for', () => {
    const { at, height } = pack(
      [
        { w: 4, h: 2 },
        { w: 4, h: 5 },
        { w: 4, h: 3 },
        { w: 0, h: 0 },
      ],
      10,
    );
    expect(at).toEqual([
      { x: 0, y: 6 },
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 5, y: 6 },
    ]);
    expect(height).toBe(8);
  });

  it('keeps cells of the same height in their order', () => {
    expect(pack([{ w: 2, h: 3 }, { w: 2, h: 3 }], 10).at).toEqual([
      { x: 0, y: 0 },
      { x: 3, y: 0 },
    ]);
  });

  it('refuses a cell wider than the atlas', () => {
    expect(() => pack([{ w: 11, h: 1 }], 10)).toThrow('a cell 11 wide does not fit an atlas 10 wide');
  });
});
