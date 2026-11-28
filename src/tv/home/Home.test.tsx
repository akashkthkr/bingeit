/** @jsxImportSource @solidtv/solid */
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TitleCard } from '../../shared/catalog/catalog';
import type { WatchEntry } from '../../ui/history/history';
import { AIM_MS, BADGES_REST_MS, CALM_MS, PREVIEW_REST_MS, REST_MS, WIDEN_MS } from '../../ui/design/motion';
import { LAYOUT, SIZE } from '../../ui/design/tokens';
import { withHint } from '../images/hint';
import { Keys, createKeyHub } from '../keys';
import { renderTv, screenText, slidingWithoutSize } from '../testing/render';
import { Home, type HomeProps } from './Home';
import { Rows } from './Rows';
import { createReady, widen } from './Wide';

const card = (id: string, extra: Partial<TitleCard> = {}): TitleCard => ({ id, kind: 'movie', name: `Title ${id}`, poster: `p/${id}`, background: `b/${id}`, ...extra });
const RIGHT = 39;
const LEFT = 37;
const DOWN = 40;
const OK = 13;

let dispose = () => {};
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  dispose();
  vi.advanceTimersByTime(100); // the renderer removes nodes on a later frame
  vi.useRealTimers();
});

function mount(overrides: Partial<HomeProps> = {}, lists: Record<string, TitleCard[]> = {}) {
  const keys = createKeyHub(() => 0);
  const [kept, setKept] = createSignal<{ list: TitleCard[]; likes: TitleCard[] }>({ list: [], likes: [] });
  const catalog = {
    list: vi.fn((kind: string, id: string, options?: { genre?: string }) => Promise.resolve(lists[`${kind}/${id}${options?.genre ? `/${options.genre}` : ''}`] ?? [])),
    streams: vi.fn(() => Promise.resolve([{ height: 2160, hdr: true, audio: 'eac3' }] as never)),
  };
  const onOpen = vi.fn();
  const props: HomeProps = { catalog, history: () => ({ continueWatching: () => [] }), library: () => ({ myList: () => kept().list, likes: () => kept().likes }), image: (url, hint) => withHint(`img:${url}`, hint ?? {}), onOpen, onUp: () => {}, ...overrides };
  dispose = renderTv(() => (
    <Keys.Provider value={keys}>
      <Home {...props} />
    </Keys.Provider>
  ));
  return { keys, catalog, onOpen, keep: setKept };
}

