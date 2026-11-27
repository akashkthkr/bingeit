import { describe, expect, it } from 'vitest';
import { languageName } from './languages';

describe('languageName', () => {
  it('names two- and three-letter codes, and falls back to the code', () => {
    expect(languageName('eng')).toBe('English');
    expect(languageName('FR')).toBe('French');
    expect(languageName('xx')).toBe('xx');
    expect(languageName('')).toBe('Unknown');
  });

  it('names the codes subtitle sites send: bibliographic forms and their own', () => {
    expect(['bul', 'slo', 'slv', 'rum', 'gre', 'heb', 'fin', 'dan', 'nor', 'hrv', 'scc', 'ind', 'vie', 'per', 'tha'].map(languageName)).toEqual([
      'Bulgarian', 'Slovak', 'Slovenian', 'Romanian', 'Greek', 'Hebrew', 'Finnish', 'Danish', 'Norwegian', 'Croatian', 'Serbian', 'Indonesian', 'Vietnamese', 'Persian', 'Thai',
    ]);
    expect(languageName('pob')).toBe('Portuguese (Brazil)');
    expect(languageName('zht')).toBe('Chinese (Traditional)');
  });
});
