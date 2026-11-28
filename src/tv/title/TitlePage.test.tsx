/** @jsxImportSource @solidtv/solid */
import { Config, type ElementNode } from '@solidtv/solid';
import { createRoot, createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Episode, Playable, TitleCard, TitleDetail } from '../../shared/catalog/catalog';
import type { StreamOption } from '../../shared/catalog/streams';
import type { SheetAnswer, SheetAsk } from '../../shared/host-protocol';
import { PREVIEW_REST_MS } from '../../ui/design/motion';
import { COLOR, SIZE } from '../../ui/design/tokens';
import { createLibrary } from '../../ui/library/library';
import { BACKDROP_TRAILER_REST_MS } from '../../ui/title/title-state';
import { Keys, createKeyHub } from '../keys';
import { nodes, renderTv, sayLoaded, screenText, slidingWithoutSize, textNode } from '../testing/render';
import { seasonsShift } from './Sections';
import { TitlePage, backdropImages, createArt, type TitlePageProps } from './TitlePage';
import { infoLayout } from './layout';

const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
const film: TitleCard = { id: 'tt1', kind: 'movie', name: 'Dune', trailers: ['yt1'], genres: ['Sci-Fi'] };
const series: TitleCard = { id: 'tt2', kind: 'series', name: 'Severance', logo: 'l/2' };
const stream = (extra: Partial<StreamOption> = {}): StreamOption => ({ infoHash: 'h', quality: '1080p', height: 1080, seeds: 300, release: 'Dune.1080p', sizeBytes: 2e9, ...extra });
const ep = (season: number, episode: number, extra: Partial<Episode> = {}): Episode => ({ id: `tt2:${season}:${episode}`, season, episode, name: `Ep ${season}.${episode}`, overview: `About ${episode}`, ...extra });
const detailOf = (card: TitleCard, extra: Partial<TitleDetail> = {}): TitleDetail => ({ ...card, genres: ['Sci-Fi'], cast: ['Zendaya', 'Timothée Chalamet'], director: ['Denis Villeneuve'], episodes: [], description: 'Spice', background: 'b/1', year: '2021', ...extra });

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

function mount(card: TitleCard, detail: TitleDetail | Error, overrides: Partial<TitlePageProps> = {}, streams: StreamOption[] = [stream()]) {
  const data = new Map<string, string>();
  const catalog = {
    detail: vi.fn(() => (detail instanceof Error ? Promise.reject(detail) : Promise.resolve(detail))),
    streams: vi.fn((_target: Playable) => Promise.resolve(streams)),
    free: vi.fn(() => Promise.resolve([])),
    list: vi.fn(() => Promise.resolve([card, { id: 'tt9', kind: 'movie' as const, name: 'Arrival', trailers: ['yt9'] }, { id: 'tt8', kind: 'movie' as const, name: 'Tenet' }])),
  };
  const asked: SheetAsk[] = [];
  let answer: (answer: SheetAnswer | undefined) => void = () => {};
  const [previewing, setPreviewing] = createSignal(false);
  const [enabled, setEnabled] = createSignal(true);
  const heard = { toast: vi.fn(), onPlay: vi.fn(), onTrailer: vi.fn(), onPerson: vi.fn(), onOpen: vi.fn(), onBack: vi.fn(), onPreview: vi.fn(), prepare: vi.fn() };
  const keys = createKeyHub(() => 0);
  dispose = renderTv(() => (
    <Keys.Provider value={keys}>
      <TitlePage
        catalog={catalog}
        card={card}
        bandwidthBps={40e6}
        library={createLibrary({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) })}
        trailers={{ usable: (c) => c.trailers?.[0] }}
        image={(url, hint) => (hint ? `${url}#${JSON.stringify(hint)}` : url)}
        enabled={enabled}
        previewing={previewing}
        ask={(sheet) => (asked.push(sheet), new Promise((resolve) => (answer = resolve)))}
        {...heard}
        {...overrides}
      />
    </Keys.Provider>
  ));
  const press = (...codes: number[]) => codes.forEach((code) => keys.press(code, false));
  const pick = async (picked: number | undefined) => {
    answer(picked === undefined ? undefined : { picked });
    await vi.advanceTimersByTimeAsync(0);
  };
  return { ...heard, catalog, asked, press, pick, setPreviewing, setEnabled };
}

