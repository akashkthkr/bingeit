// @vitest-environment node
// The launch screen's stylesheet lowered as the build lowers it (scripts/boot-splash.mjs), by esbuild, which
// does not run under jsdom.
import { readFileSync } from 'node:fs';
import { transform } from 'esbuild';
import { describe, expect, it } from 'vitest';
import { designProperties } from '../design/tokens';
import { toUnits } from '../design/units';
import { LAUNCH_LOWERING, launchRules, usedProperties } from './launch-styles';

/**
 * Every property the lowered rules set (and their faces' descriptors), each one Chromium 85 has. Of their
 * values, the newest are flex `gap` (84), `color-scheme` (81) and `min()` in --u (79). `inset` (87) must not
 * be here: the build writes it out.
 */
const CHROMIUM_85 = [
  '-webkit-font-smoothing', 'align-items', 'animation', 'background', 'border-radius', 'bottom', 'color', 'color-scheme', 'display',
  'flex-direction', 'font-display', 'font-family', 'font-size', 'font-style', 'font-weight', 'gap', 'height', 'justify-content', 'left',
  'letter-spacing', 'line-height', 'margin', 'opacity', 'overflow', 'pointer-events', 'position', 'right', 'src', 'top', 'transition',
  'vertical-align', 'white-space', 'width', 'will-change', 'z-index',
];

// Tests run from the repository root; the build writes design pixels in units as this does.
const lowered = async () => (await transform(launchRules(toUnits(readFileSync('src/ui/styles.css', 'utf8'))), LAUNCH_LOWERING)).code;

describe('the launch screen\'s stylesheet, lowered for the TV', () => {
  it('sets only what Chromium 85 has: the launch screen fills the screen there as designed', async () => {
    const css = await lowered();
    const set = new Set([...css.matchAll(/[{;]([a-z-]+):/g)].map((match) => match[1] as string).filter((name) => !name.startsWith('--')));
    expect([...set].sort()).toEqual([...CHROMIUM_85].sort());
    expect(css).toContain('.splash{position:absolute;top:0;right:0;bottom:0;left:0;');
  });

  it('holds every custom property its rules use, and only those of the design\'s', async () => {
    const css = await lowered();
    const design = usedProperties(designProperties(), css);
    expect(Object.keys(design).sort()).toEqual(['--accent', '--bg', '--canvas-h', '--canvas-w', '--muted', '--text', '--u']);
    const defined = new Set([...Object.keys(design), ...[...css.matchAll(/[{;](--[\w-]+):/g)].map((match) => match[1])]);
    const used = [...`${Object.values(design).join(';')}${css}`.matchAll(/var\((--[\w-]+)/g)].map((match) => match[1] as string);
    expect(used.filter((name) => !defined.has(name))).toEqual([]);
  });
});
