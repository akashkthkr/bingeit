// The launch screen in the page's HTML, drawn at the first paint, before any script runs: the TV showed
// nothing for the first ~1.4 s after launch, until the app's script had run and drawn it (measured
// 2026-11-28). The page gets the stylesheet inline, the design's custom properties as the app sets them,
// and the launch screen's markup (src/ui/shell/splash.html, kept the same as Splash by its test). Samsung's
// webapis.js, which the page waits for, moves below it. The app removes this copy as it draws its own.
import { build } from 'esbuild';
import { readdirSync, readFileSync } from 'node:fs';

/** The design tokens and the stylesheet's unit conversion, as the app has them. */
async function design() {
  const out = await build({ stdin: { contents: "export { designProperties } from './src/ui/design/tokens'; export { toUnits } from './src/ui/design/units';", resolveDir: '.', loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent' });
  return import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
}

export async function withBootSplash(html, assetsDir) {
  const { designProperties, toUnits } = await design();
  const assets = readdirSync(assetsDir);
  const css = readFileSync('src/ui/styles.css', 'utf8')
    // The fonts as built: ./fonts/Name.woff2 is assets/Name-hash.woff2.
    .replace(/url\('\.\/fonts\/([A-Za-z-]+)\.woff2'\)/g, (_, name) => {
      const file = assets.find((f) => f.startsWith(`${name}-`) && f.endsWith('.woff2'));
      if (!file) throw new Error(`boot splash: no built font for ${name}`);
      return `url('./assets/${file}')`;
    })
    .split('\n')
    .map((line) => (line.includes('px') && !line.trim().startsWith('/*') ? toUnits(line) : line))
    .join('\n');
  const vars = Object.entries(designProperties()).map(([name, value]) => `${name}:${value}`).join(';');
  const splash = readFileSync('src/ui/shell/splash.html', 'utf8').trim().replace('<div class="splash"', '<div id="boot-splash" class="splash"');
  const webapis = /\s*<script src="\$WEBAPIS\/webapis\/webapis\.js"><\/script>/;
  const tag = html.match(webapis)?.[0].trim();
  let page = html.replace(webapis, '').replace('</head>', `  <style>:root{${vars}}\n${css}</style>\n  </head>`).replace('<div id="root"></div>', `<div id="root">${splash}</div>`);
  if (tag) page = page.replace('</body>', `  ${tag}\n  </body>`);
  return page;
}
