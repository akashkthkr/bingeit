// Which textures may go to the GPU while something moves. Lightning uploads one texture per frame while
// animating; on the TV a 750x422 piece takes 4-13 ms of the frame and a poster 2-4 ms. While anything
// moves, only textures up to a poster's size go; bigger ones wait for a still frame, where Lightning
// uploads within its time budget.

export const SMALL_UPLOAD_PIXELS = 300 * 450;

interface QueuedTexture {
  textureData?: { data?: { width: number; height: number } | null } | null;
}

export interface UploadingManager {
  initialized: boolean;
  uploadTextureQueue: { shift(): QueuedTexture | undefined; add(texture: QueuedTexture): void };
  processOne(): number;
  uploadQueued(texture: QueuedTexture): number;
}

const pixels = (t: QueuedTexture) => (t.textureData?.data ? t.textureData.data.width * t.textureData.data.height : 0);

export function gentleUploads(manager: UploadingManager | undefined): void {
  // The DOM renderer (under test) uploads nothing.
  if (!manager) return;
  manager.processOne = () => {
    if (!manager.initialized) return 0;
    const queue = manager.uploadTextureQueue;
    const held: QueuedTexture[] = [];
    let uploaded = 0;
    for (let t = queue.shift(); t !== undefined; t = queue.shift()) {
      if (pixels(t) <= SMALL_UPLOAD_PIXELS) {
        uploaded = manager.uploadQueued(t);
        break;
      }
      held.push(t);
    }
    for (const t of held) queue.add(t);
    return uploaded;
  };
}
