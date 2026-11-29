import { describe, expect, it } from 'vitest';
import { SMALL_BACKDROP } from '../home/Wide';
import { SMALL_UPLOAD_PIXELS, gentleUploads, type UploadingManager } from './upload-policy';

type Tex = { name: string; textureData?: { data: { width: number; height: number } } };
const tex = (name: string, w: number, h: number): Tex => ({ name, textureData: { data: { width: w, height: h } } });

describe('gentleUploads', () => {
  it('lets a widened tile\'s small backdrop go while something moves: under a held key nothing is ever still', () => {
    expect(SMALL_BACKDROP[0] * SMALL_BACKDROP[1]).toBeLessThanOrEqual(SMALL_UPLOAD_PIXELS);
  });

  it('uploads the first texture up to a poster\'s size while moving, keeping bigger ones for a still frame', () => {
    const queue: Tex[] = [tex('hero', 750, 422), tex('poster', 300, 450), tex('later', 300, 450), { name: 'unknown' }];
    const uploaded: string[] = [];
    const manager: UploadingManager = {
      initialized: true,
      uploadTextureQueue: { shift: () => queue.shift(), add: (t) => void queue.push(t as Tex) },
      processOne: () => 0,
      uploadQueued: (t) => (uploaded.push((t as { name: string }).name), 1),
    };
    gentleUploads(manager);
    expect(manager.processOne()).toBe(1);
    expect(uploaded).toEqual(['poster']);
    expect(queue.map((t) => t.name)).toEqual(['later', 'unknown', 'hero']);
    manager.processOne();
    manager.processOne();
    expect(uploaded).toEqual(['poster', 'later', 'unknown']);
    expect(manager.processOne()).toBe(0); // only the hero's piece is left: it waits
    expect(queue.map((t) => t.name)).toEqual(['hero']);
    manager.initialized = false;
    expect(manager.processOne()).toBe(0);
    gentleUploads(undefined);
  });
});
