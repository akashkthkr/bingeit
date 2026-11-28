import { describe, expect, it } from 'vitest';
import { TYPE } from '../ui/design/tokens';
import { ascent, baselineRow, drawnLineHeight, layoutUnit, lineRuns, lineY, linesOf, normalLineHeight, runWidth, textStyle, twoLines } from './text';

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

  it('finds the pixel row the page draws a baseline on: lengths in 64ths, half the leading without its fraction, then the nearest row', () => {
    expect(layoutUnit(37.7)).toBe(37.6875);
    expect([runWidth(56.22), runWidth(70.5)]).toEqual([56.234375, 70.5]); // a run of text: up to the next 64th
    expect([drawnLineHeight(TYPE.desc), drawnLineHeight(TYPE.meta)]).toEqual([26 * 1.45, 36]);
    // The description's four lines, read off the page: 28, 66, 103 and 141 below its top (38, 37, 38 apart).
    const line = layoutUnit(26 * 1.45);
    expect([0, 1, 2, 3].map((k) => baselineRow(TYPE.desc, k * line, line))).toEqual([28, 66, 103, 141]);
    // A line of its font's own height starting between rows: a button's label, 0.8 of a unit down.
    expect(baselineRow(TYPE.button, 640.8)).toBe(669);
    // A line shorter than the font (the title, at 0.95): half the leading is taken off, whole units of it.
    expect(baselineRow(TYPE.title, 0, 76)).toBe(-10 + 74);
  });

  it('places a text so the renderer draws its baseline on that row', () => {
    const drawn = (type: typeof TYPE.meta, lineHeight: number) => (lineHeight - (2732 / 2000) * type.size) / 2 + (2132 / 2000) * type.size;
    expect(lineY(TYPE.meta, 100) + drawn(TYPE.meta, 36)).toBeCloseTo(128);
    expect(lineY(TYPE.meta, 100.6) + drawn(TYPE.meta, 36)).toBeCloseTo(129);
    // In a taller CSS line (33 for a 22 unit font), drawn at the font's own height.
    expect(lineY(TYPE.people, 0, 33) + (30 - (2732 / 2000) * 22) / 2 + (2132 / 2000) * 22).toBeCloseTo(24);
  });

  it('draws several lines at a fractional height in runs that share a nudge, each over its own lines', () => {
    const drawn = (38 - (2732 / 2000) * 26) / 2 + (2132 / 2000) * 26;
    const four = lineRuns(TYPE.desc, 0, 4);
    expect(four.lineHeight).toBe(38);
    expect(four.runs).toHaveLength(2);
    const [upper, lower] = four.runs as [(typeof four.runs)[number], (typeof four.runs)[number]];
    // The first two lines as they are; the last two a unit higher (103 and 141, not 104 and 142).
    expect([upper.y + drawn, lower.y + drawn]).toEqual([expect.closeTo(28), expect.closeTo(27)]);
    // Cut between the second line's descent (66 + 8) and the third's ascent (103 - 28).
    expect([upper.from, upper.to, lower.from, lower.to]).toEqual([28 - 38, 74.5, 74.5, 141 + 38]);
    expect(lineRuns(TYPE.desc, 0, 2).runs).toHaveLength(1);
    expect(lineRuns(TYPE.desc, 0, 0).runs).toHaveLength(1); // before it is laid out: as one line
  });

  it('counts a text\'s lines from its height once laid out', () => {
    expect([linesOf(152, 38), linesOf(37, 38), linesOf(0, 38)]).toEqual([4, 1, 1]);
  });
});

describe('two lines under a block that ends between pixel rows', () => {
  it('fall a row nearer each other when the page\'s rounding puts them so', () => {
    // An episode's text, 19 at 1.4: lines of 26.59. From a whole unit its baselines are 27 rows apart.
    expect(twoLines(TYPE.episodeText).lineHeight).toBe(27);
    // In the player's sheet it starts at 956.8125: baselines on rows 977 and 1003 (976.8 and 1003.4).
    const between = twoLines(TYPE.episodeText, 956.8125);
    expect(between.lineHeight).toBe(26);
    expect(956.8125 + between.dy).toBeCloseTo(lineY(TYPE.episodeText, 956.8125, 26.59375, 26));
  });
});
