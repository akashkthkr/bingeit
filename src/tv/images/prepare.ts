// Readying images before they are needed (docs/loading.md, P2): at rest, the images one key away are
// decoded on the image thread and uploaded to the GPU while the screen is still. The textures are
// Lightning's own, keyed by URL, so a node asking for one later finds it ready. The last two sets are
// kept from the memory manager's cleanup; older ones go back to its care.

export interface PreparedTexture {
  state: string;
  preventCleanup: boolean;
}

export interface TextureManagerLike {
  createTexture(type: 'ImageTexture', props: { src: string }): PreparedTexture;
  loadTexture(texture: PreparedTexture): unknown;
}

const KEEP_SETS = 2;

/** Readies images; and says whether one is on the GPU already (a screen can then open on it). */
export type Preparer = ((srcs: string[]) => void) & { ready(src: string): boolean };

/**
 * `until`: readying waits for it, the latest sets kept (at launch, the first screen's own pictures come
 * first: readied ahead, the next titles' top sections held Home's posters ~2 s on the TV, 2026-11-28).
 */
/** `ahead`: told the address of each image it starts loading, so the image thread takes it in its turn, after
 * those a screen needs now (decoder-thread.ts). */
export function createPreparer(textures: TextureManagerLike | undefined, until?: Promise<void>, ahead?: Set<string>): Preparer {
  // The DOM renderer (under test) has no textures: nothing to ready, nothing ready.
  if (!textures) return Object.assign(() => {}, { ready: () => false });
  const sets: PreparedTexture[][] = [];
  let held: string[][] | undefined;
  if (until) {
    held = [];
    void until.then(() => {
      const waiting = (held as string[][]).slice(-KEEP_SETS);
      held = undefined;
      waiting.forEach((srcs) => prepareNow(srcs));
    });
  }
  const prepare = (srcs: string[]) => {
    if (held) return void held.push(srcs);
    prepareNow(srcs);
  };
  const prepareNow = (srcs: string[]) => {
    const set = srcs.map((src) => {
      const texture = textures.createTexture('ImageTexture', { src });
      texture.preventCleanup = true;
      if (texture.state !== 'loaded' && texture.state !== 'loading') {
        ahead?.add(src);
        void textures.loadTexture(texture);
      }
      return texture;
    });
    sets.push(set);
    while (sets.length > KEEP_SETS) for (const old of sets.shift() as PreparedTexture[]) if (!sets.some((s) => s.includes(old))) old.preventCleanup = false;
  };
  return Object.assign(prepare, { ready: (src: string) => textures.createTexture('ImageTexture', { src }).state === 'loaded' });
}

/** What the renderer is loading: images being read and decoded, and those waiting to go to the GPU. */
export interface LoadingTextures {
  pendingLoads?: number;
  uploadTextureQueue?: { size: number };
}

/** How often, and for how long at most, `settled` looks. */
export const SETTLE_LOOK_MS = 100;
export const SETTLE_MAX_MS = 4000;

/**
 * Resolves once the renderer has nothing left to load, looked at from `frames` frames on (by then the
 * screen's nodes have asked for their pictures), or after SETTLE_MAX_MS at most.
 */
export function settled(textures: LoadingTextures | undefined, frame: (f: () => void) => unknown, later: (f: () => void, ms: number) => unknown, frames = 2): Promise<void> {
  return new Promise((resolve) => {
    let waited = 0;
    const look = () => {
      const busy = !!textures && ((textures.pendingLoads ?? 0) > 0 || (textures.uploadTextureQueue?.size ?? 0) > 0);
      if (!busy || waited >= SETTLE_MAX_MS) return resolve();
      waited += SETTLE_LOOK_MS;
      later(look, SETTLE_LOOK_MS);
    };
    const count = (left: number) => (left === 0 ? look() : frame(() => count(left - 1)));
    count(frames);
  });
}
