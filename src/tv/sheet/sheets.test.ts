import { describe, expect, it } from 'vitest';
import type { SheetAsk } from '../../shared/host-protocol';
import { createSheets } from './sheets';

const genre: SheetAsk = { title: 'Genre', sub: 'Pick one.', options: [{ value: null, label: 'All genres' }, { value: 'Drama', label: 'Drama' }], current: null };
const versions: SheetAsk = { title: 'Versions', sub: '', options: [{ value: 0, label: 'Best automatically' }], current: 0 };

describe('the sheets the worker\'s screens have open', () => {
  it('keeps a screen\'s sheet open until it is answered, with the choice picked or without one', async () => {
    const sheets = createSheets();
    expect([sheets.open(), sheets.of('movies')]).toEqual([[], undefined]);
    const first = sheets.ask('movies', genre);
    expect(sheets.open()).toEqual([{ owner: 'movies', sheet: genre, answer: expect.any(Function) }]);
    expect(sheets.of('movies')?.sheet).toBe(genre);
    expect(sheets.of('tv')).toBeUndefined();
    sheets.of('movies')?.answer({ picked: 'Drama' });
    expect(await first).toEqual({ picked: 'Drama' });
    expect(sheets.open()).toEqual([]);
    const second = sheets.ask('movies', genre);
    sheets.of('movies')?.answer(); // closed without a choice
    expect(await second).toBeUndefined();
    expect(sheets.of('movies')).toBeUndefined();
  });

  it('keeps each screen\'s own, and closes one with its screen', async () => {
    const sheets = createSheets();
    const tab = sheets.ask('movies', genre);
    const title = sheets.ask('title-1', versions);
    expect(sheets.open().map((asked) => asked.owner)).toEqual(['movies', 'title-1']);
    sheets.close('title-1'); // the page dropped the title's page
    expect(await title).toBeUndefined();
    expect(sheets.open().map((asked) => asked.owner)).toEqual(['movies']);
    sheets.close('title-1'); // none open: nothing to close
    // A screen has one sheet: asking again closes the first unanswered.
    const again = sheets.ask('movies', versions);
    expect(await tab).toBeUndefined();
    expect(sheets.open().map((asked) => asked.sheet)).toEqual([versions]);
    sheets.of('movies')?.answer({ picked: 0 });
    expect(await again).toEqual({ picked: 0 });
  });
});
