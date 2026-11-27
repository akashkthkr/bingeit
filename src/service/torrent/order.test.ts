import { describe, expect, it } from 'vitest';
import { streamingOrder } from './order';

describe('streamingOrder', () => {
  it('lists the missing pieces from the playhead to the end of the file', () => {
    expect(streamingOrder({ playhead: 3, lastPiece: 7, have: (p) => p === 4, window: 100 })).toEqual([3, 5, 6, 7]);
  });

  it('never looks further ahead than the cache can hold', () => {
    expect(streamingOrder({ playhead: 3, lastPiece: 100, have: () => false, window: 4 })).toEqual([3, 4, 5, 6]);
  });

  it('is empty once everything up to the end is here', () => {
    expect(streamingOrder({ playhead: 5, lastPiece: 6, have: () => true, window: 10 })).toEqual([]);
  });
});
