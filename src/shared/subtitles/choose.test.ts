import { describe, expect, it } from 'vitest';
import type { Subtitle } from '../catalog/catalog';
import { chooseSubtitle, subtitleChoices } from './choose';

const sub = (id: string, release?: string, format?: string, lang = 'eng'): Subtitle => ({ id, lang, url: `u${id}`, ...(release ? { release } : {}), ...(format ? { format } : {}) });

describe('chooseSubtitle', () => {
  it('picks the English subtitle timed against the closest release', () => {
    const subs = [
      sub('cam', 'Inception.2010.CAM.Xvid-LKRG', 'Cam'),
      sub('web', 'Inception.2010.720p.WEB-DL', 'Web'),
      sub('bd', 'Inception.2010.1080p.BluRay.x264-SPARKS', 'BluRay'),
      sub('fr', 'Inception.2010.1080p.BluRay.x264-SPARKS', 'BluRay', 'fre'),
    ];
    expect(chooseSubtitle(subs, 'Inception 2010 1080p BluRay x264 SPARKS')?.id).toBe('bd');
    expect(chooseSubtitle(subs, 'Inception.2010.WEBRip.720p')?.id).toBe('web');
  });

  it('avoids subtitles timed for camera recordings when anything else exists', () => {
    expect(chooseSubtitle([sub('cam', 'X.CAM', 'Cam'), sub('ts', 'X.TS', 'Telesync'), sub('plain')], 'X 1080p')?.id).toBe('plain');
    expect(chooseSubtitle([sub('cam', 'X.CAM', 'Cam')], 'X 1080p')?.id).toBe('cam');
  });

  it('returns nothing without an English subtitle', () => {
    expect(chooseSubtitle([sub('fr', undefined, undefined, 'fre')], 'X')).toBeUndefined();
  });
});

describe('subtitleChoices', () => {
  it('offers the best English first, a few more English, then one per other language', () => {
    const subs = [
      sub('cam', 'X.CAM', 'Cam'),
      sub('bd', 'X.1080p.BluRay', 'BluRay'),
      sub('fr1', undefined, undefined, 'fre'),
      sub('fr2', undefined, undefined, 'fre'),
      sub('es', undefined, undefined, 'spa'),
      sub('web', 'X.WEB', 'Web'),
    ];
    expect(subtitleChoices(subs, 'X 1080p BluRay').map((c) => [c.subtitle.id, c.label])).toEqual([
      ['bd', 'English · BluRay'],
      ['cam', 'English · Cam'],
      ['web', 'English · Web'],
      ['fr1', 'French'],
      ['es', 'Spanish'],
    ]);
    expect(subtitleChoices(subs, 'X', 2)).toHaveLength(2);
  });

  it('works without any English subtitle, and labels English without a format plainly', () => {
    expect(subtitleChoices([sub('fr', undefined, undefined, 'fre')], 'X').map((c) => c.label)).toEqual(['French']);
    expect(subtitleChoices([sub('plain')], 'X').map((c) => c.label)).toEqual(['English']);
  });

  it('numbers choices that would read the same, so each line can be told apart', () => {
    const subs = [sub('a', 'X.BluRay', 'BluRay'), sub('b', 'Y.BluRay', 'BluRay'), sub('c', 'Z.BluRay', 'BluRay'), sub('w', 'X.WEB', 'Web')];
    expect(subtitleChoices(subs, 'X BluRay').map((c) => c.label)).toEqual(['English · BluRay', 'English · BluRay 2', 'English · BluRay 3', 'English · Web']);
  });
});
