import { describe, expect, it } from 'vitest';
import { smallBackdrop } from './backdrop';

describe('smallBackdrop', () => {
  it('names the small version of a backdrop', () => {
    expect(smallBackdrop('https://images.metahub.space/background/medium/tt0111161/img')).toBe('https://images.metahub.space/background/small/tt0111161/img');
    expect(smallBackdrop('https://images.metahub.space/background/large/tt0111161/img')).toBe('https://images.metahub.space/background/small/tt0111161/img');
  });

  it('has none for other hosts, other images, or no backdrop', () => {
    expect(smallBackdrop('https://media.kitsu.app/anime/1/cover_image/large.jpg')).toBeUndefined();
    expect(smallBackdrop('https://images.metahub.space/poster/medium/tt0111161/img')).toBeUndefined();
    expect(smallBackdrop(undefined)).toBeUndefined();
  });
});
