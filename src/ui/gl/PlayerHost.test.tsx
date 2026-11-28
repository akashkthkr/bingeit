import { cleanup, render, screen } from '@solidjs/testing-library';
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Surface } from '../../host/host';
import type { FilmStatus, PlayerScreen, SurfaceEvent } from '../../shared/host-protocol';
import { createFilm } from '../player/film';
import type { PlayerEvent, VideoPlayer } from '../player/video-player';
import { POSITION_MS, PlayerHost, forwardFilm, type PlayerHostProps } from './PlayerHost';

function fakePlayer(durationMs = 600_000) {
  let listener: (e: PlayerEvent) => void = () => {};
  let position = 0;
  const player: VideoPlayer & { emit(e: PlayerEvent): void } = {
    open: vi.fn(() => Promise.resolve({ durationMs })),
    play: vi.fn(),
    pause: vi.fn(),
    seek: vi.fn((ms: number) => {
      position = ms;
      return Promise.resolve();
    }),
    currentMs: () => position,
    onEvent: (l) => void (listener = l),
    close: vi.fn(),
    audioTracks: vi.fn(() => [{ index: 1, label: 'English', language: 'eng', selected: true }]),
    selectAudio: vi.fn(),
    emit: (e) => listener(e),
  };
  return player;
}

const card = { id: 'tt1', kind: 'series' as const, name: 'Show', logo: 'l/1', background: 'b/1' };
const playing: PlayerScreen = { kind: 'player', key: 'player-1', request: { card, playKey: 'tt1:1:1', title: 'Show · S1:E1 · One', episodeTitle: 'S1:E1 · One', magnet: 'm', release: 'R', subtitles: { kind: 'series', id: 'tt1:1:1' } } };
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function mount(over: Partial<PlayerHostProps> = {}) {
  const player = fakePlayer();
  let listener: (event: SurfaceEvent) => void = () => {};
  const sent: Array<Partial<FilmStatus>> = [];
  const shown: string[] = [];
  const surface: Surface = {
    show: (shownScreen, keys) => void shown.push(`${shownScreen.kind} ${keys}`),
    hide: () => {},
    drop: () => {},
    previewing: () => {},
    answer: () => {},
    on: (l) => ((listener = l), () => {}),
    film: (key, status) => void (key === 'player-1' && sent.push(status)),
  };
  const heard = { onClose: vi.fn(), onEpisode: vi.fn(), onVersion: vi.fn(), onToast: vi.fn() };
  render(() => <PlayerHost player={player} url="u" surface={surface} screen={playing} {...heard} {...over} />);
  /** Everything the worker has been told, as it adds it up. */
  const told = (): Partial<FilmStatus> => Object.assign({}, ...sent);
  return { player, sent, told, shown, say: (event: SurfaceEvent) => listener(event), ...heard };
}

