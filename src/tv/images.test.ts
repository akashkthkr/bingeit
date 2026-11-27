import { describe, expect, it } from 'vitest';
import { imageSource } from './images';

describe('imageSource', () => {
  it('reads images directly on the TV, and through the engine in a desktop browser', () => {
    expect(imageSource(false)('https://images.metahub.space/a?b')).toBe('https://images.metahub.space/a?b');
    expect(imageSource(true)('https://images.metahub.space/a?b')).toBe('http://127.0.0.1:8642/img?u=https%3A%2F%2Fimages.metahub.space%2Fa%3Fb');
  });
});
