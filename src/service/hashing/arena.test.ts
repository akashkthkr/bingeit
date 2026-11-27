import { describe, expect, it } from 'vitest';
import { RangeAllocator } from './arena';

describe('RangeAllocator', () => {
  it('hands out ranges first-fit and refuses what does not fit', () => {
    const a = new RangeAllocator(100);
    expect(a.alloc(40)).toBe(0);
    expect(a.alloc(40)).toBe(40);
    expect(a.alloc(40)).toBeUndefined();
    expect(a.alloc(20)).toBe(80);
    expect(a.freeBytes()).toBe(0);
  });

  it('merges released ranges with their neighbours', () => {
    const a = new RangeAllocator(90);
    const x = a.alloc(30) as number;
    const y = a.alloc(30) as number;
    const z = a.alloc(30) as number;
    a.release(x, 30);
    a.release(z, 30);
    expect(a.alloc(60)).toBeUndefined(); // two separate holes
    a.release(y, 30);
    expect(a.alloc(90)).toBe(0); // one hole again
  });

  it('merges with the next range only, and the previous only', () => {
    const a = new RangeAllocator(60);
    const x = a.alloc(20) as number;
    const y = a.alloc(20) as number;
    a.release(y, 20); // touches the free tail
    expect(a.freeBytes()).toBe(40);
    a.release(x, 20);
    expect(a.alloc(60)).toBe(0);
  });
});
