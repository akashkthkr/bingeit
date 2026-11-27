import { describe, expect, it, vi } from 'vitest';
import { findFreeStreams } from './free';

const search = (docs: unknown[]) => ({ response: { docs } });
const file = (name: string, height: number, sizeMb: number, format = 'h.264 MPEG4') => ({ name, format, height: String(height), size: String(sizeMb * 1048576) });

function fake(routes: Record<string, unknown>) {
  return vi.fn((url: string) => {
    const key = Object.keys(routes).find((k) => url.includes(k));
    return key ? Promise.resolve(routes[key]) : Promise.reject(new Error(`no route ${url}`));
  });
}

describe('findFreeStreams (Internet Archive)', () => {
  it('finds the public-domain film by title and year and lists its HD files, best first', async () => {
    const fetchJson = fake({
      advancedsearch: search([
        { identifier: 'other', title: 'Night of the Living Dead 1990 remake', year: 1990 },
        { identifier: 'notld', title: 'Night of the Living Dead', year: 1968 },
      ]),
      'metadata/notld': {
        metadata: { licenseurl: 'http://creativecommons.org/licenses/publicdomain/' },
        files: [
          file('NOTLD_PS3.mp4', 1080, 1776),
          file('NOTLD_720p.mkv', 720, 8648),
          file('NOTLD.mp4', 360, 597, 'h.264'),
          file('NOTLD.ogv', 304, 425, 'Ogg Video'),
          { name: 'NOTLD_thumbs.jpg', format: 'JPEG' },
          { name: 'NOTLD_unknown.mp4' },
        ],
      },
    });
    const found = await findFreeStreams({ name: 'Night of the Living Dead', year: '1968' }, fetchJson);
    expect(found).toEqual([
      { url: 'https://archive.org/download/notld/NOTLD_PS3.mp4', height: 1080, sizeBytes: 1776 * 1048576, source: 'Internet Archive', license: 'Public domain' },
      { url: 'https://archive.org/download/notld/NOTLD_720p.mkv', height: 720, sizeBytes: 8648 * 1048576, source: 'Internet Archive', license: 'Public domain' },
    ]);
    const query = decodeURIComponent((fetchJson.mock.calls[0] as [string])[0]);
    expect(query).toContain('title:("Night of the Living Dead")');
    expect(query).toContain('collection:(feature_films)');
    expect(query).toContain('year:[1967 TO 1969]');
  });

  it('finds nothing for a title it does not hold, a year-less title, or only SD files', async () => {
    expect(await findFreeStreams({ name: 'Inception', year: '2010' }, fake({ advancedsearch: search([]) }))).toEqual([]);
    expect(await findFreeStreams({ name: 'X' }, vi.fn())).toEqual([]);
    const sdOnly = fake({ advancedsearch: search([{ identifier: 'a', title: 'X', year: 1950 }]), 'metadata/a': { metadata: {}, files: [file('a.mp4', 480, 500)] } });
    expect(await findFreeStreams({ name: 'X', year: '1950' }, sdOnly)).toEqual([]);
  });

  it('treats an unknown licence plainly and never throws', async () => {
    const plain = fake({ advancedsearch: search([{ identifier: 'b', title: 'Y', year: 1940 }]), 'metadata/b': { metadata: {}, files: [file('big.mp4', 1080, 900), file('small.mp4', 1080, 400)] } });
    const found = await findFreeStreams({ name: 'Y', year: '1940-1941' }, plain);
    expect(found[0]).toMatchObject({ license: 'Free to watch', url: 'https://archive.org/download/b/small.mp4' }); // same quality: the smaller file
    expect(await findFreeStreams({ name: 'Y', year: '1940' }, vi.fn(() => Promise.reject(new Error('offline'))))).toEqual([]);
  });
});
