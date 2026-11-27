import { describe, expect, it } from 'vitest';
import { readHint, withHint } from './hint';

describe('image hints', () => {
  it('ride in the fragment and read back', () => {
    const src = withHint('https://x/img?u=1', { crop: [0.5, 0, 0.5, 0.5], size: [750, 422], fit: [480, 100] });
    expect(src).toBe('https://x/img?u=1#crop=0.5,0,0.5,0.5&size=750x422&fit=480x100');
    expect(readHint(src)).toEqual({ url: 'https://x/img?u=1', hint: { crop: [0.5, 0, 0.5, 0.5], size: [750, 422], fit: [480, 100] } });
    expect(withHint('https://x/a', {})).toBe('https://x/a');
    expect(readHint('https://x/a')).toEqual({ url: 'https://x/a', hint: {} });
    expect(readHint('https://x/a#other&size=1x2')).toEqual({ url: 'https://x/a', hint: { size: [1, 2] } });
  });
});
