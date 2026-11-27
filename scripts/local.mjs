// Runs BingeIt on this computer: the engine (the built service, as on the TV)
// and the built screens over http, for testing in a desktop browser at
// 1920x1080 before anything goes to the TV.
//   npm run build && node scripts/local.mjs        # then open http://127.0.0.1:5180
// The engine's cache goes to a temporary folder; Ctrl+C stops both.
import { createRequire } from 'node:module';
import { copyFileSync, mkdtempSync, readFileSync, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const APP = 'dist/app';
const PORT = Number(process.env.PORT || 5180);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };

process.env.BINGEIT_DATA ||= mkdtempSync(join(tmpdir(), 'bingeit-local-'));
// The bundle is CommonJS, as on the TV; this repo's package.json says "type": "module".
const copy = join(mkdtempSync(join(tmpdir(), 'bingeit-service-')), 'service.cjs');
copyFileSync(join(APP, 'service/service.js'), copy);
const service = createRequire(import.meta.url)(copy);
const enginePort = await service.onStart();

const screens = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  let file = join(APP, path === '/' ? 'index.html' : path);
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(APP, 'index.html');
  res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
  res.setHeader('Cache-Control', 'no-store');
  let body = readFileSync(file);
  // The TV's video plane (AVPlay) draws nothing on the TV until it plays; a desktop browser shows the
  // unknown plugin as a pale box over the page. Without AVPlay the screens use an HTML video instead.
  if (file.endsWith('index.html')) body = Buffer.from(body.toString().replace(/<object id="av-player"[^>]*><\/object>/, ''));
  res.end(body);
});
screens.listen(PORT, '127.0.0.1', () => {
  console.log(`engine  http://127.0.0.1:${enginePort} (cache in ${process.env.BINGEIT_DATA})`);
  console.log(`screens http://127.0.0.1:${PORT}`);
});
const stop = () => { screens.close(); void service.onStop().then(() => process.exit(0)); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
