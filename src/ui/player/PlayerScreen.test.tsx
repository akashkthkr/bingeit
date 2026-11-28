import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayerScreen } from './PlayerScreen';
import type { PlayerEvent, VideoPlayer } from './video-player';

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
    audioTracks: vi.fn(() => []),
    selectAudio: vi.fn(),
    emit: (e) => listener(e),
  };
  return player;
}

const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode }));
const LEFT = 37, RIGHT = 39, ENTER = 13, BACK = 10009, PLAY = 415, PAUSE = 19, FF = 417, REW = 412, STOP = 413;
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const reports: string[] = [];

describe('PlayerScreen while the picture is not moving', () => {
  const stats = { peers: 4, discovered: 300, verifiedPieces: 0, badPieces: 0, evictedPieces: 0, downloadedBytes: 0, downloadBps: 3 * 1048576, errors: 0 };

  it('shows the title art and live swarm until playback starts, never a blank screen or 0:00 / 0:00', async () => {
    const player = fakePlayer();
    const status = vi.fn(() => Promise.resolve({ phase: 'ready' as const, id: 'x', stats }));
    render(() => <PlayerScreen player={player} url="u" title="Sintel" subtitle="2010" backdrop="b" onClose={vi.fn()} status={status} />);
    await flush();
    expect(screen.getByTestId('loading-label').textContent).toBe('Starting playback…');
    expect(screen.getByTestId('loading-stats').textContent).toBe('4 peers · 3.0 MB/s');
    expect(screen.getByTestId('overlay').classList.contains('hidden')).toBe(true);
    player.emit({ type: 'time', ms: 40 });
    expect(screen.queryByTestId('loading-label')).toBeNull();
    expect(screen.getByTestId('overlay').classList.contains('hidden')).toBe(false);
    await vi.advanceTimersByTimeAsync(4500); // the bar fades
    const before = status.mock.calls.length;
    await vi.advanceTimersByTimeAsync(3000);
    expect(status.mock.calls.length).toBe(before); // not polled while playing smoothly with the bar hidden
    player.emit({ type: 'buffering', on: true });
    await vi.advanceTimersByTimeAsync(1000);
    expect(screen.getByTestId('loading-label').textContent).toBe('Buffering…');
    expect(status.mock.calls.length).toBe(before + 1);
  });

  it('ignores position reports from before the stream opened, and an engine answer after leaving', async () => {
    const player = fakePlayer();
    let opened!: (v: { durationMs: number }) => void;
    player.open = vi.fn(() => new Promise<{ durationMs: number }>((r) => (opened = r)));
    let answer!: (s: { phase: 'idle' }) => void;
    const status = vi.fn(() => new Promise<{ phase: 'idle' }>((r) => (answer = r)));
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} status={status} />);
    player.emit({ type: 'time', ms: 0 }); // before open: not yet rolling
    opened({ durationMs: 1000 });
    await flush();
    expect(screen.getByTestId('loading-label').textContent).toBe('Starting playback…');
    cleanup();
    answer({ phase: 'idle' });
    await vi.advanceTimersByTimeAsync(5000);
    expect(status).toHaveBeenCalledTimes(1);
  });

  it('shows on the bar what is downloaded, and the swarm, while the bar is up', async () => {
    const player = fakePlayer(600_000);
    const status = vi.fn(() =>
      Promise.resolve({ phase: 'ready' as const, id: 'x', stats, fileIndex: 0, fileLength: 1000, aheadBytes: 100, cached: [[0, 0.25], [0.5, 0.75]] as Array<[number, number]> }),
    );
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} status={status} />);
    await flush();
    player.emit({ type: 'time', ms: 1000 });
    press(13); // pause: the bar stays up
    await vi.advanceTimersByTimeAsync(1000);
    const segments = screen.getAllByTestId('cached').map((c) => [(c as HTMLElement).style.left, (c as HTMLElement).style.width]);
    expect(segments).toEqual([['0%', '25%'], ['50%', '25%']]);
    expect([...screen.getByTestId('live').querySelectorAll('span')].map((e) => e.textContent)).toEqual(['● 1:00 downloaded ahead', '3.0 MB/s', '4 peers']);
  });

  it('leaves out the time ready ahead when the engine does not know it', async () => {
    const status = vi.fn(() => Promise.resolve({ phase: 'ready' as const, id: 'x', stats }));
    const player = fakePlayer();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} status={status} />);
    await flush();
    await vi.advanceTimersByTimeAsync(1000);
    player.emit({ type: 'time', ms: 1 });
    expect([...screen.getByTestId('live').querySelectorAll('span')].map((e) => e.textContent)).toEqual(['3.0 MB/s', '4 peers']);
    expect(screen.queryAllByTestId('cached')).toHaveLength(0);
  });

  it('keeps going when the engine is briefly unreachable or idle', async () => {
    const status = vi.fn().mockRejectedValueOnce(new Error('busy')).mockResolvedValue({ phase: 'idle' });
    render(() => <PlayerScreen player={fakePlayer()} url="u" title="T" onClose={vi.fn()} status={status} />);
    await vi.advanceTimersByTimeAsync(2500);
    expect(screen.getByTestId('loading-stats').textContent).toBe('');
  });
});

