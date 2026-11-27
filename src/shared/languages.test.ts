import { describe, expect, it } from 'vitest';
import { languageName } from './languages';

describe('languageName', () => {
  it('names two- and three-letter codes, and falls back to the code', () => {
    expect(languageName('eng')).toBe('English');
    expect(languageName('FR')).toBe('French');
    expect(languageName('xx')).toBe('xx');
    expect(languageName('')).toBe('Unknown');
  });
});
