import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Surface } from '../../host/host';
import type { FilmStatus, SurfaceEvent, TrailerScreen } from '../../shared/host-protocol';
import { Trailers, createTrailerAvailability } from '../trailer/availability';
import type { WholeTrailer } from './PreviewLayer';
import { TrailerHost } from './TrailerHost';

const trailerScreen: TrailerScreen = { kind: 'trailer', key: 'trailer-1', name: 'Dune', logo: 'l/1', playLabel: 'Play the film' };
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function mount() {
  let listener: (event: SurfaceEvent) => void = () => {};
  const sent: Array<Partial<FilmStatus>> = [];
  const shown: string[] = [];
  const surface: Surface = {
    show: (screen, keys) => void shown.push(`${screen.kind} ${keys}`),
    hide: () => {},
    drop: () => {},
    previewing: () => {},
    answer: () => {},
    say: () => {},
    on: (l) => ((listener = l), () => {}),
    film: (key, status) => void (key === 'trailer-1' && sent.push(status)),
  };
  const stored = new Map<string, string>();
  const trailers = createTrailerAvailability({ getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => void stored.set(key, value) });
  const stage = vi.fn<(trailer: WholeTrailer | undefined) => void>();
  const heard = { onPlay: vi.fn(), onBack: vi.fn() };
  const { container, unmount } = render(() => (
    <Trailers.Provider value={trailers}>
      <TrailerHost surface={surface} screen={trailerScreen} title={{ trailers: ['yt1', 'yt2'] }} stage={stage} {...heard} />
    </Trailers.Provider>
  ));
  /** Everything the worker has been told, as it adds it up. */
  const told = (): Partial<FilmStatus> => Object.assign({}, ...sent);
  /** The trailer in the kept player now. */
  const staged = () => stage.mock.lastCall?.[0];
  const ask = (event: SurfaceEvent) => listener(event);
  return { sent, told, shown, stage, staged, trailers, container, unmount, ask, ...heard };
}

describe('the full trailer in the WebGL build', () => {
  it('puts the title\'s trailer in the kept player and tells the worker what it does, as of a film; it draws nothing itself', async () => {
    const { sent, told, shown, staged, container } = mount();
    await flush();
    expect(shown.at(-1)).toBe('trailer true'); // the worker draws the interface, and has the remote
    expect(container.innerHTML).toBe('');
    expect(staged()?.id).toBe('yt1');
    // All of it at first, in one message: not begun, to play as soon as it can.
    expect(sent).toHaveLength(1);
    expect(told()).toMatchObject({ started: false, rolling: false, playing: true, ended: false, error: undefined, duration: 0, position: 0, seeks: 0, buffering: false, audio: [], subtitles: [], subtitle: 'off', cached: [] });
    staged()?.heard({ state: 'clean' });
    staged()?.heard({ state: 'time', time: 30, duration: 120 });
    await flush();
    expect(sent.slice(1)).toEqual([{ started: true, rolling: true, duration: 120_000, position: 30_000 }]);
    // Paused, or loading more of itself: YouTube says the same of both, and the worker hears nothing of it.
    staged()?.heard({ state: 'hidden' });
    await flush();
    expect(sent).toHaveLength(2);
    staged()?.heard({ state: 'ended' });
    await flush();
    expect(told()).toMatchObject({ ended: true, playing: false });
    staged()?.heard({ state: 'clean' }); // watched again
    await flush();
    expect(told().ended).toBe(false);
  });

  it('does what the interface asks of the trailer', async () => {
    const { sent, told, staged, ask, onPlay, onBack } = mount();
    await flush();
    ask({ type: 'film', ask: { do: 'pause' } }); // before the player can be told: nothing to tell
    const commands: unknown[] = [];
    staged()?.control((command) => void commands.push(command));
    ask({ type: 'film', ask: { do: 'play' } });
    ask({ type: 'film', ask: { do: 'pause' } });
    ask({ type: 'film', ask: { do: 'seek', ms: 60_000 } });
    expect(commands).toEqual([{ cmd: 'play' }, { cmd: 'pause' }, { cmd: 'seek', to: 60 }]);
    await flush();
    expect(told()).toMatchObject({ playing: false, position: 60_000, seeks: 1 }); // the bar is there at once
    // With the bar hidden the worker hears nothing of where the trailer is; with it back, at once.
    ask({ type: 'film', ask: { do: 'watch', on: false } });
    await flush();
    const before = sent.length;
    staged()?.heard({ state: 'time', time: 61, duration: 120 });
    await flush();
    expect(sent.slice(before)).toEqual([{ duration: 120_000, position: 61_000 }]); // its length, new to the worker; never again
    staged()?.heard({ state: 'time', time: 62, duration: 120 });
    await flush();
    expect(sent).toHaveLength(before + 1);
    ask({ type: 'film', ask: { do: 'watch', on: true } });
    await flush();
    expect(sent.at(-1)).toEqual({ position: 62_000 });
    // What a trailer has not (audio tracks, subtitles) is nothing to it; the rest is the app's.
    ask({ type: 'film', ask: { do: 'audio', index: 1 } });
    expect(commands).toHaveLength(3);
    ask({ type: 'film', ask: { do: 'title' } });
    expect(onPlay).toHaveBeenCalled();
    ask({ type: 'film', ask: { do: 'close' } });
    expect(onBack).toHaveBeenCalled();
  });

  it('plays the title\'s next trailer when YouTube refuses one, says so when it refuses them all, and gives the player back when it leaves', async () => {
    const { told, stage, staged, trailers, unmount } = mount();
    await flush();
    staged()?.heard({ state: 'clean' });
    staged()?.heard({ state: 'time', time: 5, duration: 100 });
    await flush();
    trailers.markUnplayable('yt1');
    await flush();
    expect(staged()?.id).toBe('yt2');
    expect(told()).toMatchObject({ started: false, rolling: false, duration: 0, position: 0, playing: true, error: undefined }); // from its start
    trailers.markUnplayable('yt2');
    await flush();
    expect(staged()).toBeUndefined();
    expect(told().error).toBe('unplayable');
    stage.mockClear();
    unmount();
    expect(stage).toHaveBeenCalledWith(undefined);
  });
});
