// A row's two widened views (Wide.tsx). The focused tile is wide from the key that lands on it: the view
// that is open closes on the tile focus leaves while the other opens on the tile it reaches, so the two
// move in step and no gap opens between them. This decides which view shows what.

export interface Slot {
  /** The column of the tile this view is on. */
  col: number;
  open: boolean;
  /** Its tile stood aside, past a wide one, when the view took it: the view starts there and travels in with it. */
  aside: boolean;
}

export interface Slots {
  /** The view that opened last. */
  turn: 0 | 1;
  slots: readonly [Slot, Slot];
}

const SHUT: Slot = { col: 0, open: false, aside: false };
export const NO_SLOTS: Slots = { turn: 0, slots: [SHUT, SHUT] };

const put = (was: Slots, turn: 0 | 1, slot: Slot, other: Slot): Slots => ({ turn, slots: turn === 0 ? [slot, other] : [other, slot] });

/** The views after focus moves to column `wide` of the row, or leaves it (-1). */
export function nextSlots(was: Slots, wide: number): Slots {
  const now = was.slots[was.turn];
  const other = was.slots[1 - was.turn] as Slot;
  if (wide < 0) return now.open ? put(was, was.turn, { ...now, open: false }, other) : was;
  // Back on the tile it was on: the same view opens again.
  if (now.col === wide) return now.open ? was : put(was, was.turn, { col: wide, open: true, aside: false }, other);
  return put(was, (1 - was.turn) as 0 | 1, { col: wide, open: true, aside: now.open && wide > now.col }, { ...now, open: false });
}
