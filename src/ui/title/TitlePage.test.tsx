import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Episode, Playable, TitleCard, TitleDetail } from '../../shared/catalog/catalog';
import type { FreeStream } from '../../shared/catalog/free';
import type { StreamOption } from '../../shared/catalog/streams';
import { PREVIEW_REST_MS } from '../design/motion';
import { createLibrary } from '../library/library';
import { BACKDROP_TRAILER_REST_MS, TitlePage, type TitlePageProps } from './TitlePage';

const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode, cancelable: true }));
const times = (n: number, k: number) => { for (let i = 0; i < n; i++) press(k); };
const tick = () => vi.advanceTimersByTimeAsync(0);
const text = (e: Element | null | undefined) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
const buttons = () => [...document.querySelectorAll('.actions .btn')].map(text);
const focusedButton = () => text(document.querySelector('.actions .btn.focused'));

const film: TitleCard = { id: 'tt1', kind: 'movie', name: 'Dune', trailers: ['yt1'], genres: ['Sci-Fi'] };
const stream = (extra: Partial<StreamOption> = {}): StreamOption => ({ infoHash: 'h', quality: '1080p', height: 1080, seeds: 300, release: 'Dune.1080p', sizeBytes: 2e9, ...extra });
const ep = (season: number, episode: number, extra: Partial<Episode> = {}): Episode => ({ id: `tt2:${season}:${episode}`, season, episode, name: `Ep ${episode}`, overview: `About ${episode}`, ...extra });
const detailOf = (card: TitleCard, extra: Partial<TitleDetail> = {}): TitleDetail => ({ ...card, genres: ['Sci-Fi'], cast: ['Zendaya', 'Timothée Chalamet'], director: ['Denis Villeneuve'], episodes: [], description: 'Spice', logo: 'l/1', background: 'b/1', ...extra });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function memory() {
  const data = new Map<string, string>();
  return createLibrary({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
}

function mount(overrides: Partial<TitlePageProps> = {}, { detail = detailOf(film), streams = [stream()], free = [] as FreeStream[] } = {}) {
  const catalog = {
    detail: vi.fn(() => Promise.resolve(detail)),
    streams: vi.fn((_t: Playable) => Promise.resolve(streams)),
    free: vi.fn(() => Promise.resolve(free)),
    list: vi.fn(() => Promise.resolve([film, { id: 'tt9', kind: 'movie' as const, name: 'Arrival', trailers: ['yt9'] }])),
  };
  const props = {
    catalog,
    card: film,
    bandwidthBps: 40e6,
    library: memory(),
    toast: vi.fn(),
    onPlay: vi.fn(),
    onTrailer: vi.fn(),
    onPerson: vi.fn(),
    onOpen: vi.fn(),
    onBack: vi.fn(),
    ...overrides,
  } as TitlePageProps & { toast: ReturnType<typeof vi.fn>; onPlay: ReturnType<typeof vi.fn> };
  render(() => <TitlePage {...props} />);
  return { ...props, catalog };
}

describe('TitlePage: a film', () => {
  it('shows the title\'s info, credits, badges and buttons', async () => {
    mount();
    await tick();
    expect(document.querySelector('.info .kind')?.textContent).toBe('Film');
    expect(document.querySelector('.info img.logo')?.getAttribute('src')).toBe('l/1');
    expect(document.querySelector('.info .desc')?.textContent).toBe('Spice');
    expect(document.querySelector('.people')?.textContent).toBe('Director Denis VilleneuveStarring Zendaya, Timothée Chalamet');
    expect([...document.querySelectorAll('.info .badge')].map((b) => b.textContent)).toEqual(['HD']);
    expect(buttons()).toEqual(['Play', 'Trailer', '＋ My List', '♡ Like', 'Versions · Best automatically']);
    expect(focusedButton()).toBe('Play');
  });

  it('plays the best version, racing the top ones', async () => {
    const { onPlay } = mount({}, { streams: [stream({ quality: '2160p', height: 2160, infoHash: 'a', seeds: 50 }), stream({ infoHash: 'b' }), stream({ quality: '720p', height: 720, infoHash: 'c' })] });
    await tick();
    press(OK);
    await tick();
    const req = onPlay.mock.calls[0]?.[0];
    expect(req).toMatchObject({ playKey: 'tt1', title: 'Dune', subtitles: { kind: 'movie', id: 'tt1' } });
    expect(req.candidates.length).toBeGreaterThan(1);
    expect(req.fromStart).toBeUndefined();
  });

  it('plays a free copy first when there is one', async () => {
    const { onPlay } = mount({}, { free: [{ url: 'https://archive/1.mp4', height: 1080, sizeBytes: 1, source: 'Internet Archive', license: 'Public domain' }] });
    await tick();
    press(OK);
    await tick();
    // With the logo and a version label, so the player shows them like any other version.
    expect(onPlay.mock.calls[0]?.[0]).toMatchObject({ directUrl: 'https://archive/1.mp4', magnet: '', card: { logo: 'l/1' }, label: '1080p · Internet Archive' });
  });

  it('says when nobody shares it, or when versions cannot be looked up', async () => {
    const quiet = mount({}, { streams: [] });
    await tick();
    press(OK);
    await tick();
    expect(quiet.toast).toHaveBeenCalledWith('Nobody is sharing this right now. Try again later or another version.');
    cleanup();
    const broken = mount();
    broken.catalog.streams.mockImplementation(() => Promise.reject(new Error('offline')));
    await tick();
    press(OK);
    await tick();
    expect(broken.toast).toHaveBeenCalledWith('Could not look up versions. Check the TV\'s connection and try again.');
    times(5, RIGHT);
    press(OK); // Versions: the lookup fails again
    await tick();
    expect(broken.toast).toHaveBeenCalledTimes(2);
  });

  it('opens the versions sheet: Best automatically, free copies, versions with health, unplayable ones blocked', async () => {
    const { onPlay, toast } = mount({}, {
      streams: [stream({ infoHash: 'a', quality: '2160p', height: 2160, hdr: 'hdr10', seeds: 80 }), stream({ infoHash: 'dv', hdr: 'dv', seeds: 12 })],
      free: [{ url: 'f', height: 720, sizeBytes: 1, source: 'Internet Archive', license: 'CC BY' }],
    });
    await tick();
    times(4, RIGHT);
    press(OK);
    await tick();
    expect(screen.getByRole('dialog', { name: 'Versions' })).toBeTruthy();
    expect([...document.querySelectorAll('.opt')].map((o) => o.textContent)).toEqual([
      '✓Best automaticallyTries the top versions at once and keeps the best one that streams smoothly',
      'Free 720p · Internet ArchiveCC BYPlays at once',
      '2160p · HDR10' + '1.9 GB · 80 sharing',
      '1080p · Dolby VisionDolby Vision only: wrong colours on this TV1.9 GB · 12 sharing',
    ]);
    expect(document.querySelectorAll('.opt')[2]?.querySelectorAll('.dots i.on')).toHaveLength(3);
    press(LEFT); // the page below does not move
    times(3, DOWN);
    press(OK); // blocked
    expect(toast).toHaveBeenCalledWith('Dolby Vision only: wrong colours on this TV');
    press(UP);
    press(OK); // 2160p
    await tick();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onPlay.mock.calls[0]?.[0]).toMatchObject({ magnet: expect.stringContaining('btih:a'), height: 2160 });
    expect(onPlay.mock.calls[0]?.[0].candidates).toBeUndefined();
  });

  it('closes the sheet with Back, or plays a free copy or the best one from it', async () => {
    const { onPlay } = mount({}, { free: [{ url: 'f', height: 720, sizeBytes: 1, source: 'Internet Archive', license: 'CC BY' }] });
    await tick();
    times(4, RIGHT);
    press(OK);
    await tick();
    press(BACK);
    expect(screen.queryByRole('dialog')).toBeNull();
    press(OK);
    await tick();
    press(DOWN);
    press(OK);
    await tick();
    expect(onPlay.mock.calls[0]?.[0]).toMatchObject({ directUrl: 'f' });
    press(OK);
    await tick();
    press(OK); // Best automatically: the free copy again
    await tick();
    expect(onPlay).toHaveBeenCalledTimes(2);
  });

  it('adds to My List and likes, with a toast each way', async () => {
    const library = memory();
    const { toast } = mount({ library });
    await tick();
    times(2, RIGHT);
    press(OK);
    expect(library.inList('tt1')).toBe(true);
    expect(buttons()[2]).toBe('✓ In My List');
    press(OK);
    expect(toast.mock.calls.map((c) => c[0])).toEqual(['Added Dune to My List', 'Removed Dune from My List']);
    press(RIGHT);
    press(OK);
    expect(buttons()[3]).toBe('♥ Liked');
    expect(toast).toHaveBeenLastCalledWith('Liked. Your “for you” rows will lean towards Sci-Fi');
    press(OK);
    expect(toast).toHaveBeenLastCalledWith('Removed from your likes');
  });

  it('opens the trailer, whose Play plays the film, and goes back', async () => {
    const { onTrailer, onPlay, onBack } = mount();
    await tick();
    press(RIGHT);
    press(OK);
    const [title, label, playIt] = (onTrailer as ReturnType<typeof vi.fn>).mock.calls[0] as [TitleDetail, string, () => void];
    expect([title.trailers, label]).toEqual([["yt1"], "Play the film"]);
    playIt();
    await tick();
    expect(onPlay).toHaveBeenCalled();
    press(BACK);
    expect(onBack).toHaveBeenCalled();
  });

  it('resumes where it was stopped, or starts over', async () => {
    const { onPlay, onTrailer } = mount({ watching: { playKey: 'tt1', positionMs: 600_000, durationMs: 6_000_000 } });
    await tick();
    expect(buttons()).toEqual(['Resume 90 min left', 'Start over', 'Trailer', '＋ My List', '♡ Like', 'Versions · Best automatically']);
    press(OK);
    press(RIGHT);
    press(OK);
    await tick();
    expect(onPlay.mock.calls.map((c) => c[0].fromStart)).toEqual([undefined, true]);
    press(RIGHT);
    press(OK);
    expect((onTrailer as ReturnType<typeof vi.fn>).mock.calls[0]?.[1]).toBe('Resume 90 min left');
  });

  it('shows the trailer behind the info after a rest, and stops it when focus moves', async () => {
    mount({ preview: (c) => <i data-testid="backdrop-trailer">{c.trailers?.[0]}</i> });
    await tick();
    await vi.advanceTimersByTimeAsync(BACKDROP_TRAILER_REST_MS);
    expect(screen.getByTestId('backdrop-trailer').textContent).toBe('yt1');
    press(RIGHT);
    expect(screen.queryByTestId('backdrop-trailer')).toBeNull();
    press(DOWN);
    await vi.advanceTimersByTimeAsync(BACKDROP_TRAILER_REST_MS);
    expect(screen.queryByTestId('backdrop-trailer')).toBeNull();
  });

  it('lays More like this out as a row: each title at its place, those after the widened one standing aside', async () => {
    const others = ['tt7', 'tt8', 'tt9'].map((id) => ({ id, kind: 'movie' as const, name: id }));
    const catalog = { detail: vi.fn(() => Promise.resolve(detailOf(film))), streams: vi.fn(() => Promise.resolve([])), free: vi.fn(() => Promise.resolve([])), list: vi.fn(() => Promise.resolve(others)) };
    mount({ catalog });
    await tick();
    const places = () => [...document.querySelectorAll<HTMLElement>('[data-testid=more] .tile')].map((t) => t.style.transform.replace(/[^0-9]/g, ''));
    expect(places()).toEqual(['0', '316', '632']);
    press(DOWN); press(DOWN);
    expect(places()).toEqual(['0', '816', '1132']);
    press(RIGHT);
    expect(places()).toEqual(['0', '316', '1132']);
  });

  it('goes down to Cast & crew and More like this, opening a person or a title', async () => {
    const preview = vi.fn((c: TitleCard) => <i data-testid="more-trailer">{c.id}</i>);
    const { onPerson, onOpen, catalog } = mount({ preview });
    await tick();
    expect(catalog.list).toHaveBeenCalledWith('movie', 'top', { genre: 'Sci-Fi' });
    press(DOWN);
    expect(document.querySelector('.page')?.classList.contains('scrolled')).toBe(true);
    expect([...document.querySelectorAll('[data-testid=person]')].map((p) => p.textContent)).toEqual(['DVDenis VilleneuveDirector', 'ZZendayaActor', 'TCTimothée ChalametActor']);
    times(3, RIGHT);
    press(OK);
    expect(onPerson).toHaveBeenCalledWith({ name: 'Timothée Chalamet', role: 'Actor' });
    press(DOWN);
    expect(document.querySelector('[data-testid=more] .tile.focused .fallback')?.textContent).toBe('Arrival'); // itself left out
    await vi.advanceTimersByTimeAsync(PREVIEW_REST_MS);
    expect(screen.getByTestId('more-trailer').textContent).toBe('tt9');
    press(RIGHT); press(LEFT);
    press(OK);
    expect(onOpen).toHaveBeenCalledWith({ id: 'tt9', kind: 'movie', name: 'Arrival', trailers: ['yt9'] });
    press(DOWN); // the last section
    press(UP); press(UP);
    expect(document.querySelector('.page')?.classList.contains('scrolled')).toBe(false);
    press(UP); // already at the top
  });

  it('keeps to the card when details fail, with nothing like it and no cast', async () => {
    const catalog = {
      detail: vi.fn(() => Promise.reject(new Error('offline'))),
      streams: vi.fn(() => Promise.resolve([])),
      free: vi.fn(() => Promise.reject(new Error('offline'))),
      list: vi.fn(() => Promise.reject(new Error('offline'))),
    };
    render(() => <TitlePage catalog={catalog} card={{ id: 'tt3', kind: 'movie', name: 'Plain' }} bandwidthBps={1} library={memory()} toast={() => {}} onPlay={() => {}} onTrailer={() => {}} onPerson={() => {}} onOpen={() => {}} onBack={() => {}} />);
    await tick();
    expect(document.querySelector('.info .title-text')?.textContent).toBe('Plain');
    expect(buttons()).toEqual(['Play', '＋ My List', '♡ Like', 'Versions · Best automatically']);
    press(DOWN); // straight to More like this: none
    press(OK);
    press(RIGHT);
    expect(document.querySelectorAll('[data-testid=more] .tile')).toHaveLength(0);
  });

  it('shows a title without a logo by name, in the compact header too', async () => {
    mount({ card: { ...film, kind: 'anime' } }, { detail: (({ logo: _logo, ...rest }) => rest)(detailOf({ ...film, kind: 'anime' }, { cast: [], director: [] })) });
    await tick();
    expect(document.querySelector('.compact .compact-name')?.textContent).toBe('Dune');
    expect(document.querySelector('.info .kind')?.textContent).toBe('Anime');
  });
});

describe('TitlePage: details and edges', () => {
  const PLAY = 10252;

  it('keeps the card\'s logo, backdrop and trailer when the details lack them, and plays without a logo', async () => {
    const card: TitleCard = { id: 'tt5', kind: 'movie', name: 'Card', logo: 'cl', background: 'cb', trailers: ['ct'] };
    const { onPlay } = mount({ card }, { detail: { id: 'tt5', kind: 'movie', name: 'Card', genres: [], cast: [], episodes: [] } });
    await tick();
    expect(document.querySelector('.info img.logo')?.getAttribute('src')).toBe('cl');
    expect(document.querySelector('.backdrop img')?.getAttribute('src')).toBe('cb');
    expect(buttons()).toContain('Trailer');
    cleanup();
    const plain = mount({ card: { id: 'tt6', kind: 'movie', name: 'Plain' } }, { detail: { id: 'tt6', kind: 'movie', name: 'Plain', genres: [], cast: [], episodes: [] }, streams: [stream({ fileIndex: 2 })] });
    await tick();
    press(OK);
    await tick();
    expect(plain.onPlay.mock.calls[0]?.[0]).toMatchObject({ card: { id: 'tt6', name: 'Plain' }, fileIndex: 2 });
    expect(plain.onPlay.mock.calls[0]?.[0].card.logo).toBeUndefined();
    expect(onPlay).not.toHaveBeenCalled();
  });

  it('adds and likes a title without genres', async () => {
    const library = memory();
    const { toast } = mount({ card: { id: 'tt7', kind: 'movie', name: 'Bare' }, library }, { detail: { id: 'tt7', kind: 'movie', name: 'Bare', genres: [], cast: [], episodes: [] } });
    await tick();
    press(RIGHT);
    press(OK);
    expect(library.myList()[0]).toEqual({ id: 'tt7', kind: 'movie', name: 'Bare' });
    press(RIGHT);
    press(OK);
    expect(toast).toHaveBeenLastCalledWith('Liked. Your “for you” rows will lean towards titles like this');
  });

  it('starts a free copy over, and resumes from the trailer', async () => {
    const { onPlay, onTrailer } = mount({ watching: { playKey: 'tt1', positionMs: 1, durationMs: 2 } }, { free: [{ url: 'f', height: 720, sizeBytes: 1, source: 'Internet Archive', license: 'CC BY' }] });
    await tick();
    press(RIGHT);
    press(OK); // Start over
    await tick();
    expect(onPlay.mock.calls[0]?.[0]).toMatchObject({ directUrl: 'f', fromStart: true });
    press(RIGHT);
    press(OK); // Trailer
    ((onTrailer as ReturnType<typeof vi.fn>).mock.calls[0] as [TitleDetail, string, () => void])[2]();
    await tick();
    expect(onPlay.mock.calls[1]?.[0].fromStart).toBeUndefined();
  });

  it('ignores keys a section has no use for', async () => {
    const show: TitleCard = { id: 'tt2', kind: 'series', name: 'Show' };
    const { onPlay, onPerson } = mount({ card: show }, { detail: detailOf(show, { episodes: [ep(1, 1)] }) });
    press(PLAY); // before anything has loaded
    await tick();
    for (let i = 0; i < 5; i++) {
      press(PLAY);
      press(DOWN);
    }
    press(PLAY);
    await tick();
    expect(onPlay).not.toHaveBeenCalled();
    expect(onPerson).not.toHaveBeenCalled();
  });

  it('waits on More like this while it loads', async () => {
    const { catalog, onOpen } = mount();
    catalog.list.mockImplementation(() => new Promise(() => {}));
    cleanup();
    render(() => <TitlePage catalog={catalog} card={film} bandwidthBps={1} library={memory()} toast={() => {}} onPlay={() => {}} onTrailer={() => {}} onPerson={() => {}} onOpen={onOpen} onBack={() => {}} />);
    await tick();
    times(2, DOWN);
    press(RIGHT);
    press(OK);
    expect(onOpen).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[data-testid=more] .skeleton').length).toBeGreaterThan(0);
  });

  it('looks for similar anime on Kitsu, by genre when it has one', async () => {
    const anime: TitleCard = { id: 'kitsu:1', kind: 'anime', name: 'A' };
    const { catalog } = mount({ card: anime }, { detail: detailOf(anime, { genres: [] }) });
    await tick();
    expect(catalog.list).toHaveBeenCalledWith('anime', 'kitsu-anime-popular', {});
  });

  it('shows one season, episodes without synopses, and a series watched without an episode', async () => {
    const show: TitleCard = { id: 'tt2', kind: 'series', name: 'Show' };
    const { onPlay } = mount({ card: show, watching: { playKey: 'tt2', positionMs: 1, durationMs: 2 } }, { detail: detailOf(show, { episodes: [ep(1, 1, { overview: undefined as unknown as string }), ep(1, 2)] }) });
    await tick();
    expect(document.querySelector('.compact span')?.textContent).toBe(' · 1 season');
    expect(document.querySelector('[data-testid=episode] p')?.textContent).toBe('');
    press(OK); // Resume: no episode remembered, so the picked one
    await tick();
    expect(onPlay.mock.calls[0]?.[0].playKey).toBe('tt2:1:1');
  });
});

describe('TitlePage: a series', () => {
  const show: TitleCard = { id: 'tt2', kind: 'series', name: 'Show' };
  const episodes = [ep(1, 1, { thumbnail: 'still/1' }), ep(1, 2), ep(1, 3), ep(2, 1), ep(0, 1)];

  it('lists seasons (specials last) and episodes with watched marks and progress; Play plays the picked one', async () => {
    const { onPlay, catalog } = mount({ card: show, watching: { playKey: 'tt2:1:2', positionMs: 600_000, durationMs: 3_000_000 } }, { detail: detailOf(show, { episodes, logo: 'l/2' }) });
    await tick();
    expect(document.querySelector('.compact span')?.textContent).toBe(' · 3 seasons');
    expect(document.querySelector('.meta')?.textContent).toContain('3 seasons');
    expect(buttons()[0]).toBe('Resume S1:E2 · 40 min left');
    expect(buttons().at(-1)).toBe('Versions · S1:E2');
    press(DOWN);
    expect([...document.querySelectorAll('.seasons .chip')].map((c) => c.textContent)).toEqual(['Season 1', 'Season 2', 'Specials']);
    press(DOWN);
    const eps = [...document.querySelectorAll('[data-testid=episode]')];
    expect(eps.map((e) => e.querySelector('h4')?.textContent)).toEqual(['Ep 1', 'Ep 2', 'Ep 3']);
    expect(eps[0]?.querySelector('.watched')).toBeTruthy();
    expect(eps[1]?.querySelector('.bar i')?.getAttribute('style')).toContain('20%');
    expect(document.querySelector('[data-testid=episode].focused h4')?.textContent).toBe('Ep 2'); // where it was stopped
    press(RIGHT);
    press(OK);
    await tick();
    expect(catalog.streams).toHaveBeenCalledWith({ kind: 'series', id: 'tt2:1:3' });
    expect(onPlay.mock.calls[0]?.[0]).toMatchObject({ playKey: 'tt2:1:3', episodeTitle: 'S1:E3 · Ep 3', title: 'Show · S1:E3 · Ep 3', subtitles: { kind: 'series', id: 'tt2:1:3' } });
    expect(catalog.free).not.toHaveBeenCalled();
  });

  it('switches season, picking its first episode, and resumes the episode being watched', async () => {
    const { onPlay } = mount({ card: show, watching: { playKey: 'tt2:1:2', positionMs: 1, durationMs: 2 } }, { detail: detailOf(show, { episodes }) });
    await tick();
    press(DOWN);
    press(RIGHT);
    expect(document.querySelector('.sec-title')?.textContent).toBe('Episodes · Season 2 · 1 episodes');
    press(LEFT); press(LEFT);
    press(OK); // nothing to do on a chip
    times(2, UP);
    expect(buttons().at(-1)).toBe('Versions · S1:E1');
    press(OK); // Resume: the episode being watched, not the one picked
    await tick();
    expect(onPlay.mock.calls[0]?.[0].playKey).toBe('tt2:1:2');
  });

  it('plays the picked episode when nothing is being watched, and offers its versions', async () => {
    const { onPlay, onTrailer } = mount({ card: { ...show, trailers: ['yts'] } }, { detail: detailOf({ ...show, trailers: ['yts'] }, { episodes }) });
    await tick();
    expect(buttons()[0]).toBe('Play S1:E1');
    press(RIGHT);
    press(OK);
    expect((onTrailer as ReturnType<typeof vi.fn>).mock.calls[0]?.[1]).toBe('Play S1:E1');
    times(3, RIGHT);
    press(OK); // Versions of S1:E1
    await tick();
    expect(screen.getByRole('dialog', { name: 'Versions of S1:E1' })).toBeTruthy();
    press(DOWN);
    press(OK);
    await tick();
    expect(onPlay.mock.calls[0]?.[0]).toMatchObject({ playKey: 'tt2:1:1' });
    times(5, LEFT);
    press(OK);
    await tick();
    expect(onPlay).toHaveBeenCalledTimes(2);
  });

  it('resumes from the picked episode when the one watched is no longer listed', async () => {
    const { onPlay } = mount({ card: show, watching: { playKey: 'tt2:9:9', positionMs: 1, durationMs: 2 } }, { detail: detailOf(show, { episodes }) });
    await tick();
    press(OK);
    press(RIGHT);
    press(OK);
    await tick();
    expect(onPlay.mock.calls.map((c) => c[0].playKey)).toEqual(['tt2:1:1', 'tt2:1:1']);
  });
});
