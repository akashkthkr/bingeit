/** @jsxImportSource @solidtv/solid */
// The worker's start: the renderer on the page's canvas, the fonts, storage, the remote, then the app.
import { createRenderer, loadFonts, registerDefaultShaders } from '@solidtv/solid';
import { createMemo, type JSX } from 'solid-js';
import type { AssetsMessage, FilmStatus, InitMessage, ScreenAsk, SheetAnswer, StackedScreen, SurfaceEvent, ToHost } from '../shared/host-protocol';
import { CANVAS_FACES, FIRST_CANVAS_FACES, FONT_METRICS, FONT_TABULAR, FONT_WEIGHTS, SDF_FACES, isLaterFace, tabularFaceNames, type SdfFace } from '../ui/design/tokens';
import { createCatalog, type Catalog } from '../shared/catalog/catalog';
import { rememberLists } from '../shared/catalog/remember';
import { reportingCatalog, sourceErrorLogger } from '../ui/reporting';
import { jsonFetcher } from '../ui/service-client';
import { warmHome } from './home/warm';
import { createFrameProbe } from '../ui/perf/frame-probe';
import { createStartup } from '../shared/startup';
import { registerFonts, type MakeFace } from './fonts';
import { tabularAtlasUrl } from './fonts/tabular';
import { unpackAtlases } from './fonts/atlas-pack';
import { TABULAR } from './text';
import { probeGpu, type StageLike } from './perf/gpu-probe';
import type { PreviewPace } from './preview-pace';
import { watchWorkerTasks, type TaskScope } from './perf/long-tasks';
import { probeStage, type ProbedStage } from './perf/stage-probe';
import { withHint, type Hint } from './images/hint';
import { useSizedImages } from './images/decoder-thread';
import { createPreparer, settled, type LoadingTextures, type Preparer, type TextureManagerLike } from './images/prepare';
import { gentleUploads, type UploadingManager } from './images/upload-policy';
import { DecoderWorker } from './images/decoder-worker';
import { imageSource } from './images/source';
import { engineClient, type EngineClient } from '../ui/service-client';
import { Keys, createKeyHub, type KeyHub } from './keys';
import { workerPlatform, type FontSet } from './platform';
import { rendererSettings } from './settings';
import { workerStorage } from './storage';

/** When this thread's script had run up to here (its clock: ms since the thread was made). */
const EVALUATED = performance.now();

/** What the worker's global scope offers the app. */
export interface WorkerScope {
  fonts?: FontSet | undefined;
  postMessage(message: ToHost): void;
  requestAnimationFrame(callback: (time: number) => void): unknown;
  setTimeout(handler: (...args: unknown[]) => void, ms?: number): unknown;
  fetch(url: string, init?: RequestInit): Promise<Response>;
}

/** Which screen the page shows (none while one of its own covers the canvas), and whether it has the remote. */
export interface Shown {
  screen: ScreenAsk | null;
  keys: boolean;
}

/** What the page tells the worker as it goes. */
export interface PageLink {
  shown(): Shown;
  /** The screens stacked over the tabs, oldest first. */
  stacked(): StackedScreen[];
  /** What the page has said of the film a player screen is drawn over (nothing yet: an empty record). */
  film(key: string): Partial<FilmStatus>;
  /** Whether the trailer preview asked for is playing now. */
  previewing(): boolean;
  /** The page's storage, each time the page sends it anew. */
  stored(): Record<string, string> | undefined;
  /** What the page last had to say over the worker's screens (nothing yet: undefined). */
  said(): { text: string } | undefined;
  /** Asks the page for something it answers (the full trailer's Play): resolves with the answer, or nothing
   * when it was closed. */
  request(event: SurfaceEvent): Promise<SheetAnswer | undefined>;
  /** The fonts and atlases, when the page sends them after the start (InitMessage.assetsFollow). */
  assets?: Promise<AssetsMessage>;
}