const parent = (node: ElementNode, up = 1): ElementNode => (up === 0 ? node : parent(node.parent as ElementNode, up - 1));

describe('a film\'s page on the WebGL screens', () => {
  it('puts nothing for the year in its header where the title has none', async () => {
    const { year: _none, ...yearless } = detailOf(film);
    mount(film, yearless as TitleDetail);
    await vi.advanceTimersByTimeAsync(0);
    const [compactName] = nodes((node) => (node as { text?: string }).text === 'Dune') as [ElementNode];
    sayLoaded(compactName, 200, 55);
    expect(textNode('').x).toBe(200 + SIZE.compactGap);
  });

  it('shows its info, credits and buttons where the page\'s layout puts them, once its texts are laid out', async () => {
    const { prepare } = mount(film, detailOf(film));
    await vi.advanceTimersByTimeAsync(0);
    for (const text of ['FILM', 'Dune', '2021', 'Sci-Fi', 'Spice', 'Director', ' Denis Villeneuve', 'Starring', ' Zendaya, Timothée Chalamet', 'Play', 'Trailer', '＋ My List', '♡ Like', 'Versions', '· Best automatically', 'Cast & crew']) expect(screenText()).toContain(text);
    // A section below the screen as the page opens is made a frame after it; so are the backdrop's pieces.
    expect(screenText()).not.toContain('More like this');
    expect(nodes((node) => String(node.src ?? '').startsWith('b/1'))).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(20);
    expect(screenText()).toContain('More like this');
    const buttons = () => parent(textNode('Play'), 2);
    // Before anything is laid out: a name of one line, no line of description counted yet.
    expect(buttons().y).toBe(Math.round(infoLayout({ logoHeight: undefined, nameLines: 1, descLines: 0, peopleLines: 2 }).buttons));
    const [compactName, name] = nodes((node) => (node as { text?: string }).text === 'Dune') as [ElementNode, ElementNode];
    sayLoaded(name, 300, 152); // two lines
    sayLoaded(nodes((node) => (node as { text?: string }).text === 'Spice')[0] as ElementNode, 800, 114); // three
    expect(buttons().y).toBe(Math.round(infoLayout({ logoHeight: undefined, nameLines: 2, descLines: 3, peopleLines: 2 }).buttons));
    expect(nodes((node) => (node as { text?: string }).text === 'Spice')).toHaveLength(2); // three lines: the third in a run of its own
    // The focused button is white, the others are not; the first is the accent's when focus leaves it.
    expect(parent(textNode('Play')).color).toBe(COLOR.text);
    expect(parent(textNode('Trailer')).color).toBe(COLOR.button);
    // The header's year sits beside its name, once that is drawn.
    expect(nodes((node) => (node as { text?: string }).text === '2021')).toHaveLength(1); // the meta line's only
    sayLoaded(compactName, 200, 55);
    const year = nodes((node) => (node as { text?: string }).text === '2021')[0] as ElementNode;
    expect(year.x).toBe(200 + SIZE.compactGap);
    // The backdrop: eighteen pieces (made a frame after the page, as above), readied while hidden, shown when the last is there.
    const pieces = nodes((node) => String(node.src ?? '').startsWith('b/1'));
    expect(pieces).toHaveLength(18);
    // With them, the small blurred picture the title will start on.
    expect(prepare).toHaveBeenLastCalledWith([...pieces.map((piece) => piece.src), 'b/1#{"size":[480,270],"blur":1.414}']);
    expect(parent(pieces[0] as ElementNode).alpha).toBe(0);
    pieces.forEach((piece) => sayLoaded(piece, 320, 360));
    await vi.advanceTimersByTimeAsync(700); // they came after the page was made: a fade
    expect(parent(pieces[0] as ElementNode).alpha).toBe(1);
  });

  it('moves along the buttons and acts on them: Play, the trailer, My List, Like, the versions', async () => {
    const { press, onPlay, onTrailer, toast, asked, pick, setEnabled } = mount(film, detailOf(film), {}, [stream(), stream({ infoHash: 'i', audio: 'dts' })]);
    await vi.advanceTimersByTimeAsync(0);
    setEnabled(false);
    press(OK); // another screen is on top
    expect(onPlay).not.toHaveBeenCalled();
    setEnabled(true);
    press(OK);
    await vi.advanceTimersByTimeAsync(0);
    expect(onPlay).toHaveBeenCalledWith(expect.objectContaining({ playKey: 'tt1' }));
    press(RIGHT, OK);
    expect(onTrailer).toHaveBeenCalledWith(expect.objectContaining({ id: 'tt1' }), 'Play the film', expect.any(Function));
    press(RIGHT, OK);
    expect(toast).toHaveBeenLastCalledWith('Added Dune to My List');
    expect(screenText()).toContain('✓ In My List');
    press(RIGHT, OK);
    expect(screenText()).toContain('♥ Liked');
    // The versions are offered in a sheet, each by its place: one this TV cannot play says why.
    press(RIGHT, OK);
    await vi.advanceTimersByTimeAsync(0);
    expect(asked[0]).toEqual({
      title: 'Versions',
      sub: expect.stringContaining('Green dots'),
      width: SIZE.versionsSheetWidth,
      current: 0,
      options: [
        { value: 0, label: 'Best automatically', sub: expect.stringContaining('Tries the top versions') },
        { value: 1, label: '1080p', detail: '1.9 GB · 300 sharing', dots: 4 },
        { value: 2, label: '1080p', sub: 'DTS sound: this TV plays it silently', off: true, detail: '1.9 GB · 300 sharing', dots: 4 },
      ],
    });
    press(LEFT); // the sheet has the remote
    expect(parent(textNode('Versions')).color).toBe(COLOR.text);
    await pick(1);
    expect(onPlay).toHaveBeenCalledTimes(2);
    expect(onPlay.mock.lastCall?.[0]).toMatchObject({ magnet: expect.stringContaining('btih:h'), label: expect.any(String) });
    press(OK);
    await vi.advanceTimersByTimeAsync(0);
    await pick(undefined); // closed without a choice
    expect(onPlay).toHaveBeenCalledTimes(2);
    press(OK);
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toHaveLength(3); // and it can be opened again
  });

  it('plays its trailer behind the info after a rest there: the backdrop gives way while it plays', async () => {
    const { onPreview, press, setPreviewing } = mount(film, detailOf(film));
    await vi.advanceTimersByTimeAsync(0);
    expect(onPreview).toHaveBeenLastCalledWith(undefined);
    await vi.advanceTimersByTimeAsync(BACKDROP_TRAILER_REST_MS);
    expect(onPreview).toHaveBeenLastCalledWith({ card: { id: 'tt1', kind: 'movie', name: 'Dune', trailers: ['yt1'] }, x: 0, y: 0, backdrop: true });
    const ground = () => parent(nodes((node) => String(node.src ?? '').startsWith('b/1'))[0] as ElementNode, 2);
    expect(ground().alpha).toBe(1);
    setPreviewing(true);
    await vi.advanceTimersByTimeAsync(700);
    expect(ground().alpha).toBe(0);
    press(RIGHT); // focus moved: the trailer stops, the backdrop returns
    expect(onPreview).toHaveBeenLastCalledWith(undefined);
    await vi.advanceTimersByTimeAsync(700);
    expect(ground().alpha).toBe(1);
  });

  it('goes down to Cast & crew and More like this: a person, a title, its preview over the widened tile; Back leaves', async () => {
    const { press, onPerson, onOpen, onBack, onPreview } = mount(film, detailOf(film));
    await vi.advanceTimersByTimeAsync(0);
    const cast = () => parent(textNode('Cast & crew'), 2);
    press(DOWN);
    expect(cast().alpha).toBe(1);
    const face = () => parent(textNode('Z')); // Zendaya's circle
    expect(parent(textNode('DV')).scale).toBeCloseTo(1.05); // the focused one grows
    press(RIGHT);
    expect([parent(textNode('DV')).scale, face().scale]).toEqual([1, expect.closeTo(1.05)]);
    press(OK);
    expect(onPerson).toHaveBeenCalledWith({ name: 'Zendaya', role: 'Actor' });
    press(DOWN);
    await vi.advanceTimersByTimeAsync(PREVIEW_REST_MS);
    expect(cast().alpha).toBe(0); // above the focused section
    expect(onPreview).toHaveBeenLastCalledWith({ card: expect.objectContaining({ id: 'tt9' }), x: SIZE.gutter, y: 170 + 94 + 8 });
    press(RIGHT); // Tenet has no trailer
    await vi.advanceTimersByTimeAsync(PREVIEW_REST_MS);
    expect(onPreview).toHaveBeenLastCalledWith(undefined);
    press(OK);
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'tt8' }));
    press(UP, UP, BACK);
    expect(onBack).toHaveBeenCalled();
  });

  it('opens on the backdrop the top section already holds, stretched, until its own pieces are all there', async () => {
    const lit = { ...film, background: 'b/1' };
    // The top section's pieces: cut as they are, without a size (home/Hero.tsx).
    const topSection = (src: string) => src.includes('"crop"') && !src.includes('"size"');
    const ready = vi.fn(topSection);
    mount(lit, detailOf(lit), { prepare: Object.assign(vi.fn(), { ready }) });
    await vi.advanceTimersByTimeAsync(0);
    const held = () => nodes((node) => topSection(String(node.src ?? '')));
    expect(held().map((piece) => [piece.x, piece.y, piece.w, piece.h])).toEqual([0, 1, 2, 3, 4, 5, 6, 7].map((k) => [(k % 4) * 480, Math.floor(k / 4) * 540, 480, 540]));
    await vi.advanceTimersByTimeAsync(20); // its own pieces are made a frame later
    const own = nodes((node) => String(node.src ?? '').includes('"size":[320,360]'));
    own.forEach((piece) => sayLoaded(piece, 320, 360));
    await vi.advanceTimersByTimeAsync(100);
    expect(held()).toHaveLength(0); // its own took their place
    expect(parent(own[0] as ElementNode).alpha).toBe(1);
  });

  it('makes do with the card when its details do not come: no credits, no backdrop, its name', async () => {
    mount({ id: 'tt3', kind: 'movie', name: 'Unknown' }, new Error('offline'));
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).toContain('Unknown');
    expect(screenText()).not.toContain('Director');
    expect(screenText()).not.toContain('Cast & crew');
    expect(screenText()).not.toContain('Trailer');
    expect(nodes((node) => String(node.src ?? '').includes('#'))).toHaveLength(0);
  });

  it('shows only the credits there are', async () => {
    mount(film, detailOf(film, { director: [], description: '' }));
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).toContain('Starring');
    expect(screenText()).not.toContain('Director');
  });
});

