import { describe, expect, it } from 'vitest';
import type { Subtitle } from '../catalog/catalog';
import { chooseSubtitle } from './choose';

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
