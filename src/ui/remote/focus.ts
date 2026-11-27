// Netflix-style remote focus over rows of items: left/right within a row,
// up/down between rows (skipping empty ones), each row remembering where it
// was. Pure, so every screen shares one tested behaviour.
import type { Action } from './keys';

export interface Focus {
  row: number;
  /** The focused column of every row, so returning to a row lands where it was left. */
  cols: number[];
}

export function initialFocus(rows: readonly number[]): Focus {
  const first = rows.findIndex((n) => n > 0);
  return { row: Math.max(0, first), cols: rows.map(() => 0) };
}

export function moveFocus(focus: Focus, rows: readonly number[], action: Action): Focus {
  const cols = rows.map((n, i) => Math.min(focus.cols[i] ?? 0, Math.max(0, n - 1)));
  if (action === 'left' || action === 'right') {
    const step = action === 'left' ? -1 : 1;
    cols[focus.row] = Math.min(Math.max(0, (cols[focus.row] as number) + step), Math.max(0, (rows[focus.row] as number) - 1));
    return { row: focus.row, cols };
  }
  if (action === 'up' || action === 'down') {
    const step = action === 'up' ? -1 : 1;
    let row = focus.row + step;
    while (row >= 0 && row < rows.length && rows[row] === 0) row += step;
    return { row: row >= 0 && row < rows.length ? row : focus.row, cols };
  }
  return focus;
}