describe('PlayerScreen resume', () => {
  it('starts where it was stopped and reports progress while playing and on leaving', async () => {
    const player = fakePlayer();
    const onProgress = vi.fn();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} startAt={90_000} onProgress={onProgress} />);
    await flush();
    expect(player.seek).toHaveBeenCalledWith(90_000);
    expect(player.play).toHaveBeenCalled();
    expect(screen.getByTestId('time').textContent).toBe('1:30−8:30');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(onProgress).toHaveBeenLastCalledWith(90_000, 600_000);
    cleanup();
    expect(onProgress).toHaveBeenCalledTimes(2);
  });

  it('reports nothing for a stream that never opened', async () => {
    const player = fakePlayer();
    player.open = vi.fn(() => Promise.reject(new Error('bad')));
    const onProgress = vi.fn();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} onProgress={onProgress} />);
    await flush();
    cleanup();
    expect(onProgress).not.toHaveBeenCalled();
  });
});

describe('PlayerScreen subtitles', () => {
  const english = [
    { start: 1000, end: 7000, text: 'Hello' },
    { start: 8000, end: 9000, text: 'Line one\nLine two' },
  ];
  const french = [{ start: 1000, end: 7000, text: 'Bonjour' }];
  const menu = (labels = ['English · BluRay', 'French']) => ({
    choices: vi.fn(() => Promise.resolve(labels)),
    load: vi.fn((i: number) => Promise.resolve(i === 0 ? english : french)),
  });

  it('turns English on, shows the cue for the moment playing, and Up turns subtitles off and on', async () => {
    const player = fakePlayer();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} subtitles={menu()} />);
    await flush();
    player.emit({ type: 'time', ms: 1500 });
    await player.seek(1500);
    await vi.advanceTimersByTimeAsync(300);
    expect(screen.getByTestId('subtitle').textContent).toBe('Hello');
    // Above the bar while it shows: the style raises a cue that follows a visible overlay.
    const raised = () => !screen.getByTestId('overlay').classList.contains('hidden') && !!document.querySelector('[data-testid="overlay"] ~ .cue');
    expect(raised()).toBe(true);
    expect(screen.getByTestId('subtitle').classList.contains('medium')).toBe(true);
    await vi.advanceTimersByTimeAsync(4_500);
    expect(raised()).toBe(false);
    await player.seek(7500);
    await vi.advanceTimersByTimeAsync(300);
    expect(screen.queryByTestId('subtitle')).toBeNull();
    await player.seek(8500);
    await vi.advanceTimersByTimeAsync(300);
    expect(screen.getByTestId('subtitle').querySelector('span')?.innerHTML).toBe('Line one<br>Line two');
    expect(screen.getByTestId('hints').textContent).toBe('Audio & Subtitles');
    press(38);
    expect(screen.queryByTestId('subtitle')).toBeNull();
    expect(screen.getByTestId('toast').textContent).toBe('Subtitles off');
    press(38);
    await flush();
    expect(screen.getByTestId('subtitle')).toBeTruthy();
    expect(screen.getByTestId('toast').textContent).toBe('Subtitles: English · BluRay');
    await vi.advanceTimersByTimeAsync(2500);
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('opens the Audio & subtitles panel with Down: switch audio, subtitles, timing and size', async () => {
    const player = fakePlayer();
    player.audioTracks = vi.fn(() => [
      { index: 1, label: 'English', language: 'eng', selected: true },
      { index: 2, label: 'Polish', language: 'pol', selected: false },
    ]);
    const m = menu();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} subtitles={m} />);
    await flush();
    press(40); // not rolling yet: nothing opens
    expect(document.querySelector('.track-panel')).toBeNull();
    player.emit({ type: 'time', ms: 1500 });
    await player.seek(1500);
    press(40); press(13); // the controls row, then Audio & Subtitles
    expect(document.querySelector('.track-panel')).toBeTruthy();
    press(13); // keys go to the panel, not the player: choosing English again
    expect(player.pause).not.toHaveBeenCalled();
    await flush();
    press(13); // open it again
    press(40);
    press(40);
    press(13); // French
    await flush();
    await vi.advanceTimersByTimeAsync(300);
    expect(m.load).toHaveBeenLastCalledWith(1);
    expect(screen.getByTestId('subtitle').textContent).toBe('Bonjour');
    press(13);
    press(37);
    press(40);
    press(13); // Polish audio
    expect(player.selectAudio).toHaveBeenCalledWith(2);
    press(13);
    press(39);
    press(39);
    press(40);
    press(13); // Later: +0.5 s
    for (let i = 0; i < 4; i++) press(40);
    press(13); // Large
    press(10009);
    expect(document.querySelector('.track-panel')).toBeNull();
    await player.seek(1200); // cue starts at 1000, shown 500 ms later
    await vi.advanceTimersByTimeAsync(300);
    expect(screen.queryByTestId('subtitle')).toBeNull();
    await player.seek(1600);
    await vi.advanceTimersByTimeAsync(300);
    expect(screen.getByTestId('subtitle').classList.contains('large')).toBe(true);
  });

  it('says when no subtitles were found or one fails to load, and ignores an answer overtaken by another choice', async () => {
    const player = fakePlayer();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} subtitles={menu(['French'])} />);
    await flush();
    expect(screen.queryByTestId('subtitle')).toBeNull(); // not English: off until chosen
    cleanup();
    render(() => <PlayerScreen player={fakePlayer()} url="u" title="T" onClose={vi.fn()} subtitles={menu([])} />);
    await flush();
    press(38);
    expect(screen.getByTestId('toast').textContent).toBe('No subtitles found');
    press(13); // OK pauses or plays as usual

    cleanup();
    render(() => <PlayerScreen player={fakePlayer()} url="u" title="T" onClose={vi.fn()} subtitles={{ choices: () => Promise.reject(new Error('offline')), load: vi.fn() }} />);
    await flush();
    press(38);
    expect(screen.getByTestId('toast').textContent).toBe('No subtitles found');
    cleanup();
    let first!: (c: never[]) => void;
    const failing = { choices: () => Promise.resolve(['English', 'French']), load: vi.fn() };
    failing.load.mockImplementationOnce(() => new Promise((r) => (first = r))).mockImplementationOnce(() => Promise.reject(new Error('404')));
    const p = fakePlayer();
    render(() => <PlayerScreen player={p} url="u" title="T" onClose={vi.fn()} subtitles={failing} />);
    await flush();
    press(38); // off
    press(38); // English again: a second load, which fails
    await flush();
    expect(screen.getByTestId('toast').textContent).toBe('These subtitles could not be loaded');
    first([]); // the first load answers late: ignored
    await flush();
    failing.load.mockImplementationOnce(() => Promise.reject(new Error('late')));
    press(38);
    press(38); // a load that fails after being overtaken
    press(38);
    await flush();
  });
});
function mount(player = fakePlayer(), onClose = vi.fn()) {
  render(() => (
    <PlayerScreen player={player} url="http://127.0.0.1:8642/stream/abc" title="Sintel" onClose={onClose} report={(m) => reports.push(m)} />
  ));
  return { player, onClose };
}

