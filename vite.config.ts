import solid from 'vite-plugin-solid';
import { defineConfig } from 'vite';

// The screens run in the TV's web engine, Chromium 85.
export default defineConfig({
  root: 'src/ui',
  base: './',
  plugins: [solid()],
  build: {
    target: 'chrome85',
    outDir: '../../dist/app',
    emptyOutDir: false,
    assetsInlineLimit: 0,
  },
});