export interface AppDeps {
  /** Whether trailers play by themselves; AUTOPLAY_TRAILERS when not said (tests say). */
  autoplayTrailers?: boolean;
  /** Whether Home's tiles play their trailers by themselves; HOME_PREVIEWS when not said (tests say). */
  homePreviews?: boolean;
  /** How long previews wait beyond their rest (preview-pace.ts); learnt from the viewer when not said. */
  previewPace?: PreviewPace;
  /** The catalog, made before the fonts load so Home's lists are already on their way (home/warm.ts). */
  catalog?: Catalog;
  /** The page's storage as last sent: what is watched, kept and liked. */
  storage(): Storage;
  shown(): Shown;
  stacked(): StackedScreen[];
  film(key: string): Partial<FilmStatus>;
  previewing(): boolean;
  /** What the page last had to say over the screens: shown as their own messages are. */
  said(): { text: string } | undefined;
  /** Tells the page what happened in a screen. */
  send(event: SurfaceEvent): void;
  request(event: SurfaceEvent): Promise<SheetAnswer | undefined>;
  /** Where to read an image from (see InitMessage.imagesThroughEngine), at the size it is shown. */
  image(url: string, hint?: Hint): string;
  /** Readies images ahead: decoded and on the GPU while the screen rests (images/prepare.ts). */
  prepare: Preparer;
  engine: EngineClient;
  fetch(url: string): Promise<Response>;
  /** The time, for the top bar's clock: the worker's own unless given. */
  now?: (() => Date) | undefined;
}