describe('PlayerScreen', () => {
  it('opens the stream, starts playing, and shows title and times', async () => {
    const { player } = mount();
    await flush();
    expect(player.open).toHaveBeenCalledWith('http://127.0.0.1:8642/stream/abc');
    expect(player.play).toHaveBeenCalled();
    player.emit({ type: 'time', ms: 65_000 });
    expect(screen.getByText('Sintel')).toBeTruthy();
    expect(screen.getByTestId('time').textContent).toBe('1:05−8:55');
    expect((screen.getByTestId('played') as HTMLElement).style.width).toBe('10.833333333333334%');
  });

  it('toggles pause with OK and play/pause keys, and keeps the bar up while paused', async () => {
    const { player } = mount();
    await flush();
    player.emit({ type: 'time', ms: 0 });
    press(PLAY); // already playing
    expect(player.play).toHaveBeenCalledTimes(1);
    press(ENTER);
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('paused')).toBeTruthy();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(screen.getByTestId('overlay').classList.contains('hidden')).toBe(false);
    press(PLAY);
    expect(player.play).toHaveBeenCalledTimes(2);
    press(PAUSE);
    press(PAUSE); // already paused
    expect(player.pause).toHaveBeenCalledTimes(2);
    press(ENTER);
    expect(player.play).toHaveBeenCalledTimes(3);
  });

  it('hides the bar a few seconds after the last key while playing, and any key brings it back', async () => {
    const { player } = mount();
    await flush();
    player.emit({ type: 'time', ms: 0 });
    await vi.advanceTimersByTimeAsync(4_500);
    expect(screen.getByTestId('overlay').classList.contains('hidden')).toBe(true);
    press(65); // a key with no action of its own
    expect(screen.getByTestId('overlay').classList.contains('hidden')).toBe(false);
  });

  it('adds up repeated skips and seeks once, clamped to the film', async () => {
    const { player } = mount();
    await flush();
    player.emit({ type: 'time', ms: 30_000 });
    press(RIGHT);
    press(RIGHT);
    press(FF);
    player.emit({ type: 'time', ms: 31_000 }); // the old position, while the skip settles
    expect(screen.getByTestId('time').textContent).toBe('1:00−9:00');
    expect(player.seek).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(800);
    expect(player.seek).toHaveBeenCalledWith(60_000);
    press(LEFT);
    press(REW);
    for (let i = 0; i < 10; i++) press(LEFT);
    await vi.advanceTimersByTimeAsync(800);
    expect(player.seek).toHaveBeenLastCalledWith(0);
  });

  it('speeds up while a skip key is held: 10 s, then 30 s, 1 min and 5 min steps, with the target on the bar', async () => {
    const player = fakePlayer(3 * 3600_000);
    const hints: number[] = [];
    const log: string[] = [];
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} onSeekHint={(f) => hints.push(f)} report={(m) => log.push(m)} />);
    press(RIGHT); // before the film opens: nothing to seek in
    expect(hints).toEqual([]);
    await flush();
    player.emit({ type: 'time', ms: 0 });
    for (let i = 0; i < 20; i++) {
      press(RIGHT);
      await vi.advanceTimersByTimeAsync(100); // a held key repeats
    }
    // 3 x 10 s + 5 x 30 s + 7 x 1 min + 5 x 5 min = 35 min
    expect(screen.getByTestId('scrub-time').textContent).toBe('35:00'); // no engine: nothing to say about downloads
    expect(screen.getByTestId('scrub-time').style.transform).toBe(`translateX(-${(2100 / 10800) * 100}%)`);
    expect((screen.getByTestId('scrub-thumb') as HTMLElement).style.left).toBe(`${(2100 / 10800) * 100}%`);
    expect(hints.length).toBeGreaterThan(0);
    await vi.advanceTimersByTimeAsync(800);
    expect(player.seek).toHaveBeenCalledWith(2_100_000);
    expect(hints.at(-1)).toBeCloseTo(2100 / 10800);
    player.emit({ type: 'time', ms: 2_100_000 }); // playing again at the target
    expect(screen.queryByTestId('scrub-time')).toBeNull();
    press(LEFT);
    await vi.advanceTimersByTimeAsync(600); // a pause between presses starts over at 10 s
    press(LEFT);
    await vi.advanceTimersByTimeAsync(800);
    expect(player.seek).toHaveBeenLastCalledWith(2_080_000);
    expect(log.filter((m) => m.includes('seek'))).toEqual(['player: seek to 35:00', 'player: seek done in 200 ms', 'player: seek to 34:40']);
  });

  it('shows buffering, and closes at the end of the film', async () => {
    const { player, onClose } = mount();
    await flush();
    player.emit({ type: 'time', ms: 0 });
    player.emit({ type: 'buffering', on: true });
    expect(screen.getByTestId('loading-label').textContent).toBe('Buffering…');
    player.emit({ type: 'buffering', on: false });
    expect(screen.queryByTestId('loading-label')).toBeNull();
    player.emit({ type: 'ended' });
    expect(onClose).toHaveBeenCalled();
    expect(reports.slice(-4)).toEqual(['player: opened, 600000 ms', 'player: buffering', 'player: buffered', 'player: ended']);
  });

  it('leaves with Back or Stop and releases the player', async () => {
    const { player, onClose } = mount();
    await flush();
    press(BACK);
    press(STOP);
    expect(onClose).toHaveBeenCalledTimes(2);
    cleanup();
    expect(player.close).toHaveBeenCalled();
  });

  it('explains a stream that cannot be played', async () => {
    const player = fakePlayer();
    player.open = vi.fn(() => Promise.reject(new Error('PLAYER_ERROR_NOT_SUPPORTED_FILE')));
    mount(player);
    await flush();
    expect(screen.getByRole('alert').textContent).toContain('PLAYER_ERROR_NOT_SUPPORTED_FILE');
    player.emit({ type: 'time', ms: 1000 });
    player.emit({ type: 'error', message: 'PLAYER_ERROR_CONNECTION_FAILED' });
    expect(screen.getByRole('alert').textContent).toContain('PLAYER_ERROR_CONNECTION_FAILED');
    expect(screen.getByTestId('overlay').classList.contains('hidden')).toBe(true); // only the error card
    expect(reports.slice(-2)).toEqual(['player: open failed: PLAYER_ERROR_NOT_SUPPORTED_FILE', 'player: error PLAYER_ERROR_CONNECTION_FAILED']);
  });

  it('hands a stream that breaks mid-film to onLost instead of showing an error', async () => {
    const player = fakePlayer();
    const onLost = vi.fn();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} onLost={onLost} />);
    await flush();
    player.emit({ type: 'time', ms: 5000 });
    player.emit({ type: 'error', message: 'PLAYER_ERROR_CONNECTION_FAILED' });
    expect(onLost).toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reports the tracks when the panel opens', async () => {
    const player = fakePlayer();
    const log: string[] = [];
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} report={(m) => log.push(m)} />);
    await flush();
    player.emit({ type: 'time', ms: 1 });
    press(40); press(13);
    expect(log.at(-1)).toBe('player: panel: audio none listed; subtitles 0');
  });

  it('plays without anywhere to report to', async () => {
    const player = fakePlayer();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} />);
    await flush();
    expect(player.play).toHaveBeenCalled();
  });
});

