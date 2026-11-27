import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Catalog, TitleCard, TitleDetail } from '../../shared/catalog/catalog';
import type { StreamOption } from '../../shared/catalog/streams';
import { Detail } from './Detail';

const GB = 1024 ** 3;
const stream = (hash: string, height: number, sizeGb: number, extra: Partial<StreamOption> = {}): StreamOption => ({
  infoHash: hash, quality: height === 2160 ? '2160p' : '1080p', height, seeds: 80, sizeBytes: sizeGb * GB, release: `Release ${hash}`, ...extra,
});
const movie: TitleCard = { id: 'tt1', kind: 'movie', name: 'Inception' };
const detail = (over: Partial<TitleDetail> = {}): TitleDetail => ({
  ...movie, year: '2010', rating: 8.8, runtime: '148 min', description: 'Dreams within dreams.', genres: ['Sci-Fi', 'Thriller'], cast: ['Leonardo DiCaprio', 'Elliot Page'], background: 'b', episodes: [], ...over,
});
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode }));
const DOWN = 40, RIGHT = 39, UP = 38, OK = 13, BACK = 10009;
const tick = () => new Promise((r) => setTimeout(r, 0));
afterEach(cleanup);

function catalog(over: Partial<Pick<Catalog, 'detail' | 'streams' | 'free'>> = {}): Pick<Catalog, 'detail' | 'streams' | 'free'> {
  return {
    free: vi.fn(() => Promise.resolve([])),
    detail: vi.fn(() => Promise.resolve(detail())),
    streams: vi.fn(() => Promise.resolve([stream('a', 2160, 60), stream('b', 2160, 15, { hdr: 'hdr10' }), stream('c', 1080, 4)])),
    ...over,
  };
}

