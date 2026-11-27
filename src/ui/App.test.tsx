import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Catalog } from '../shared/catalog/catalog';
import type { Health } from '../shared/protocol';
import { App } from './App';
import type { VideoPlayer } from './player/video-player';
import { createHistory } from './history/history';
import type { EngineClient } from './service-client';

const health: Health = { app: 'bingeit', version: '1.0.0', runtime: 'node v12.16.3', uptimeSeconds: 1 };
const stats = { peers: 2, discovered: 9, verifiedPieces: 0, badPieces: 0, evictedPieces: 0, downloadedBytes: 0, downloadBps: 0, errors: 0 };
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode }));
const UP = 38, OK = 13, BACK = 10009;
const tick = () => vi.advanceTimersByTimeAsync(0);
const visible = () => document.querySelector('.layer:not(.hidden)');

const card = { id: 'tt1', kind: 'movie' as const, name: 'Inception' };
function catalog(): Catalog {
  return {
    rows: vi.fn(() => Promise.resolve([{ title: 'Popular movies', items: [card] }])),
    search: vi.fn(() => Promise.resolve([])),
    list: vi.fn(() => Promise.resolve([])),
    person: vi.fn(() => Promise.resolve([])),
    detail: vi.fn(() => Promise.resolve({ ...card, genres: [], cast: [], episodes: [] })),
    streams: vi.fn(() => Promise.resolve([{ infoHash: 'h', quality: '1080p' as const, height: 1080, seeds: 9, release: 'R' }])),
    subtitles: vi.fn(() => Promise.resolve([{ id: '1', lang: 'eng', url: 'https://subs/1' }])),
    free: vi.fn(() => Promise.resolve([])),
  };
}
function engine(overrides: Partial<EngineClient> = {}): EngineClient {
  return {
    play: vi.fn(() => Promise.resolve('abc')),
    race: vi.fn(() => Promise.resolve()),
    status: vi.fn(() => Promise.resolve({ phase: 'ready' as const, id: 'abc', stats, files: [], fileIndex: 0, fileLength: 10, bufferedBytes: 10 })),
    stop: vi.fn(() => Promise.resolve()),
    streamUrl: (id) => `http://127.0.0.1:8642/stream/${id}`,
    log: vi.fn(),
    seekHint: vi.fn(),
    ...overrides,
  };
}
const memory = () => {
  const data = new Map<string, string>();
  return createHistory({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) });
};
const fetchText = vi.fn(() => Promise.resolve('1\n00:00:01,000 --> 00:00:02,000\nHi\n'));
function player(): VideoPlayer {
  return { open: vi.fn(() => Promise.resolve({ durationMs: 1000 })), play: vi.fn(), pause: vi.fn(), seek: vi.fn(() => Promise.resolve()), currentMs: () => 0, onEvent: vi.fn(), close: vi.fn(), audioTracks: vi.fn(() => []), selectAudio: vi.fn() };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('App', () => {
  it('shows that the engine is starting, then the home screen', async () => {
    let resolve!: (h: Health) => void;
    render(() => <App connect={() => new Promise((r) => (resolve = r))} engine={engine()} catalog={catalog()} createPlayer={player} fetchText={fetchText} history={memory()} />);
    expect(screen.getByRole('status').textContent).toBe('Starting the engine…');
    resolve(health);
    await tick();
    expect(screen.getByTestId('hero-name').textContent).toBe('Inception');
  });

  it('shows the failure when the engine does not start', async () => {
    render(() => <App connect={() => Promise.reject(new Error('The BingeIt engine did not start'))} engine={engine()} catalog={catalog()} createPlayer={player} fetchText={fetchText} history={memory()} />);
    await tick();
    expect(screen.getByRole('alert').textContent).toBe('The BingeIt engine did not start');
  });

  it('goes home → title → playing, and Back steps back through it, stopping the download', async () => {
    const e = engine();
    const p = player();
    render(() => <App connect={() => Promise.resolve(health)} engine={e} catalog={catalog()} createPlayer={() => p} fetchText={fetchText} history={memory()} />);
    await tick();
    press(OK); // open Inception
    await tick();
    expect(visible()?.querySelector('h1')?.textContent).toBe('Inception');
    press(OK); // Play
    expect(e.play).toHaveBeenCalledWith('magnet:?xt=urn:btih:h&dn=R', undefined);
    await tick();
    expect(p.open).toHaveBeenCalledWith('http://127.0.0.1:8642/stream/abc');
    await tick();
    expect(fetchText).toHaveBeenCalledWith('https://subs/1'); // English subtitles for what plays
    press(39); // scrubbing tells the engine where to fetch
    expect(e.seekHint).toHaveBeenCalled();
    expect(document.body.classList.contains('playing')).toBe(true);
    p.currentMs = () => 120_000; // watched two minutes of a 100-minute film
    (p.open as ReturnType<typeof vi.fn>).mockResolvedValue({ durationMs: 6_000_000 });
    press(BACK);
    await tick();
    expect(e.stop).toHaveBeenCalled();
    expect(document.body.classList.contains('playing')).toBe(false);
    expect(visible()?.classList.contains('hidden')).toBe(false);
    expect(visible()?.querySelector('.detail')).toBeTruthy();
    press(BACK);
    expect(visible()?.querySelector('.browse')).toBeTruthy();
  });

  it('resumes where a title was stopped and lists it under Continue watching', async () => {
    const history = memory();
    history.save({ card, playKey: 'tt1', positionMs: 600_000, durationMs: 6_000_000 });
    const p = player();
    (p.open as ReturnType<typeof vi.fn>).mockResolvedValue({ durationMs: 6_000_000 });
    p.currentMs = () => 700_000;
    render(() => <App connect={() => Promise.resolve(health)} engine={engine()} catalog={catalog()} createPlayer={() => p} fetchText={fetchText} history={history} />);
    await tick();
    expect(screen.getAllByRole('heading', { level: 2 })[0]!.textContent).toBe('Continue watching');
    press(OK);
    await tick();
    press(OK);
    await tick();
    expect(p.seek).toHaveBeenCalledWith(600_000);
    press(BACK);
    await tick();
    expect(history.resumeAt('tt1')).toBe(700_000);
  });

  it('restarts the engine and resumes when the stream breaks mid-film', async () => {
    const history = memory();
    const e = engine();
    const players: VideoPlayer[] = [];
    const make = () => {
      const p = player();
      (p.open as ReturnType<typeof vi.fn>).mockResolvedValue({ durationMs: 6_000_000 });
      p.currentMs = () => 900_000;
      let listener: (ev: unknown) => void = () => {};
      p.onEvent = (l) => void (listener = l as never);
      Object.assign(p, { emit: (ev: unknown) => listener(ev) });
      players.push(p);
      return p;
    };
    const connect = vi.fn(() => Promise.resolve(health));
    render(() => <App connect={connect} engine={e} catalog={catalog()} createPlayer={make} fetchText={fetchText} history={history} />);
    await tick();
    press(OK);
    await tick();
    press(OK);
    await tick();
    const first = players[0] as VideoPlayer & { emit(ev: unknown): void };
    first.emit({ type: 'time', ms: 900_000 });
    first.emit({ type: 'error', message: 'PLAYER_ERROR_CONNECTION_FAILED' });
    await tick();
    await tick();
    expect(connect).toHaveBeenCalledTimes(2);
    expect(e.play).toHaveBeenCalledTimes(2);
    expect(players).toHaveLength(2);
    expect(players[1]!.seek).toHaveBeenCalledWith(900_000);
    cleanup();
    const failing = vi.fn().mockResolvedValueOnce(health).mockRejectedValue(new Error('The BingeIt engine did not start'));
    players.length = 0;
    render(() => <App connect={failing} engine={engine()} catalog={catalog()} createPlayer={make} fetchText={fetchText} history={memory()} />);
    await tick();
    press(OK);
    await tick();
    press(OK);
    await tick();
    const again = players[0] as VideoPlayer & { emit(ev: unknown): void };
    again.emit({ type: 'time', ms: 1000 });
    again.emit({ type: 'error', message: 'x' });
    await tick();
    expect(screen.getByRole('alert').textContent).toBe('The BingeIt engine did not start');
  });

  it('races the versions when Play is pressed, and plays the winner', async () => {
    const c = catalog();
    c.streams = vi.fn(() =>
      Promise.resolve([
        { infoHash: 'a', quality: '1080p' as const, height: 1080, seeds: 9, release: 'A', sizeBytes: 1e9 },
        { infoHash: 'b', quality: '720p' as const, height: 720, seeds: 9, release: 'B', sizeBytes: 5e8 },
      ]),
    );
    const e = engine({ status: vi.fn(() => Promise.resolve({ phase: 'ready' as const, id: 'won', name: 'B release', stats, files: [], fileIndex: 0, fileLength: 10, bufferedBytes: 10 })) });
    const p = player();
    render(() => <App connect={() => Promise.resolve(health)} engine={e} catalog={c} createPlayer={() => p} fetchText={fetchText} history={memory()} />);
    await tick();
    press(OK);
    await tick();
    press(OK);
    await tick();
    expect(e.play).not.toHaveBeenCalled();
    expect((e.race as ReturnType<typeof vi.fn>).mock.calls[0]![0].map((x: { label: string }) => x.label)).toEqual(['1080p · 954 MB · 9 seeds', '720p · 477 MB · 9 seeds']);
    expect(p.open).toHaveBeenCalledWith('http://127.0.0.1:8642/stream/won');
  });

  it('on resume races the torrent played last time first, and remembers the winner', async () => {
    const c = catalog();
    c.streams = vi.fn(() =>
      Promise.resolve([
        { infoHash: 'a', quality: '1080p' as const, height: 1080, seeds: 9, release: 'A', sizeBytes: 1e9 },
        { infoHash: 'b', quality: '720p' as const, height: 720, seeds: 9, release: 'B', sizeBytes: 5e8 },
      ]),
    );
    const history = memory();
    history.save({ card, playKey: 'tt1', positionMs: 600_000, durationMs: 6_000_000, source: { magnet: 'magnet:?xt=urn:btih:b&dn=B', release: 'B', height: 720, label: '720p', fileIndex: 2 } });
    const e = engine({ status: vi.fn(() => Promise.resolve({ phase: 'ready' as const, id: 'b', name: 'B', stats, files: [], fileIndex: 2, fileLength: 10, bufferedBytes: 10 })) });
    const p = player();
    (p.open as ReturnType<typeof vi.fn>).mockResolvedValue({ durationMs: 6_000_000 });
    p.currentMs = () => 700_000;
    render(() => <App connect={() => Promise.resolve(health)} engine={e} catalog={c} createPlayer={() => p} fetchText={fetchText} history={history} />);
    await tick();
    press(OK); // Continue watching
    await tick();
    press(OK);
    await tick();
    const raced = (e.race as ReturnType<typeof vi.fn>).mock.calls[0]![0] as Array<{ magnet: string; label: string; preferred?: boolean; fileIndex?: number }>;
    expect(raced.map((x) => [x.label, x.preferred === true, x.fileIndex])).toEqual([
      ['Last played · 720p', true, 2],
      ['1080p · 954 MB · 9 seeds', false, undefined],
    ]);
    press(BACK);
    await tick();
    expect(history.lastSource('tt1')).toEqual({ magnet: 'magnet:?xt=urn:btih:b&dn=B', release: 'B', height: 720, label: 'Last played · 720p', fileIndex: 2 });
  });

  it('labels a remembered torrent plainly when little is known about it', async () => {
    const c = catalog();
    c.streams = vi.fn(() =>
      Promise.resolve([
        { infoHash: 'a', quality: '1080p' as const, height: 1080, seeds: 9, release: 'A', sizeBytes: 1e9 },
        { infoHash: 'b', quality: '720p' as const, height: 720, seeds: 9, release: 'B', sizeBytes: 5e8 },
      ]),
    );
    const history = memory();
    history.save({ card, playKey: 'tt1', positionMs: 600_000, durationMs: 6_000_000, source: { magnet: 'magnet:?dn=odd', release: 'R' } });
    const e = engine();
    render(() => <App connect={() => Promise.resolve(health)} engine={e} catalog={c} createPlayer={player} fetchText={fetchText} history={history} />);
    await tick();
    press(OK);
    await tick();
    press(OK);
    await tick();
    const raced = (e.race as ReturnType<typeof vi.fn>).mock.calls[0]![0] as Array<{ label: string; height: number }>;
    expect(raced.map((x) => [x.label, x.height])).toEqual([
      ['Last played', 0],
      ['1080p · 954 MB · 9 seeds', 1080],
      ['720p · 477 MB · 9 seeds', 720],
    ]);
  });

  it('plays a free copy straight from its site, without the engine', async () => {
    const e = engine();
    const p = player();
    const c = catalog();
    c.free = vi.fn(() => Promise.resolve([{ url: 'https://archive.org/download/x/x.mp4', height: 1080, sizeBytes: 1, source: 'Internet Archive', license: 'Public domain' }]));
    render(() => <App connect={() => Promise.resolve(health)} engine={e} catalog={c} createPlayer={() => p} fetchText={fetchText} history={memory()} />);
    await tick();
    press(OK);
    await tick();
    press(OK);
    await tick();
    expect(e.play).not.toHaveBeenCalled();
    expect(p.open).toHaveBeenCalledWith('https://archive.org/download/x/x.mp4');
  });

  it('opens search from home, and only the screen on top hears the remote', async () => {
    const c = catalog();
    render(() => <App connect={() => Promise.resolve(health)} engine={engine()} catalog={c} createPlayer={player} fetchText={fetchText} history={memory()} />);
    await tick();
    press(UP);
    press(OK);
    expect(visible()?.querySelector('.search')).toBeTruthy();
    press(OK); // types "a" in search; home must not open a title
    expect(c.detail).not.toHaveBeenCalled();
    (c.search as ReturnType<typeof vi.fn>).mockImplementation(() => Promise.resolve([card]));
    press(OK);
    await vi.advanceTimersByTimeAsync(400);
    for (let i = 0; i < 6; i++) press(39); // right, off the keyboard into the results
    press(OK); // the result
    await tick();
    expect(visible()?.querySelector('.detail')).toBeTruthy();
    press(BACK);
    press(BACK);
    expect(visible()?.querySelector('.browse')).toBeTruthy();
  });

  it('cancels while finding peers, and reports a title the engine refuses', async () => {
    const slow = engine({ status: vi.fn(() => Promise.resolve({ phase: 'finding' as const, id: 'abc', stats })) });
    render(() => <App connect={() => Promise.resolve(health)} engine={slow} catalog={catalog()} createPlayer={player} fetchText={fetchText} history={memory()} />);
    await tick();
    press(OK);
    await tick();
    press(OK);
    await tick();
    press(BACK);
    await tick();
    expect(slow.stop).toHaveBeenCalled();
    expect(visible()?.querySelector('.detail')).toBeTruthy();
    cleanup();
    const refusing = engine({ play: vi.fn(() => Promise.reject(new Error('not a magnet link'))) });
    render(() => <App connect={() => Promise.resolve(health)} engine={refusing} catalog={catalog()} createPlayer={player} fetchText={fetchText} history={memory()} />);
    await tick();
    press(OK);
    await tick();
    press(OK);
    await tick();
    expect(screen.getByRole('alert').textContent).toBe('not a magnet link');
    press(40); // only OK or Back leave the problem screen
    expect(screen.getByRole('alert').textContent).toBe('not a magnet link');
    press(OK);
    expect(visible()?.querySelector('.detail')).toBeTruthy();
  });
});
