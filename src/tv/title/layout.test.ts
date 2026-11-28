import { describe, expect, it } from 'vitest';
import { DESC_LINE, NAME_LINE, infoLayout, linesOf, logoBox } from './layout';

describe('a title page\'s info', () => {
  it('stacks its parts as the page does: kind, logo, meta line, description, credits, buttons', () => {
    // Kind 30; logo 10 + 100 + 14; meta 36 + 16; four lines of 37.6875 + 16; two credits of 33 + 34.
    expect(infoLayout({ logoHeight: 100, nameLines: 1, descLines: 4, peopleLines: 2 })).toEqual({ head: 40, meta: 154, desc: 206, people: 206 + 4 * DESC_LINE + 16, buttons: 206 + 4 * DESC_LINE + 16 + 66 + 34 });
    expect(DESC_LINE).toBe(37.6875); // 37.7 cut to a 64th of a pixel, as Chromium keeps it
  });

  it('puts the name where the logo would be, for a title without one: 12 above, its lines, 18 below', () => {
    expect(NAME_LINE).toBe(76);
    expect(infoLayout({ logoHeight: undefined, nameLines: 2, descLines: 0, peopleLines: 0 })).toEqual({ head: 42, meta: 42 + 152 + 18, desc: 264, people: 280, buttons: 314 });
  });

  it('counts a text\'s lines from its height, and knows a logo held to its box is a hair short of it', () => {
    expect([linesOf(152, 38), linesOf(37, 38), linesOf(0, 38)]).toEqual([4, 1, 1]);
    expect([logoBox(100, 100), logoBox(64, 100)]).toEqual([100 - 1 / 64, 64]);
  });
});
