import { describe, expect, it, vi } from 'vitest';
import { episodeNumber, playMark, type MakeCanvas } from './drawn';

function canvases() {
  const made: Array<{ w: number; h: number; calls: string[]; ctx: Record<string, unknown> }> = [];
  const make: MakeCanvas = (w, h) => {
    const calls: string[] = [];
    const ctx: Record<string, unknown> = {
      font: '',
      measureText: (text: string) => ({ width: text.length * 20 }),
      beginPath: () => calls.push('begin'),
      moveTo: (x: number, y: number) => calls.push(`move ${x},${y}`),
      lineTo: (x: number, y: number) => calls.push(`line ${x},${y}`),
      closePath: () => calls.push('close'),
      fill: () => calls.push('fill'),
      fillText: (text: string, x: number, y: number) => calls.push(`text ${text} ${x},${y}`),
      getImageData: vi.fn((_x: number, _y: number, iw: number, ih: number) => ({ width: iw, height: ih })),
    };
    made.push({ w, h, calls, ctx });
    return { getContext: () => ctx as never };
  };
  return { made, make };
}

describe('what a title page draws on a canvas', () => {
  it('draws the play mark once: the page\'s triangle, scaled to the button', () => {
    const { made, make } = canvases();
    const mark = playMark(make);
    expect(mark).toEqual({ width: 30, height: 30 });
    expect(made[0]?.calls).toEqual(['begin', 'move 10,6.25', 'line 10,23.75', 'line 23.75,15', 'close', 'fill']);
    expect(playMark(make)).toBe(mark);
    expect(made).toHaveLength(1);
  });

  it('draws an episode\'s number with its shadow, once, with room around it for the shadow', () => {
    const { made, make } = canvases();
    const nine = episodeNumber(9, make);
    // 14 from the still's left, 10 from its top, less the room for the shadow.
    expect([nine.x, nine.y, nine.w, nine.h]).toEqual([14 - 24, 10 - 24, 20 + 48, 37 + 11 + 48]);
    expect(made).toHaveLength(1); // only measured so far
    const image = nine.src();
    expect(image).toEqual({ width: 68, height: 96 });
    const drawn = made[1];
    expect(drawn?.calls).toEqual(['text 9 24,61']); // on its baseline: the room, then the ascent
    expect([drawn?.ctx.font, drawn?.ctx.shadowColor, drawn?.ctx.shadowBlur, drawn?.ctx.shadowOffsetY]).toEqual(['800 40px "Bricolage Grotesque opsz 40"', 'rgba(0, 0, 0, 0.8)', 10, 2]);
    expect(episodeNumber(9, make).src()).toBe(image);
    expect(made).toHaveLength(3); // measured again, not drawn again
    expect(episodeNumber(12, make).w).toBe(40 + 48);
  });
});
