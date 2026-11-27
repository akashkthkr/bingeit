// Lightning's renderer in a worker (docs/tv-rendering.md). Lightning 3 dropped its worker mode; this
// platform brings it back on the current renderer. What the TV taught it:
// - the screen's canvas comes from the page (transferControlToOffscreen) through the settings, so every
//   canvas the renderer asks the platform for is a scratch one (text measuring, capability probes):
//   handing out the screen's let the text engine shrink it to 1x1;
// - there is no document to mount into; fonts go to the worker's own font set, except those the worker
//   registers itself with their weight ranges (src/tv/fonts.ts).
import { WebPlatform } from '@solidtv/renderer/platform';

/** Where fonts go: the worker's `self.fonts`. */
export interface FontSet {
  add(font: FontFace): void;
}

/** A stand-in for the element the renderer would mount its canvas into: in a worker the canvas is already on screen. */
const detached = { appendChild(): void {}, removeChild(): void {} };

export function workerPlatform(fonts: FontSet | undefined, own: ReadonlySet<string> = new Set(), scratch: () => OffscreenCanvas = () => new OffscreenCanvas(1, 1)): typeof WebPlatform {
  return class WorkerPlatform extends WebPlatform {
    override createCanvas(): HTMLCanvasElement {
      return scratch() as unknown as HTMLCanvasElement;
    }

    override getElementById(): HTMLElement | null {
      return detached as unknown as HTMLElement;
    }

    override addFont(font: FontFace): void {
      if (!own.has(font.family.replace(/^"|"$/g, ''))) fonts?.add(font);
    }
  };
}
