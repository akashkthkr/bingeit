import { describe, expect, it, vi } from 'vitest';
import { registerFonts } from './fonts';

describe('registerFonts', () => {
  it('adds each font with the weights its file covers, and skips one that fails to load', async () => {
    const add = vi.fn();
    const made: Array<[string, string, FontFaceDescriptors]> = [];
    await registerFonts({ add }, { Manrope: 'blob:m', Broken: 'blob:b', Plain: 'blob:p' }, { Manrope: '400 800' }, (family, source, descriptors) => {
      made.push([family, source, descriptors]);
      return { load: () => (family === 'Broken' ? Promise.reject(new Error('404')) : Promise.resolve({ family } as FontFace)) };
    });
    expect(made).toEqual([
      ['Manrope', 'url(blob:m)', { weight: '400 800' }],
      ['Broken', 'url(blob:b)', { weight: 'normal' }],
      ['Plain', 'url(blob:p)', { weight: 'normal' }],
    ]);
    expect(add.mock.calls.map(([f]) => f.family)).toEqual(['Manrope', 'Plain']);
    await expect(registerFonts(undefined, { Manrope: 'blob:m' }, {}, () => ({ load: () => Promise.resolve({} as FontFace) }))).resolves.toBeUndefined();
  });

  it('makes real font faces by default', async () => {
    const add = vi.fn();
    class FakeFace {
      constructor(
        readonly family: string,
        readonly source: string,
        readonly descriptors: FontFaceDescriptors,
      ) {}
      load() {
        return Promise.resolve(this);
      }
    }
    vi.stubGlobal('FontFace', FakeFace);
    await registerFonts({ add }, { Manrope: 'blob:m' }, { Manrope: '400 800' });
    vi.unstubAllGlobals();
    expect(add.mock.calls[0]?.[0]).toEqual(new FakeFace('Manrope', 'url(blob:m)', { weight: '400 800' }));
  });

  it('adds the cuts at one optical size each, of the families it has', async () => {
    const add = vi.fn();
    const made: Array<[string, string, FontFaceDescriptors]> = [];
    const make = (family: string, source: string, descriptors: FontFaceDescriptors) => (made.push([family, source, descriptors]), { load: () => Promise.resolve({ family } as FontFace) });
    const sized = [{ family: 'Bricolage Grotesque', name: 'Bricolage Grotesque opsz 40', opsz: 40 }, { family: 'Plain', name: 'Plain opsz 9', opsz: 9 }, { family: 'Missing', name: 'Missing opsz 9', opsz: 9 }];
    await registerFonts({ add }, { 'Bricolage Grotesque': 'blob:b', Plain: 'blob:p' }, { 'Bricolage Grotesque': '600 800' }, make, sized);
    expect(made.slice(2)).toEqual([
      ['Bricolage Grotesque opsz 40', 'url(blob:b)', { weight: '600 800', variationSettings: '"opsz" 40' }],
      ['Plain opsz 9', 'url(blob:p)', { weight: 'normal', variationSettings: '"opsz" 9' }],
    ]);
  });
});