describe('Detail for a film', () => {
  it('shows the film and plays the best version the connection can keep up with', async () => {
    const onPlay = vi.fn();
    render(() => <Detail catalog={catalog()} card={movie} bandwidthBps={40e6} onPlay={onPlay} onBack={vi.fn()} />);
    await tick();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Inception');
    expect(screen.getByTestId('meta').textContent).toBe('2010 · 148 min · ★ 8.8 · Sci-Fi, Thriller');
    expect(screen.getByTestId('cast').textContent).toBe('With Leonardo DiCaprio, Elliot Page');
    expect(screen.getByRole('button', { name: /Play/ }).textContent).toBe('Play · 2160p');
    press(OK);
    expect(onPlay).toHaveBeenCalledWith({
      // Play races the versions the connection carries (not the 60 GB one), best first.
      candidates: [
        { magnet: 'magnet:?xt=urn:btih:b&dn=Release%20b', bitrateBps: Math.round((15 * GB) / 8880), height: 2160, label: '2160p · HDR10 · 15.0 GB · 80 seeds' },
        { magnet: 'magnet:?xt=urn:btih:c&dn=Release%20c', bitrateBps: Math.round((4 * GB) / 8880), height: 1080, label: '1080p · 4.0 GB · 80 seeds' },
      ],
      card: movie,
      playKey: 'tt1',
      title: 'Inception',
      magnet: 'magnet:?xt=urn:btih:b&dn=Release%20b',
      release: 'Release b',
      height: 2160,
      label: '2160p · HDR10 · 15.0 GB · 80 seeds',
      subtitles: { kind: 'movie', id: 'tt1' },
    });
  });

  it('lists the other versions to pick from', async () => {
    const onPlay = vi.fn();
    render(() => <Detail catalog={catalog()} card={movie} bandwidthBps={40e6} onPlay={onPlay} onBack={vi.fn()} />);
    await tick();
    expect(screen.getAllByTestId('version').map((v) => v.textContent)).toEqual(['2160p · 60.0 GB · 80 seeds', '2160p · HDR10 · 15.0 GB · 80 seeds', '1080p · 4.0 GB · 80 seeds']);
    press(DOWN);
    press(RIGHT);
    press(RIGHT);
    press(OK);
    expect(onPlay).toHaveBeenCalledWith(expect.objectContaining({ magnet: 'magnet:?xt=urn:btih:c&dn=Release%20c' }));
  });

  it('says when there is nothing to play, or details could not load, and Back leaves', async () => {
    const onBack = vi.fn();
    render(() => <Detail catalog={catalog({ streams: vi.fn(() => Promise.resolve([])) })} card={movie} bandwidthBps={40e6} onPlay={vi.fn()} onBack={onBack} />);
    await tick();
    expect(screen.getByRole('status').textContent).toBe('No versions found yet. Try again later.');
    press(DOWN); // nowhere to go
    press(OK); // nothing to play
    press(BACK);
    expect(onBack).toHaveBeenCalled();
    cleanup();
    render(() => <Detail catalog={catalog({ detail: vi.fn(() => Promise.reject(new Error('x'))), streams: vi.fn(() => Promise.reject(new Error('x'))) })} card={movie} bandwidthBps={40e6} onPlay={vi.fn()} onBack={vi.fn()} />);
    await tick();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Inception');
    expect(screen.getByRole('alert').textContent).toBe('Could not find versions to play. Check the connection and try again.');
  });

  it('offers a free HD copy first and plays it straight, without a torrent', async () => {
    const onPlay = vi.fn();
    const free = vi.fn(() => Promise.resolve([{ url: 'https://archive.org/download/x/x.mp4', height: 1080, sizeBytes: 1, source: 'Internet Archive', license: 'Public domain' }]));
    render(() => <Detail catalog={catalog({ free, streams: vi.fn(() => Promise.resolve([])) })} card={movie} bandwidthBps={40e6} onPlay={onPlay} onBack={vi.fn()} />);
    await tick();
    expect(screen.getByRole('button', { name: /Play/ }).textContent).toBe('Play · Free 1080p');
    expect(screen.getAllByTestId('version').map((v) => v.textContent)).toEqual(['Free 1080p · Internet Archive · Public domain']);
    expect(screen.queryByRole('status')).toBeNull(); // no "No versions found" when a free copy exists
    press(OK);
    expect(onPlay).toHaveBeenCalledWith({ card: movie, playKey: 'tt1', title: 'Inception', magnet: '', release: '', directUrl: 'https://archive.org/download/x/x.mp4', subtitles: { kind: 'movie', id: 'tt1' } });
    press(DOWN);
    press(OK);
    expect(onPlay).toHaveBeenCalledTimes(2);
  });

  it('carries on with torrents when the free source fails', async () => {
    render(() => <Detail catalog={catalog({ free: vi.fn(() => Promise.reject(new Error('down'))) })} card={movie} bandwidthBps={40e6} onPlay={vi.fn()} onBack={vi.fn()} />);
    await tick();
    expect(screen.getByRole('button', { name: /Play/ }).textContent).toBe('Play · 2160p');
  });

  it('shows "Finding versions…" until they arrive', async () => {
    let answer!: (s: StreamOption[]) => void;
    render(() => <Detail catalog={catalog({ streams: vi.fn((): Promise<StreamOption[]> => new Promise((r) => (answer = r))) })} card={movie} bandwidthBps={40e6} onPlay={vi.fn()} onBack={vi.fn()} />);
    await tick();
    expect(screen.getByRole('status').textContent).toBe('Finding versions…');
    answer([stream('c', 1080, 4)]);
    await tick();
    expect(screen.getByRole('button', { name: /Play/ }).textContent).toBe('Play · 1080p');
  });
});

