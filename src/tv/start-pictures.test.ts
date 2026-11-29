import { describe, expect, it, vi } from 'vitest';
import { rankKey } from './home/rank';
import { LOGO_KEY, SEARCH_MARK_KEY } from './shell/drawn';
import { startPictures } from './start-pictures';

describe('startPictures', () => {
  it('makes the ranks\', the logo\'s and the Search icon\'s textures under their keys, holds them, and lets them go', () => {
    const made: Array<{ key: string; owner: ReturnType<typeof vi.fn> }> = [];
    const release = startPictures(({ key }) => {
      const owner = vi.fn();
      made.push({ key, owner });
      return { setRenderableOwner: owner };
    });
    expect(made.map((m) => m.key)).toEqual([...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(rankKey), LOGO_KEY, SEARCH_MARK_KEY]);
    expect(made.every((m) => m.owner.mock.calls[0]?.[1] === true)).toBe(true);
    release();
    expect(made.every((m) => m.owner.mock.calls[1]?.[1] === false)).toBe(true);
  });
});