describe('PlayerScreen: the controls row, episodes, next episode and versions', () => {
  const UP = 38, DOWN = 40;
  const ep = (season: number, episode: number) => ({ id: `tt2:${season}:${episode}`, season, episode, name: `Ep ${episode}`, ...(episode === 1 ? { thumbnail: 'still/1', overview: 'First' } : {}) });
  const episodes = [ep(1, 1), ep(1, 2), ep(1, 3), ep(2, 1), ep(0, 1)];
  const controls = () => [...document.querySelectorAll('.controls .btn')].map((b) => b.textContent);
  const focusedControl = () => document.querySelector('.controls .btn.focused')?.textContent;
  async function rolling(props: Partial<Parameters<typeof PlayerScreen>[0]> = {}, durationMs = 600_000) {
    const player = fakePlayer(durationMs);
    const onEpisode = vi.fn();
    const onVersion = vi.fn();
    const onClose = vi.fn();
    // Defaults first, then what the test gives (an undefined given here means none).
    const all = { subtitle: 'S1:E2 · Ep 2', logo: 'l/2', ...props };
    render(() => <PlayerScreen player={player} url="u" title="Show · S1:E2 · Ep 2" onClose={onClose} onEpisode={onEpisode} onVersion={onVersion} {...all} />);
    await flush();
    player.emit({ type: 'time', ms: 1000 });
    return { player, onEpisode, onVersion, onClose };
  }

  it('shows the logo and episode, and the controls a series has', async () => {
    await rolling({ episodes: () => episodes, currentEpisode: 'tt2:1:2', versions: () => Promise.resolve([]), versionLabel: '1080p · BluRay · 2.1 GB · 300 seeds' });
    expect(document.querySelector('.ov-top img')?.getAttribute('src')).toBe('l/2');
    expect(document.querySelector('.ep-line')?.textContent).toBe('S1:E2 · Ep 2');
    expect(controls()).toEqual(['Audio & Subtitles', 'Episodes', 'Next episode', 'Version · 1080p']);
  });

  it('shows only Audio & Subtitles for a film, and the title when there is no logo', async () => {
    await rolling({ logo: undefined, subtitle: undefined });
    expect(controls()).toEqual(['Audio & Subtitles']);
    expect(document.querySelector('.ov-top .compact-name')?.textContent).toBe('Show · S1:E2 · Ep 2');
  });

  it('moves along the controls, back up to the bar, and opens the season\'s episodes', async () => {
    const { onEpisode, player } = await rolling({ episodes: () => episodes, currentEpisode: 'tt2:1:2' });
    press(DOWN);
    expect(focusedControl()).toBe('Audio & Subtitles');
    expect(document.querySelector('.pbar.focused')).toBeNull();
    press(LEFT); press(RIGHT); press(RIGHT); press(RIGHT); // stops at the end
    expect(focusedControl()).toBe('Next episode');
    press(LEFT);
    press(ENTER);
    const sheet = screen.getByTestId('episodes');
    expect(sheet.querySelector('h2')?.textContent).toBe('Season 1');
    expect([...sheet.querySelectorAll('.ep h4')].map((h) => h.textContent)).toEqual(['Ep 1', 'Ep 2', 'Ep 3']);
    expect(sheet.querySelector('.ep.focused .playing-now')?.textContent).toBe('PLAYING');
    expect(sheet.querySelector('.ep img')?.getAttribute('src')).toBe('still/1');
    press(LEFT); press(LEFT); press(RIGHT);
    press(UP); // no use in the episodes
    press(ENTER);
    expect(onEpisode).toHaveBeenCalledWith(episodes[1]);
    expect(screen.queryByTestId('episodes')).toBeNull();
    press(ENTER); // the controls row again: Episodes
    press(BACK); // closes the episodes, not the player
    expect(screen.queryByTestId('episodes')).toBeNull();
    press(UP);
    press(ENTER); // the bar again: pause
    expect(player.pause).toHaveBeenCalled();
  });

  it('plays the next episode from the controls, and keeps the last episode of a season moving to the next season', async () => {
    const { onEpisode } = await rolling({ episodes: () => episodes, currentEpisode: 'tt2:1:3' });
    press(DOWN); press(RIGHT); press(RIGHT);
    press(ENTER);
    expect(onEpisode).toHaveBeenCalledWith(episodes[3]); // S2:E1, never the specials
  });

  it('counts down to the next episode near the end, plays it, and OK plays it at once', async () => {
    const { player, onEpisode } = await rolling({ episodes: () => episodes, currentEpisode: 'tt2:1:1' });
    player.emit({ type: 'time', ms: 600_000 - 21_000 });
    await vi.advanceTimersByTimeAsync(300);
    const card = screen.getByTestId('next');
    expect(card.querySelector('h4')?.textContent).toBe('S1:E2 · Ep 2');
    expect(card.querySelector('b')?.textContent).toBe('Next episode in 10 s');
    await vi.advanceTimersByTimeAsync(4_000);
    expect(screen.getByTestId('next').querySelector('b')?.textContent).toMatch(/Next episode in [56] s/);
    press(RIGHT); // other keys still seek while the card shows
    expect(screen.getByTestId('scrub-time')).toBeTruthy();
    press(ENTER);
    expect(onEpisode).toHaveBeenCalledWith(episodes[1]);
  });

  it('plays the next episode when the countdown ends, or when the episode ends; Back stays', async () => {
    const { player, onEpisode, onClose } = await rolling({ episodes: () => episodes, currentEpisode: 'tt2:1:1' });
    player.emit({ type: 'time', ms: 590_000 });
    await vi.advanceTimersByTimeAsync(10_500);
    expect(onEpisode).toHaveBeenCalledWith(episodes[1]);
    cleanup();
    const second = await rolling({ episodes: () => episodes, currentEpisode: 'tt2:1:1' });
    second.player.emit({ type: 'time', ms: 590_000 });
    await vi.advanceTimersByTimeAsync(300);
    press(BACK); // stays, without the card
    expect(screen.queryByTestId('next')).toBeNull();
    expect(second.onClose).not.toHaveBeenCalled();
    second.player.emit({ type: 'ended' });
    expect(second.onEpisode).toHaveBeenCalledWith(episodes[1]);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes at the end of a season finale with nothing after it', async () => {
    const { player, onClose } = await rolling({ episodes: () => [ep(1, 1)], currentEpisode: 'tt2:1:1' });
    player.emit({ type: 'ended' });
    expect(onClose).toHaveBeenCalled();
  });

  it('switches version from here, listing the unplayable ones blocked', async () => {
    const options = [
      { value: { kind: 'auto' as const }, label: 'Best automatically', sub: 'Tries the top versions' },
      { value: { kind: 'torrent' as const, stream: { infoHash: 'a', quality: '720p' as const, height: 720, seeds: 9, release: 'R' } }, label: '720p', detail: '9 sharing' },
      { value: { kind: 'torrent' as const, stream: { infoHash: 'b', quality: '1080p' as const, height: 1080, seeds: 9, release: 'R', audio: 'dts' as const } }, label: '1080p', off: 'DTS sound: this TV plays it silently' },
    ];
    let answer: (o: typeof options) => void = () => {};
    const { player, onVersion } = await rolling({ versions: () => new Promise((r) => (answer = r)) });
    player.emit({ type: 'time', ms: 120_000 });
    press(DOWN); press(RIGHT);
    press(ENTER);
    expect(screen.getByText('Finding versions…')).toBeTruthy();
    answer(options);
    await flush();
    expect(screen.getByRole('dialog', { name: 'Versions' })).toBeTruthy();
    expect(document.querySelector('.scrim')).toBeNull(); // over the video, undimmed
    press(DOWN); press(DOWN);
    press(ENTER);
    expect(screen.getByTestId('toast').textContent).toBe('DTS sound: this TV plays it silently');
    press(UP);
    press(ENTER);
    expect(onVersion).toHaveBeenCalledWith(options[1]?.value, 120_000);
    expect(screen.queryByRole('dialog')).toBeNull();
    press(ENTER); // open again, and close with Back
    answer(options);
    await flush();
    press(BACK);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says when versions cannot be looked up', async () => {
    await rolling({ versions: () => Promise.reject(new Error('offline')) });
    press(DOWN); press(RIGHT);
    press(ENTER);
    await flush();
    expect(screen.getByTestId('toast').textContent).toBe('Could not look up versions');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the paused state, and whether a seek target is downloaded', async () => {
    const stats = { peers: 1, discovered: 300, verifiedPieces: 0, badPieces: 0, evictedPieces: 0, downloadedBytes: 0, downloadBps: 3 * 1048576, errors: 0 };
    const status = vi.fn(() => Promise.resolve({ phase: 'ready' as const, id: 'x', stats, files: [], fileIndex: 0, fileLength: 1000, bufferedBytes: 10, cached: [[0, 0.5]] as Array<[number, number]>, aheadBytes: 500 }));
    const { player } = await rolling({ status, versionLabel: '1080p · WEB' });
    await vi.advanceTimersByTimeAsync(1100);
    expect([...screen.getByTestId('live').querySelectorAll('span')].map((e) => e.textContent)).toEqual(['● 5:00 downloaded ahead', '3.0 MB/s', '1 peer', '1080p · WEB']);
    player.emit({ type: 'buffering', on: true });
    expect(screen.getAllByTestId('loading-stats').at(-1)?.textContent).toBe('1 peer · 3.0 MB/s');
    player.emit({ type: 'buffering', on: false });
    expect(screen.getByTestId('live').querySelector('.ok')).toBeTruthy();
    press(ENTER);
    expect(screen.getByTestId('paused')).toBeTruthy();
    press(RIGHT);
    expect(screen.getByTestId('scrub-time').textContent).toBe('0:11Downloaded · plays instantly');
    expect(screen.queryByTestId('paused')).toBeNull(); // the bubble shows instead
  });

  it('previews the subtitles while the Audio & Subtitles strip is open', async () => {
    const m = { choices: vi.fn(() => Promise.resolve(['English · BluRay'])), load: vi.fn(() => Promise.resolve([])) };
    await rolling({ subtitles: m });
    await flush();
    press(DOWN);
    press(ENTER);
    expect(document.querySelector('.player')?.classList.contains('av-open')).toBe(true);
    expect(screen.getByTestId('subtitle').textContent).toBe('English · BluRay subtitles look like this');
    expect(screen.getByTestId('overlay').classList.contains('hidden')).toBe(true); // the strip only
  });

  it('ignores keys the controls row has no use for', async () => {
    const { player } = await rolling();
    press(DOWN);
    press(PLAY);
    press(DOWN);
    expect(player.play).toHaveBeenCalledTimes(1); // only the start
  });
});

