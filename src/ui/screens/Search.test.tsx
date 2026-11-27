import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TitleCard } from '../../shared/catalog/catalog';
import { Search } from './Search';

const card = (id: string, kind: TitleCard['kind'] = 'movie'): TitleCard => ({ id, kind, name: `Title ${id}`, poster: `p/${id}` });
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode }));
const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
const query = () => screen.getByTestId('query').textContent;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('Search', () => {
  it('types with the on-screen keyboard and searches once typing pauses', async () => {
    const search = vi.fn(() => Promise.resolve([card('1'), { id: '2', kind: 'series' as const, name: 'No poster' }]));
    render(() => <Search catalog={{ search }} onOpen={vi.fn()} onBack={vi.fn()} />);
    expect(screen.getByRole('status').textContent).toBe('Search films, series and anime');
    press(OK); // a
    press(RIGHT);
    press(OK); // b
    expect(query()).toBe('ab');
    expect(document.querySelector('.caret')?.classList.contains('idle')).toBe(false);
    expect(search).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(400);
    expect(search).toHaveBeenCalledWith('ab');
    expect(screen.getAllByTestId('result').map((r) => r.textContent)).toEqual(['Movie', 'No posterSeries']);
  });

  it('has digits, space, delete and clear on the second row', async () => {
    render(() => <Search catalog={{ search: vi.fn(() => Promise.resolve([])) }} onOpen={vi.fn()} onBack={vi.fn()} />);
    press(DOWN);
    press(OK); // 0
    for (let i = 0; i < 10; i++) press(RIGHT); // space
    press(OK);
    press(OK);
    expect(query()).toBe('0  ');
    press(RIGHT); // delete
    press(OK);
    expect(query()).toBe('0 ');
    press(OK);
    press(OK);
    press(OK); // deleting nothing
    expect(query()).toBe('');
    press(LEFT);
    press(LEFT);
    press(OK); // 9
    press(RIGHT);
    press(RIGHT);
    press(RIGHT);
    press(OK); // clear
    expect(query()).toBe('');
  });

  it('moves down from the keyboard into the results and opens one', async () => {
    const onOpen = vi.fn();
    const results = [card('1'), card('2'), card('3'), card('4'), card('5'), card('6'), card('7'), card('8'), card('9'), card('10'), card('11'), card('12'), card('13'), card('14'), card('15')];
    render(() => <Search catalog={{ search: vi.fn(() => Promise.resolve(results)) }} onOpen={onOpen} onBack={vi.fn()} />);
    (onOpen as ReturnType<typeof vi.fn>).mockClear();
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    press(DOWN); // digits
    press(DOWN); // first row of results
    expect(document.querySelector('.results')?.getAttribute('style')).toContain('translateY(-0px)');
    press(DOWN); // second row
    press(OK);
    expect(onOpen).toHaveBeenCalledWith(results[7]);
    press(DOWN); // third row: the grid scrolls up a row
    expect(document.querySelector('.results')?.getAttribute('style')).toContain('translateY(-352px)');
    press(UP);
    press(LEFT);
    expect(screen.getAllByTestId('result').filter((r) => r.classList.contains('focused'))).toHaveLength(1);
  });

  it('says when nothing matched or the search failed, and only shows the latest answer', async () => {
    let answer: (r: TitleCard[]) => void = () => {};
    const search = vi
      .fn()
      .mockImplementationOnce(() => new Promise<TitleCard[]>((r) => (answer = r)))
      .mockImplementationOnce(() => Promise.resolve([]))
      .mockImplementationOnce(() => Promise.reject(new Error('offline')));
    render(() => <Search catalog={{ search }} onOpen={vi.fn()} onBack={vi.fn()} />);
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    expect(screen.getByRole('status').textContent).toBe('Searching…');
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    answer([card('late')]); // an older search answering after the newer one
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.getByRole('status').textContent).toBe('Nothing found for “aa”');
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    expect(screen.getByRole('alert').textContent).toBe('Search is not available right now.');
  });

  it('ignores a failure from a search that was overtaken', async () => {
    let fail: (e: Error) => void = () => {};
    const search = vi
      .fn()
      .mockImplementationOnce(() => new Promise<TitleCard[]>((_r, reject) => (fail = reject)))
      .mockImplementationOnce(() => Promise.resolve([card('new')]));
    render(() => <Search catalog={{ search }} onOpen={vi.fn()} onBack={vi.fn()} />);
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    fail(new Error('late'));
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.getAllByTestId('result')).toHaveLength(1);
  });

  it('leaves with Back', () => {
    const onBack = vi.fn();
    render(() => <Search catalog={{ search: vi.fn() }} onOpen={vi.fn()} onBack={onBack} />);
    press(BACK);
    expect(onBack).toHaveBeenCalled();
  });
});
