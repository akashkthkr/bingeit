// Starts the canvas under the page (docs/tv-rendering.md): reads what only a page can (the fonts and
// text atlases, from the package) and hands the canvas to the worker.
import bricolage from '../ui/fonts/BricolageGrotesque.woff2?url';
import fraunces from '../ui/fonts/Fraunces.woff2?url';
import frauncesItalic from '../ui/fonts/Fraunces-Italic.woff2?url';
import manrope from '../ui/fonts/Manrope.woff2?url';
import { FONT } from '../ui/design/tokens';
import { fontUrls, type Xhr } from './fonts';
import type { Startup } from '../shared/startup';
import { startHost, type Surface } from './host';
import { AppWorker } from './worker';

/** The text atlases (src/tv/fonts/sdf), by file name. */
const ATLASES = Object.fromEntries(
  Object.entries(import.meta.glob('../tv/fonts/sdf/*.{png,json}', { query: '?url', import: 'default', eager: true }) as Record<string, string>).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url]),
);

export async function startSurface(win: Window & typeof globalThis, dev: boolean, startup?: Startup): Promise<Surface> {
  const canvas = win.document.getElementById('screen') as HTMLCanvasElement & { transferControlToOffscreen(): OffscreenCanvas };
  // The worker first: its script loads and runs while the files are read.
  const worker = new AppWorker();
  const read = (files: Record<string, string>) => fontUrls(files, () => new win.XMLHttpRequest() as unknown as Xhr, (blob) => win.URL.createObjectURL(blob));
  const [fonts, atlases] = await Promise.all([read({ [FONT.body]: manrope, [FONT.display]: bricolage, [FONT.logo]: fraunces, [FONT.logoItalic]: frauncesItalic }), read(ATLASES)]);
  startup?.mark('files');
  const tizen = (win as unknown as { tizen?: unknown }).tizen;
  return startHost({ canvas, worker, keys: win.document, storage: win.localStorage, screen: { width: win.innerWidth, height: win.innerHeight }, fonts, atlases, imagesThroughEngine: tizen === undefined, dev, launchedAt: win.performance.timeOrigin });
}
