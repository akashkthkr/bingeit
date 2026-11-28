import { describe, expect, it } from 'vitest';
import { createPreparer, type PreparedTexture } from './prepare';

describe('createPreparer', () => {
  it('loads what is not loaded yet, keeps the last two sets, and lets older ones go', () => {
    const made = new Map<string, PreparedTexture>();
    const loaded: string[] = [];
    const prepare = createPreparer({
      createTexture: (_type, { src }) => {
        let t = made.get(src);
        if (!t) made.set(src, (t = { state: src.startsWith('ready') ? 'loaded' : src.startsWith('busy') ? 'loading' : 'initial', preventCleanup: false }));
        return t;
      },
      loadTexture: (t) => loaded.push([...made].find(([, v]) => v === t)?.[0] as string),
    });
    prepare(['a', 'ready-b', 'busy-c']);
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

  it('does nothing without textures (the DOM renderer)', () => {
    const prepare = createPreparer(undefined);
    expect(() => prepare(['a'])).not.toThrow();
    expect(prepare.ready('a')).toBe(false);
  });
});
