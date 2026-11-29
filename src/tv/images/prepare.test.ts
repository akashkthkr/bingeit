import { describe, expect, it } from 'vitest';
import { SETTLE_LOOK_MS, SETTLE_MAX_MS, createPreparer, settled, type PreparedTexture } from './prepare';

describe('createPreparer', () => {
  it('loads what is not loaded yet, keeps the last two sets, and lets older ones go', () => {
    const made = new Map<string, PreparedTexture>();
    const loaded: string[] = [];
    const ahead = new Set<string>();
    const prepare = createPreparer(
      {
        createTexture: (_type, { src }) => {
          let t = made.get(src);
          if (!t) made.set(src, (t = { state: src.startsWith('ready') ? 'loaded' : src.startsWith('busy') ? 'loading' : 'initial', preventCleanup: false }));
          return t;
        },
        loadTexture: (t) => loaded.push([...made].find(([, v]) => v === t)?.[0] as string),
      },
      undefined,
      ahead,
    );
    prepare(['a', 'ready-b', 'busy-c']);
    expect([...ahead]).toEqual(['a']); // what it starts loading is marked as readied ahead: the image thread takes it in its turn
    prepare(['d', 'a']);
    expect(loaded).toEqual(['a', 'd', 'a']);
    expect(made.get('a')?.preventCleanup).toBe(true);
    prepare(['e']); // the first set goes, but 'a' is still wanted by the second
    expect(made.get('ready-b')?.preventCleanup).toBe(false);
    expect(made.get('a')?.preventCleanup).toBe(true);
    prepare(['f']);
    expect(made.get('a')?.preventCleanup).toBe(false);
    // It knows what is on the GPU already.
    expect([prepare.ready('ready-b'), prepare.ready('a'), prepare.ready('never-asked')]).toEqual([true, false, false]);
  });

  it('holds what it is asked to ready until it may, then readies the latest sets', async () => {
    const loaded: string[] = [];
    let may: () => void = () => {};
    const until = new Promise<void>((resolve) => (may = resolve));
    const prepare = createPreparer({ createTexture: (_type, { src }) => ({ state: 'initial', preventCleanup: false, src }) as PreparedTexture, loadTexture: (t) => void loaded.push((t as PreparedTexture & { src: string }).src) }, until);
    prepare(['old']);
    prepare(['a']);
    prepare(['b']);
    expect(loaded).toEqual([]);
    may();
    await until;
    await Promise.resolve();
    expect(loaded).toEqual(['a', 'b']); // the oldest set was overtaken while held
    prepare(['c']);
    expect(loaded).toEqual(['a', 'b', 'c']);
  });

  it('does nothing without textures (the DOM renderer)', () => {
    const prepare = createPreparer(undefined);
    expect(() => prepare(['a'])).not.toThrow();
    expect(prepare.ready('a')).toBe(false);
  });
});

describe('settled', () => {
  const run = (textures: Parameters<typeof settled>[0]) => {
    const frames: Array<() => void> = [];
    const timers: Array<[() => void, number]> = [];
    let done = false;
    void settled(textures, (f) => frames.push(f), (f, ms) => timers.push([f, ms])).then(() => (done = true));
    return { frames, timers, done: () => done };
  };

  it('looks once the screen has asked for its pictures, and waits while any load', async () => {
    const textures = { pendingLoads: 2, uploadTextureQueue: { size: 0 } };
    const { frames, timers, done } = run(textures);
    frames.shift()?.();
    frames.shift()?.(); // two frames on
    expect(timers.map(([, ms]) => ms)).toEqual([SETTLE_LOOK_MS]);
    textures.pendingLoads = 0;
    textures.uploadTextureQueue.size = 1; // read, not yet on the GPU
    timers.shift()?.[0]();
    textures.uploadTextureQueue.size = 0;
    timers.shift()?.[0]();
    await Promise.resolve();
    expect(done()).toBe(true);
  });

  it('gives up waiting after SETTLE_MAX_MS, and needs nothing to look at', async () => {
    const busy = run({ pendingLoads: 1 });
    busy.frames.shift()?.();
    busy.frames.shift()?.();
    for (let i = 0; i < SETTLE_MAX_MS / SETTLE_LOOK_MS; i++) busy.timers.shift()?.[0]();
    await Promise.resolve();
    expect(busy.done()).toBe(true);
    const none = run(undefined);
    none.frames.shift()?.();
    none.frames.shift()?.();
    await Promise.resolve();
    expect(none.done()).toBe(true);
    const empty = run({});
    empty.frames.shift()?.();
    empty.frames.shift()?.();
    await Promise.resolve();
    expect(empty.done()).toBe(true);
  });
});
