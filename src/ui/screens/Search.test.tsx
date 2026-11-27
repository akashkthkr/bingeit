import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Row, TitleCard } from '../../shared/catalog/catalog';
import { Search } from './Search';

const card = (id: string, kind: TitleCard['kind'] = 'movie'): TitleCard => ({ id, kind, name: `Title ${id}`, poster: `p/${id}` });
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode }));
const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
const query = () => screen.getByTestId('query').textContent;
const header = () => document.querySelector('.search-header')?.textContent;
const focusedKey = () => document.querySelector('.key.focused')?.textContent;
const focusedResult = () => screen.getAllByTestId('result').findIndex((r) => r.classList.contains('focused'));
const times = (n: number, key: number) => {
  for (let i = 0; i < n; i++) press(key);
};
const rows: Row[] = [
  { title: 'Popular movies', items: [card('m1'), card('m2')] },
  { title: 'Popular series', items: [card('s1', 'series')] },
  { title: 'Ignored', items: [card('x')] },
];

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function mount(search = vi.fn((_q: string) => Promise.resolve<TitleCard[]>([])), loadRows = vi.fn(() => Promise.resolve(rows)), onOpen = vi.fn(), onBack = vi.fn()) {
  render(() => <Search catalog={{ search, rows: loadRows }} onOpen={onOpen} onBack={onBack} />);
  return { search, onOpen, onBack };
}

describe('Search', () => {
  it('shows what is popular before anything is typed', async () => {
    mount();
    await vi.advanceTimersByTimeAsync(0);
    expect(header()).toBe('Popular right now');
    expect(screen.getAllByTestId('result').map((r) => r.textContent)).toEqual(['Movie', 'Movie', 'Series']);
    expect(document.querySelector('.search-placeholder')).toBeTruthy();
  });

  it('types on a six-column keyboard, so every letter is a few presses away', async () => {
    const { search } = mount(vi.fn((_q: string) => Promise.resolve([card('d1'), card('d2', 'series')])));
    await vi.advanceTimersByTimeAsync(0);
    expect(focusedKey()).toBe('a');
    times(3, RIGHT);
    press(OK); // d
    times(3, DOWN);
    press(LEFT);
    expect(focusedKey()).toBe('u');
    press(OK); // u
    press(UP);
    press(LEFT);
    press(OK); // n
    times(2, UP);
    times(3, RIGHT);
    press(OK); // e
    expect(query()).toBe('dune');
    expect(search).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(400);
    expect(search).toHaveBeenLastCalledWith('dune');
    expect(header()).toBe('Results for “dune” · 2 titles');
  });

  it('has digits, then space, delete and clear in a row of wide keys', async () => {
    mount();
    times(5, DOWN); // 5 6 7 8 9 0
    times(5, RIGHT);
    press(OK); // 0
    press(DOWN); // the action row: the last column lands on Clear
    expect(focusedKey()).toBe('Clear');
    times(2, LEFT);
    press(OK); // space
    press(RIGHT);
    press(OK); // delete
    press(OK); // delete
    press(OK); // deleting nothing
    expect(query()).toBe('');
    press(UP);
    press(OK); // from Delete, up lands on 7 or 8
    press(DOWN);
    press(RIGHT);
    press(RIGHT); // stays on the last key
    press(OK);
    expect(query()).toBe('');
    press(DOWN); // already the bottom row
    expect(focusedKey()).toBe('Clear');
  });

  it('moves right off the keyboard into the results, around the grid, and back', async () => {
    const found = Array.from({ length: 12 }, (_, i) => card(String(i)));
    const { onOpen } = mount(vi.fn(() => Promise.resolve(found)));
    press(OK); // a
    await vi.advanceTimersByTimeAsync(400);
    times(6, RIGHT); // to the keyboard's edge, and off it
    expect(focusedResult()).toBe(0);
    expect(document.querySelector('.caret')?.classList.contains('idle')).toBe(true);
    times(5, RIGHT); // stops at the row's end
    expect(focusedResult()).toBe(4);
    press(DOWN);
    expect(focusedResult()).toBe(9);
    press(DOWN); // nothing below in the last row (results 10 and 11 only)
    expect(focusedResult()).toBe(9);
    expect((document.querySelector('.results') as HTMLElement).style.transform).toBe('translateY(-0px)');
    press(LEFT);
    press(DOWN);
    expect(focusedResult()).toBe(8); // still nothing below column 4
    press(UP);
    expect(focusedResult()).toBe(3);
    press(UP); // top row: stays
    expect(focusedResult()).toBe(3);
    press(OK);
    expect(onOpen).toHaveBeenCalledWith(found[3]);
    times(4, LEFT); // to the first column, then back to the keyboard where it was left
    expect(focusedKey()).toBe('f');
  });

  it('scrolls the results to keep the focused row in view', async () => {
    const found = Array.from({ length: 15 }, (_, i) => card(String(i)));
    mount(vi.fn(() => Promise.resolve(found)));
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    times(6, RIGHT);
    press(DOWN);
    press(DOWN);
    expect((document.querySelector('.results') as HTMLElement).style.transform).toBe('translateY(-372px)');
  });

  it('does not move into an empty results side', async () => {
    mount(vi.fn((_q: string) => Promise.resolve<TitleCard[]>([])), vi.fn(() => Promise.reject(new Error('offline'))));
    await vi.advanceTimersByTimeAsync(0);
    expect(header()).toBe('');
    times(8, RIGHT);
    expect(focusedKey()).toBe('f');
  });

  it('says when nothing matched or search failed, and shows only the latest answer', async () => {
    let answer: (r: TitleCard[]) => void = () => {};
    const search = vi
      .fn()
      .mockImplementationOnce(() => new Promise<TitleCard[]>((r) => (answer = r)))
      .mockImplementationOnce(() => Promise.resolve([]))
      .mockImplementationOnce(() => Promise.reject(new Error('offline')))
      .mockImplementationOnce(() => new Promise<TitleCard[]>((_r, reject) => setTimeout(() => reject(new Error('late')), 1000)))
      .mockImplementationOnce(() => Promise.resolve([card('new')]));
    mount(search);
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    expect(header()).toBe('Searching…');
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    answer([card('late')]); // an older search answering after the newer one
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.getByRole('status').textContent).toBe('Nothing found for “aa”. Try fewer letters or another title.');
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    expect(screen.getByRole('alert').textContent).toBe('Search is not available right now.');
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    press(OK); // overtakes the one that will fail late
    await vi.advanceTimersByTimeAsync(1500);
    expect(header()).toBe('Results for “aaaaa” · 1 title');
  });

  it('hands focus to the tabs with Up from the keyboard\'s top row', () => {
    const onUp = vi.fn();
    render(() => <Search catalog={{ search: vi.fn(() => Promise.resolve([])), rows: vi.fn(() => Promise.resolve(rows)) }} onOpen={() => {}} onBack={() => {}} onUp={onUp} />);
    press(DOWN);
    press(UP);
    expect(onUp).not.toHaveBeenCalled();
    press(UP);
    expect(onUp).toHaveBeenCalledTimes(1);
  });

  it('leaves with Back, and ignores keys it has no use for', () => {
    const { onBack } = mount();
    press(415);
    press(BACK);
    expect(onBack).toHaveBeenCalled();
  });
});
