import { describe, expect, it } from 'vitest';
import { CANVAS, CANVAS_FACES, COLOR, LAYOUT, SDF_FACES, SIZE, TYPE, applyDesign, canvasFace, canvasFont, cssColor, designProperties, sdfFace, tabularFaceNames, u } from './tokens';
import { designUnits, toUnits } from './units';

describe('design tokens', () => {
  it('derives the layout from the sizes rather than repeating numbers', () => {
    expect(LAYOUT.tileStep).toBe(SIZE.tileWidth + SIZE.tileGap);
    expect(LAYOUT.rankedStep).toBe(426);
    expect(LAYOUT.gridFirstHeight).toBe(592);
    expect(LAYOUT.gridLineHeight).toBe(498);
    expect(LAYOUT.rowTitleBlock).toBe(94);
    // The Audio & Subtitles strip: padding, title, column headings and the rows in view; subtitles sit just above it.
    expect(LAYOUT.avStripHeight).toBe(SIZE.avPadTop + SIZE.avTitleHeight + SIZE.avHeadingHeight + SIZE.avVisibleOptions * SIZE.avOptionHeight + SIZE.avPadBottom);
    expect(LAYOUT.avCueBottom).toBe(LAYOUT.avStripHeight + SIZE.cueGap);
  });

  it('writes lengths in design units, and one unit fits the canvas keeping its proportions', () => {
    expect(u(300)).toBe('calc(300 * var(--u))');
    const props = designProperties();
    expect(props['--u']).toBe(`min(calc(100vw / ${CANVAS.width}), calc(100vh / ${CANVAS.height}))`);
    expect(props['--tile-w']).toBe('calc(300 * var(--u))');
    expect(Object.values(props).every((v) => !/\dpx/.test(v))).toBe(true);
  });

  it('defines the colours once, as numbers for the WebGL screens and as CSS for the page', () => {
    expect(cssColor(0x0a0a10ff)).toBe('rgba(10, 10, 16, 1)');
    expect(cssColor(0xffffff1f)).toBe('rgba(255, 255, 255, 0.122)');
    const props = designProperties();
    expect(props['--bg']).toBe(cssColor(COLOR.bg));
    expect(props['--accent-soft']).toBe(cssColor(COLOR.accentSoft));
    expect(Object.keys(COLOR).every((name) => Object.keys(props).includes(`--${name.replace(/[A-Z0-9]/g, (c) => `-${c.toLowerCase()}`)}`))).toBe(true);
  });

  it('puts every token on the page', () => {
    const root = document.createElement('div');
    applyDesign(root);
    expect(root.style.getPropertyValue('--gutter')).toBe('calc(120 * var(--u))');
    expect(root.style.getPropertyValue('--u')).toContain('100vw');
  });
});

describe('design units in the stylesheet', () => {
  it('turns every px length into design units, leaving zero and other units alone', () => {
    expect(toUnits('0 12px 40px rgba(0, 0, 0, 0.6)')).toBe('0 calc(12 * var(--u)) calc(40 * var(--u)) rgba(0, 0, 0, 0.6)');
    expect(toUnits('-6px 0px .5px 1.5em 100%')).toBe('calc(-6 * var(--u)) 0 calc(.5 * var(--u)) 1.5em 100%');
    expect(toUnits('calc(var(--rank-w) - 6px)')).toBe('calc(var(--rank-w) - calc(6 * var(--u)))');
  });

  it('rewrites declarations as a PostCSS plugin', () => {
    const plugin = designUnits();
    const decl = { value: 'translateY(12px)' };
    plugin.Declaration(decl);
    expect(decl.value).toBe('translateY(calc(12 * var(--u)))');
    const plain = { value: 'opacity 300ms' };
    plugin.Declaration(plain);
    expect(plain.value).toBe('opacity 300ms');
    expect(designUnits.postcss).toBe(true);
  });

  it('names the faces the worker draws with on a canvas: a family with optical sizes at the size drawn', () => {
    expect(canvasFace(TYPE.episodeNumber)).toEqual({ family: 'Bricolage Grotesque', name: 'Bricolage Grotesque opsz 40', opsz: 40 });
    expect(canvasFace(TYPE.rank)?.opsz).toBe(96); // no further than the font goes
    expect(canvasFace(TYPE.meta)).toBeUndefined(); // a family without them
    expect(canvasFont(TYPE.episodeNumber)).toBe('800 40px "Bricolage Grotesque opsz 40"');
    expect(canvasFont(TYPE.meta)).toBe('400 26px "Manrope"');
    // The logo's italics are a font file of their own, so a family of their own to the worker.
    expect(canvasFont(TYPE.logoItalic)).toBe('900 42px "Fraunces Italic opsz 42"');
    expect(CANVAS_FACES.map((face) => face.name)).toEqual(['Bricolage Grotesque opsz 96', 'Bricolage Grotesque opsz 40', 'Fraunces opsz 42', 'Fraunces Italic opsz 42']);
    // Nothing drawn on a canvas asks for an atlas: the top bar's own text uses faces the atlases already hold.
    expect(SDF_FACES.some((face) => face.family.startsWith('Fraunces'))).toBe(false);
    expect([sdfFace(TYPE.tab).file, sdfFace(TYPE.clock).file]).toEqual(['manrope-600', 'manrope-400']);
  });

  it('names the faces whose figures line up somewhere: the build packs a tabular twin for each', () => {
    const names = tabularFaceNames();
    expect(names.has(sdfFace(TYPE.clock).name)).toBe(true);
    expect(names.has(sdfFace(TYPE.tab).name)).toBe(false);
  });
});
