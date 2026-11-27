import { describe, expect, it, vi } from 'vitest';
import { loadSubtitles } from './load';

describe('loadSubtitles', () => {
  const srt = '1\n00:00:01,000 --> 00:00:02,000\nHi\n';
  it('fetches and parses the best English subtitle', async () => {
    const catalog = { subtitles: vi.fn(() => Promise.resolve([{ id: '1', lang: 'eng', url: 'https://s/1' }])) };
    const fetchText = vi.fn(() => Promise.resolve(srt));
    expect(await loadSubtitles(catalog, { kind: 'movie', id: 'tt1' }, 'R', fetchText)).toEqual([{ start: 1000, end: 2000, text: 'Hi' }]);
    expect(fetchText).toHaveBeenCalledWith('https://s/1');
  });

  it('gives undefined without an English subtitle or with an empty file', async () => {
    expect(await loadSubtitles({ subtitles: () => Promise.resolve([]) }, { kind: 'movie', id: 'x' }, 'R', vi.fn())).toBeUndefined();
    const one = { subtitles: () => Promise.resolve([{ id: '1', lang: 'eng', url: 'u' }]) };
    expect(await loadSubtitles(one, { kind: 'movie', id: 'x' }, 'R', () => Promise.resolve('garbage'))).toBeUndefined();
  });
});
