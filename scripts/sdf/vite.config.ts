import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { grayPng } from '../../src/tools/sdf/gray-png';

// Serves the atlas generator (scripts/sdf) and saves what it makes into src/tv/fonts/sdf.
const OUT = resolve(__dirname, '../../src/tv/fonts/sdf');
const NAME = /^[a-z0-9-]+\.(png|json)$/;

function saveAtlases(onDone: () => void): Plugin {
  return {
    name: 'save-atlases',
    configureServer(server) {
      server.middlewares.use('/__sdf/', (req, res) => {
        const file = (req.url ?? '').replace(/^\//, '');
        if (req.method === 'POST' && file === 'done') {
          res.end();
          onDone();
          return;
        }
        if (req.method !== 'PUT' || !NAME.test(file)) {
          res.statusCode = 400;
          res.end();
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          mkdirSync(OUT, { recursive: true });
          // The canvas writes RGBA; the atlas is one channel (src/tools/sdf/gray-png.ts).
          const body = Buffer.concat(chunks);
          writeFileSync(resolve(OUT, file), file.endsWith('.png') ? grayPng(body) : body);
          res.end();
        });
      });
    },
  };
}

export default defineConfig({
  // The repository: the page imports the design tokens and loads the font files from src.
  root: resolve(__dirname, '../..'),
  server: { port: 5190, strictPort: true, host: '127.0.0.1', fs: { allow: [resolve(__dirname, '../..')] } },
  plugins: [saveAtlases(() => console.log('sdf: done'))],
});
