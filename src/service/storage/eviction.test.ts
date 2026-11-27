import { describe, expect, it } from 'vitest';
import { pickVictim } from './eviction';

const none = () => false;

describe('pickVictim', () => {
  it('evicts the piece furthest behind the playhead first', () => {
    expect(pickVictim([2, 5, 9, 40, 41], { playhead: 30, readAhead: 20, pinned: none })).toBe(2);
  });

  it('then the piece furthest past the read-ahead window', () => {
    expect(pickVictim([30, 35, 60, 90], { playhead: 30, readAhead: 20, pinned: none })).toBe(90);
  });

  it('never evicts the read-ahead window: [playhead, playhead + readAhead)', () => {
    expect(pickVictim([30, 40, 49], { playhead: 30, readAhead: 20, pinned: none })).toBeUndefined();
    expect(pickVictim([30, 50], { playhead: 30, readAhead: 20, pinned: none })).toBe(50);
  });

  it('skips pinned pieces (being read right now)', () => {
    expect(pickVictim([1, 2, 3], { playhead: 10, readAhead: 5, pinned: (i) => i === 1 })).toBe(2);
    expect(pickVictim([1], { playhead: 10, readAhead: 5, pinned: () => true })).toBeUndefined();
  });

  it('returns undefined for an empty cache', () => {
    expect(pickVictim([], { playhead: 0, readAhead: 5, pinned: none })).toBeUndefined();
  });
});
