import solid from 'vite-plugin-solid';
import { defineConfig } from 'vite';
import { designUnits } from './src/ui/design/units';

// In the WebGL build (docs/tv-rendering.md) the browse tabs are drawn by a worker (src/tv), whose JSX
// targets @solidtv/solid's renderer rather than the page.
const universal = () => solid({ solid: { moduleName: '@solidtv/solid', generate: 'universal' } });

// The screens run in the TV's web engine, Chromium 85.
export default defineConfig({
  root: 'src/ui',
  base: './',
  plugins: [solid()],
  resolve: { dedupe: ['solid-js', '@solidtv/solid'] },
  worker: { format: 'iife', plugins: () => [universal()] },
  // The stylesheet is written in design pixels; they become screen-relative units (src/ui/design).
  css: { postcss: { plugins: [designUnits()] } },
  build: {
    target: 'chrome85',
    outDir: '../../dist/app',
    emptyOutDir: false,
    assetsInlineLimit: 0,
  },
});
