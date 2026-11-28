import { describe, expect, it } from 'vitest';
import { CHARSET, inAtlas } from './charset';

describe('the atlases\' characters', () => {
  it('hold Western and Central European text and typographic punctuation', () => {
    expect(CHARSET.length).toBe(95 + 224 + 21);
    expect(inAtlas('Amélie — “Le Fabuleux Destin”… ★ 8.3 · Łódź ✓ ＋ ♥ ♡')).toBe(true);
    expect(inAtlas('two\nlines')).toBe(true);
  });

  it('send anything else to the canvas', () => {
    expect(inAtlas('進撃の巨人')).toBe(false);
    expect(inAtlas('Ελληνικά')).toBe(false);
  });
});
