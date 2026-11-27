/** First-fit allocation of byte ranges in a fixed area (the hash pool's shared arena). */
export class RangeAllocator {
  /** Free ranges as [start, end), sorted and never touching. */
  private free: Array<[number, number]>;

  constructor(readonly size: number) {
    this.free = [[0, size]];
  }

  /** The start of a free range of `length` bytes, or undefined if none is big enough now. */
  alloc(length: number): number | undefined {
    for (let i = 0; i < this.free.length; i++) {
      const [start, end] = this.free[i] as [number, number];
      if (end - start < length) continue;
      if (end - start === length) this.free.splice(i, 1);
      else this.free[i] = [start + length, end];
      return start;
    }
    return undefined;
  }

  release(start: number, length: number): void {
    const end = start + length;
    let i = 0;
    while (i < this.free.length && (this.free[i] as [number, number])[0] < start) i++;
    this.free.splice(i, 0, [start, end]);
    // Merge with the neighbours it now touches.
    const next = this.free[i + 1];
    if (next && next[0] === end) this.free.splice(i, 2, [start, next[1]]);
    const prev = this.free[i - 1];
    const here = this.free[i] as [number, number];
    if (prev && prev[1] === here[0]) this.free.splice(i - 1, 2, [prev[0], here[1]]);
  }

  freeBytes(): number {
    return this.free.reduce((sum, [s, e]) => sum + e - s, 0);
  }
}
