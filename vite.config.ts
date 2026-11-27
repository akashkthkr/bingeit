import solid from 'vite-plugin-solid';
import { defineConfig } from 'vite';
import { designUnits } from './src/ui/design/units';

// The screens run in the TV's web engine, Chromium 85.
export default defineConfig({
  root: 'src/ui',
  base: './',
  plugins: [solid()],
  // The stylesheet is written in design pixels; they become screen-relative units (src/ui/design).
  css: { postcss: { plugins: [designUnits()] } },
  build: {
    target: 'chrome85',
    outDir: '../../dist/app',
    emptyOutDir: false,
    assetsInlineLimit: 0,
  },
});
