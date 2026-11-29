// Starts the canvas under the page (docs/tv-rendering.md). The page's HTML has already started the worker
// at its first frame (bootstrap.ts, put there by scripts/build.mjs); a page without that starts it here.
import bricolage from '../ui/fonts/BricolageGrotesque.woff2?url';
import fraunces from '../ui/fonts/Fraunces.woff2?url';
import frauncesItalic from '../ui/fonts/Fraunces-Italic.woff2?url';
import manrope from '../ui/fonts/Manrope.woff2?url';
import { FONT } from '../ui/design/tokens';
import type { Startup } from '../shared/startup';
import { bootstrap, type BootWindow, type Booted } from './bootstrap';
import { startHost, type Surface } from './host';
import { APP_WORKER_URL } from './worker';

/** The text atlases (src/tv/fonts/sdf) in two files, packed by scripts/build.mjs (tv/fonts/atlas-pack.ts). */
export const ATLAS_PACKS = { first: './assets/atlases-first.pack', later: './assets/atlases-later.pack' };
/** Each font family's file, as the worker loads it. */
export const FONT_FILES = { [FONT.body]: manrope, [FONT.display]: bricolage, [FONT.logo]: fraunces, [FONT.logoItalic]: frauncesItalic };

export async function startSurface(win: Window & typeof globalThis, dev: boolean, startup?: Startup): Promise<Surface> {
  const started = (win as { bootSurface?: Promise<Booted> }).bootSurface;
  const booted = await (started ?? bootstrap(win as unknown as BootWindow, { worker: APP_WORKER_URL, fonts: FONT_FILES, atlases: ATLAS_PACKS, dev }));
  startup?.mark('loader', booted.times.began);
  startup?.mark('worker made', booted.times.made);
  startup?.mark('parsed', booted.times.parsed);
  startup?.mark('canvas handed', booted.times.transferred);
  startup?.mark('storage read', booted.times.stored);
  startup?.mark('init sent', booted.times.sent);
  startup?.mark(started ? 'files (read from the start)' : 'files');
  return startHost({ canvas: win.document.getElementById('screen') as HTMLCanvasElement, booted, keys: win.document, storage: win.localStorage });
}
