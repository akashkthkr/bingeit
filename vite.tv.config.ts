import solid from 'vite-plugin-solid';
import { defineConfig } from 'vite';

// The WebGL screens (docs/tv-rendering.md): a thin page (src/host) and the app in a worker (src/tv),
// whose JSX targets @solidtv/solid's renderer. Both run in the TV's Chromium 85.
const universal = () => solid({ solid: { moduleName: '@solidtv/solid', generate: 'universal' } });

export default defineConfig({
  root: 'src/host',
  base: './',
  resolve: { dedupe: ['solid-js', '@solidtv/solid'] },
  build: {
    target: 'chrome85',
    outDir: '../../dist/app',
    emptyOutDir: false,
    assetsInlineLimit: 0,
  },
  worker: { format: 'iife', plugins: () => [universal()] },
});
