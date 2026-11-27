import { describe, expect, it } from 'vitest';
import { parseRange } from './range';

describe('parseRange', () => {
  it('serves the whole file without a Range header', () => {
    expect(parseRange(undefined, 1000)).toEqual({ start: 0, end: 999, partial: false });
  });

  it('reads bytes=a-b, bytes=a- and bytes=-n', () => {
    expect(parseRange('bytes=100-199', 1000)).toEqual({ start: 100, end: 199, partial: true });
    expect(parseRange('bytes=900-', 1000)).toEqual({ start: 900, end: 999, partial: true });
    expect(parseRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999, partial: true });
  });

  it('clamps an end past the file', () => {
    expect(parseRange('bytes=990-5000', 1000)).toEqual({ start: 990, end: 999, partial: true });
  });

  it('rejects ranges it cannot satisfy', () => {
    expect(parseRange('bytes=1000-', 1000)).toBeUndefined();
    expect(parseRange('bytes=500-100', 1000)).toBeUndefined();
    expect(parseRange('bytes=-0', 1000)).toBeUndefined();
    expect(parseRange('items=1-2', 1000)).toBeUndefined();
  });

  it('uses only the first of several ranges', () => {
    expect(parseRange('bytes=0-9, 20-29', 1000)).toEqual({ start: 0, end: 9, partial: true });
  });
});