describe('a series\' page on the WebGL screens', () => {
  const episodes = [ep(1, 1), ep(1, 2, { thumbnail: 't/1.2' }), { id: 'tt2:1:3', season: 1, episode: 3, name: 'Ep 1.3' }, ...Array.from({ length: 12 }, (_, k) => ep(2, k + 1)), ep(0, 1)];
  const detail = detailOf(series, { episodes, year: '2022' });

  it('opens on the episode being watched: its season picked, the ones before it watched, how far in on its still', async () => {
    const { prepare } = mount(series, detail, { watching: { playKey: 'tt2:1:2', positionMs: 25, durationMs: 100 } });
    await vi.advanceTimersByTimeAsync(0);
    // Its logo is readied at both sizes: each is hidden until its size is known, and a hidden picture loads nothing.
    expect(prepare.mock.lastCall?.[0]).toEqual(expect.arrayContaining(['l/2#{"fit":[480,100]}', 'l/2#{"fit":[300,64]}']));
    for (const text of ['SERIES', 'Resume', 'Start over', 'Season 1', 'Season 2', 'Specials', 'Episodes ', '· Season 1 · 3 episodes', 'Ep 1.1', 'About 1', '✓ WATCHED', '3 seasons']) expect(screenText()).toContain(text);
    expect(nodes((node) => (node as { text?: string }).text === '✓ WATCHED')).toHaveLength(1);
    // The second episode's still is its own; the others show the title's backdrop. Its bar is a quarter full.
    const stills = nodes((node) => String(node.src ?? '').includes('"fit":[800,450]'));
    expect(stills.map((still) => String(still.src).split('#')[0])).toEqual(['b/1', 't/1.2', 'b/1']);
    const fill = nodes((node) => node.color === COLOR.accent && node.h === SIZE.progressBarHeight)[0] as ElementNode;
    expect(fill.w).toBe((400 - 24) * 0.25);
    // The logo, at its size once loaded; the header's logo too, with the year beside it.
    const [compactLogo, logo] = nodes((node) => String(node.src ?? '').startsWith('l/2')) as [ElementNode, ElementNode];
    expect(logo.alpha).toBe(0);
    sayLoaded(logo, 258, 100);
    expect([logo.alpha, logo.w, logo.h]).toEqual([1, 258, 100]);
    sayLoaded(compactLogo, 165, 64);
    expect(textNode('2022 · 3 seasons').x).toBe(165 + SIZE.compactGap);
  });

  it('moves through its seasons and episodes: a season\'s episodes, drawn around the focused one; OK plays it', async () => {
    const { press, onPlay } = mount(series, detail);
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).toContain('S1:E1'); // what Play would play
    const chip = (name: string) => parent(textNode(name));
    press(DOWN);
    expect([chip('Season 1').color, chip('Season 2').color]).toEqual([COLOR.text, COLOR.surface]);
    press(RIGHT);
    expect(screenText()).toContain('· Season 2 · 12 episodes');
    // Its chips slide once the focused one would run off the screen.
    const row = parent(chip('Season 1'));
    (row.children as ElementNode[]).forEach((c, k) => Object.assign(c, { x: k * 900, w: 880 }));
    row.onLayout?.call(row, row);
    row.onLayout?.call(row, row); // nothing moved: nothing changes
    await vi.advanceTimersByTimeAsync(700);
    expect(row.x).toBe(SIZE.gutter - (900 + 880 - (1920 - 2 * SIZE.gutter)));
    press(DOWN);
    expect([chip('Season 1').color, chip('Season 2').color]).toEqual([COLOR.surface, COLOR.accentSoft]); // shown, not focused
    expect(screenText()).toContain('Ep 2.7');
    expect(screenText()).not.toContain('Ep 2.8'); // a few beyond the screen, not all twelve
    for (let k = 0; k < 8; k++) press(RIGHT);
    await vi.advanceTimersByTimeAsync(100);
    expect(screenText()).toContain('Ep 2.12');
    expect(screenText()).not.toContain('Ep 2.1About'); // the first ones are no longer drawn
    press(OK);
    await vi.advanceTimersByTimeAsync(0);
    expect(onPlay).toHaveBeenCalledWith(expect.objectContaining({ playKey: 'tt2:2:9' }));
    press(DOWN); // Cast & crew: the chips above fade
    await vi.advanceTimersByTimeAsync(700);
    expect(parent(chip('Season 1'), 2).alpha).toBe(0);
    // However far each strip slid, it is still drawn: each slides with its own size.
    expect(slidingWithoutSize()).toEqual([]);
  });

  it('draws nothing in an episode\'s still when neither it nor the title has a picture', async () => {
    const { background: _none, ...bare } = detailOf(series, { episodes: [ep(1, 1)] });
    mount(series, bare);
    await vi.advanceTimersByTimeAsync(0);
    expect(nodes((node) => String(node.src ?? '').includes('"fit":[800,450]'))).toHaveLength(0);
    expect(backdropImages(undefined, (url) => url)).toEqual([]);
  });
});

describe('a title page\'s parts', () => {
  it('slides the season chips only as far as the focused one needs', () => {
    expect(seasonsShift([], 0)).toBe(0);
    expect(seasonsShift([170, 352, 1700], 1)).toBe(0);
    expect(seasonsShift([170, 352, 1700], 2)).toBe(20);
  });

  it('shows a backdrop that was already there at once, and fades in one that came later', () => {
    createRoot((stop) => {
      let later = () => {};
      const there = createArt(2, (run) => (later = run));
      there.loaded();
      expect(there.alpha()).toBe(0); // one piece of two
      there.loaded();
      expect([there.alpha(), there.fade()]).toEqual([1, false]);
      const late = createArt(1, (run) => (later = run));
      later();
      late.loaded();
      expect([late.alpha(), late.fade()]).toEqual([1, { duration: 300 }]);
      const covered = createArt(1, (run) => (later = run), true); // over the same picture, stretched: no fade
      later();
      covered.loaded();
      expect([covered.alpha(), covered.fade()]).toEqual([1, false]);
      createArt(1); // by default, "later" is the next turn
      stop();
    });
  });
});
