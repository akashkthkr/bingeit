import { describe, expect, it, vi } from 'vitest';
import { TYPE } from '../../ui/design/tokens';
import { SPINNER, pauseMark, spinner, textShadow, textWidth, type MakeCanvas } from './drawn';

function canvases() {
  const made: Array<{ w: number; h: number; calls: string[]; ctx: Record<string, unknown> }> = [];
  const make: MakeCanvas = (w, h) => {
    const calls: string[] = [];
    const ctx: Record<string, unknown> = {
      font: '',
      measureText: (text: string) => ({ width: text.length * 10 }),
      beginPath: () => calls.push('begin'),
      moveTo: (x: number, y: number) => calls.push(`move ${x},${y}`),
      lineTo: (x: number, y: number) => calls.push(`line ${x},${y}`),
      closePath: () => calls.push('close'),
      arc: (x: number, y: number, r: number, from: number, to: number) => calls.push(`arc ${x},${y} ${r} ${Math.round((from * 180) / Math.PI)}..${Math.round((to * 180) / Math.PI)} ${String(ctx.strokeStyle)}`),
      fill: () => calls.push('fill'),
      stroke: () => calls.push('stroke'),
      fillText: (text: string, x: number, y: number) => calls.push(`text ${text} ${x},${y}`),
      getImageData: vi.fn((_x: number, _y: number, iw: number, ih: number) => ({ width: iw, height: ih })),
    };
    made.push({ w, h, calls, ctx });
    return { getContext: () => ctx as never };
  };
  return { made, make };
}

describe('what the player draws on a canvas', () => {
  it('draws the pause mark once: the page\'s triangle at 64 units', () => {
    const { made, make } = canvases();
    expect(pauseMark(make)).toEqual({ width: 64, height: 64 });
    const k = 64 / 24;
    expect(made[0]?.calls).toEqual(['begin', `move ${8 * k},${5 * k}`, `line ${8 * k},${19 * k}`, `line ${19 * k},${12 * k}`, 'close', 'fill']);
    pauseMark(make);
    expect(made).toHaveLength(1);
  });

  it('draws the spinner once: a faint ring with its top quarter in the accent', () => {
    const { made, make } = canvases();
    expect(SPINNER).toBe(76);
    expect(spinner(make)).toEqual({ width: 76, height: 76 });
    expect(made[0]?.ctx.lineWidth).toBe(6);
    expect(made[0]?.calls).toEqual(['begin', 'arc 38,38 35 -45..225 rgba(255, 255, 255, 0.149)', 'stroke', 'begin', 'arc 38,38 35 -135..-45 rgba(139, 92, 255, 1)', 'stroke']);
    spinner(make);
    expect(made).toHaveLength(1);
  });

  it('draws a line\'s shadow alone, once it is asked for: the words fall off the canvas, a canvas\' width away', () => {
    const { made, make } = canvases();
    const shadow = textShadow(TYPE.avOption, 'English', make);
    // Seven letters of 10, and 24 units of room all round a 32 unit line.
    expect(shadow).toMatchObject({ x: -24, y: -24, w: 70 + 48, h: 32 + 48 });
    expect(made).toHaveLength(1); // measured, not drawn yet
    expect(shadow.src()).toEqual({ width: 118, height: 80 });
    expect(made[1]?.ctx).toMatchObject({ font: '600 23px "Manrope"', shadowColor: 'rgba(0, 0, 0, 0.85)', shadowBlur: 10, shadowOffsetX: 118, shadowOffsetY: 1 });
    expect(made[1]?.calls).toEqual(['text English -94,49']); // 24 - 118; the baseline 25 under the line's top
    shadow.src();
    expect(textShadow(TYPE.avOption, 'English', make)).toBe(shadow);
    expect(made).toHaveLength(2);
  });

  it('draws spaced letters one by one', () => {
    const { made, make } = canvases();
    const shadow = textShadow(TYPE.avHeading, 'AB', make);
    expect(shadow.w).toBe(2 * 12 + 48);
    shadow.src();
    expect(made[1]?.calls).toEqual(['text A -48,43', 'text B -36,43']);
  });

  it('measures a text as the canvas would draw it', () => {
    const { made, make } = canvases();
    expect(textWidth(TYPE.toast, 'Hello', make)).toBe(50);
    expect(made[0]?.ctx.font).toBe('600 24px "Manrope"');
    expect(textWidth(TYPE.toast, 'Hi')).toBe(24); // the worker's own canvas (under test: half the size a letter)
  });
});
