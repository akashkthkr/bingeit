// Builds the Tizen app into dist/app: the screens (Vite, for Chromium 85) and
// the background service (esbuild, one CommonJS file for the TV's Node 12).
//   node scripts/build.mjs          # release: service listens on loopback only
//   node scripts/build.mjs --dev    # service also reachable from the LAN
import { build as esbuild } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { build as vite } from 'vite';

const dev = process.argv.includes('--dev');
// --gl: the WebGL screens drawn from a worker (docs/tv-rendering.md) instead of the DOM screens.
const gl = process.argv.includes('--gl');
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const out = 'dist/app';

rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/service`, { recursive: true });

await vite({
  configFile: gl ? 'vite.tv.config.ts' : 'vite.config.ts',
  logLevel: 'warn',
  define: { 'import.meta.env.BINGEIT_DEV': JSON.stringify(dev) },
  build: {
    // One classic script: the TV loads the page from file://, where module scripts are not a safe bet.
    rollupOptions: { output: { format: 'iife', entryFileNames: 'assets/[name]-[hash].js' } },
    modulePreload: false,
  },
});
const htmlPath = `${out}/index.html`;
// Tizen serves its web APIs (AVPlay) from $WEBAPIS; it must load before the app script.
const webapis = '<script src="$WEBAPIS/webapis/webapis.js"></script>\n    ';
writeFileSync(htmlPath, readFileSync(htmlPath, 'utf8').replace(/ type="module" crossorigin/g, ' defer').replace('<script defer', `${webapis}<script defer`));

await esbuild({
  entryPoints: ['src/service/main.ts'],
  outfile: `${out}/service/service.js`,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node12.16',
  define: {
    'process.env.BINGEIT_VERSION': JSON.stringify(version),
    ...(dev ? { 'process.env.BINGEIT_LISTEN': '"0.0.0.0"' } : {}),
  },
  logLevel: 'warning',
});

copyFileSync('tizen/config.xml', `${out}/config.xml`);
copyFileSync('tizen/icon.png', `${out}/icon.png`);
console.log(`built ${out} (${dev ? 'dev' : 'release'}${gl ? ', WebGL screens' : ''}, version ${version})`);
