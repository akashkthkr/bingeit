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

describe('PlayerScreen resume', () => {
  it('starts where it was stopped and reports progress while playing and on leaving', async () => {
    const player = fakePlayer();
    const onProgress = vi.fn();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} startAt={90_000} onProgress={onProgress} />);
    await flush();
    expect(player.seek).toHaveBeenCalledWith(90_000);
    expect(player.play).toHaveBeenCalled();
    expect(screen.getByTestId('time').textContent).toBe('1:30 / 10:00');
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
  const cues = [
    { start: 1000, end: 7000, text: 'Hello' },
    { start: 8000, end: 9000, text: 'Line one\nLine two' },
  ];

  it('shows the cue for the moment playing, and Up turns subtitles off and on', async () => {
    const player = fakePlayer();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} subtitles={() => Promise.resolve(cues)} />);
    await flush();
    await player.seek(1500);
    await vi.advanceTimersByTimeAsync(300);
    expect(screen.getByTestId('subtitle').textContent).toBe('Hello');
    expect(screen.getByTestId('subtitle').classList.contains('raised')).toBe(true); // above the bar while it shows
    await vi.advanceTimersByTimeAsync(4_500);
    expect(screen.getByTestId('subtitle').classList.contains('raised')).toBe(false);
    await player.seek(7500);
    await vi.advanceTimersByTimeAsync(300);
    expect(screen.queryByTestId('subtitle')).toBeNull();
    await player.seek(8500);
    await vi.advanceTimersByTimeAsync(300);
    expect(screen.getByTestId('subtitle').innerHTML).toBe('Line one<br>Line two');
    press(38);
    expect(screen.queryByTestId('subtitle')).toBeNull();
    expect(screen.getByTestId('toast').textContent).toBe('Subtitles off');
    press(38);
    expect(screen.getByTestId('subtitle')).toBeTruthy();
    expect(screen.getByTestId('toast').textContent).toBe('Subtitles on');
    await vi.advanceTimersByTimeAsync(2500);
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('says when no subtitles could be found, and plays on', async () => {
    const player = fakePlayer();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} subtitles={() => Promise.resolve(undefined)} />);
    await flush();
    press(38);
    expect(screen.getByTestId('toast').textContent).toBe('No English subtitles found');
    cleanup();
    render(() => <PlayerScreen player={fakePlayer()} url="u" title="T" onClose={vi.fn()} subtitles={() => Promise.reject(new Error('offline'))} />);
    await flush();
    press(38);
    expect(screen.getByTestId('toast').textContent).toBe('No English subtitles found');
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
    expect(screen.getByTestId('time').textContent).toBe('1:05 / 10:00');
    expect((screen.getByTestId('played') as HTMLElement).style.width).toBe('10.833333333333334%');
  });

  it('toggles pause with OK and play/pause keys, and keeps the bar up while paused', async () => {
    const { player } = mount();
    await flush();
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
    mount();
    await flush();
    await vi.advanceTimersByTimeAsync(4_500);
    expect(screen.getByTestId('overlay').classList.contains('hidden')).toBe(true);
    press(40); // down: no action of its own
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
    expect(screen.getByTestId('time').textContent).toBe('1:00 / 10:00');
    expect(player.seek).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(800);
    expect(player.seek).toHaveBeenCalledWith(60_000);
    press(LEFT);
    press(REW);
    for (let i = 0; i < 10; i++) press(LEFT);
    await vi.advanceTimersByTimeAsync(800);
    expect(player.seek).toHaveBeenLastCalledWith(0);
  });

  it('shows buffering, and closes at the end of the film', async () => {
    const { player, onClose } = mount();
    await flush();
    player.emit({ type: 'buffering', on: true });
    expect(screen.getByRole('status').textContent).toBe('Buffering…');
    player.emit({ type: 'buffering', on: false });
    expect(screen.queryByRole('status')).toBeNull();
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
    player.emit({ type: 'error', message: 'PLAYER_ERROR_CONNECTION_FAILED' });
    expect(screen.getByRole('alert').textContent).toContain('PLAYER_ERROR_CONNECTION_FAILED');
    expect(reports.slice(-2)).toEqual(['player: open failed: PLAYER_ERROR_NOT_SUPPORTED_FILE', 'player: error PLAYER_ERROR_CONNECTION_FAILED']);
  });

  it('plays without anywhere to report to', async () => {
    const player = fakePlayer();
    render(() => <PlayerScreen player={player} url="u" title="T" onClose={vi.fn()} />);
    await flush();
    expect(player.play).toHaveBeenCalled();
  });
});