describe('Detail for a series', () => {
  const show: TitleCard = { id: 'tt2', kind: 'series', name: 'The Office' };
  const episodes = [
    { id: 'tt2:1:1', season: 1, episode: 1, name: 'Pilot', thumbnail: 't1' },
    { id: 'tt2:1:2', season: 1, episode: 2, name: 'Diversity Day' },
    { id: 'tt2:2:1', season: 2, episode: 1, name: 'The Dundies' },
    { id: 'tt2:0:1', season: 0, episode: 1, name: 'Webisode' },
  ];

  it('picks a season, then an episode, then its best version or another', async () => {
    const streams = vi.fn(() => Promise.resolve([stream('e', 1080, 0.4, { fileIndex: 3 }), stream('f', 1080, 0.3)]));
    const onPlay = vi.fn();
    render(() => <Detail catalog={catalog({ detail: vi.fn(() => Promise.resolve(detail({ ...show, episodes }))), streams })} card={show} bandwidthBps={40e6} onPlay={onPlay} onBack={vi.fn()} />);
    await tick();
    expect(screen.getAllByTestId('season').map((s) => s.textContent)).toEqual(['Season 1', 'Season 2', 'Specials']);
    expect(screen.getAllByTestId('episode').map((e) => e.textContent)).toEqual(['1Pilot', '2Diversity Day']);
    expect(screen.getByTestId('episode-count').textContent).toBe('2 episodes');
    press(RIGHT);
    expect(screen.getAllByTestId('episode').map((e) => e.textContent)).toEqual(['1The Dundies']);
    press(OK); // on a season: nothing to play yet
    expect(streams).not.toHaveBeenCalled();
    expect(screen.getByTestId('episode-count').textContent).toBe('1 episode');
    press(DOWN);
    press(OK);
    expect(screen.getByRole('status').textContent).toBe('Finding versions…');
    await tick();
    expect(streams).toHaveBeenCalledWith({ kind: 'series', id: 'tt2:2:1' });
    expect(onPlay).not.toHaveBeenCalled(); // choose first, like a film
    expect(screen.getByRole('button', { name: /Play/ }).textContent).toBe('Play · 1080p');
    expect(screen.getAllByTestId('episode-version')).toHaveLength(2);
    press(OK);
    expect(onPlay).toHaveBeenCalledWith({
      candidates: [
        { magnet: 'magnet:?xt=urn:btih:e&dn=Release%20e', fileIndex: 3, bitrateBps: Math.round((0.4 * GB) / 8880), height: 1080, label: '1080p · 410 MB · 80 seeds' },
        { magnet: 'magnet:?xt=urn:btih:f&dn=Release%20f', bitrateBps: Math.round((0.3 * GB) / 8880), height: 1080, label: '1080p · 307 MB · 80 seeds' },
      ],
      card: show, playKey: 'tt2:2:1', episodeTitle: 'S2 E1 · The Dundies', title: 'The Office · S2 E1 · The Dundies', magnet: 'magnet:?xt=urn:btih:e&dn=Release%20e', release: 'Release e', height: 1080, label: '1080p · 410 MB · 80 seeds', fileIndex: 3, subtitles: { kind: 'series', id: 'tt2:2:1' },
    });
    press(RIGHT);
    press(RIGHT);
    press(OK);
    expect(onPlay).toHaveBeenLastCalledWith(expect.objectContaining({ magnet: 'magnet:?xt=urn:btih:f&dn=Release%20f' }));
    expect(onPlay.mock.lastCall![0]).not.toHaveProperty('candidates'); // a version picked by hand plays alone
    press(UP);
  });

  it('scrolls the episodes row to keep the focused episode in view', async () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ id: `tt2:1:${i + 1}`, season: 1, episode: i + 1, name: `E${i + 1}` }));
    render(() => <Detail catalog={catalog({ detail: vi.fn(() => Promise.resolve(detail({ ...show, episodes: many }))) })} card={show} bandwidthBps={40e6} onPlay={vi.fn()} onBack={vi.fn()} />);
    await tick();
    press(DOWN);
    for (let i = 0; i < 4; i++) press(RIGHT);
    expect((document.querySelector('.episodes') as HTMLElement).style.transform).toBe('translateX(-1152px)');
  });

  it('says when an episode has no versions', async () => {
    render(() => <Detail catalog={catalog({ detail: vi.fn(() => Promise.resolve(detail({ ...show, episodes }))), streams: vi.fn(() => Promise.resolve([])) })} card={show} bandwidthBps={40e6} onPlay={vi.fn()} onBack={vi.fn()} />);
    await tick();
    press(DOWN);
    press(OK);
    await tick();
    expect(screen.getByRole('status').textContent).toBe('No versions found yet. Try again later.');
  });

  it('plays an anime film, which has no episodes, like a film', async () => {
    const anime: TitleCard = { id: 'kitsu:2245', kind: 'anime', name: 'Naruto the Movie' };
    const streams = vi.fn(() => Promise.resolve([stream('m', 1080, 2)]));
    const onPlay = vi.fn();
    render(() => <Detail catalog={catalog({ detail: vi.fn(() => Promise.resolve(detail({ ...anime, episodes: [] }))), streams })} card={anime} bandwidthBps={40e6} onPlay={onPlay} onBack={vi.fn()} />);
    await tick();
    expect(streams).toHaveBeenCalledWith({ kind: 'movie', id: 'kitsu:2245' });
    press(OK);
    expect(onPlay).toHaveBeenCalledWith(expect.objectContaining({ subtitles: { kind: 'movie', id: 'kitsu:2245' } }));
  });
});