describe('Home on the WebGL screens', () => {
  it('shows the top title in full at the top, and follows focus once it rests', async () => {
    const dune = card('1', { name: 'Dune', year: '2021', runtime: '155 min', rating: 8.04, genres: ['Sci-Fi', 'Adventure', 'Drama', 'Action'], description: 'Paul Atreides…' });
    const { keys, catalog } = mount({}, { 'movie/top': [dune, card('2', { logo: 'l/2', kind: 'series' }), { id: '3', kind: 'movie', name: 'Title 3' }] });
    await vi.advanceTimersByTimeAsync(0);
    const text = screenText();
    expect(text).toContain('FILM');
    expect(text).toContain('Dune');
    expect(text).toContain('8.0');
    expect(text).toContain('2021');
    expect(text).toContain('2 h 35 min');
    expect(text).toContain('Sci-Fi · Adventure · Drama');
    expect(text).toContain('Paul Atreides…');
    expect(text).toContain('Top 10 films right now');
    expect(text).toContain('Title 3'); // a poster without an image shows its name
    await vi.advanceTimersByTimeAsync(BADGES_REST_MS);
    expect(catalog.streams).toHaveBeenCalledWith({ kind: 'movie', id: '1' });
    expect(screenText()).toContain('4K');
    expect(screenText()).toContain('HDR');
    keys.press(RIGHT, false);
    keys.press(RIGHT, false);
    keys.press(RIGHT, false); // the row's end: stays
    expect(screenText()).toContain('Paul Atreides…'); // skimming: the top stays
    await vi.advanceTimersByTimeAsync(REST_MS);
    expect(screenText()).toContain('Title 3');
    expect(screenText()).not.toContain('Paul Atreides…');
    keys.press(LEFT, false);
    await vi.advanceTimersByTimeAsync(BADGES_REST_MS);
    expect(screenText()).toContain('SERIES'); // the hero's kind; its logo stands for its name
    expect(catalog.streams).toHaveBeenCalledWith({ kind: 'series', id: '2:1:1' });
    keys.press(LEFT, false);
    await vi.advanceTimersByTimeAsync(BADGES_REST_MS);
    expect(catalog.streams).toHaveBeenCalledTimes(2); // the first title's: looked up once per title
  });

  it('readies, after each rest, the images one key away: their widened tiles\' and heroes\'', async () => {
    const prepare = vi.fn();
    const { keys } = mount({ prepare }, { 'movie/top': [card('1'), card('2', { logo: 'l/2' }), card('3')] });
    await vi.advanceTimersByTimeAsync(REST_MS + CALM_MS); // once the rest's own motion has ended
    expect(prepare).toHaveBeenLastCalledWith([
      'img:b/2#size=800x450',
      'img:l/2#fit=380x110',
      'img:b/2#crop=0,0,0.25,0.5&size=375x422',
      'img:b/2#crop=0.25,0,0.25,0.5&size=375x422',
      'img:b/2#crop=0.5,0,0.25,0.5&size=375x422',
      'img:b/2#crop=0.75,0,0.25,0.5&size=375x422',
      'img:b/2#crop=0,0.5,0.25,0.5&size=375x422',
      'img:b/2#crop=0.25,0.5,0.25,0.5&size=375x422',
      'img:b/2#crop=0.5,0.5,0.25,0.5&size=375x422',
      'img:b/2#crop=0.75,0.5,0.25,0.5&size=375x422',
      'img:l/2#fit=480x100',
    ]);
    keys.press(RIGHT, false);
    await vi.advanceTimersByTimeAsync(REST_MS + CALM_MS);
    const srcs = prepare.mock.lastCall?.[0] as string[];
    expect(srcs.filter((s) => s.includes('size=800x450'))).toEqual(['img:b/1#size=800x450', 'img:b/3#size=800x450']);
  });

  it('readies a title\'s own images once focus pauses on it, and the small backdrop of every title in reach at rest', async () => {
    const prepare = vi.fn();
    const bg = (id: string) => `https://images.metahub.space/background/medium/${id}/img`;
    const small = (id: string) => `img:https://images.metahub.space/background/small/${id}/img`;
    const { keys } = mount({ prepare }, { 'movie/top': ['1', '2', '3'].map((id) => card(id, { background: bg(id) })) });
    await vi.advanceTimersByTimeAsync(REST_MS + CALM_MS);
    const lists = prepare.mock.calls.map(([list]) => list as string[]);
    expect(lists.some((list) => list[0] === small('1') && list[1] === `img:${bg('1')}#size=800x450`)).toBe(true); // the first title, at once
    expect((prepare.mock.lastCall?.[0] as string[]).slice(0, 3)).toEqual([small('1'), small('2'), small('3')]); // the small ones first
    prepare.mockClear();
    keys.press(RIGHT, false);
    await vi.advanceTimersByTimeAsync(AIM_MS - 1);
    expect(prepare).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect((prepare.mock.lastCall?.[0] as string[])[0]).toBe(small('2'));
    expect(prepare).toHaveBeenCalledTimes(1); // before the rest
  });

  it('shows a backdrop only once it is both wanted and ready to draw, whichever title comes next', () => {
    const full = createReady();
    expect(full.alpha(true, 'a')).toBe(0);
    full.loaded({ src: 'a' });
    expect(full.alpha(true, 'a')).toBe(1);
    expect(full.alpha(false, 'a')).toBe(0); // ready, not widened
    expect(full.alpha(true, 'b')).toBe(0); // the next title's: not yet
    expect(full.alpha(true, undefined)).toBe(0);
  });

  it('opens on a picture that is ready, fades in one that comes late, and fades out as the tile closes', () => {
    let turnEnds = () => {};
    const picture = createReady((run) => (turnEnds = run));
    expect(picture.fade(false)).toBe(widen);
    picture.loaded({ src: 'a' }); // readied long before the tile opens
    picture.opens();
    expect([picture.alpha(true, 'a'), picture.fade(true)]).toEqual([1, false]); // there at once
    picture.opens();
    picture.loaded({ src: 'b' }); // the next title's, heard of within the turn it opened: it was ready
    expect([picture.alpha(true, 'b'), picture.fade(true)]).toEqual([1, false]);
    turnEnds();
    picture.loaded({ src: 'c' }); // this one came after
    expect([picture.alpha(true, 'c'), picture.fade(true)]).toEqual([1, { duration: 300 }]);
    expect(picture.fade(false)).toBe(widen);
  });

  it('draws the poster again over a widened tile, to dissolve into its picture', async () => {
    const { keys } = mount({}, { 'movie/top': [card('1'), { id: '2', kind: 'movie', name: 'No poster' }] });
    await vi.advanceTimersByTimeAsync(0);
    const posters = () => [...document.querySelectorAll('#app *')].filter((el) => /img:p\/1/.test(el.outerHTML.slice(0, el.outerHTML.indexOf('>')))).length;
    expect(posters()).toBe(3); // the tile's, and over it the row's two widened views', one of them shut
    keys.press(RIGHT, false);
    await vi.advanceTimersByTimeAsync(0);
    expect(posters()).toBe(2); // one view has gone to the next title, which has no poster to dissolve
    keys.press(LEFT, false);
    await vi.advanceTimersByTimeAsync(WIDEN_MS);
    expect(posters()).toBe(2);
  });

  it('widens the focused tile from the key that lands on it, the top section following at the rest', async () => {
    const { keys } = mount({}, { 'movie/top': [card('1', { name: 'One' }), card('2', { name: 'Two' }), card('3', { name: 'Three' })] });
    await vi.advanceTimersByTimeAsync(0);
    const count = (name: string) => screenText().split(name).length - 1;
    expect(count('One')).toBe(3); // the top section, the widened view (no logo: its name) and the row's other view, shut
    keys.press(RIGHT, false);
    await vi.advanceTimersByTimeAsync(0);
    expect(count('Two')).toBe(1); // wide at once; the top section still shows the first
    expect(count('One')).toBe(2); // which closes where it was, its view staying on it
    await vi.advanceTimersByTimeAsync(REST_MS);
    expect(count('Two')).toBe(2);
    keys.press(RIGHT, false);
    keys.press(LEFT, false);
    keys.press(LEFT, false);
    await vi.advanceTimersByTimeAsync(REST_MS);
    expect(count('One')).toBe(2);
  });

  it('widens one tile of a long row, the tiles far off the screen simply placed', async () => {
    const { keys } = mount({}, { 'movie/top': Array.from({ length: 12 }, (_, k) => card(`${k}`, { name: `Film ${k}` })) });
    await vi.advanceTimersByTimeAsync(REST_MS);
    keys.press(RIGHT, false);
    await vi.advanceTimersByTimeAsync(REST_MS);
    expect(screenText().split('Film 1').length).toBe(3); // the top section and the widened view name it (no logo)
  });

  it('says where a trailer preview plays once focus has rested on a tile, and nowhere once it moves on', async () => {
    const onPreview = vi.fn();
    const first = card('1');
    const watched = card('9');
    const entries = [{ card: watched, playKey: '9', positionMs: 600_000, durationMs: 6_000_000, savedAt: 1 }] as WatchEntry[];
    const { keys } = mount({ onPreview, history: () => ({ continueWatching: () => entries }) }, { 'movie/top': [first, card('2')] });
    await vi.advanceTimersByTimeAsync(PREVIEW_REST_MS);
    // Continue watching: at the gutter, under the row's title; with its time left.
    expect(onPreview).toHaveBeenLastCalledWith({ card: watched, x: SIZE.gutter, y: SIZE.rowsTop + LAYOUT.rowTitleBlock + SIZE.trackInset, progress: { label: '90 min left', fraction: 0.1 } });
    keys.press(DOWN, false);
    expect(onPreview).toHaveBeenLastCalledWith(undefined);
    await vi.advanceTimersByTimeAsync(PREVIEW_REST_MS);
    // A Top 10 row: past the rank.
    expect(onPreview).toHaveBeenLastCalledWith({ card: first, x: SIZE.gutter + SIZE.rankWidth, y: SIZE.rowsTop + LAYOUT.rowTitleBlock + SIZE.trackInset });
  });

  it('puts Continue watching first, with time left, and opens titles with OK', async () => {
    const watched = card('9', { name: 'Night', logo: 'l/9' });
    const plain = card('8', { name: 'Plain' });
    const entries = [
      { card: watched, playKey: '9', positionMs: 600_000, durationMs: 6_000_000, savedAt: 1 },
      { card: plain, playKey: '8', positionMs: 0, durationMs: 0, savedAt: 1 },
    ] as WatchEntry[];
    const { keys, onOpen } = mount({ history: () => ({ continueWatching: () => entries }) }, { 'series/top': [card('5', { kind: 'series' })] });
    await vi.advanceTimersByTimeAsync(REST_MS);
    expect(screenText()).toContain('Continue watching');
    expect(screenText()).toContain('90 min left');
    keys.press(RIGHT, false);
    await vi.advanceTimersByTimeAsync(REST_MS); // widened without a logo: its name
    keys.press(OK, false);
    expect(onOpen).toHaveBeenCalledWith(plain);
    keys.press(38, false); // Up from the first row: to the top bar
    keys.press(DOWN, false);
    await vi.advanceTimersByTimeAsync(REST_MS);
    expect(screenText()).toContain('Trending TV');
    expect(screenText()).toContain('SERIES'); // its poster's chip, Home mixing kinds
  });

  it('follows My List and likes into its personal rows', async () => {
    const { keep } = mount({}, { 'series/top/Comedy': [card('c', { kind: 'series' })] });
    keep({ list: [card('7', { kind: 'series', genres: ['Comedy'] })], likes: [] });
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).toContain('Because you watch Comedy');
  });
});

