import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LAUNCH_FACES, LAUNCH_RULES, launchRules, prelude, topRules, usedProperties, canvasGround, SPLASH_GROUND } from './launch-styles';

// Tests run from the repository root.
const read = (name: string) => readFileSync(`src/ui/${name}`, 'utf8');

/** The WebGL build's page before its script, as scripts/boot-splash.mjs makes it: gl.html holding the launch screen. */
function bootPage(): Document {
  const splash = read('shell/splash.html').trim().replace('<div class="splash"', '<div id="boot-splash" class="splash"');
  return new DOMParser().parseFromString(read('gl.html').replace('<div id="root"></div>', `<div id="root">${splash}</div>`), 'text/html');
}

/** Each style rule's selectors, with the rule at the stylesheet's top they are in (an @media's are the @media's). */
function selectors(css: string): Array<[selector: string, rule: string]> {
  return topRules(css).flatMap((rule): Array<[string, string]> => {
    const name = prelude(rule);
    if (name.startsWith('@media')) return selectors(rule.slice(rule.indexOf('{') + 1, rule.lastIndexOf('}'))).map(([selector]) => [selector, name]);
    if (name.startsWith('@')) return []; // faces, keyframes, the import
    return name.split(',').map((selector) => [selector.trim(), name]);
  });
}

describe('the launch screen\'s stylesheet (the WebGL build\'s page)', () => {
  it('keeps exactly the rules that apply to the page before its script, the launch screen fading out too', () => {
    const page = bootPage();
    const applying = new Set<string>();
    // The page's loader fades the launch screen out before the script comes (host/bootstrap.ts).
    for (const gone of [false, true]) {
      page.getElementById('boot-splash')?.classList.toggle('gone', gone);
      for (const [selector, rule] of [...selectors(read('styles.css')), ...selectors(read('legacy.css'))]) {
        // A pseudo-element applies where what it is drawn from is: `.tab.active::after` where `.tab.active` is.
        if (page.querySelector(selector.replace(/::?(after|before)\b/g, ''))) applying.add(rule);
      }
    }
    expect([...applying].sort()).toEqual([...LAUNCH_RULES].sort());
    expect(topRules(launchRules(read('styles.css'))).map(prelude)).toEqual(['@font-face', '@font-face', ...LAUNCH_RULES]);
  });

  it('has every word on the page before its script in a face it keeps: none in the body\'s, which comes with the script', () => {
    const page = bootPage();
    const walker = page.createTreeWalker(page.body, NodeFilter.SHOW_TEXT);
    const words: Array<[string, string | undefined]> = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.textContent?.trim()) words.push([node.textContent, node.parentElement?.closest('.word, .tagline')?.classList[0]]);
    }
    expect(words).toEqual([['Bin', 'word'], ['e', 'word'], ['It', 'word'], ['Keep watching', 'tagline']]);
    const kept = topRules(launchRules(read('styles.css')));
    const face = (name: string) => /font-family:\s*'?([\w ]+)/.exec(kept.find((rule) => prelude(rule) === name) ?? '')?.[1];
    expect([face('.word'), face('.tagline')]).toEqual(['Fraunces', 'Fraunces']);
    expect(LAUNCH_FACES).toEqual(['Fraunces']);
    // Upright and italic (the logo's "It", the tagline).
    expect(kept.filter((rule) => prelude(rule) === '@font-face').map((rule) => /font-style: italic/.test(rule))).toEqual([false, true]);
  });

  it('says which of its rules the stylesheet no longer has, rather than leave the launch screen unstyled', () => {
    // The logo's rule still names Fraunces: only a face of it counts.
    const css = `${read('styles.css').replace('.scrub .lbar b {', '.scrub .knob {').replace(/@font-face \{ font-family: 'Fraunces'/g, "@font-face { font-family: 'Other'")}\n@font-face { src: url(x.woff2); }`;
    expect(() => launchRules(css)).toThrow('launch screen: the stylesheet has no .scrub .lbar b, Fraunces');
  });

  it('reads a stylesheet rule by rule: braces in quotes, comments, statements, and rules in a block', () => {
    const css = "@import './a.css';\n/* .x { } */ .a::before { content: '}'; } @media (x) { .b { c: d; } } .c { content: 'unclosed";
    expect(topRules(css)).toEqual(["@import './a.css';", ".a::before { content: '}'; }", '@media (x) { .b { c: d; } }']);
    expect(prelude('@media  (x)\n{ }')).toBe('@media (x)');
  });

  it('keeps of the design\'s custom properties those its rules use, and those their values use', () => {
    const properties = { '--u': '1px', '--w': 'calc(2 * var(--u))', '--bg': 'black', '--unused': 'red' };
    // --own is the stylesheet's own (as --body is), not the design's.
    expect(usedProperties(properties, '.a { width: var(--w); background: var(--bg); color: var(--bg); font: var(--own); }')).toEqual({ '--u': '1px', '--w': 'calc(2 * var(--u))', '--bg': 'black' });
  });
});

describe('the launch screen ground as a canvas', () => {
  it('takes the gradient off the splash and paints it into a canvas under its words', () => {
    const css = `.splash{z-index:90;background:${SPLASH_GROUND};will-change:opacity}`;
    const { css: flat, markup } = canvasGround(css, 'rgba(10, 10, 16, 1)');
    expect(flat).toBe('.splash{z-index:90;background:var(--bg);will-change:opacity}');
    expect(markup).toContain('<canvas id="splash-ground" width="256" height="144"');
    expect(markup).toContain('z-index:-1');
    expect(markup).toContain('createRadialGradient(.5,.45,0,.5,.45,.8)');
    expect(markup).toContain('addColorStop(1,"rgba(10, 10, 16, 1)")');
    expect(() => canvasGround('.splash{background:#000}', '#000')).toThrow(/ground/);
  });
});
