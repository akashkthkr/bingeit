import { describe, expect, it } from 'vitest';
import { initialFocus, moveFocus } from './focus';

describe('moveFocus', () => {
  const rows = [5, 0, 3, 8];

  it('starts on the first item of the first row that has items', () => {
    expect(initialFocus([0, 0, 4])).toEqual({ row: 2, cols: [0, 0, 0] });
  });

  it('moves left and right within a row, stopping at the ends', () => {
    let f = initialFocus(rows);
    f = moveFocus(f, rows, 'left');
    expect(f.cols[0]).toBe(0);
    for (let i = 0; i < 9; i++) f = moveFocus(f, rows, 'right');
    expect(f.cols[0]).toBe(4);
  });

  it('moves between rows, skipping empty ones, and each row remembers its column', () => {
    let f = initialFocus(rows);
    f = moveFocus(f, rows, 'right');
    f = moveFocus(f, rows, 'right');
    f = moveFocus(f, rows, 'down');
    expect(f.row).toBe(2);
    expect(f.cols[2]).toBe(0);
    f = moveFocus(f, rows, 'right');
    f = moveFocus(f, rows, 'up');
    expect(f).toMatchObject({ row: 0 });
    expect(f.cols[0]).toBe(2);
    f = moveFocus(f, rows, 'up'); // top: stays
    expect(f.row).toBe(0);
    f = moveFocus(moveFocus(moveFocus(f, rows, 'down'), rows, 'down'), rows, 'down');
    expect(f.row).toBe(3);
  });

  it('keeps a remembered column inside a row that shrank', () => {
    const f = moveFocus({ row: 0, cols: [0, 7] }, [3, 2], 'down');
    expect(f).toEqual({ row: 1, cols: [0, 1] });
    expect(moveFocus({ row: 0, cols: [0] }, [2, 3], 'down')).toEqual({ row: 1, cols: [0, 0] }); // a row that appeared since
  });

  it('ignores other actions and grids with nothing in them', () => {
    const f = initialFocus(rows);
    expect(moveFocus(f, rows, 'select')).toBe(f);
    expect(initialFocus([])).toEqual({ row: 0, cols: [] });
  });
});