export async function startApp(init: InitMessage, scope: WorkerScope, app: (deps: AppDeps) => JSX.Element, link: PageLink, now: () => number = () => performance.now(), makeFace?: MakeFace): Promise<KeyHub> {
  // Development builds: how long this thread's part of starting takes, from the page's launch.
  const launchedAt = init.launchedAt ?? performance.timeOrigin;
  const startup = createStartup(() => performance.timeOrigin + now() - launchedAt, 'worker');
  // This thread was made at its origin; its script had run by the time this module was evaluated.
  startup.mark('created', performance.timeOrigin - launchedAt);
  startup.mark('evaluated', performance.timeOrigin + EVALUATED - launchedAt);
  startup.mark('worker');
  const { render, renderer } = createRenderer(rendererSettings(init.canvas, init.screen, workerPlatform(scope.fonts, new Set(init.fontFamilies ?? Object.keys(init.fonts)))) as never, 'app');
  startup.mark('renderer');
  // Rounded corners, borders: without them nodes fall back to plain rectangles.
  const stage = (renderer as unknown as { stage: { shManager: Parameters<typeof registerDefaultShaders>[0]; txManager?: { registerTextureType(name: string, type: unknown): void } } }).stage;
  registerDefaultShaders(stage.shManager);
  // Every image decoded at the size it is shown (images/sized-texture.ts), on the image thread
  // (images/decoder-thread.ts). Not under test: the DOM renderer has no textures.
  useSizedImages(stage, DecoderWorker);
  gentleUploads(stage.txManager as UploadingManager | undefined);
  const fetch = (url: string, options?: RequestInit) => scope.fetch(url, options);
  const engine = engineClient({ fetch });
  // The catalog, and Home's lists asked for now: they come over the network while the fonts load.
  const catalog = rememberLists(reportingCatalog(createCatalog(jsonFetcher(fetch), sourceErrorLogger(engine.log)), engine.log));
  warmHome(catalog, init.storage);
  // Development builds: one "perf:" line per burst of keys in the engine's log, as the DOM screens did.
  // A worker's frame timestamps use another clock origin than performance.now(): frames are stamped with
  // the same clock as the keys instead.
  const probe = init.dev ? createFrameProbe({ requestAnimationFrame: (f) => scope.requestAnimationFrame(() => f(now())), now }, engine.log, watchWorkerTasks(scope as TaskScope, now)) : undefined;
  // A key's press time comes from the page as milliseconds since 1970; on this thread's clock it is that
  // less this thread's origin.
  const keys = createKeyHub(now, probe ? (at, ms, pressed) => probe.key(at, ms, pressed === undefined ? undefined : pressed - performance.timeOrigin) : undefined);
  if (init.dev) {
    // For looking inside from a debugger attached to the worker.
    (scope as { bingeit?: unknown }).bingeit = { stage };
    probeGpu((renderer as unknown as { stage: StageLike }).stage, engine.log, now);
    probeStage((renderer as unknown as { stage: Partial<ProbedStage> }).stage, engine.log, now);
  }
  // The fonts and atlases: with the start, or after it (the page reads them while this thread makes its
  // WebGL context and its renderer).
  const files = link.assets ? await link.assets : init;
  startup.mark('assets');
  // The atlases, cut from the one file the page read (fonts/atlas-pack.ts), or as the page listed them.
  const atlases = files.atlasPack ? await unpackAtlases(files.atlasPack, (blob) => URL.createObjectURL(blob)) : files.atlases;
  startup.mark('unpacked');
  // The faces drawn on a canvas register while the atlases load: neither waits for the other.
  // Home's canvas faces first; the families and the others with the later atlases, once Home is up.
  const registered = registerFonts(scope.fonts, files.fonts, FONT_WEIGHTS, makeFace, FIRST_CANVAS_FACES, false).then(() => startup.mark('fonts'));
  const canvasFonts = Object.entries(files.fonts).map(([fontFamily, fontUrl]) => ({ fontFamily, fontUrl, metrics: FONT_METRICS[fontFamily] }));
  // Single-channel distance fields (scripts/sdf), drawn by Lightning's SDF text engine.
  const faces = SDF_FACES.filter((face) => atlases[`${face.file}.png`] && atlases[`${face.file}.json`]);
  const atlasFont = (face: SdfFace) => ({ type: 'ssdf', fontFamily: face.name, atlasUrl: atlases[`${face.file}.png`], atlasDataUrl: atlases[`${face.file}.json`], metrics: FONT_METRICS[face.family] });
  // Where figures line up, digits come from a face's tabular twin: the same atlas, re-spaced (fonts/tabular.ts).
  // The build packs each twin ready (scripts/build.mjs, as <face>.tnum.json); without it, it is made here.
  const tabular = tabularFaceNames();
  const withTwins = async (some: SdfFace[]) => {
    const twins = await Promise.all(
      some
        .filter((face) => tabular.has(face.name))
        .map(async (face) => ({ ...atlasFont(face), fontFamily: face.name + TABULAR, atlasDataUrl: atlases[`${face.file}.tnum.json`] ?? (await tabularAtlasUrl(atlases[`${face.file}.json`] as string, FONT_TABULAR[face.family] as number, fetch, (blob) => URL.createObjectURL(blob))) })),
    );
    return [...some.map(atlasFont), ...twins];
  };
  // Home's faces first; the rest once Home is up (isLaterFace). Home is made once they are in: made while
  // they loaded, all of it, it held this thread from them and Home came 1.5-3 s later (measured on the TV,
  // 2026-11-28). The page hears Home is ready only once its text can be drawn.
  const firstFaces = withTwins(faces.filter((face) => !isLaterFace(face))).then((fonts) => loadFonts(fonts as never));
  // (Should one fail, Home is shown all the same, as before when a font did not come.)
  const textUp = firstFaces.then(
    () => void startup.mark('atlases'),
    () => undefined,
  );
  await Promise.all([registered, textUp]);
  let laterFaces = false;
  const loadLaterFaces = () => {
    if (laterFaces) return;
    laterFaces = true;
    // A face that does not load leaves its text to the canvas engine, as for Home's.
    void withTwins(faces.filter(isLaterFace))
      .then((fonts) => loadFonts([...canvasFonts, ...fonts] as never))
      .catch(() => undefined);
    void registerFonts(scope.fonts, files.fonts, FONT_WEIGHTS, makeFace, CANVAS_FACES.filter((face) => !FIRST_CANVAS_FACES.includes(face)));
  };
  const source = imageSource(init.imagesThroughEngine);
  // Readying images ahead waits until Home's first screen has its own pictures (images/prepare.ts).
  let homeShown!: () => void;
  const shown = new Promise<void>((resolve) => (homeShown = resolve));
  const firstScreenIn = shown.then(() => settled(stage.txManager as LoadingTextures | undefined, scope.requestAnimationFrame.bind(scope), scope.setTimeout.bind(scope)));
  void firstScreenIn.then(() => scope.postMessage({ type: 'settled' }));
  let drawable = false;
  let readyHeld = false;
  const send = (message: ToHost) => {
    // Home is ready for the page to show once its text can be drawn too.
    if (message.type === 'ready' && !drawable) return void (readyHeld = true);
    scope.postMessage(message);
    if (message.type !== 'ready') return;
    homeShown();
    // Home has its first row: this thread's part of starting is done; the faces of later screens load now.
    loadLaterFaces();
    if (!init.dev) return;
    startup.mark('home');
    startup.report(engine.log);
  };
  render(() => {
    const storage = createMemo(() => workerStorage(link.stored() ?? init.storage, send));
    return <Keys.Provider value={keys}>{app({ catalog, storage, shown: link.shown, stacked: link.stacked, film: link.film, previewing: link.previewing, said: link.said, send, request: link.request, engine, fetch, image: (url, hint = {}) => withHint(source(url), hint), prepare: createPreparer(stage.txManager as TextureManagerLike | undefined, firstScreenIn) })}</Keys.Provider>;
  });
  void textUp.then(() => {
    drawable = true;
    if (readyHeld) send({ type: 'ready' });
  });
  return keys;
}
