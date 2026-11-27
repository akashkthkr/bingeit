import { describe, expect, it } from 'vitest';
import { TYPE } from '../ui/design/tokens';
import { textStyle } from './text';

describe('textStyle', () => {
  it('gives the renderer the family, size, spacing, and the weight inside the style', () => {
    expect(textStyle(TYPE.title)).toEqual({ fontFamily: 'Bricolage Grotesque', fontSize: 80, fontStyle: 'normal 800', letterSpacing: -2 });
  });
});
