/** @jsxImportSource @solidtv/solid */
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TitleCard } from '../../shared/catalog/catalog';
import type { WatchEntry } from '../../ui/history/history';
import { AIM_MS, BADGES_REST_MS, CALM_MS, GLIDE_MS, GLIDE_ROW_MS, PREVIEW_REST_MS, REST_MS, WIDEN_MS } from '../../ui/design/motion';
import { LAYOUT, SIZE } from '../../ui/design/tokens';
import { withHint } from '../images/hint';
import { Keys, createKeyHub } from '../keys';
import { nodes, renderTv, sayLoaded, screenText, slidingWithoutSize } from '../testing/render';
import { Home, type HomeProps } from './Home';
import { SLICE_MS, STILL_MS, screenOfTiles, tilesOnScreen } from './making';
import { POSTERS_AHEAD, ROWS_AHEAD, Rows, WIDE_AHEAD } from './Rows';
import { createReady, onGpu, shut } from './Wide';

const card = (id: string, extra: Partial<TitleCard> = {}): TitleCard => ({ id, kind: 'movie', name: `Title ${id}`, poster: `p/${id}`, background: `b/${id}`, ...extra });
/** How many of a row's titles have a tile, by their posters' addresses. */
const madeTiles = (poster: string) => new Set(nodes((node) => typeof node.src === 'string' && node.src.startsWith(poster)).map((node) => node.src)).size;
/** How many widened views a row has made, by their backdrops' addresses (a view's full picture: Wide.tsx). */
const madeViews = (backdrop: string) => nodes((node) => (node.textureOptions as { resizeMode?: { clipX?: number } } | undefined)?.resizeMode?.clipX === 0 && String(node.src).startsWith(backdrop)).length;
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
      'img:b/2#crop=0,0,0.25,0.5',
      'img:b/2#crop=0.25,0,0.25,0.5',
      'img:b/2#crop=0.5,0,0.25,0.5',
      'img:b/2#crop=0.75,0,0.25,0.5',
      'img:b/2#crop=0,0.5,0.25,0.5',
      'img:b/2#crop=0.25,0.5,0.25,0.5',
      'img:b/2#crop=0.5,0.5,0.25,0.5',
      'img:b/2#crop=0.75,0.5,0.25,0.5',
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
    const small = (id: string) => `img:https://images.metahub.space/background/small/${id}/img#fit=480x270`;
    const { keys } = mount({ prepare }, { 'movie/top': ['1', '2', '3'].map((id) => card(id, { background: bg(id) })) });
    await vi.advanceTimersByTimeAsync(REST_MS + CALM_MS);
    const lists = prepare.mock.calls.map(([list]) => list as string[]);
    expect(lists.some((list) => list[0] === small('1') && list[1] === `img:${bg('1')}#size=800x450`)).toBe(true); // the first title, at once
    expect((prepare.mock.lastCall?.[0] as string[]).slice(0, 3)).toEqual([small('1'), small('2'), small('3')]); // the small ones first
    prepare.mockClear();
    keys.press(RIGHT, false);
    expect(prepare.mock.calls).toEqual([[[small('3'), 'img:p/3']]]); // with the step: what the next step the same way brings
    await vi.advanceTimersByTimeAsync(AIM_MS - 1);
    expect(prepare).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect((prepare.mock.lastCall?.[0] as string[])[0]).toBe(small('2'));
    expect(prepare).toHaveBeenCalledTimes(2); // before the rest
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
    expect(picture.fade(false)).toBe(shut);
    picture.loaded({ src: 'a' }); // readied long before the tile opens
    picture.opens();
    expect([picture.alpha(true, 'a'), picture.fade(true)]).toEqual([1, false]); // there at once
    picture.opens();
    picture.loaded({ src: 'b' }); // the next title's, heard of within the turn it opened: it was ready
    expect([picture.alpha(true, 'b'), picture.fade(true)]).toEqual([1, false]);
    turnEnds();
    picture.loaded({ src: 'c' }); // this one came after
    expect([picture.alpha(true, 'c'), picture.fade(true)]).toEqual([1, { duration: 300 }]);
    expect(picture.fade(false)).toBe(shut);
    // Late once is not late the next time the tile opens; nor is one heard of while the tile was shut.
    picture.closes();
    expect(picture.fade(true)).toBe(false);
    picture.loaded({ src: 'd' }, false);
    expect([picture.alpha(true, 'd'), picture.fade(true)]).toEqual([1, false]);
  });

  it('knows a picture that is on the GPU already', () => {
    expect(onGpu({ lng: { texture: { state: 'loaded' } } } as never)).toBe(true);
    expect(onGpu({ lng: { texture: { state: 'loading' } } } as never)).toBe(false);
    expect(onGpu({ lng: { texture: null } } as never)).toBe(false);
    expect(onGpu({ lng: {} } as never)).toBe(false);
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

  it('makes for its first frame only what that frame shows, and the rest once it is drawn', async () => {
    const twenty = (key: string) => Array.from({ length: 20 }, (_, k) => card(`${key}${k}`));
    const lists = Object.fromEntries(['movie/top', 'movie/top/Drama', 'series/top', 'series/top/Crime', 'anime/kitsu-anime-trending', 'movie/imdbRating'].map((key) => [key, twenty(key)]));
    mount({}, lists);
    await vi.advanceTimersByTimeAsync(0); // the lists have come; no frame drawn yet
    const later = ['Trending TV', 'TV for you', 'Top 10 TV right now', 'Trending anime', 'Highest rated films'];
    for (const title of ['Top 10 films right now', 'Films for you']) expect(screenText()).toContain(title);
    for (const title of later) expect(screenText()).not.toContain(title);
    expect(madeTiles('img:p/movie/top/Drama')).toBe(6); // the tiles on screen
    await vi.advanceTimersByTimeAsync(2000);
    for (const title of later) expect(screenText()).toContain(title);
    expect(madeTiles('img:p/movie/top/Drama')).toBe(20);
    expect(madeTiles('img:p/movie/imdbRating')).toBe(20);
  });

  it("asks for the lists of its first screen's rows and the next one's, and for the others once that screen is drawn", async () => {
    const { catalog } = mount({}, { 'movie/top': [card('1')], 'movie/top/Drama': [card('2')], 'series/top': [card('3', { kind: 'series' })] });
    const asked = () => catalog.list.mock.calls.map(([kind, id, options]) => `${kind}/${id}${options?.genre ? `/${options.genre}` : ''}`);
    await vi.advanceTimersByTimeAsync(0);
    expect(asked()).toEqual(['movie/top', 'movie/top/Drama', 'series/top']);
    vi.advanceTimersToNextFrame();
    expect(asked()).toEqual(['movie/top', 'movie/top/Drama', 'series/top', 'series/top/Crime', 'series/top', 'anime/kitsu-anime-trending', 'movie/imdbRating']);
  });

  it('draws the rows whose lists came before it with their titles from its first pass, asking for those lists no more', () => {
    const watched = card('9');
    const entries = [{ card: watched, playKey: '9', positionMs: 600_000, durationMs: 6_000_000, savedAt: 1 }] as WatchEntry[];
    const { catalog } = mount({ history: () => ({ continueWatching: () => entries }), warmed: new Map([['top10-films', [card('1', { name: 'One' })]]]) });
    // Not a turn later: no list has answered yet.
    expect(madeTiles('img:p/1')).toBe(1);
    expect(screenText()).toContain('Top 10 films right now');
    expect(catalog.list.mock.calls.map(([kind, id, options]) => `${kind}/${id}${options?.genre ? `/${options.genre}` : ''}`)).toEqual(['movie/top/Drama']);
  });

  it('gives a row its titles that way only when every row above it has its own: the rows show from the top down', async () => {
    const { catalog } = mount({ warmed: new Map([['films-for-you-Drama', [card('2')]]]) }, { 'movie/top': [card('1')] });
    expect(madeTiles('img:p/2')).toBe(0); // the Top 10 above it is still loading
    expect(catalog.list).toHaveBeenCalledWith('movie', 'top', { genre: 'Drama' });
    await vi.advanceTimersByTimeAsync(0);
    expect(madeTiles('img:p/1')).toBe(1);
  });

  it("asks for the next rows' lists at once should those of its first screen come back empty", async () => {
    mount({}, { 'anime/kitsu-anime-trending': [card('a', { kind: 'anime', name: 'Frieren' })] });
    for (let k = 0; k < 4; k++) await vi.advanceTimersByTimeAsync(0); // three empty lists, then two more
    expect(screenText()).toContain('Trending anime'); // the rows above it gone, it moved up into the first screen
    expect(screenText()).toContain('Frieren');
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

describe('Rows made a screen at a time', () => {
  const NAMES = 'ABCDEFGHIJKL'.split('');
  const titles = (name: string, k: number) => Array.from({ length: k === 1 ? 10 : 20 }, (_, t) => card(`${name}${t}`));
  /** Twelve rows of twenty titles, the second a Top 10. Given `first`, each row loads its titles, the first's
   * coming with it: until then every row waits for it. */
  function mountRows(first?: Promise<TitleCard[]>) {
    const keys = createKeyHub(() => 0);
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <Rows
          rows={() => NAMES.map((name, k) => ({ id: name, title: `Row ${name}`, ...(k === 1 ? { type: 'top10' as const } : {}), ...(first ? { load: () => (k === 0 ? first : Promise.resolve(titles(name, k))) } : { items: titles(name, k) }) }))}
          image={(url) => url}
          onOpen={() => {}}
          onUp={() => {}}
        />
      </Keys.Provider>
    ));
    const press = (code: number, times = 1) => {
      for (let k = 0; k < times; k++) keys.press(code, false);
    };
    const rows = () => NAMES.filter((name) => nodes((node) => (node as { text?: string }).text === `Row ${name}`).length > 0);
    const tiles = (name: string) => madeTiles(`p/${name}`);
    const views = (name: string) => madeViews(`b/${name}`);
    return { press, rows, tiles, views };
  }
  /** The first frame, and the one after it: what a key could bring is made by then. */
  const firstFrames = () => {
    vi.advanceTimersToNextFrame();
    vi.advanceTimersToNextFrame();
  };

  it("makes for the first frame only what it shows: the rows on screen with their tiles on screen, and the focused row's widened views", () => {
    const { rows, tiles, views } = mountRows();
    expect(rows()).toEqual(['A', 'B']); // the second's title and the top of its posters at the screen's foot
    expect([tiles('A'), tiles('B')]).toEqual([6, 5]); // six on screen (the sixth in part); a Top 10's wider tiles, five
    expect([tilesOnScreen(LAYOUT.tileStep), tilesOnScreen(LAYOUT.rankedStep)]).toEqual([6, 5]);
    expect([views('A'), views('B')]).toEqual([2, 0]); // the one opened on the focused tile, and the one shut
  });

  it("makes the other rows' widened views a frame after it, and a frame later the next row below and four tiles more in each", () => {
    const { rows, tiles, views } = mountRows();
    vi.advanceTimersToNextFrame();
    expect([views('A'), views('B')]).toEqual([2, 2]);
    expect([rows(), tiles('A')]).toEqual([['A', 'B'], 6]);
    vi.advanceTimersToNextFrame();
    expect(rows()).toEqual(['A', 'B', 'C']);
    expect([tiles('A'), tiles('B'), tiles('C'), tiles('D')]).toEqual([10, 9, 10, 0]); // a screen past the focused tile
    expect([screenOfTiles(LAYOUT.tileStep), screenOfTiles(LAYOUT.rankedStep)]).toEqual([10, 9]);
    expect(views('C')).toBe(2); // made with its row from then on
  });

  it('draws widened views made after the first frame over the tiles made before them', () => {
    const { press } = mountRows();
    vi.advanceTimersToNextFrame();
    press(DOWN); // B's view opens over its first tile
    const tags = [...document.querySelectorAll('#app *')].map((el) => el.outerHTML.slice(0, el.outerHTML.indexOf('>')));
    const at = (src: string) => tags.findIndex((tag) => tag.includes(src));
    expect(at('b/B0')).toBeGreaterThan(-1);
    expect(at('p/B4')).toBeLessThan(at('b/B0'));
  });

  it('counts the first screen from the first frame with titles: before them, frames make nothing more', async () => {
    let come: (cards: TitleCard[]) => void = () => {};
    const { rows, tiles, views } = mountRows(new Promise((resolve) => (come = resolve)));
    firstFrames();
    expect([rows(), tiles('B')]).toEqual([['A', 'B'], 0]); // still loading: the rows on screen, empty tiles
    come(titles('A', 0));
    await vi.advanceTimersByTimeAsync(0);
    expect([rows(), tiles('A'), tiles('B'), views('B')]).toEqual([['A', 'B'], 6, 5, 0]);
    firstFrames();
    expect([rows(), tiles('A'), views('B')]).toEqual([['A', 'B', 'C'], 10, 2]);
  });

  it('makes the rest a slice at a time once the first screen and what a key could bring are drawn, the nearest the focus first', () => {
    const { rows, tiles } = mountRows();
    firstFrames();
    vi.advanceTimersByTime(SLICE_MS - 1);
    expect(tiles('A')).toBe(10); // the first slice comes a while after
    vi.advanceTimersByTime(1);
    expect(tiles('A')).toBe(20); // the focused row first
    vi.advanceTimersByTime(SLICE_MS);
    expect(tiles('B')).toBe(10);
    vi.advanceTimersByTime(SLICE_MS);
    expect([tiles('C'), tiles('D')]).toEqual([20, 0]);
    vi.advanceTimersByTime(SLICE_MS);
    expect(rows()).toEqual(['A', 'B', 'C', 'D']); // a row and its first screen of tiles in one slice
    expect(tiles('D')).toBe(10);
    vi.advanceTimersByTime(SLICE_MS);
    expect(tiles('D')).toBe(20); // the rest of its tiles in the next
    vi.advanceTimersByTime(SLICE_MS * 16);
    expect(rows()).toEqual(NAMES); // all made within two seconds
    expect(NAMES.map(tiles)).toEqual(NAMES.map((_, k) => (k === 1 ? 10 : 20)));
  });

  it('makes no slice while keys come, until the remote has been still a while', () => {
    const { press, tiles } = mountRows();
    firstFrames();
    vi.advanceTimersByTime(SLICE_MS);
    expect(tiles('A')).toBe(20);
    press(0); // any key at all, even one that is no action of the app's
    vi.advanceTimersByTime(STILL_MS - 1);
    expect(tiles('B')).toBe(9);
    press(LEFT); // at the first tile: focus stays, the wait starts again
    vi.advanceTimersByTime(STILL_MS - 1);
    expect(tiles('B')).toBe(9);
    vi.advanceTimersByTime(1);
    expect(tiles('B')).toBe(10);
    vi.advanceTimersByTime(SLICE_MS);
    expect(tiles('C')).toBe(20);
  });

  it("draws a tile made by a later slice under its row's widened view, as one made with the row", () => {
    const { press, tiles } = mountRows();
    firstFrames();
    vi.advanceTimersByTime(SLICE_MS);
    expect(tiles('A')).toBe(20); // the row's widened views were made before its tiles past the sixth
    press(RIGHT, 15);
    // In the order they are drawn: the tile (its poster), then the view widened over it (its backdrop).
    const tags = [...document.querySelectorAll('#app *')].map((el) => el.outerHTML.slice(0, el.outerHTML.indexOf('>')));
    const at = (src: string) => tags.findIndex((tag) => tag.includes(src));
    expect(at('b/A15')).toBeGreaterThan(-1);
    expect(at('p/A15')).toBeLessThan(at('b/A15'));
  });

  it('makes what a key brings on screen with that key, before the first screen is drawn', () => {
    const { press, rows, tiles, views } = mountRows();
    press(RIGHT, 3);
    expect(tiles('A')).toBe(9); // the tiles on screen past the focused one
    press(DOWN, 3); // to D: the screen shows D and E
    expect(rows()).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect([tiles('D'), tiles('E')]).toEqual([6, 6]);
    expect([views('B'), views('C'), views('D'), views('E')]).toEqual([2, 2, 2, 0]); // each row focus has been in keeps its own
    firstFrames();
    expect(rows()).toEqual(['A', 'B', 'C', 'D', 'E', 'F']); // and then, one key away from D: C or F
    expect([tiles('D'), tiles('E'), tiles('F'), views('E')]).toEqual([10, 10, 10, 2]);
  });

  it('makes what a key could bring on screen with the key that moves focus there, once the first screen is drawn', () => {
    const { press, rows, tiles } = mountRows();
    firstFrames();
    press(RIGHT, 3);
    expect(tiles('A')).toBe(13); // a screen past the focused tile
    press(DOWN, 3); // to D: the screen shows D and E; one key away, C or F
    expect(rows()).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect([tiles('D'), tiles('E'), tiles('F')]).toEqual([10, 10, 10]);
    press(RIGHT, 2);
    expect(tiles('D')).toBe(12);
    press(38, 3); // back up to A: nothing made is unmade
    expect(rows()).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(tiles('A')).toBe(13);
  });
});

describe('Rows under a held key, and the pictures readied at every step', () => {
  const bg = (id: string) => `https://images.metahub.space/background/medium/${id}/img`;
  const small = (id: string) => `https://images.metahub.space/background/small/${id}/img#fit=480x270`;
  const titles = (name: string, count = 20) => Array.from({ length: count }, (_, t) => card(`${name}${t}`, { background: bg(`${name}${t}`), logo: `l/${name}${t}` }));
  /** Five rows of twenty titles, a grid of seven (two lines) and a row whose titles never come. */
  function mountRows() {
    const keys = createKeyHub(() => 0);
    const prepare = vi.fn();
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <Rows
          rows={() => [
            ...'ABCDE'.split('').map((name) => ({ id: name, title: `Row ${name}`, items: titles(name) })),
            { id: 'G', title: 'Grid', type: 'grid' as const, items: titles('G', 7) },
            { id: 'L', title: 'Late', load: () => new Promise<TitleCard[]>(() => {}) },
          ]}
          image={(url, hint) => withHint(url, hint ?? {})}
          prepare={prepare}
          onOpen={() => {}}
          onUp={() => {}}
        />
      </Keys.Provider>
    ));
    const press = (code: number, times = 1) => {
      for (let k = 0; k < times; k++) keys.press(code, false);
    };
    /** What the last step readied. */
    const readied = () => {
      const list = prepare.mock.lastCall?.[0] as string[];
      prepare.mockClear();
      return list;
    };
    /** A widened view's backdrop node (the small one, or the full one), by its address. */
    const picture = (src: string) => nodes((node) => (node.textureOptions as { resizeMode?: { clipX?: number } } | undefined)?.resizeMode?.clipX === 0 && node.src === src);
    return { keys, press, prepare, readied, picture };
  }

  it('readies at every step what the next steps the same way bring: the next tiles widened, the rows that way, the posters beyond the screen', () => {
    const { press, readied, prepare } = mountRows();
    prepare.mockClear();
    press(RIGHT);
    let list = readied();
    expect(list.slice(0, 2)).toEqual([small('A2'), expect.stringMatching(/^l\/A2#fit=/)]); // the nearest first
    expect(list.filter((src) => src.includes('/small/A'))).toEqual(Array.from({ length: WIDE_AHEAD }, (_, k) => small(`A${k + 2}`)));
    expect(list.filter((src) => src.startsWith('p/A'))).toEqual(Array.from({ length: POSTERS_AHEAD }, (_, k) => `p/A${k + 2}`));
    // The rows a held Down would bring, each from its own place: their first screens, and what their tile shows widened.
    expect(ROWS_AHEAD).toBe(3);
    for (const name of ['B', 'C', 'D']) {
      expect(list).toContain(small(`${name}0`));
      expect(list.filter((src) => src.startsWith(`p/${name}`))).toEqual(Array.from({ length: 7 }, (_, k) => `p/${name}${k}`));
    }
    expect(list.some((src) => src.startsWith('p/E'))).toBe(false);
    // Going back: the tiles before, nearest first.
    press(RIGHT, 2);
    press(LEFT);
    list = readied();
    expect(list.slice(0, 2)).toEqual([small('A1'), expect.stringMatching(/^l\/A1#fit=/)]);
    expect(list.filter((src) => src.startsWith('p/A'))).toEqual(['p/A1', 'p/A0']);
    // Down a row: along it from its place, and the rows below it (a grid's lines and a row still loading have none).
    press(DOWN, 3); // to D: below it E, then the grid's two lines
    list = readied();
    expect(list.filter((src) => src.startsWith('p/')).map((src) => src[2])).toEqual([...'EEEEEEE', ...'DDDDDDDDDDDDDD']);
    // Up a row: the rows above it.
    press(38);
    list = readied();
    expect(list.filter((src) => src.startsWith('p/')).map((src) => src[2])).toEqual([...'BBBBBBB', ...'AAAAAAA', ...'CCCCCCCCCCCCCC']);
    // On a grid's line nothing widens: nothing is readied by the step.
    press(DOWN, 3);
    prepare.mockClear();
    press(DOWN);
    expect(prepare).not.toHaveBeenCalled();
    press(RIGHT);
    expect(prepare).not.toHaveBeenCalled();
  });

  it('glides at one speed while a key is held: a tile every GLIDE_MS along a row, a row every GLIDE_ROW_MS', async () => {
    const { keys, press } = mountRows();
    const sliding = (axis: 'x' | 'y') => nodes((node) => (node.transition as Record<string, { easing?: string }> | undefined)?.[axis]?.easing === 'linear').map((node) => (node.transition as Record<string, unknown>)[axis]);
    expect([sliding('x'), sliding('y')]).toEqual([[], []]);
    press(RIGHT);
    keys.press(RIGHT, false, undefined, undefined, true); // held
    expect(sliding('x')).toEqual(Array.from({ length: sliding('x').length }, () => ({ duration: GLIDE_MS, easing: 'linear' })));
    expect(sliding('x').length).toBeGreaterThan(0);
    expect(sliding('y')).toEqual([]);
    keys.press(RIGHT, true); // released
    expect(sliding('x')).toEqual([]);
    press(DOWN);
    keys.press(DOWN, false, undefined, undefined, true);
    expect([sliding('x'), sliding('y')]).toEqual([[], [{ duration: GLIDE_ROW_MS, easing: 'linear' }]]);
    keys.press(38, false, undefined, undefined, true);
    expect(sliding('y')).toHaveLength(1);
    keys.press(38, true);
    expect(sliding('y')).toEqual([]);
  });

  it('asks for no title\'s large pictures under a held key: the small backdrop, readied ahead, until the key is released', async () => {
    const { keys, press, prepare, picture } = mountRows();
    await vi.advanceTimersByTimeAsync(REST_MS + CALM_MS);
    const full = (id: string) => `${bg(id)}#size=${SIZE.tileWideWidth}x${SIZE.tileHeight}`;
    expect(picture(full('A0')).length).toBeGreaterThan(0);
    press(RIGHT);
    expect(picture(full('A1')).length).toBeGreaterThan(0); // a press of its own: the full one, as ever
    keys.press(RIGHT, false, undefined, undefined, true); // held: a step every GLIDE_MS
    await vi.advanceTimersByTimeAsync(GLIDE_MS);
    expect([picture(small('A2')).length > 0, picture(full('A2')).length]).toEqual([true, 0]);
    prepare.mockClear();
    await vi.advanceTimersByTimeAsync(AIM_MS);
    expect(prepare).not.toHaveBeenCalled(); // focus has paused on it, the key still held
    keys.press(RIGHT, true);
    expect(picture(full('A2')).length).toBeGreaterThan(0);
    expect(prepare.mock.lastCall?.[0]).toEqual(expect.arrayContaining([small('A2'), full('A2')])); // its own, once released
  });

  it('opens a tile on its picture at once when it is ready: on the GPU already, or heard of while the tile was shut', async () => {
    const { press, picture } = mountRows();
    vi.advanceTimersToNextFrame(); // the other rows' widened views are made
    vi.advanceTimersToNextFrame();
    const [ofB] = picture(small('B0'));
    const [ofC] = picture(small('C0'));
    expect([ofB?.alpha, ofC?.alpha]).toEqual([0, 0]);
    // B's was readied ahead: on the GPU, its node not told yet (its row was not drawn over).
    (ofB?.lng as unknown as { texture: unknown }).texture = { state: 'loaded' };
    press(DOWN);
    await vi.advanceTimersByTimeAsync(0);
    expect([ofB?.alpha, (ofB?.transition as { alpha?: unknown }).alpha]).toEqual([1, false]);
    // C's node heard of its picture while its tile was shut.
    sayLoaded(ofC as never, 480, 270);
    press(DOWN);
    await vi.advanceTimersByTimeAsync(0);
    expect([ofC?.alpha, (ofC?.transition as { alpha?: unknown }).alpha]).toEqual([1, false]);
  });
});
