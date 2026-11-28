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

export function createPreparer(textures: TextureManagerLike | undefined): Preparer {
  // The DOM renderer (under test) has no textures: nothing to ready, nothing ready.
  if (!textures) return Object.assign(() => {}, { ready: () => false });
  const sets: PreparedTexture[][] = [];
  const prepare = (srcs: string[]) => {
    const set = srcs.map((src) => {
      const texture = textures.createTexture('ImageTexture', { src });
      texture.preventCleanup = true;
      if (texture.state !== 'loaded' && texture.state !== 'loading') void textures.loadTexture(texture);
      return texture;
    });
    sets.push(set);
    while (sets.length > KEEP_SETS) for (const old of sets.shift() as PreparedTexture[]) if (!sets.some((s) => s.includes(old))) old.preventCleanup = false;
  };
  return Object.assign(prepare, { ready: (src: string) => textures.createTexture('ImageTexture', { src }).state === 'loaded' });
}
