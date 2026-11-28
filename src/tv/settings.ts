// How the renderer runs on the TV: WebGL from the worker, onto the page's canvas, in design units.
import type { RendererMainSettings } from '@solidtv/renderer';
import { CanvasTextRenderer } from '@solidtv/renderer/canvas';
import { SdfTextRenderer, WebGlRenderer } from '@solidtv/renderer/webgl';
import { CANVAS, LAYOUT, SIZE } from '../ui/design/tokens';
import type { WebPlatform } from '@solidtv/renderer/platform';

export function rendererSettings(canvas: OffscreenCanvas, screen: { width: number; height: number }, platform: typeof WebPlatform): Partial<RendererMainSettings> {
  return {
    // Everything is laid out on the 1920x1080 design canvas and scaled to the screen: the design tokens
    // stay the only sizes, on any TV.
    appWidth: CANVAS.width,
    appHeight: CANVAS.height,
    deviceLogicalPixelRatio: Math.min(screen.width / CANVAS.width, screen.height / CANVAS.height),
    // A worker has no window to read it from.
    devicePhysicalPixelRatio: 1,
    canvas: canvas as unknown as HTMLCanvasElement,
    platform,
    renderEngine: WebGlRenderer,
    // Text sits in its line as CSS places it (half the leading above the ascent), so it lands where the
    // page's text does; the renderer's own default centres it by eye, some two units higher.
    textBaselineMode: 'linebox',
    // Text from atlases (cheap to show on the TV), and on a canvas for what the atlases lack.
    fontEngines: [SdfTextRenderer, CanvasTextRenderer],
    // Already off the main thread: no image workers of its own. Chromium 85 decodes with every option.
    numImageWorkers: 0,
    createImageBitmapSupport: 'full',
    premultiplyAlphaHonored: true,
    // Images load this far beyond the screen (design units): four tiles to the right, one to the left, the
    // next row below; so they are ready before a row slides them in.
    boundsMargin: [SIZE.rowTitleHeight, 4 * LAYOUT.tileStep, SIZE.rowHeight, LAYOUT.tileStep],
    // On a still frame, images are copied to the GPU for this long (ms) and the rest wait for the next:
    // the renderer's 10 left no room once a copy ran long, and a key pressed then waited for it.
    textureProcessingTimeLimit: 5,
    // Transparent: the TV's video plane shows through where nothing is drawn.
    clearColor: 0x00000000,
  };
}
