import { afterEach, describe, expect, it, vi } from 'vitest';
import { COLOR, cssColor } from '../../ui/design/tokens';
import { logoImage, searchMark, type MakeCanvas } from './drawn';

type Call = { op: string; args: number[]; text?: string; font?: string; fill?: string; rule?: unknown; width?: number; cap?: string };

/** Canvases that record what is drawn on them; every letter measures 20 units wide. */
function canvases() {
  const made: Array<{ w: number; h: number; calls: Call[] }> = [];
  const make: MakeCanvas = (w, h) => {
    const calls: Call[] = [];
    const path = (op: string) => (...args: number[]) => void calls.push({ op, args });
    const ctx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      measureText: (text: string) => ({ width: text.length * 20 }),
      fillText: (text: string, x: number, y: number) => void calls.push({ op: 'text', text, args: [x, y], font: ctx.font, fill: ctx.fillStyle }),
      beginPath: path('begin'),
      moveTo: path('move'),
      lineTo: path('line'),
      arc: path('arc'),
      arcTo: path('arcTo'),
      quadraticCurveTo: path('curve'),
      closePath: path('close'),
      setTransform: path('transform'),
      fill: (rule?: unknown) => void calls.push({ op: 'fill', args: [], fill: ctx.fillStyle, rule }),
      stroke: () => void calls.push({ op: 'stroke', args: [], fill: ctx.strokeStyle, width: ctx.lineWidth, cap: ctx.lineCap }),
      getImageData: vi.fn((_x: number, _y: number, iw: number, ih: number) => ({ width: iw, height: ih })),
    };
    made.push({ w, h, calls });
    return { getContext: () => ctx as never };
  };
  return { made, make };
}

afterEach(() => vi.unstubAllGlobals());

