import { describe, expect, it, vi } from 'vitest';
import { subtitleMenu } from './load';

describe('subtitleMenu', () => {
  it('lists the menu labels, then loads and parses the one picked', async () => {
    const catalog = {
      subtitles: vi.fn(() =>
        Promise.resolve([
          { id: '1', lang: 'eng', url: 'https://s/1', format: 'BluRay' },
          { id: '2', lang: 'fre', url: 'https://s/2' },
        ]),
      ),
    };
    const fetchText = vi.fn((url: string) => Promise.resolve(`1\n00:00:01,000 --> 00:00:02,000\n${url}\n`));
    const menu = subtitleMenu(catalog, { kind: 'movie', id: 'tt1' }, 'R', fetchText);
    expect(await menu.choices()).toEqual(['English · BluRay', 'French']);
    expect(await menu.load(1)).toEqual([{ start: 1000, end: 2000, text: 'https://s/2' }]);
    expect(catalog.subtitles).toHaveBeenCalledWith({ kind: 'movie', id: 'tt1' });
  });
});
