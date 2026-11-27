import { describe, expect, it } from 'vitest';
import { TYPE } from '../ui/design/tokens';
import { textStyle } from './text';

describe('textStyle', () => {
  it('draws from the atlas of the family, weight and optical size', () => {
    expect(textStyle(TYPE.title, 'Dune: Part Two')).toEqual({ fontFamily: 'Bricolage Grotesque 800 80', fontStyle: 'normal', fontSize: 80, letterSpacing: -2, lineHeight: 1 });
    expect(textStyle(TYPE.kind).fontFamily).toBe('Manrope 700');
  });

  it('draws on a canvas, with the variable font at its weight, what the atlases lack', () => {
    expect(textStyle(TYPE.title, '進撃の巨人')).toEqual({ fontFamily: 'Bricolage Grotesque', fontStyle: 'normal 800', fontSize: 80, letterSpacing: -2, lineHeight: 1, textRendererOverride: 'canvas' });
  });

  it('gives line heights in pixels, and the font\'s own (CSS\'s normal) by default', () => {
    expect(textStyle(TYPE.desc).lineHeight).toBeCloseTo(37.7);
    expect(textStyle(TYPE.rank).lineHeight).toBe(420);
  });
});