describe('the player in the WebGL build', () => {
  it('shows the title\'s art until the picture moves, and tells the worker what the film is doing', async () => {
    const stats = { peers: 4, discovered: 300, verifiedPieces: 0, badPieces: 0, evictedPieces: 0, downloadedBytes: 0, downloadBps: 3 * 1048576, errors: 0 };
    const status = vi.fn(() => Promise.resolve({ phase: 'ready' as const, id: 'x', stats, fileLength: 1000, aheadBytes: 100, cached: [[0, 0.25]] as Array<[number, number]> }));
    const { player, sent, told, shown } = mount({ status, startAt: 90_000, subtitles: { choices: () => Promise.resolve(['English']), load: () => Promise.resolve([{ start: 0, end: 200_000, text: 'Hello' }]) } });
    await vi.advanceTimersByTimeAsync(1000); // the engine is asked again once the film's length is known
    expect(shown.at(-1)).toBe('player true'); // the worker draws the interface, and has the remote
    expect(screen.getByTestId('loading-label').textContent).toBe('Starting playback…');
    expect(screen.getByTestId('loading-stats').textContent).toBe('4 peers · 3.0 MB/s');
    expect(document.querySelector('.player-opening .logo')?.getAttribute('src')).toBe('l/1');
    expect(document.querySelector('.player-opening h2')?.textContent).toBe('S1:E1 · One');
    expect(Object.keys(sent[0] as object).sort()).toEqual(['ahead', 'audio', 'buffering', 'cached', 'cue', 'duration', 'ended', 'ending', 'error', 'offsetMs', 'playing', 'position', 'rolling', 'seeks', 'started', 'subtitle', 'subtitleFailures', 'subtitles', 'swarm']); // all of it at first, in one message
    expect(told()).toMatchObject({ started: true, playing: true, duration: 600_000, position: 90_000, audio: [{ index: 1, label: 'English', language: 'eng', selected: true }], subtitles: ['English'], subtitle: 0, cue: 'Hello', swarm: { peers: 4 }, cached: [[0, 0.25]], ahead: 60_000 });
    const before = sent.length;
    player.emit({ type: 'time', ms: 91_000 });
    await flush();
    expect(screen.queryByTestId('loading-label')).toBeNull(); // the picture moves: the film shows through
    expect(sent.slice(before)).toEqual([{ rolling: true, position: 91_000 }]);
  });

  it('does what the interface asks of the film', async () => {
    const load = vi.fn(() => Promise.resolve([]));
    const { player, say, told, sent, onClose, onEpisode, onVersion } = mount({ subtitles: { choices: () => Promise.resolve(['French', 'English']), load } });
    await flush();
    player.emit({ type: 'time', ms: 5_000 });
    say({ type: 'film', ask: { do: 'pause' } });
    expect(player.pause).toHaveBeenCalled();
    say({ type: 'film', ask: { do: 'play' } });
    expect(player.play).toHaveBeenCalledTimes(2);
    say({ type: 'film', ask: { do: 'seek', ms: 60_000 } });
    say({ type: 'film', ask: { do: 'audio', index: 2 } });
    say({ type: 'film', ask: { do: 'subtitle', choice: 1 } });
    say({ type: 'film', ask: { do: 'shift', ms: 500 } });
    await flush();
    expect(player.seek).toHaveBeenCalledWith(60_000);
    expect(player.selectAudio).toHaveBeenCalledWith(2);
    expect(load).toHaveBeenCalledWith(1);
    expect(told()).toMatchObject({ seeks: 1, position: 60_000, subtitle: 1, offsetMs: 500 });
    // With the bar hidden the worker hears nothing of where the film is; with it back, at once.
    say({ type: 'film', ask: { do: 'watch', on: false } });
    await flush();
    const before = sent.length;
    player.emit({ type: 'time', ms: 61_000 });
    await flush();
    expect(sent).toHaveLength(before);
    say({ type: 'film', ask: { do: 'watch', on: true } });
    await flush();
    expect(sent.slice(before)).toEqual([{ position: 61_000 }]);
    // What is not the film's to do goes to the app: another episode, another version, leaving.
    const episode = { id: 'tt1:1:2', season: 1, episode: 2, name: 'Two' };
    say({ type: 'film', ask: { do: 'episode', episode } });
    expect(onEpisode).toHaveBeenCalledWith(episode);
    say({ type: 'film', ask: { do: 'version', choice: { kind: 'auto' } } });
    expect(onVersion).toHaveBeenLastCalledWith({ kind: 'auto' }, 61_000); // from where the film is
    say({ type: 'film', ask: { do: 'version', choice: { kind: 'auto' }, atMs: 300_000 } });
    expect(onVersion).toHaveBeenLastCalledWith({ kind: 'auto' }, 300_000); // from where a skip was heading
    say({ type: 'film', ask: { do: 'close' } });
    expect(onClose).toHaveBeenCalled();
  });

  it('says why a film cannot be played, and passes on why a version cannot be picked', async () => {
    const { player, told, say, onToast } = mount();
    player.open = vi.fn(() => Promise.reject(new Error('PLAYER_ERROR_NOT_SUPPORTED_FILE')));
    cleanup();
    const second = mount();
    second.player.emit({ type: 'error', message: 'PLAYER_ERROR_CONNECTION_FAILED' });
    await flush();
    expect(screen.getByRole('alert').textContent).toContain('PLAYER_ERROR_CONNECTION_FAILED');
    expect(screen.queryByTestId('loading-label')).toBeNull();
    expect(second.told().error).toBe('PLAYER_ERROR_CONNECTION_FAILED');
    expect(told().error).toBeUndefined();
    second.say({ type: 'sheet', sheet: { title: 'Versions', sub: '', overVideo: true, current: 0, options: [{ value: 0, label: '1080p', sub: 'DTS sound: this TV plays it silently', off: true }] } });
    expect(document.querySelector('.sheet.see-through')).not.toBeNull(); // over the film, undimmed
    expect(document.querySelector('.scrim')).toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 13, cancelable: true }));
    expect(second.onToast).toHaveBeenCalledWith('DTS sound: this TV plays it silently');
    say({ type: 'up' }); // nothing of the first is left to hear it
    expect(onToast).not.toHaveBeenCalled();
  });
});

describe('telling the worker of the film', () => {
  it('sends where the film is a few times a second at most, and nothing after the player has gone', async () => {
    const player = fakePlayer();
    const sent: Array<Partial<FilmStatus>> = [];
    let clock = 1000;
    const dispose = createRoot((dispose) => {
      forwardFilm(createFilm({ player, url: 'u' }), (status) => sent.push(status), () => clock);
      return dispose;
    });
    await flush();
    const before = sent.length;
    player.emit({ type: 'time', ms: 1_000 });
    await flush();
    clock += POSITION_MS - 1;
    player.emit({ type: 'time', ms: 1_200 }); // too soon after the last
    await flush();
    clock += 1;
    player.emit({ type: 'time', ms: 1_250 });
    await flush();
    expect(sent.slice(before)).toEqual([{ rolling: true, position: 1_000 }, { position: 1_250 }]);
    player.emit({ type: 'buffering', on: true }); // what changes otherwise goes at once, with the position
    await flush();
    expect(sent.at(-1)).toEqual({ buffering: true, position: 1_250 });
    player.emit({ type: 'buffering', on: false });
    dispose();
    await flush();
    expect(sent.at(-1)).toEqual({ buffering: true, position: 1_250 });
  });
});
