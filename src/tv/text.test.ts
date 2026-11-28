import { describe, expect, it } from 'vitest';
import { TYPE } from '../ui/design/tokens';
import { ascent, normalLineHeight, textStyle, twoLines } from './text';

describe('textStyle', () => {
  it('draws from the atlas of the family, weight and optical size', () => {
    expect(textStyle(TYPE.title, 'Dune: Part Two')).toEqual({ fontFamily: 'Bricolage Grotesque 800 80', fontStyle: 'normal', fontSize: 80, letterSpacing: -2, lineHeight: 96 });
    expect(textStyle(TYPE.kind).fontFamily).toBe('Manrope 700');
    expect(textStyle(TYPE.meta, '2026').fontFamily).toBe('Manrope 400 tnum'); // where figures line up
  });

  it('draws on a canvas, with the variable font at its weight, what the atlases lack', () => {
    expect(textStyle(TYPE.title, '進撃の巨人')).toEqual({ fontFamily: 'Bricolage Grotesque', fontStyle: 'normal 800', fontSize: 80, letterSpacing: -2, lineHeight: 96, textRendererOverride: 'canvas' });
  });

  it('gives line heights in pixels: a multiple of the size, or the font\'s own as the page lays it out', () => {
    expect(textStyle(TYPE.desc).lineHeight).toBeCloseTo(37.7);
    expect(textStyle(TYPE.rank).lineHeight).toBe(420);
    // CSS's normal: the ascent and the descent, each rounded (Manrope at 26: 27.7 and 7.8).
    expect([ascent(TYPE.meta), normalLineHeight(TYPE.meta)]).toEqual([28, 36]);
    expect([ascent(TYPE.kind), normalLineHeight(TYPE.kind), textStyle(TYPE.kind).lineHeight]).toEqual([23, 30, 30]);
    expect([ascent(TYPE.rowTitle), normalLineHeight(TYPE.rowTitle)]).toEqual([32, 41]);
  });

  it('places two lines at a fractional line height on whole pixel rows, as the page draws them', () => {
    // The description: 26 at 1.45. Chromium's baselines fall 28 and 66 below its top.
    const { lineHeight, dy } = twoLines(TYPE.desc);
    expect(lineHeight).toBe(38);
    const first = (38 - (2732 / 2000) * 26) / 2 + (2132 / 2000) * 26; // where the renderer puts it at 38
    expect(first + dy).toBeCloseTo(28);
    expect(first + dy + lineHeight).toBeCloseTo(66);
  });
});
