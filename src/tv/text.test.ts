import { describe, expect, it } from 'vitest';
import { TYPE } from '../ui/design/tokens';
import { textStyle } from './text';

describe('textStyle', () => {
  it('gives the renderer the family, size, spacing, and the weight inside the style', () => {
    expect(textStyle(TYPE.title)).toEqual({ fontFamily: 'Bricolage Grotesque', fontSize: 80, fontStyle: 'normal 800', letterSpacing: -2, lineHeight: 1 });
  });

  it('gives line heights in pixels, and the font\'s own (CSS\'s normal) by default', () => {
    expect(textStyle(TYPE.desc).lineHeight).toBeCloseTo(37.7);
    expect(textStyle(TYPE.rank).lineHeight).toBe(420);
  });
});
