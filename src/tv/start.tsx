/** @jsxImportSource @solidtv/solid */
// The worker's start: the renderer on the page's canvas, the fonts, storage, the remote, then the app.
import { createRenderer, loadFonts, registerDefaultShaders } from '@solidtv/solid';
import { createMemo, type JSX } from 'solid-js';
import type { FilmStatus, InitMessage, ScreenAsk, SheetAnswer, StackedScreen, SurfaceEvent, ToHost } from '../shared/host-protocol';
import { CANVAS_FACES, FIRST_CANVAS_FACES, FONT_METRICS, FONT_WEIGHTS, SDF_FACES, isLaterFace, type SdfFace } from '../ui/design/tokens';
import { createCatalog, type Catalog, type TitleCard } from '../shared/catalog/catalog';
import { rememberLists } from '../shared/catalog/remember';
import { reportingCatalog, sourceErrorLogger } from '../ui/reporting';
import { jsonFetcher } from '../ui/service-client';
import { warmHome } from './home/warm';
import { createFrameProbe } from '../ui/perf/frame-probe';
import { createStartup, patientLog } from '../shared/startup';
import { CLOCK_KEY, knowClock, learnClock } from '../ui/shell/clock-text';
import { registerFonts, type MakeFace } from './fonts';
import { decodeAtlas, type LuminancePixels } from './fonts/atlas-binary';
import { drawAtOnce } from './picture';
import { startPictures, type HeldTexture } from './start-pictures';
import { unpack } from './fonts/atlas-pack';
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
import { ENGINE, engineClient, type EngineClient } from '../ui/service-client';
import { Frames, drawnBy, type Ticking } from './frames';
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
  /** The titles of Home's first rows, by row, as their lists came in (home/warm.ts). */
  warmed?: ReadonlyMap<string, TitleCard[]>;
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
  const startup = createStartup(() => performance.timeOrigin + now() - launchedAt, 'worker', launchedAt);
  // This thread was made at its origin; its script had run by the time this module was evaluated.
  startup.mark('created', performance.timeOrigin - launchedAt);
  startup.mark('evaluated', performance.timeOrigin + EVALUATED - launchedAt);
  startup.mark('worker');
  // The time, written the way it was learnt at a start before: no locale data is loaded for it now.
  knowClock(init.storage[CLOCK_KEY]);
  const fetch = (url: string, options?: RequestInit) => scope.fetch(url, options);
  const engine = engineClient({ fetch });
  // The catalog, and Home's lists asked for first of all: they come over the network while the renderer is
  // made and the atlases load.
  const catalog = rememberLists(reportingCatalog(createCatalog(jsonFetcher(fetch), sourceErrorLogger(engine.log)), engine.log));
  const warmed = warmHome(catalog, init.storage);
  const { render, renderer } = createRenderer(rendererSettings(init.canvas, init.screen, workerPlatform(scope.fonts, new Set(Object.keys(init.files.fonts)))) as never, 'app');
  startup.mark('renderer');
  // Rounded corners, borders: without them nodes fall back to plain rectangles.
  const stage = (renderer as unknown as { stage: { shManager: Parameters<typeof registerDefaultShaders>[0]; txManager?: { registerTextureType(name: string, type: unknown): void } } }).stage;
  registerDefaultShaders(stage.shManager);
  // Every image decoded at the size it is shown (images/sized-texture.ts), on the image thread
  // (images/decoder-thread.ts). Not under test: the DOM renderer has no textures.
  // Images readied ahead wait their turn behind those a screen needs now (images/decoder-thread.ts).
  const readiedAhead = new Set<string>();
  useSizedImages(stage, DecoderWorker, readiedAhead);
  gentleUploads(stage.txManager as UploadingManager | undefined);
  // Development builds: one "perf:" line per burst of keys in the engine's log, as the DOM screens did.
  // A worker's frame timestamps use another clock origin than performance.now(): frames are stamped with
  // the same clock as the keys instead.
  const probe = init.dev ? createFrameProbe({ requestAnimationFrame: (f) => scope.requestAnimationFrame(() => f(now())), now }, engine.log, watchWorkerTasks(scope as TaskScope, now)) : undefined;
  // A key's press time comes from the page as milliseconds since 1970; on this thread's clock it is that
  // less this thread's origin.
  const local = (time: number | undefined) => (time === undefined ? undefined : time - performance.timeOrigin);
  const keys = createKeyHub(now, probe ? (at, ms, pressed, sent) => probe.key(at, ms, local(pressed), local(sent)) : undefined);
  if (init.dev) {
    // For looking inside from a debugger attached to the worker.
    (scope as { bingeit?: unknown }).bingeit = { stage };
    probeGpu((renderer as unknown as { stage: StageLike }).stage, engine.log, now);
    probeStage((renderer as unknown as { stage: Partial<ProbedStage> }).stage, engine.log, now);
  }
  // The faces drawn on a canvas register while the atlases load: neither waits for the other.
  // Home's canvas faces first; the families and the others with the later atlases, once Home is up.
  const registered = registerFonts(scope.fonts, init.files.fonts, FONT_WEIGHTS, makeFace, FIRST_CANVAS_FACES, false).then(() => startup.mark('fonts'));
  // Home's canvas drawings, made and sent to the GPU as soon as their faces are in (start-pictures.ts).
  drawAtOnce(true);
  const txManager = (stage as unknown as { txManager?: { createTexture(type: string, props: object): HeldTexture } }).txManager;
  const pictures = registered.then(() => startPictures((props) => txManager?.createTexture('ImageTexture', props) ?? { setRenderableOwner: () => {} }));
  // A pack of atlases (fonts/atlas-pack.ts), read: undefined should it not read.
  const readPack = (url: string) => scope.fetch(url).then((res) => (res.ok ? res.arrayBuffer() : undefined)).catch(() => undefined);
  // Home's atlases, as their own worker read them (host/worker-prelude.ts), or read here without it.
  const fromPort = (port: MessagePort) => new Promise<ArrayBuffer | undefined>((resolve) => (port.onmessage = (event: MessageEvent<ArrayBuffer | null>) => resolve(event.data ?? undefined)));
  const firstPack = await (init.atlasPort ? fromPort(init.atlasPort) : readPack(init.files.atlases.first));
  startup.mark('assets');
  const canvasFonts = Object.entries(init.files.fonts).map(([fontFamily, fontUrl]) => ({ fontFamily, fontUrl, metrics: FONT_METRICS[fontFamily] }));
  // Single-channel distance fields (scripts/sdf), drawn by Lightning's SDF text engine; each atlas ready as
  // it comes (fonts/atlas-binary.ts): its data made, its field one byte a pixel, both as the renderer takes
  // them (scripts/renderer-patches.mjs). Where figures line up, digits come from a face's tabular twin: the
  // same atlas (one texture: the same key), re-spaced (fonts/tabular.ts), packed beside it by the build.
  const sdfFonts = (some: SdfFace[], pack: ArrayBuffer | undefined, atOnce: boolean) => {
    let files: Record<string, Uint8Array> = {};
    try {
      if (pack) files = unpack(pack);
    } catch {
      // Not a pack: its faces' text is left to the canvas engine.
    }
    return some.flatMap((face) => {
      const glyphs = files[`${face.file}.glyphs`];
      const luminance = files[`${face.file}.l8`];
      if (!glyphs || !luminance) return [];
      const data = decodeAtlas(glyphs);
      const size = data.common as { scaleW: number; scaleH: number };
      const pixels: LuminancePixels = { luminance, width: size.scaleW, height: size.scaleH, atOnce };
      const font = (fontFamily: string, atlasData: ReturnType<typeof decodeAtlas>) => ({ type: 'ssdf', fontFamily, atlasUrl: `atlas:${face.file}`, atlasData, atlasPixels: () => pixels, metrics: FONT_METRICS[face.family] });
      const twin = files[`${face.file}.tnum.glyphs`];
      return [font(face.name, data), ...(twin ? [font(face.name + TABULAR, decodeAtlas(twin))] : [])];
    });
  };
  // Home's faces first; the rest once Home is up (isLaterFace). Home is made once they are in: made while
  // they loaded, all of it, it held this thread from them and Home came 1.5-3 s later (measured on the TV,
  // 2026-11-28). The page hears Home is ready only once its text can be drawn.
  // Home's go to the GPU at once: paced, they waited for frames drawn into the hidden canvas.
  const firstFaces = loadFonts(sdfFonts(SDF_FACES.filter((face) => !isLaterFace(face)), firstPack, true) as never);
  // (Should one fail, Home is shown all the same, as before when a font did not come.)
  const textUp = firstFaces.then(
    () => void startup.mark('atlases'),
    () => undefined,
  );
  await Promise.all([registered, textUp]);
  // Once, when Home's first screen is settled (below).
  const loadLaterFaces = () => {
    // A face that does not load leaves its text to the canvas engine, as for Home's.
    void readPack(init.files.atlases.later)
      .then((pack) => loadFonts([...canvasFonts, ...sdfFonts(SDF_FACES.filter(isLaterFace), pack, false)] as never))
      .catch(() => undefined);
    void registerFonts(scope.fonts, init.files.fonts, FONT_WEIGHTS, makeFace, CANVAS_FACES.filter((face) => !FIRST_CANVAS_FACES.includes(face)));
  };
  const source = imageSource(init.imagesThroughEngine);
  // Readying images ahead waits until Home's first screen has its own pictures (images/prepare.ts).
  let homeShown!: () => void;
  const shown = new Promise<void>((resolve) => (homeShown = resolve));
  const firstScreenIn = shown.then(() => settled(stage.txManager as LoadingTextures | undefined, scope.requestAnimationFrame.bind(scope), scope.setTimeout.bind(scope)));
  void firstScreenIn.then(() => {
    scope.postMessage({ type: 'settled' });
    // Home's start is over, its pictures in: the faces of later screens load now (loaded at 'ready', they
    // held Home's first frames back on the TV), and the clock's formatter is made and the way it writes the time
    // kept, for the next start (ui/shell/clock-text.ts).
    loadLaterFaces();
    const learnt = learnClock();
    if (learnt !== init.storage[CLOCK_KEY]) scope.postMessage({ type: 'storage', key: CLOCK_KEY, value: learnt });
  });
  // Home is drawn here from the start, under the page's launch screen (main.tsx shows the tabs): the page is
  // told it is ready once a frame of it has been drawn, so it shows Home, not the frame before it. Told when
  // Home had its first row, the page showed the canvas ~0.3 s before Home's first frame reached it (traced on
  // the TV, 2026-11-28).
  // (Known from the renderer's own frames: a frame asked of the worker may come before the renderer's: frames.ts.)
  const afterDrawn = drawnBy(renderer as unknown as Ticking);
  let made = false;
  const homeMade = () => {
    if (made) return;
    made = true;
    if (init.dev) startup.mark('home');
    afterDrawn(() => {
      scope.postMessage({ type: 'ready' });
      homeShown();
      // Drawn from now on, the screens' pictures go with the posters again, a frame at a time.
      drawAtOnce(false);
      void pictures.then((release) => release());
      if (!init.dev) return;
      startup.mark('drawn');
      // The engine is launched once Home is up (host/bootstrap.ts): the line waits for it.
      startup.report(patientLog((line) => scope.fetch(`${ENGINE}/api/log`, { method: 'POST', body: line }), scope.setTimeout.bind(scope)));
    });
  };
  const send = (message: ToHost) => (message.type === 'ready' ? homeMade() : scope.postMessage(message));
  render(() => {
    const storage = createMemo(() => workerStorage(link.stored() ?? init.storage, send));
    // The screens know a frame is drawn from the renderer's own (frames.ts).
    return (
      <Keys.Provider value={keys}>
        <Frames.Provider value={afterDrawn}>{app({ catalog, warmed, storage, shown: link.shown, stacked: link.stacked, film: link.film, previewing: link.previewing, said: link.said, send, request: link.request, engine, fetch, image: (url, hint = {}) => withHint(source(url), hint), prepare: createPreparer(stage.txManager as TextureManagerLike | undefined, firstScreenIn, readiedAhead) })}</Frames.Provider>
      </Keys.Provider>
    );
  });
  return keys;
}
