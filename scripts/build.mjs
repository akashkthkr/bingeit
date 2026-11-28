// Builds the Tizen app into dist/app: the screens (Vite, for Chromium 85) and
// the background service (esbuild, one CommonJS file for the TV's Node 12).
//   node scripts/build.mjs          # release: service listens on loopback only
//   node scripts/build.mjs --dev    # service also reachable from the LAN
//   node scripts/build.mjs --app webgl   # a separate app on the TV, beside the current one (src/shared/identity.ts)
import { build as esbuild } from 'esbuild';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { build as vite } from 'vite';
import { withBootSplash } from './boot-splash.mjs';
import { tsModule } from './ts-module.mjs';

const dev = process.argv.includes('--dev');
// --gl: the browse tabs drawn by a worker on a canvas under the page (docs/tv-rendering.md).
const gl = process.argv.includes('--gl');
// --app <name>: which installed app this build is; each has its own package, name, ports and storage.
const apps = JSON.parse(readFileSync('src/shared/apps.json', 'utf8'));
const named = process.argv.indexOf('--app');
const app = named < 0 ? 'main' : process.argv[named + 1];
const identity = apps[app];
if (!identity) throw new Error(`--app: unknown app "${app}" (known: ${Object.keys(apps).join(', ')})`);
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const out = 'dist/app';

rmSync(out, { recursive: true, force: true });
mkdirSync(`${out}/service`, { recursive: true });

await vite({
  configFile: 'vite.config.ts',
  logLevel: 'warn',
  define: { 'import.meta.env.BINGEIT_DEV': JSON.stringify(dev), 'import.meta.env.BINGEIT_APP': JSON.stringify(app) },
  build: {
    // One classic script: the TV loads the page from file://, where module scripts are not a safe bet.
    rollupOptions: { ...(gl ? { input: 'src/ui/gl.html' } : {}), output: { format: 'iife', entryFileNames: 'assets/[name]-[hash].js' } },
    modulePreload: false,
  },
});
const htmlPath = `${out}/index.html`;
// The WebGL build enters through its own page.
if (gl) renameSync(`${out}/gl.html`, htmlPath);
// Tizen serves its web APIs (AVPlay) from $WEBAPIS; it must load before the app script.
const webapis = '<script src="$WEBAPIS/webapis/webapis.js"></script>\n    ';
writeFileSync(htmlPath, readFileSync(htmlPath, 'utf8').replace(/ type="module" crossorigin/g, ' defer').replace('<script defer', `${webapis}<script defer`));
// The text atlases as one file, read by the page in one request (src/tv/fonts/atlas-pack.ts).
const { packFiles } = await tsModule("export { packFiles } from './src/tv/fonts/atlas-pack';");
const sdf = 'src/tv/fonts/sdf';
const atlasFiles = readdirSync(sdf).filter((f) => /\.(png|json)$/.test(f)).sort();
writeFileSync(`${out}/assets/atlases.pack`, packFiles(atlasFiles.map((f) => [f, readFileSync(`${sdf}/${f}`)])));
// The launch screen drawn by the page itself, at its first paint (scripts/boot-splash.mjs).
writeFileSync(htmlPath, await withBootSplash(readFileSync(htmlPath, 'utf8'), `${out}/assets`));

await esbuild({
  entryPoints: ['src/service/main.ts'],
  outfile: `${out}/service/service.js`,
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node12.16',
  define: {
    'process.env.BINGEIT_VERSION': JSON.stringify(version),
    'import.meta.env.BINGEIT_APP': JSON.stringify(app),
    ...(dev ? { 'process.env.BINGEIT_LISTEN': '"0.0.0.0"' } : {}),
  },
  logLevel: 'warning',
});

// tizen/config.xml is written for the current app; another app gets its own ids and name.
const config = readFileSync('tizen/config.xml', 'utf8')
  .split(apps.main.package).join(identity.package)
  .replace(`id="${apps.main.widget}"`, `id="${identity.widget}"`)
  .replace(`<name>${apps.main.name}</name>`, `<name>${identity.name}</name>`);
writeFileSync(`${out}/config.xml`, config);
copyFileSync('tizen/icon.png', `${out}/icon.png`);
console.log(`built ${out} (${dev ? 'dev' : 'release'}${gl ? ', WebGL screens' : ''}, app "${identity.name}", version ${version})`);
