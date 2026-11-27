/** @jsxImportSource @solidtv/solid */
// The worker's start: the renderer on the page's canvas, the fonts, storage, the remote, then the app.
import { createRenderer, loadFonts, registerDefaultShaders } from '@solidtv/solid';
import type { JSX } from 'solid-js';
import type { InitMessage, ToHost } from '../shared/host-protocol';
import { FONT_METRICS, FONT_WEIGHTS } from '../ui/design/tokens';
import { createFrameProbe } from '../ui/perf/frame-probe';
import { registerFonts, type MakeFace } from './fonts';
import { probeGpu, type StageLike } from './perf/gpu-probe';
import { imageSource } from './images';
import { engineClient, type EngineClient } from '../ui/service-client';
import { Keys, createKeyHub, type KeyHub } from './keys';
import { workerPlatform, type FontSet } from './platform';
import { rendererSettings } from './settings';
import { workerStorage } from './storage';

/** What the worker's global scope offers the app. */
export interface WorkerScope {
  fonts?: FontSet | undefined;
  postMessage(message: ToHost): void;
  requestAnimationFrame(callback: (time: number) => void): unknown;
  fetch(url: string, init?: RequestInit): Promise<Response>;
}

export interface AppDeps {
  storage: Storage;
  /** Where to read an image from (see InitMessage.imagesThroughEngine). */
  image(url: string): string;
  engine: EngineClient;
  fetch(url: string): Promise<Response>;
}

export async function startApp(init: InitMessage, scope: WorkerScope, app: (deps: AppDeps) => JSX.Element, now: () => number = () => performance.now(), makeFace?: MakeFace): Promise<KeyHub> {
  const { render, renderer } = createRenderer(rendererSettings(init.canvas, init.screen, workerPlatform(scope.fonts, new Set(Object.keys(init.fonts)))) as never, 'app');
  // Rounded corners, borders: without them nodes fall back to plain rectangles.
  registerDefaultShaders((renderer as unknown as { stage: { shManager: Parameters<typeof registerDefaultShaders>[0] } }).stage.shManager);
  const fetch = (url: string, options?: RequestInit) => scope.fetch(url, options);
  const engine = engineClient({ fetch });
  // Development builds: one "perf:" line per burst of keys in the engine's log, as the DOM screens did.
  // A worker's frame timestamps use another clock origin than performance.now(): frames are stamped with
  // the same clock as the keys instead.
  const probe = init.dev ? createFrameProbe({ requestAnimationFrame: (f) => scope.requestAnimationFrame(() => f(now())), now }, engine.log, () => {}) : undefined;
  const keys = createKeyHub(now, probe ? (at, ms) => probe.key(at, ms) : undefined);
  if (init.dev) probeGpu((renderer as unknown as { stage: StageLike }).stage, engine.log, now);
  await registerFonts(scope.fonts, init.fonts, FONT_WEIGHTS, makeFace);
  await loadFonts(Object.entries(init.fonts).map(([fontFamily, fontUrl]) => ({ fontFamily, fontUrl, metrics: FONT_METRICS[fontFamily] })) as never);
  const storage = workerStorage(init.storage, (message) => scope.postMessage(message));
  render(() => <Keys.Provider value={keys}>{app({ storage, engine, fetch, image: imageSource(init.imagesThroughEngine) })}</Keys.Provider>);
  return keys;
}
