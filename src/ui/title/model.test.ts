import { describe, expect, it } from 'vitest';
import type { Episode, TitleDetail } from '../../shared/catalog/catalog';
import type { StreamOption } from '../../shared/catalog/streams';
import { crewOf, health, seasonName, seasonsOf, sectionsOf, sizeText, unplayable, versionOptions, watched } from './model';

const detail = (extra: Partial<TitleDetail> = {}): TitleDetail => ({ id: 'tt1', kind: 'movie', name: 'T', genres: [], cast: [], episodes: [], ...extra });
const ep = (season: number, episode: number): Episode => ({ id: `x:${season}:${episode}`, season, episode, name: `E${episode}` });
const s = (extra: Partial<StreamOption> = {}): StreamOption => ({ infoHash: 'h', quality: '1080p', height: 1080, seeds: 120, release: 'R', ...extra });

describe('title page model', () => {
  it('has sections for what the title has', () => {
    expect(sectionsOf(detail())).toEqual(['info', 'more']);
    expect(sectionsOf(detail({ episodes: [ep(1, 1)], cast: ['A'] }))).toEqual(['info', 'seasons', 'episodes', 'cast', 'more']);
    expect(sectionsOf(detail({ director: ['D'] }))).toEqual(['info', 'cast', 'more']);
  });

  it('orders seasons with specials last, and names them', () => {
    expect(seasonsOf([ep(2, 1), ep(0, 1), ep(1, 1), ep(1, 2)])).toEqual([1, 2, 0]);
    expect([seasonName(0), seasonName(3)]).toEqual(['Specials', 'Season 3']);
  });

  it('counts episodes before the one being watched as watched, never specials', () => {
    const at = { season: 2, episode: 3 };
    expect([watched(ep(1, 9), at), watched(ep(2, 2), at), watched(ep(2, 3), at), watched(ep(3, 1), at), watched(ep(0, 1), at), watched(ep(1, 1), undefined)]).toEqual([true, true, false, false, false, false]);
  });

  it('lists directors first, then the cast', () => {
    expect(crewOf(detail({ director: ['D1', 'D2', 'D3'], cast: Array.from({ length: 12 }, (_, i) => `A${i}`) })).map((p) => `${p.role}:${p.name}`)).toEqual([
      'Director:D1', 'Director:D2', ...Array.from({ length: 10 }, (_, i) => `Actor:A${i}`),
    ]);
    expect(crewOf(detail())).toEqual([]);
  });

  it('rates how well a version is shared', () => {
    expect([health(500), health(200), health(60), health(10), health(3)]).toEqual([4, 4, 3, 2, 1]);
  });

  it('says why this TV cannot play a version', () => {
    expect(unplayable(s({ audio: 'dts' }))).toContain('DTS');
    expect(unplayable(s({ audio: 'truehd' }))).toContain('TrueHD');
    expect(unplayable(s({ hdr: 'dv' }))).toContain('Dolby Vision');
    expect(unplayable(s({ english: false, languages: ['PL'] }))).toBe('No English audio (PL)');
    expect(unplayable(s({ english: false }))).toBe('No English audio');
    expect(unplayable(s({ audio: 'eac3' }))).toBeUndefined();
    expect([sizeText(2.25 * 1024 ** 3), sizeText(830 * 1024 ** 2)]).toEqual(['2.3 GB', '830 MB']);
  });

  it('offers Best automatically, free copies, then each version, the unplayable ones off', () => {
    const options = versionOptions(
      [{ url: 'u', height: 1080, sizeBytes: 1, source: 'Internet Archive', license: 'Public domain' }],
      [s({ quality: '2160p', hdr: 'hdr10', sizeBytes: 15 * 1024 ** 3, seeds: 80 }), s({ quality: 'unknown', seeds: 3 }), s({ hdr: 'dv' })],
    );
    expect(options.map((o) => [o.label, o.sub, o.detail, o.dots, o.off])).toEqual([
      ['Best automatically', 'Tries the top versions at once and keeps the best one that streams smoothly', undefined, undefined, undefined],
      ['Free 1080p · Internet Archive', 'Public domain', 'Plays at once', undefined, undefined],
      ['2160p · HDR10', undefined, '15.0 GB · 80 sharing', 3, undefined],
      ['Unknown quality', undefined, '3 sharing', 1, undefined],
      ['1080p · Dolby Vision', undefined, '120 sharing', 3, 'Dolby Vision only: wrong colours on this TV'],
    ]);
    expect(options.map((o) => o.value.kind)).toEqual(['auto', 'free', 'torrent', 'torrent', 'torrent']);
  });
});
