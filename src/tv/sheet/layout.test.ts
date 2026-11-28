import { describe, expect, it } from 'vitest';
import { COLOR } from '../../ui/design/tokens';
import { DOTS_WIDTH, LABEL_LINE, NOTE_LINE, SUB_LINE, WORDS_LEFT, listShift, optionLayout, optionTops, shadowPatches, sheetLayout } from './layout';

describe('a side sheet\'s layout', () => {
  it('stacks its title, the text under it and the list as the page does', () => {
    // 72 of padding; the title's line, 53 (44 units of the display face), and 8; each line of the text, 30.8
    // cut to a 64th; 28; the list, down to the padding at the foot.
    expect(NOTE_LINE).toBe(30.796875);
    expect(sheetLayout(1)).toEqual({ title: 72, note: 133, list: 133 + 30.796875 + 28, bottom: 1008 });
    expect(sheetLayout(2).list).toBe(222.59375);
    expect(sheetLayout(0).list).toBe(161); // no text under the title: its margin stays
  });

  it('makes an option as tall as its tallest part needs, at least 68, each part centred in it', () => {
    expect([LABEL_LINE, SUB_LINE, WORDS_LEFT, DOTS_WIDTH]).toEqual([36, 26, 24 + 28 + 16, 4 * 10 + 3 * 5]);
    // One line of 36: 68, the label 16 down. A ticked one is no taller.
    expect(optionLayout({ ticked: false, labelLines: 1, subLines: 0, right: 'none' })).toMatchObject({ height: 68, label: 16 });
    // A role on its right (a line of 27): centred too, half a unit down.
    expect(optionLayout({ ticked: true, labelLines: 1, subLines: 0, right: 'line' })).toMatchObject({ height: 68, tick: 16, label: 16, right: 20.5 });
    // A version: its size and sharing with the dots under them, two lines of 27, and 10 of padding each side.
    // The dots stand on the second line's baseline: 21 down it, 10 tall.
    expect(optionLayout({ ticked: false, labelLines: 1, subLines: 0, right: 'dots' })).toMatchObject({ height: 74, label: 19, right: 10, dots: 10 + 27 + 21 - 10 });
    // A second line under the label: 36, 4 between, 26.
    expect(optionLayout({ ticked: false, labelLines: 1, subLines: 1, right: 'dots' })).toMatchObject({ height: 86, label: 10, sub: 50, right: 16, dots: 54 });
    // Which wraps; and a label that does.
    expect(optionLayout({ ticked: true, labelLines: 1, subLines: 2, right: 'none' })).toMatchObject({ height: 112, tick: 38, label: 10, sub: 50 });
    expect(optionLayout({ ticked: false, labelLines: 2, subLines: 1, right: 'line' })).toMatchObject({ height: 20 + 72 + 4 + 26, label: 10, sub: 10 + 72 + 4 });
  });

  it('places each option under the one before, and slides the list once focus passes the ninth', () => {
    const tops = optionTops([112, 74, 86, ...Array.from({ length: 12 }, () => 68)]);
    expect(tops.slice(0, 5)).toEqual([0, 112, 186, 272, 340]);
    expect(tops[15]).toBe(272 + 12 * 68); // the height of them all
    expect(optionTops([])).toEqual([0]);
    // The first nine show as they are; from the tenth on, the option eight before the focused one is at the top.
    expect([0, 8, 9, 10, 14].map((focused) => listShift(tops, focused, 816))).toEqual([0, 0, 112, 186, 272 + 3 * 68]);
    // Options too tall for nine to show: further, until the focused one is whole.
    expect([2, 3, 9].map((focused) => listShift(tops, focused, 300))).toEqual([0, 340 - 300, 748 - 300]);
    expect(listShift(optionTops([]), 0, 816)).toBe(0);
  });

  it('draws the shadow left of the sheet as the blur falls off: darker towards the sheet, lighter near the top and the foot', () => {
    const patches = shadowPatches();
    const alpha = (colour: number) => colour & 0xff;
    // Three across (from 2.5 deviations of 40 beyond the shadow's own edge, 30 left of the sheet) by five down.
    expect(patches).toHaveLength(15);
    expect(patches.map((p) => p.x)).toEqual([-130, -80, -30, -130, -80, -30, -130, -80, -30, -130, -80, -30, -130, -80, -30]);
    expect(patches.map((p) => p.y).filter((y, k) => k % 3 === 0)).toEqual([0, 40, 100, 980, 1040]);
    expect(patches.reduce((sum, p) => sum + p.w * p.h, 0)).toBe(130 * 1080); // they tile the strip
    for (const p of patches) expect([p.tl, p.tr, p.bl, p.br].map((colour) => colour & 0xffffff00)).toEqual([0, 0, 0, 0]); // black
    // In the middle of the screen: half of 0.5 at the shadow's own edge (64 of 255), more at the sheet's (98), next to nothing 100 further out.
    const middle = patches.slice(6, 9) as [(typeof patches)[number], (typeof patches)[number], (typeof patches)[number]];
    expect([middle[0].tl, middle[0].tr, middle[1].tr, middle[2].tr].map(alpha)).toEqual([1, 13, 64, 98]);
    expect([middle[2].tr, middle[2].br]).toEqual([middle[2].tl + 34, middle[2].tr]);
    expect(alpha(COLOR.sheetShadow)).toBe(128);
    // At the top edge half of it: only what lies below blurs in. The foot mirrors the top.
    const [top, foot] = [patches[2], patches[14]] as [(typeof patches)[number], (typeof patches)[number]];
    expect([top.tr, top.br].map(alpha)).toEqual([49, 83]);
    expect([foot.br, foot.tr]).toEqual([top.tr, top.br]);
    // Neighbours share their corners: no seams.
    expect([patches[0]?.tr, patches[0]?.bl, patches[0]?.br]).toEqual([patches[1]?.tl, patches[3]?.tl, patches[4]?.tl]);
  });
});
