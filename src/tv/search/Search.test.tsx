/** @jsxImportSource @solidtv/solid */
import { Config, type ElementNode } from '@solidtv/solid';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Kind, TitleCard } from '../../shared/catalog/catalog';
import { CANVAS, COLOR, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import { KEYS } from '../../ui/screens/search-state';
import { Keys, createKeyHub } from '../keys';
import { nodes, renderTv, sayLoaded, screenText, textNode } from '../testing/render';
import { lineY } from '../text';
import { keyBox, recentSlide } from './Keyboard';
import { Search } from './Search';

const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009, PLAY = 10252;
const card = (id: string, kind: Kind = 'movie'): TitleCard => ({ id, kind, name: `Title ${id}`, poster: `p/${id}` });
const lists = (k: Kind) => Promise.resolve(Array.from({ length: 12 }, (_, i) => card(`${k}${i}`, k)));
const found = (n: number) => Array.from({ length: n }, (_, i) => card(String(i)));
const parent = (node: ElementNode, up = 1): ElementNode => (up === 0 ? node : parent(node.parent as ElementNode, up - 1));
const written = (text: string) => nodes((node) => (node as { text?: string }).text === text);

let dispose = () => {};
beforeEach(() => {
  vi.useFakeTimers();
  // What moves is set at once: the tests read where things end up.
  Config.animationsEnabled = false;
});
afterEach(() => {
  Config.animationsEnabled = true;
  dispose();
  vi.advanceTimersByTime(100);
  vi.useRealTimers();
});

function mount(search = vi.fn((_q: string) => Promise.resolve<TitleCard[]>([])), recent: string[] = [], list = vi.fn(lists)) {
  const heard = { onOpen: vi.fn(), onUp: vi.fn(), onSearched: vi.fn() };
  const [enabled, setEnabled] = createSignal(true);
  const [shown, setShown] = createSignal(true);
  const keys = createKeyHub(() => 0);
  dispose = renderTv(() => (
    <Keys.Provider value={keys}>
      <Search catalog={{ search, list }} recent={() => recent} image={(url) => url} enabled={enabled} shown={shown} {...heard} />
    </Keys.Provider>
  ));
  const press = (...codes: number[]) => codes.forEach((code) => keys.press(code, false));
  const times = (n: number, code: number) => press(...Array.from({ length: n }, () => code));
  return { ...heard, search, press, times, setEnabled, setShown };
}

/** The key that writes `label`, and the keyboard's one ring. */
const key = (label: string) => parent(textNode(label));
const ring = () => (parent(key('A')).children as ElementNode[])[KEYS.length] as ElementNode;
const cursor = () => nodes((node) => node.color === COLOR.accent && node.w === SIZE.searchCursorWidth)[0] as ElementNode;
/** A title's cell in the grid, the grid that slides, and its ring while focus is in it. */
const cell = (name: string) => parent(textNode(name));
const grid = (name: string) => parent(cell(name));
const posterRing = (name: string) => (grid(name).children as ElementNode[]).find((node) => node.w === SIZE.searchTileWidth + 2 * SIZE.ringOutset);

describe('Search on the WebGL screens', () => {
  it('shows what is popular before anything is typed: films and series mixed, five across, each with its name', async () => {
    mount();
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).toContain('Popular right now');
    const names = nodes((node) => String((node as { text?: string }).text ?? '').startsWith('Title ')).map((node) => (node as { text?: string }).text);
    expect(names.slice(0, 6)).toEqual(['Title movie0', 'Title movie1', 'Title movie2', 'Title movie3', 'Title movie4', 'Title series0']);
    expect(names).toHaveLength(15);
    expect(written('SERIES')).toHaveLength(5);
    // Small posters, five to a line; a poster fills its box, and its name sits under it, muted.
    const posters = nodes((node) => String(node.src ?? '').startsWith('p/'));
    expect(posters.map((poster) => [poster.w, poster.h])).toEqual(Array.from({ length: 15 }, () => [SIZE.searchTileWidth, SIZE.searchTileHeight]));
    expect((posters[0] as ElementNode).textureOptions).toEqual({ resizeMode: { type: 'cover' } });
    expect([cell('Title movie4').x, cell('Title movie4').y]).toEqual([4 * LAYOUT.searchTileStep, 0]);
    expect([cell('Title series0').x, cell('Title series0').y]).toEqual([0, LAYOUT.searchRowStep]);
    expect(textNode('Title movie0').color).toBe(COLOR.muted);
    expect(textNode('Title movie0').y).toBeCloseTo(lineY(TYPE.posterName, SIZE.searchTileHeight + SIZE.searchNameGap));
    expect(posterRing('Title movie0')).toBeUndefined(); // focus is on the keyboard
    // The grid shows through a window with room for the ring, from under the heading to the foot of the screen.
    const window = parent(grid('Title movie0'));
    expect([window.x, window.y, window.w, window.h, window.clipping]).toEqual([-SIZE.ringOutset, -SIZE.ringOutset, 5 * LAYOUT.searchTileStep - SIZE.searchColumnGap + 2 * SIZE.ringOutset, CANVAS.height - 150 - 52 + SIZE.ringOutset, true]);
    expect([parent(window).y, parent(window, 2).x, parent(window, 2).y]).toEqual([52, 700, 150]);
  });

  it('draws the field with its placeholder and a blinking cursor, while the tab is on screen', async () => {
    const { setShown, press } = mount();
    await vi.advanceTimersByTimeAsync(0);
    const placeholder = textNode('Films, series, anime, people');
    expect([placeholder.color, placeholder.x]).toEqual([COLOR.dim, SIZE.searchCursorGap + SIZE.searchCursorWidth]); // after the cursor
    expect([cursor().x, cursor().y, cursor().h, cursor().alpha]).toEqual([SIZE.searchCursorGap, 18, 44, 1]);
    const field = parent(cursor(), 2);
    expect([field.w, field.h, field.color, parent(field).x, parent(field).y]).toEqual([520, 84, COLOR.surface, SIZE.gutter, 150]);
    await vi.advanceTimersByTimeAsync(500);
    expect(cursor().alpha).toBe(0);
    await vi.advanceTimersByTimeAsync(500);
    expect(cursor().alpha).toBe(1);
    setShown(false); // another tab is on screen: nothing ticks
    await vi.advanceTimersByTimeAsync(500);
    expect(cursor().alpha).toBe(1);
    setShown(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(cursor().alpha).toBe(0);
    // Focus among the titles: no cursor, and the placeholder takes its place.
    press(RIGHT, RIGHT, RIGHT, RIGHT, RIGHT, RIGHT);
    expect([cursor().alpha, placeholder.x]).toEqual([0, 0]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(cursor().alpha).toBe(0);
    press(LEFT); // back on the keyboard: it is there again, from the start of its blink
    expect(cursor().alpha).toBe(1);
  });

  it('types on six columns of keys, the focused one white inside a ring, and searches after a pause', async () => {
    const { search, press, times, setEnabled } = mount(vi.fn((_q: string) => Promise.resolve([card('d1'), card('d2', 'series')])));
    expect([key('A').color, key('A').scale, textNode('A').color, key('B').color, key('B').scale, textNode('B').color]).toEqual([COLOR.text, 1.06, COLOR.onLight, COLOR.surface, 1, COLOR.text]);
    expect([ring().x, ring().y, ring().w, ring().h, ring().scale, ring().alpha]).toEqual([-4, -4, 84, 84, 1.06, 1]);
    expect([key('B').x, key('G').y, key('B').w, key('B').h, parent(key('A')).y]).toEqual([88, 88, 76, 76, 84 + 26]);
    setEnabled(false);
    press(OK); // focus is in the page's top bar
    setEnabled(true);
    expect(written('a')).toHaveLength(0);
    times(3, RIGHT); press(OK); // d
    times(3, DOWN); press(LEFT, OK); // u
    press(UP, LEFT, OK); // n
    times(2, UP); times(3, RIGHT); press(OK); // e
    expect(written('dune')).toHaveLength(1);
    expect([ring().x, ring().y]).toEqual([4 * 88 - 4, -4]); // on E
    expect(written('Films, series, anime, people')).toHaveLength(0);
    expect(screenText()).toContain('Searching…');
    expect(search).not.toHaveBeenCalled();
    // The cursor stands after what is typed, once that is drawn.
    sayLoaded(textNode('dune'), 100, 55);
    expect([textNode('dune').x, cursor().x]).toEqual([0, 100 + SIZE.searchCursorGap]);
    expect(textNode('dune').y).toBeCloseTo(lineY(TYPE.searchQuery, 12.5));
    await vi.advanceTimersByTimeAsync(400);
    expect(search).toHaveBeenLastCalledWith('dune');
    // The heading, and the count after it on the same baseline.
    const heading = textNode('Results for “dune” ');
    const count = textNode('· 2 titles');
    expect([heading.color, count.color]).toEqual([COLOR.text, COLOR.muted]);
    expect(count.y - heading.y).toBeCloseTo(lineY(TYPE.searchCount, 5) - lineY(TYPE.searchHeading, 0));
    expect(written('SERIES')).toHaveLength(1);
    // More than the field holds slides left, the cursor at its end.
    sayLoaded(textNode('dune'), 500, 55);
    expect([textNode('dune').x, cursor().x]).toEqual([-40, 464]);
    times(6, DOWN); press(OK); // Clear
    expect([cursor().x, screenText().includes('Popular right now')]).toEqual([SIZE.searchCursorGap, true]);
  });

  it('has digits, then Space, Delete and Clear, two keys wide; a space alone searches nothing anew', async () => {
    const { search, press, times } = mount(vi.fn((_q: string) => Promise.resolve(found(1))));
    expect([keyBox(35), keyBox(36), keyBox(38)]).toEqual([{ x: 440, y: 440, w: 76 }, { x: 0, y: 528, w: 164 }, { x: 352, y: 528, w: 164 }]);
    expect([key('Space').w, key('⌫ Delete').x, key('Clear').y, textNode('Clear').x]).toEqual([164, 176, 528, 82]);
    times(5, DOWN); times(5, RIGHT); press(OK); // 0
    press(DOWN); // to the wide keys: the last column lands on Clear
    expect([key('Clear').color, ring().x, ring().y, ring().w]).toEqual([COLOR.text, 352 - 4, 528 - 4, 164 + 8]);
    times(3, LEFT); // stops at Space
    await vi.advanceTimersByTimeAsync(400);
    expect(search).toHaveBeenCalledTimes(1);
    press(OK);
    expect(written('0 ')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(400);
    press(RIGHT, OK); // Delete
    expect(written('0')).toHaveLength(2); // the key, and what is typed
    await vi.advanceTimersByTimeAsync(400);
    expect(search).toHaveBeenCalledTimes(1); // the same search, already made
    expect(screenText()).toContain('· 1 title');
    press(RIGHT, OK); // Clear
    expect(written('0')).toHaveLength(1);
    press(UP); // from Clear up to the digits' last two columns
    expect(key('9').color).toBe(COLOR.text);
    press(DOWN, LEFT, UP); // from Delete
    expect(key('7').color).toBe(COLOR.text);
    press(DOWN, DOWN); // no recent searches: stays
    expect(key('⌫ Delete').color).toBe(COLOR.text);
  });

  it('moves right off the keyboard into the results and around them, and back', async () => {
    const titles = found(12);
    const { onOpen, onSearched, onUp, press, times } = mount(vi.fn(() => Promise.resolve(titles)));
    press(OK); // a
    await vi.advanceTimersByTimeAsync(400);
    times(6, RIGHT);
    press(PLAY); // no use for it here
    expect([ring().alpha, key('F').color, cursor().alpha]).toEqual([0, COLOR.surface, 0]);
    const at = () => [(posterRing('Title 0') as ElementNode).x, (posterRing('Title 0') as ElementNode).y];
    expect(at()).toEqual([-SIZE.ringOutset, -SIZE.ringOutset]);
    expect([(posterRing('Title 0') as ElementNode).w, (posterRing('Title 0') as ElementNode).h]).toEqual([212, 312]);
    expect([textNode('Title 0').color, textNode('Title 1').color]).toEqual([COLOR.text, COLOR.muted]);
    times(5, RIGHT); // stops at the line's end
    expect(at()).toEqual([4 * LAYOUT.searchTileStep - SIZE.ringOutset, -SIZE.ringOutset]);
    press(DOWN, DOWN);
    expect(textNode('Title 9').color).toBe(COLOR.text); // nothing under column five on the last line
    expect(grid('Title 0').y).toBe(SIZE.ringOutset); // the second line is in view
    times(3, LEFT); press(DOWN);
    expect(at()).toEqual([LAYOUT.searchTileStep - SIZE.ringOutset, 2 * LAYOUT.searchRowStep - SIZE.ringOutset]);
    expect([grid('Title 0').y, grid('Title 0').h]).toEqual([SIZE.ringOutset - LAYOUT.searchRowStep, 3 * LAYOUT.searchRowStep]); // the third line slides the grid
    press(UP, UP, OK);
    expect(onSearched).toHaveBeenCalledWith('a');
    expect(onOpen).toHaveBeenCalledWith(titles[1]);
    press(UP); // the top line: up to the tabs
    expect(onUp).toHaveBeenCalledTimes(1);
    press(LEFT, LEFT); // back to the keyboard, on the key it left
    expect([key('F').color, posterRing('Title 0')]).toEqual([COLOR.text, undefined]);
    press(BACK);
    expect(onUp).toHaveBeenCalledTimes(2);
  });

  it('draws the lines of results around the focused one, keeping those already drawn', async () => {
    const { press, times } = mount(vi.fn(() => Promise.resolve(found(60))));
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    expect(screenText()).toContain('· 60 titles');
    expect([written('Title 19'), written('Title 20')].map((list) => list.length)).toEqual([1, 0]); // four lines of twelve
    times(6, RIGHT); press(DOWN);
    // A step makes nothing while the grid slides: the next line down is made once it has.
    expect(written('Title 20')).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(300);
    expect([written('Title 20'), written('Title 24'), written('Title 25')].map((list) => list.length)).toEqual([1, 1, 0]);
    const kept = textNode('Title 20');
    press(DOWN, DOWN); // two more before it rests: the lines follow at once
    expect(written('Title 34')).toHaveLength(1);
    expect(textNode('Title 20')).toBe(kept);
    times(3, DOWN);
    await vi.advanceTimersByTimeAsync(400); // it has slid, and the renderer removes nodes on a later frame
    expect([written('Title 19'), written('Title 20'), written('Title 49'), written('Title 50')].map((list) => list.length)).toEqual([0, 1, 1, 0]);
    expect(grid('Title 30').y).toBe(SIZE.ringOutset - 5 * LAYOUT.searchRowStep);
  });

  it('opens a popular title without remembering a search', async () => {
    const { onOpen, onSearched, press, times } = mount();
    await vi.advanceTimersByTimeAsync(0);
    times(6, RIGHT);
    press(OK);
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'movie0' }));
    expect(onSearched).not.toHaveBeenCalled();
  });

  it('offers recent searches as chips under the keyboard, and searches one again', async () => {
    const { search, press, times } = mount(vi.fn(() => Promise.resolve([card('x')])), ['dune', 'one piece', 'the godfather', 'severance', 'arrival']);
    const chip = (text: string) => parent(textNode(text));
    expect(screenText()).toContain('Recent searches');
    expect([chip('dune').h, chip('dune').color, textNode('dune').color]).toEqual([56, COLOR.surface, COLOR.muted]);
    expect(parent(chip('dune'), 3).y).toBe(84 + 26 + 604 + 30); // under the keyboard
    times(7, DOWN); // past the keyboard to the chips
    expect([chip('dune').color, textNode('dune').color, ring().alpha]).toEqual([COLOR.text, COLOR.onLight, 0]);
    // The chips wrap; one on a third line, under the foot of the screen, comes up to the second when focused.
    const row = parent(chip('dune'));
    expect([row.flexWrap, row.w, parent(row).clipping]).toEqual(['wrap', 520, true]);
    (row.children as ElementNode[]).forEach((c, k) => Object.assign(c, { y: Math.floor(k / 2) * 70 }));
    row.onLayout?.call(row, row);
    row.onLayout?.call(row, row); // nothing moved: nothing changes
    times(4, RIGHT);
    expect(row.y).toBe(-70);
    times(3, LEFT);
    expect(row.y).toBe(0);
    press(RIGHT, LEFT, PLAY, OK);
    expect(written('one piece')).toHaveLength(1); // typed, and the chips are gone while something is
    expect(key('Space').color).toBe(COLOR.text); // back on the keyboard, where it left it
    await vi.advanceTimersByTimeAsync(400);
    expect(search).toHaveBeenCalledWith('one piece');
    expect(screenText()).not.toContain('Recent searches');
    times(2, DOWN); // while typing, no chips below: stays on Space
    press(UP);
    expect(key('5').color).toBe(COLOR.text);
    times(6, DOWN); times(2, RIGHT); press(OK, DOWN, UP); // cleared: the chips again, and up from them to the keyboard
    expect(key('Clear').color).toBe(COLOR.text);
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
    const { press } = mount(search);
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    answer([card('late')]); // an older search answering after the newer one
    await vi.advanceTimersByTimeAsync(0);
    const nothing = textNode('Nothing found for “aa”. Try fewer letters, or a person\'s name.');
    expect([nothing.x, nothing.maxWidth, nothing.color]).toEqual([SIZE.gutter, 1100 - 2 * SIZE.gutter, COLOR.muted]);
    expect(nothing.y).toBeCloseTo(lineY(TYPE.empty, 52 + SIZE.emptyPad)); // under the heading
    expect(written('Results for “aa”')).toHaveLength(1);
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    const failed = textNode('Search is not available right now. Check the TV\'s connection and try again.');
    expect(failed.y).toBeCloseTo(lineY(TYPE.empty, SIZE.emptyPad)); // alone: no heading
    expect(screenText()).not.toContain('Results for');
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    press(OK); // overtakes the one that will fail late
    await vi.advanceTimersByTimeAsync(1500);
    expect(screenText()).toContain('Results for “aaaaa” · 1 title');
  });

  it('keeps focus on something when the titles change under it', async () => {
    const search = vi.fn().mockResolvedValueOnce(found(12)).mockResolvedValueOnce(found(3)).mockResolvedValueOnce([]).mockResolvedValueOnce(found(4)).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(found(2));
    const { press, times, onOpen } = mount(search);
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    const kept = textNode('Title 6');
    press(OK); // another letter, and into the first search's results while the second is on its way
    times(6, RIGHT); press(DOWN, RIGHT);
    expect(textNode('Title 6')).toBe(kept); // the same titles, not made anew
    expect(textNode('Title 6').color).toBe(COLOR.text);
    await vi.advanceTimersByTimeAsync(400);
    expect(textNode('Title 0').color).toBe(COLOR.text); // the first of the new ones
    press(LEFT, OK, RIGHT); // again, and this time nothing is found: back to the keyboard
    await vi.advanceTimersByTimeAsync(400);
    expect([key('F').color, screenText().includes('Nothing found')]).toEqual([COLOR.text, true]);
    press(RIGHT); // nothing to go to
    expect(key('F').color).toBe(COLOR.text);
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    press(OK, RIGHT); // into those four while the next search fails
    await vi.advanceTimersByTimeAsync(400);
    expect([key('F').color, screenText().includes('Search is not available')]).toEqual([COLOR.text, true]);
    press(RIGHT); // no titles to go to
    expect(key('F').color).toBe(COLOR.text);
    times(6, DOWN); press(LEFT, LEFT, OK); // a space tries the search that failed again
    await vi.advanceTimersByTimeAsync(400);
    expect(search).toHaveBeenCalledTimes(6);
    expect(search).toHaveBeenLastCalledWith('aafff');
    expect(screenText()).toContain('· 2 titles');
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('ignores keys a zone has no use for, and copes with popular titles failing to load', async () => {
    const { onOpen, onUp, press, times } = mount(undefined, ['dune'], vi.fn(() => Promise.reject(new Error('x'))));
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).not.toContain('Popular right now');
    times(8, RIGHT); // nothing to the right: stays on the keyboard
    expect(key('F').color).toBe(COLOR.text);
    press(PLAY);
    times(7, DOWN); press(PLAY); // recent searches
    expect(onOpen).not.toHaveBeenCalled();
    times(8, UP);
    expect(onUp).toHaveBeenCalledTimes(1);
  });
});

describe('the Search tab\'s parts', () => {
  it('slides the recent searches only as far as the focused one needs', () => {
    expect(recentSlide([], -1)).toBe(0);
    expect(recentSlide([0, 0, 70, 140], 2)).toBe(0);
    expect(recentSlide([0, 0, 70, 140], 3)).toBe(-70);
  });
});
