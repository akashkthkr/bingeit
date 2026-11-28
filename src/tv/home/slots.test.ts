import { describe, expect, it } from 'vitest';
import { NO_SLOTS, nextSlots } from './slots';

describe('a row\'s two widened views', () => {
  it('opens one on the focused tile; moving on, the other opens there while the first closes where it was', () => {
    const first = nextSlots(NO_SLOTS, 2);
    expect(first).toEqual({ turn: 1, slots: [{ col: 0, open: false, aside: false }, { col: 2, open: true, aside: false }] });
    expect(nextSlots(first, 2)).toBe(first); // still there: nothing changes
    const right = nextSlots(first, 3);
    // The next tile stood aside, past the wide one: its view starts there and travels in with it.
    expect(right).toEqual({ turn: 0, slots: [{ col: 3, open: true, aside: true }, { col: 2, open: false, aside: false }] });
    const left = nextSlots(right, 2);
    expect(left).toEqual({ turn: 1, slots: [{ col: 3, open: false, aside: true }, { col: 2, open: true, aside: false }] });
  });

  it('closes when focus leaves the row, and opens again on the same tile when it comes back', () => {
    const open = nextSlots(NO_SLOTS, 4);
    const gone = nextSlots(open, -1);
    expect(gone.slots[gone.turn]).toEqual({ col: 4, open: false, aside: false });
    expect(nextSlots(gone, -1)).toBe(gone);
    const back = nextSlots(gone, 4);
    expect(back.turn).toBe(gone.turn);
    expect(back.slots[back.turn]).toEqual({ col: 4, open: true, aside: false });
    // Back on another tile, with nothing wide in the row: that tile is where it always is.
    const elsewhere = nextSlots(gone, 6);
    expect(elsewhere.slots[elsewhere.turn]).toEqual({ col: 6, open: true, aside: false });
  });
});
