// The stylesheet the WebGL build's page holds itself (scripts/boot-splash.mjs): only what it draws before its
// script is read, which is the launch screen (splash.html), the canvas and the page. That script brings the
// whole stylesheet, lowered for Chromium 85 (Vite puts it in the script). The page held all of styles.css
// before, 45 KB of its 50 KB read before the worker could start, and not lowered: the TV's Chromium 85 drops
// `inset` (Chrome 87), which drew the launch screen shrunk to its logo at the top left, not over the screen.

/** The rules the page needs before its script, by what comes before their braces in styles.css. */
export const LAUNCH_RULES = [
  ':root',
  'html',
  'body',
  '#root',
  'body.gl',
  '#screen',
  '@media (prefers-reduced-motion: reduce)',
  '.splash',
  '.splash.gone',
  '.splash .word.big',
  '.tagline',
  '.word',
  '.word .it',
  '.word.big',
  '.word svg',
  '.glyph',
  '.scrub',
  '.scrub .lbar',
  '.scrub .lbar i',
  '.scrub .lbar b',
];

/** The faces the launch screen's words are set in: the logo's and the tagline's (the others come with the script). */
export const LAUNCH_FACES = ['Fraunces'];

/** The TV's web engine, as vite.config.ts builds for: esbuild writes `inset` out as top, right, bottom and left. */
export const LAUNCH_LOWERING = { loader: 'css', target: 'chrome85', minifyWhitespace: true } as const;

/** A stylesheet's rules at its top level, each as written: an at-rule with a block (@media) is one rule. */
export function topRules(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rules: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    // A brace or semicolon in quotes ('★ ', a font's name) is not the rule's.
    if (c === "'" || c === '"') i = text.includes(c, i + 1) ? text.indexOf(c, i + 1) : text.length;
    else if (c === '{') depth++;
    // A rule ends where its braces close; a statement (@import) where its semicolon is.
    else if ((c === '}' && --depth === 0) || (c === ';' && depth === 0)) {
      rules.push(text.slice(start, i + 1).trim());
      start = i + 1;
    }
  }
  return rules;
}

/** What comes before a rule's braces, its spaces made single. */
export const prelude = (rule: string): string => rule.slice(0, rule.search(/[{;]/)).trim().replace(/\s+/g, ' ');

/** Whether `rule` is one of the faces of the family `face`. */
const isFace = (rule: string, face: string) => prelude(rule) === '@font-face' && (/font-family:\s*['"]?([^'";]+)/.exec(rule)?.[1] ?? '') === face;

/** Of the stylesheet, the launch screen's rules, the canvas's and the page's, as written and in its order. */
export function launchRules(css: string): string {
  const kept = topRules(css).filter((rule) => LAUNCH_RULES.includes(prelude(rule)) || LAUNCH_FACES.some((face) => isFace(rule, face)));
  // A rule renamed or moved would otherwise leave the launch screen unstyled until the script came.
  const missing = [...LAUNCH_RULES.filter((name) => !kept.some((rule) => prelude(rule) === name)), ...LAUNCH_FACES.filter((face) => !kept.some((rule) => isFace(rule, face)))];
  if (missing.length > 0) throw new Error(`launch screen: the stylesheet has no ${missing.join(', ')}`);
  return kept.join('\n');
}

/** Of the design's custom properties, those `css` uses, and those their values use in turn. */
export function usedProperties(properties: Record<string, string>, css: string): Record<string, string> {
  const used = new Set<string>();
  const read = (text: string) => {
    for (const match of text.matchAll(/var\((--[\w-]+)/g)) {
      const name = match[1] as string;
      if (used.has(name)) continue;
      used.add(name);
      // Not the design's (styles.css's own, --body): its rule is kept whole.
      read(properties[name] ?? '');
    }
  };
  read(css);
  return Object.fromEntries(Object.entries(properties).filter(([name]) => used.has(name)));
}