describe('Rows on the WebGL screens', () => {
  it('keeps every row and every strip drawn however far focus goes (each slides with its own size)', async () => {
    const keys = createKeyHub(() => 0);
    const ten = Array.from({ length: 10 }, (_, k) => card(`t${k}`));
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <Rows
          rows={() => [
            { id: 'top', title: 'Top 10', type: 'top10', items: ten },
            ...Array.from({ length: 6 }, (_, k) => ({ id: `r${k}`, title: `Row ${k}`, items: ten })),
          ]}
          image={(url) => url}
          onOpen={() => {}}
          onUp={() => {}}
        />
      </Keys.Provider>
    ));
    await vi.advanceTimersByTimeAsync(0);
    for (let k = 0; k < 8; k++) keys.press(RIGHT, false);
    for (let k = 0; k < 5; k++) keys.press(DOWN, false);
    await vi.advanceTimersByTimeAsync(REST_MS);
    expect(slidingWithoutSize()).toEqual([]);
  });

  it('shows skeletons while a row loads, and a grid five across with the ring moving over it', async () => {
    const keys = createKeyHub(() => 0);
    let resolve: (cards: TitleCard[]) => void = () => {};
    const onUp = vi.fn();
    const onPreview = vi.fn();
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <Rows
          rows={() => [
            { id: 'later', title: 'Later', load: () => new Promise((r) => (resolve = r)) },
            { id: 'grid', title: 'My List', type: 'grid', items: [card('1'), card('2'), card('3'), card('4'), card('5'), card('6')] },
          ]}
          image={(url) => url}
          onPreview={onPreview}
          onOpen={() => {}}
          onUp={onUp}
        />
      </Keys.Provider>
    ));
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).toContain('Later');
    keys.press(DOWN, false);
    keys.press(RIGHT, false);
    keys.press(DOWN, false);
    await vi.advanceTimersByTimeAsync(PREVIEW_REST_MS);
    expect(onPreview.mock.calls.every(([spot]) => spot === undefined)).toBe(true); // a grid's tiles have no preview
    resolve([card('9', { name: 'Loaded' })]);
    await vi.advanceTimersByTimeAsync(REST_MS);
    keys.press(38, false);
    keys.press(38, false);
    keys.press(38, false);
    expect(onUp).toHaveBeenCalled();
  });
});
