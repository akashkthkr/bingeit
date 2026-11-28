import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Kind, ListOptions, TitleCard } from '../../shared/catalog/catalog';
import { PREVIEW_REST_MS } from '../design/motion';
import { FilterTab } from './FilterTab';

const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode, cancelable: true }));
const card = (id: string, extra: Partial<TitleCard> = {}): TitleCard => ({ id, kind: 'movie', name: `T${id}`, ...extra });
const chipsText = () => [...document.querySelectorAll('.chip')].map((c) => c.textContent);
const focusedChip = () => document.querySelector('.chip.focused')?.textContent;
const gridTitle = () => document.querySelector('.row.grid .row-title')?.textContent;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function mount(kind: Kind = 'movie', person: TitleCard[] = []) {
  const list = vi.fn((k: Kind, id: string, o: ListOptions = {}) => {
    if (o.genre === 'Western') return Promise.resolve([]);
    return Promise.resolve([card(`${id}-${o.genre ?? 'all'}-${o.skip ?? 0}`, { kind: k, cast: ['Zendaya'], director: ['Villeneuve'], rating: 7.5 })]);
  });
  const catalog = { list, person: vi.fn(() => Promise.resolve(person)) };
  const onUp = vi.fn();
  const onOpen = vi.fn();
  render(() => <FilterTab catalog={catalog} kind={kind} onOpen={onOpen} onUp={onUp} />);
  return { list, catalog, onUp, onOpen };
}

describe('FilterTab', () => {
  it('starts on the chips above the tab\'s rows, and goes down into them', async () => {
    const { onOpen } = mount();
    await vi.advanceTimersByTimeAsync(0);
    expect(chipsText()).toEqual(['All genres▾', 'Any rating▾', 'Any year▾', 'Most popular▾', 'Cast & crew▾']);
    expect(focusedChip()).toBe('All genres▾');
    expect(document.querySelectorAll('.row-title')[0]?.textContent).toBe('Top 10 films right now');
    press(DOWN);
    expect(focusedChip()).toBeUndefined();
    press(OK);
    expect(onOpen).toHaveBeenCalled();
  });

  it('picks a genre in the sheet and shows the matches as a grid with a summary line, then clears', async () => {
    const { list } = mount();
    await vi.advanceTimersByTimeAsync(0);
    press(OK); // the genre sheet
    expect(screen.getByRole('dialog', { name: 'Genre' })).toBeTruthy();
    press(DOWN); press(DOWN); // Adventure
    press(LEFT); // the rows below do not hear the remote meanwhile
    press(OK);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(gridTitle()).toBe('Finding titles…');
    await vi.advanceTimersByTimeAsync(0);
    expect(list).toHaveBeenCalledWith('movie', 'top', { genre: 'Adventure' });
    expect(gridTitle()).toBe('Adventure · 3 titles');
    expect(chipsText()).toEqual(['Adventure▾', 'Any rating▾', 'Any year▾', 'Most popular▾', 'Cast & crew▾', 'Clear filters']);
    expect(document.querySelector('.chip.set')?.textContent).toBe('Adventure▾');
    for (let i = 0; i < 6; i++) press(RIGHT); // stops on Clear
    press(LEFT);
    expect(focusedChip()).toBe('Cast & crew▾');
    press(RIGHT);
    expect(focusedChip()).toBe('Clear filters');
    press(OK);
    expect(focusedChip()).toBe('All genres▾');
    expect(gridTitle()).toBeUndefined();
  });

  it('says when nothing matches, under the chips', async () => {
    mount();
    await vi.advanceTimersByTimeAsync(0);
    press(OK);
    for (let i = 0; i < 20; i++) press(DOWN); // Western, the last genre
    press(OK);
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.getByTestId('empty').textContent).toContain('Nothing matches these filters.');
  });

  it('lists the people from the titles browsed, and finds a person\'s titles', async () => {
    const { catalog } = mount('movie', [card('z1', { genres: ['Drama'] }), card('z2')]);
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 4; i++) press(RIGHT);
    press(OK);
    expect(screen.getByRole('dialog', { name: 'Cast & crew' }).querySelector('.sub')?.textContent).toBe('People from the titles you are browsing.');
    expect([...document.querySelectorAll('.opt')].map((o) => o.textContent)).toEqual(['✓Anyone', 'VilleneuveDirector', 'ZendayaActor']);
    press(DOWN); press(DOWN);
    press(OK);
    await vi.advanceTimersByTimeAsync(0);
    expect(catalog.person).toHaveBeenCalledWith('Zendaya');
    expect(gridTitle()).toBe('Zendaya · 2 titles');
  });

  it('shows a single match as one title, and closes a sheet with Back unchanged', async () => {
    mount('movie', [card('only')]);
    await vi.advanceTimersByTimeAsync(0);
    press(RIGHT);
    press(OK); // rating
    press(BACK);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(focusedChip()).toBe('Any rating▾');
    press(RIGHT); press(RIGHT); press(RIGHT);
    press(OK);
    press(DOWN);
    press(OK);
    await vi.advanceTimersByTimeAsync(0);
    expect(gridTitle()).toBe('Villeneuve · 1 title');
  });

  it('has no Cast & crew chip for anime, and leaves for the tabs with Up or Back', async () => {
    const { onUp } = mount('anime');
    await vi.advanceTimersByTimeAsync(0);
    expect(chipsText()).toHaveLength(4);
    press(UP);
    press(BACK);
    expect(onUp).toHaveBeenCalledTimes(2);
  });

  it('passes badges, progress and previews through to the rows', async () => {
    const catalog = { list: vi.fn(() => Promise.resolve([card('1', { trailers: ['yt'] })])), person: vi.fn(() => Promise.resolve([])) };
    const badgesOf = vi.fn(() => Promise.resolve(['HD']));
    render(() => (
      <FilterTab catalog={catalog} kind="movie" onOpen={() => {}} onUp={() => {}} badgesOf={badgesOf} progressOf={() => ({ label: '5 min left', fraction: 0.5 })} preview={() => <i data-testid="preview" />} />
    ));
    await vi.advanceTimersByTimeAsync(0);
    press(DOWN);
    await vi.advanceTimersByTimeAsync(PREVIEW_REST_MS);
    expect(screen.getByTestId('preview')).toBeTruthy();
    expect(badgesOf).toHaveBeenCalled();
    expect(document.querySelector('.cw')?.textContent).toBe('5 min left');
  });

  it('treats a search that fails as no matches', async () => {
    const catalog = { list: vi.fn(() => Promise.resolve([card('1', { cast: ['Zendaya'] })])), person: vi.fn(() => Promise.reject(new Error('offline'))) };
    render(() => <FilterTab catalog={catalog} kind="movie" onOpen={() => {}} onUp={() => {}} />);
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 4; i++) press(RIGHT);
    press(OK);
    press(DOWN);
    press(OK);
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.getByTestId('empty')).toBeTruthy();
  });
});