describe('what the top bar draws on a canvas', () => {
  it('draws the logo once, where the page\'s layout puts each part: the name, the reel, the bar and its knob', () => {
    const { made, make } = canvases();
    const logo = logoImage(make);
    // Each run is its letters and the spacing after each, up to the next 64th; the reel's box and its
    // margins lie between "Bin" and "e".
    const [bin, e, it_] = [3599 / 64, 1200 / 64, 2399 / 64];
    const reelLeft = 120 + bin + 26 / 64;
    expect(logo.width).toBe(bin + 26 / 64 + 1478 / 64 + 26 / 64 + e + it_);
    // The canvas: 8 around; from the letters' ascent above their baseline (row 65) to under the knob (row 86).
    expect([logo.x, logo.y, logo.w, logo.h]).toEqual([120 - 8, 65 - 41 - 8, Math.ceil(logo.width) + 16, 86 + 8 - 16]);
    expect(made).toHaveLength(1); // only measured so far
    const image = logo.src();
    expect(image).toEqual({ width: logo.w, height: logo.h });
    const calls = (made[1] as (typeof made)[number]).calls;

    // The letters, one by one on the baseline, each after those before it and their spacing (-0.03 of 42).
    const texts = calls.filter((call) => call.op === 'text');
    expect(texts.map((call) => call.text).join('')).toBe('BineIt');
    expect(texts.map((call) => call.args[1])).toEqual([49, 49, 49, 49, 49, 49]);
    const upright = '900 42px "Fraunces opsz 42"';
    const italic = '900 42px "Fraunces Italic opsz 42"';
    expect(texts.map((call) => call.font)).toEqual([upright, upright, upright, upright, italic, italic]);
    expect(texts.map((call) => call.fill)).toEqual([...Array(4).fill(cssColor(COLOR.text)), cssColor(COLOR.accent), cssColor(COLOR.accent)]);
    const afterLeft = reelLeft + 1478 / 64 + 26 / 64 - 112;
    [8, 8 + 20 - 1.26, 8 + 40 - 2.52, afterLeft, afterLeft + e, afterLeft + e + 20 - 1.26].forEach((x, k) => expect(texts[k]?.args[0]).toBeCloseTo(x, 10));

    // The reel: its box (23.09 by 34.44, from 176.64, 40.61) is painted on whole pixels, 177 to 200 and
    // 41 to 75, and its 56 by 84 drawing fitted to the box's height, centred across it, stretched with it.
    const transforms = calls.filter((call) => call.op === 'transform');
    const [a, b, c, d, tx, ty] = (transforms[0] as Call).args as [number, number, number, number, number, number];
    const fit = 2204 / 64 / 84;
    expect([b, c, ty]).toEqual([0, 0, 41 - 16]);
    expect(a).toBeCloseTo((fit * 23) / (1478 / 64), 10);
    expect(d).toBeCloseTo(34 / 84, 10);
    expect(tx).toBeCloseTo(177 - 112 + ((23 / (1478 / 64)) * (1478 / 64 - 56 * fit)) / 2, 10);
    expect((transforms[1] as Call).args).toEqual([1, 0, 0, 1, 0, 0]); // the bar is drawn as it is
    // A disc with five holes around a small one, as one shape; then the tail of the "g".
    const arcs = calls.filter((call) => call.op === 'arc');
    expect(arcs.map((call) => call.args.slice(0, 3))).toEqual([[26, 30, 25], [26, 17, 5], [38.36, 25.98, 5], [33.64, 40.52, 5], [18.36, 40.52, 5], [13.64, 25.98, 5], [26, 30, 2.25]]);
    const fills = calls.filter((call) => call.op === 'fill');
    expect(fills[0]).toMatchObject({ rule: 'evenodd', fill: cssColor(COLOR.text) });
    expect(calls.filter((call) => call.op === 'curve').map((call) => call.args)).toEqual([[50, 80, 30, 80], [14, 80, 8, 72]]);
    expect(calls.find((call) => call.op === 'stroke')).toMatchObject({ fill: cssColor(COLOR.text), width: 9, cap: 'round' });

    // The bar: three rows of pixels (80 to 83) under the name, as wide as it; 68% of it played; the knob
    // where the two meet, eight pixels by nine there (209 to 217, 77 to 86), as round as that lets it be.
    expect(fills.slice(1).map((call) => call.fill)).toEqual([cssColor(COLOR.logoTrack), cssColor(COLOR.accent), cssColor(COLOR.logoKnob)]);
    const corners = calls.filter((call) => call.op === 'arcTo').map((call) => call.args);
    const boxOf = (k: number) => [corners[4 * k + 3]?.[0], corners[4 * k + 3]?.[1], corners[4 * k + 1]?.[0], corners[4 * k + 1]?.[1], corners[4 * k]?.[4]];
    const played = Math.trunc(logo.width * 0.68 * 64) / 64;
    expect(boxOf(0)).toEqual([8, 64, Math.round(120 + logo.width) - 112, 67, 1.5]);
    expect(boxOf(1)).toEqual([8, 64, Math.round(120 + played) - 112, 67, 1.5]);
    expect(boxOf(2)).toEqual([209 - 112, 77 - 16, 217 - 112, 86 - 16, 4]);

    expect(logoImage(make).src()).toBe(image);
    expect(made).toHaveLength(3); // measured again, not drawn again
  });

  it('draws the Search tab\'s icon once: the page\'s magnifying glass, scaled to the tab, white', () => {
    const { made, make } = canvases();
    const paths: string[] = [];
    vi.stubGlobal(
      'Path2D',
      class {
        constructor(d: string) {
          paths.push(d);
        }
      },
    );
    const mark = searchMark(make);
    expect(mark).toEqual({ width: 30, height: 30 });
    expect(paths).toEqual([expect.stringMatching(/^M10\.5 3a7\.5 7\.5 /)]);
    expect(made[0]?.calls).toEqual([
      { op: 'transform', args: [1.25, 0, 0, 1.25, 0, 0] },
      { op: 'fill', args: [], fill: '#fff', rule: expect.anything() },
    ]);
    expect(searchMark(make, () => ({}) as Path2D)).toBe(mark);
    expect(made).toHaveLength(1);
  });
});