describe('PlayerScreen: seeks that go wrong, and versions that are slow to come', () => {
  const DOWN = 40;

  it('plays on from where it was when a seek fails, and keeps the newer target when skips overlap', async () => {
    const player = fakePlayer();
    const log: string[] = [];
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} report={(m) => log.push(m)} />);
    await flush();
    player.emit({ type: 'time', ms: 30_000 });
    player.seek = vi.fn(() => Promise.reject(new Error('PLAYER_ERROR_SEEK_FAILED')));
    press(RIGHT);
    await vi.advanceTimersByTimeAsync(800);
    expect(log.at(-1)).toBe('player: seek failed: PLAYER_ERROR_SEEK_FAILED');
    expect(screen.queryByTestId('scrub-time')).toBeNull(); // the bar is the film's again
    player.emit({ type: 'time', ms: 31_000 });
    expect(screen.getByTestId('time').textContent).toBe('0:31−9:29');
    expect(log.at(-1)).toBe('player: seek failed: PLAYER_ERROR_SEEK_FAILED'); // nothing was done
    // A seek still under way when another skip comes: the bar stays on the newer target until its own seek is done.
    const done: Array<() => void> = [];
    player.seek = vi.fn(() => new Promise<void>((resolve) => done.push(resolve)));
    press(RIGHT);
    await vi.advanceTimersByTimeAsync(800); // the first seek starts
    press(RIGHT);
    await vi.advanceTimersByTimeAsync(800); // and the second
    done[0]?.();
    await flush();
    expect(screen.getByTestId('scrub-time').textContent).toBe('0:51');
    player.emit({ type: 'time', ms: 32_000 }); // a report from before the second seek: not where the film is going
    done[1]?.();
    await flush();
    expect(screen.queryByTestId('scrub-time')).toBeNull();
    expect(screen.getByTestId('time').textContent).toBe('0:51−9:09');
  });

  it('gives up waiting for the versions with Back, and ignores an answer that comes after', async () => {
    const answers: Array<{ resolve(options: never[]): void; reject(error: Error): void }> = [];
    const player = fakePlayer();
    const onClose = vi.fn();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={onClose} versions={() => new Promise((resolve, reject) => answers.push({ resolve, reject }))} onVersion={vi.fn()} />);
    await flush();
    player.emit({ type: 'time', ms: 1000 });
    press(DOWN); press(RIGHT);
    press(ENTER);
    expect(screen.getByText('Finding versions…')).toBeTruthy();
    press(ENTER); // nothing to pick yet
    press(BACK);
    expect(screen.queryByText('Finding versions…')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    press(ENTER); // asked again
    answers[0]?.resolve([]); // the first look-up answers now: too late
    await flush();
    expect(screen.queryByRole('dialog')).toBeNull();
    press(BACK);
    answers[1]?.reject(new Error('offline')); // and a failure nobody waits for says nothing
    await flush();
    expect(screen.queryByTestId('toast')).toBeNull();
  });
});
