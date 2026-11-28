/** @jsxImportSource @solidtv/solid */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Kind, ListOptions, TitleCard } from '../../shared/catalog/catalog';
import type { SheetAnswer, SheetAsk } from '../../shared/host-protocol';
import { BADGES_REST_MS } from '../../ui/design/motion';
import { COLOR } from '../../ui/design/tokens';
import { Keys, createKeyHub } from '../keys';
import { renderTv, screenText } from '../testing/render';
import { chipColors } from './Chips';
import { KindTab } from './KindTab';

const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
const card = (id: string, extra: Partial<TitleCard> = {}): TitleCard => ({ id, kind: 'movie', name: `T${id}`, ...extra });

let dispose = () => {};
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  dispose();
  vi.advanceTimersByTime(100);
  vi.useRealTimers();
});

function mount(kind: Kind = 'movie', person: TitleCard[] | Error = []) {
  const list = vi.fn((k: Kind, id: string, o: ListOptions = {}) => {
    if (o.genre === 'Western') return Promise.resolve([]);
    return Promise.resolve([card(`${id}-${o.genre ?? 'all'}-${o.skip ?? 0}`, { kind: k, cast: ['Zendaya'], director: ['Villeneuve'], rating: 7.5 })]);
  });
  const catalog = { list, person: vi.fn(() => (person instanceof Error ? Promise.reject(person) : Promise.resolve(person))), streams: vi.fn(() => Promise.resolve([])) };
  const asked: SheetAsk[] = [];
  let answer: (answer: SheetAnswer | undefined) => void = () => {};
  const ask = (sheet: SheetAsk) => (asked.push(sheet), new Promise<SheetAnswer | undefined>((resolve) => (answer = resolve)));
  const onUp = vi.fn();
  const onOpen = vi.fn();
  const badgesOf = vi.fn(() => Promise.resolve(['4K']));
  const progressOf = vi.fn(() => undefined);
  const keys = createKeyHub(() => 0);
  dispose = renderTv(() => (
    <Keys.Provider value={keys}>
      <KindTab catalog={catalog} kind={kind} image={(url) => url} ask={ask} badgesOf={badgesOf} progressOf={progressOf} onOpen={onOpen} onUp={onUp} />
    </Keys.Provider>
  ));
  const press = (code: number) => keys.press(code, false);
  const pick = async (picked: SheetAnswer['picked'] | undefined) => {
    answer(picked === undefined ? undefined : { picked });
    await vi.advanceTimersByTimeAsync(0);
  };
  return { list, catalog, onUp, onOpen, badgesOf, progressOf, asked, press, pick };
}

describe('KindTab on the WebGL screens', () => {
  it('starts on the chips above the tab\'s rows, and goes down into them', async () => {
    const { onOpen, press, badgesOf, progressOf } = mount();
    await vi.advanceTimersByTimeAsync(0);
    for (const label of ['All genres', 'Any rating', 'Any year', 'Most popular', 'Cast & crew', 'Top 10 films right now']) expect(screenText()).toContain(label);
    press(OK); // a chip: its sheet, not a title
    expect(onOpen).not.toHaveBeenCalled();
    press(DOWN);
    press(OK);
    expect(onOpen).toHaveBeenCalled();
    // Badges and progress reach the rows as on Home.
    await vi.advanceTimersByTimeAsync(BADGES_REST_MS);
    expect(badgesOf).toHaveBeenCalled();
    expect(progressOf).toHaveBeenCalled();
    expect(screenText()).toContain('4K');
  });

  it('offers a chip\'s choices on the page; the one picked filters the tab to a grid with a summary line; Clear undoes it', async () => {
    const { list, asked, press, pick } = mount();
    await vi.advanceTimersByTimeAsync(0);
    press(OK);
    expect(asked[0]).toMatchObject({ title: 'Genre', sub: 'Pick one. Back closes without changing anything.', current: null });
    expect(asked[0]?.options.slice(0, 2)).toEqual([{ value: null, label: 'All genres' }, { value: 'Action', label: 'Action' }]);
    await pick('Adventure');
    expect(list).toHaveBeenCalledWith('movie', 'top', { genre: 'Adventure' });
    expect(screenText()).toContain('Adventure · 3 titles');
    expect(screenText()).toContain('Clear filters');
    for (let i = 0; i < 7; i++) press(RIGHT); // stops on Clear
    press(OK);
    await vi.advanceTimersByTimeAsync(100); // the renderer removes nodes on a later frame
    expect(screenText()).not.toContain('Clear filters');
    expect(screenText()).toContain('Top 10 films right now');
    press(LEFT); // stays on the first chip
    press(OK);
    expect(asked[1]?.title).toBe('Genre');
  });

  it('says so while it is finding titles, and when nothing matches', async () => {
    const { press, pick, asked } = mount();
    await vi.advanceTimersByTimeAsync(0);
    press(OK);
    asked.length = 0;
    void pick('Western');
    await Promise.resolve();
    await Promise.resolve();
    expect(screenText()).toContain('Finding titles…');
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).toContain('Nothing matches these filters.');
    expect(screenText()).toContain('Try another genre, a lower rating or Clear filters.');
  });

  it('lists the people from the titles browsed, finds a person\'s titles, and counts a single match as one title', async () => {
    const { press, pick, asked, catalog } = mount('movie', [card('p1', { rating: 8 })]);
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 4; i++) press(RIGHT);
    press(OK);
    expect(asked[0]).toMatchObject({ title: 'Cast & crew', sub: 'People from the titles you are browsing.' });
    expect(asked[0]?.options.map((o) => o.label)).toEqual(['Anyone', 'Villeneuve', 'Zendaya']);
    await pick('Zendaya');
    expect(catalog.person).toHaveBeenCalledWith('Zendaya');
    expect(screenText()).toContain('1 title');
    expect(screenText()).not.toContain('1 titles');
  });

  it('leaves everything as it was when the sheet is closed without a choice', async () => {
    const { press, pick, list } = mount();
    await vi.advanceTimersByTimeAsync(0);
    const before = list.mock.calls.length;
    press(RIGHT);
    press(OK);
    await pick(undefined);
    expect(list.mock.calls.length).toBe(before);
    expect(screenText()).toContain('Any rating');
  });

  it('has no Cast & crew chip for anime, and leaves for the tabs with Up or Back', async () => {
    const { onUp, press } = mount('anime');
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).not.toContain('Cast & crew');
    press(UP);
    press(BACK);
    expect(onUp).toHaveBeenCalledTimes(2);
  });

  it('treats a search that fails as no matches', async () => {
    const { press, pick } = mount('movie', new Error('offline'));
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 4; i++) press(RIGHT);
    press(OK);
    await pick('Zendaya');
    expect(screenText()).toContain('Nothing matches these filters.');
  });

  it('colours a chip by its state: focused white, a choice in the accent, plain otherwise', () => {
    expect(chipColors(true, true)).toEqual({ ground: COLOR.text, border: COLOR.text, text: COLOR.onLight });
    expect(chipColors(false, true)).toEqual({ ground: COLOR.accentSoft, border: COLOR.accent, text: COLOR.text });
    expect(chipColors(false, false)).toEqual({ ground: COLOR.surface, border: COLOR.line, text: COLOR.muted });
  });
});
