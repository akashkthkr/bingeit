import { describe, expect, it, vi } from 'vitest';
import { CLEAN_AFTER_MS, HIDE_BEFORE_END_S, TRAILER_PAGE, runTrailerPage } from './trailer-page';

function fakeBrowser(search: string) {
  const posted: Array<Record<string, unknown>> = [];
  const listeners: Array<(e: { data: unknown }) => void> = [];
  const appended: Array<{ src: string }> = [];
  let config: { playerVars: Record<string, unknown>; events: Record<string, (e: unknown) => void> } | undefined;
  const player = { playVideo: vi.fn(), pauseVideo: vi.fn(), seekTo: vi.fn(), getDuration: vi.fn(() => 120), getCurrentTime: vi.fn(() => 10), getPlayerState: vi.fn(() => 1) };
  const win: Record<string, unknown> = {
    location: { search },
    parent: { postMessage: (m: Record<string, unknown>, origin: string) => origin === '*' && posted.push(m) },
    addEventListener: (_type: string, f: (e: { data: unknown }) => void) => listeners.push(f),
    setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
    clearTimeout: (t: ReturnType<typeof setTimeout>) => clearTimeout(t),
    setInterval: (f: () => void, ms: number) => setInterval(f, ms),
    YT: {
      Player: function Player(this: unknown, el: string, c: typeof config) {
        expect(el).toBe('player');
        config = c;
        return player;
      },
    },
  };
  const doc = { createElement: () => ({ src: '' }), head: { appendChild: (s: { src: string }) => appended.push(s) } };
  runTrailerPage(win, doc, CLEAN_AFTER_MS, HIDE_BEFORE_END_S);
  return {
    posted, player, appended, win,
    ready: () => (win.onYouTubeIframeAPIReady as () => void)(),
    config: () => config as NonNullable<typeof config>,
    send: (data: unknown) => listeners.forEach((f) => f({ data })),
  };
}

describe('trailer page', () => {
  it('loads YouTube\'s API and embeds the trailer muted and looping for a preview', () => {
    const b = fakeBrowser('?v=yt1');
    expect(b.appended[0]?.src).toBe('https://www.youtube.com/iframe_api');
    b.ready();
    expect(b.config().playerVars).toMatchObject({ autoplay: 1, mute: 1, controls: 0, loop: 1, playlist: 'yt1' });
  });

  it('reports a preview clean only once YouTube\'s own controls have had time to go, and hidden on any other state', () => {
    vi.useFakeTimers();
    const b = fakeBrowser('?v=yt1');
    b.ready();
    b.config().events.onStateChange?.({ data: 1 });
    vi.advanceTimersByTime(CLEAN_AFTER_MS - 100);
    expect(b.posted.filter((m) => m.state === 'clean')).toHaveLength(0);
    vi.advanceTimersByTime(100);
    expect(b.posted.filter((m) => m.state === 'clean')).toHaveLength(1);
    b.config().events.onStateChange?.({ data: 3 }); // buffering
    b.config().events.onStateChange?.({ data: 0 }); // ended
    b.config().events.onError?.({ data: 150 });
    expect(b.posted.slice(-3).map((m) => m.state)).toEqual(['hidden', 'ended', 'error']);
    expect(b.posted.every((m) => m.source === 'bingeit-trailer')).toBe(true);
    vi.useRealTimers();
  });

  it('reports the time twice a second, and hides a preview just before its end', () => {
    vi.useFakeTimers();
    const b = fakeBrowser('?v=yt1');
    b.ready();
    vi.advanceTimersByTime(500);
    expect(b.posted.at(-1)).toEqual({ source: 'bingeit-trailer', state: 'time', time: 10, duration: 120, playing: true });
    b.player.getCurrentTime.mockReturnValue(118);
    b.player.getPlayerState.mockReturnValue(2);
    vi.advanceTimersByTime(500);
    expect(b.posted.slice(-2).map((m) => m.state)).toEqual(['time', 'hidden']);
    b.player.getDuration.mockReturnValue(0); // not known yet
    b.player.getCurrentTime.mockReturnValue(0);
    vi.advanceTimersByTime(500);
    expect(b.posted.at(-1)).toMatchObject({ state: 'time', duration: 0 });
    vi.useRealTimers();
  });

  it('plays a full trailer with sound, clean at once, and takes play, pause and seek', () => {
    vi.useFakeTimers();
    const b = fakeBrowser('?v=yt2&mode=full');
    b.send({ target: 'bingeit-trailer', cmd: 'play' }); // before the player exists: ignored
    b.ready();
    expect(b.config().playerVars).toMatchObject({ mute: 0, loop: 0 });
    b.config().events.onReady?.({ target: b.player });
    expect(b.player.playVideo).toHaveBeenCalledTimes(1);
    b.config().events.onStateChange?.({ data: 1 });
    vi.advanceTimersByTime(0);
    expect(b.posted.at(-1)?.state).toBe('clean');
    b.player.getCurrentTime.mockReturnValue(119);
    vi.advanceTimersByTime(500);
    expect(b.posted.at(-1)?.state).toBe('time'); // a full trailer is not hidden near its end
    b.send({ target: 'bingeit-trailer', cmd: 'pause' });
    b.send({ target: 'bingeit-trailer', cmd: 'play' });
    b.send({ target: 'bingeit-trailer', cmd: 'seek', to: 42 });
    b.send({ target: 'someone-else', cmd: 'pause' });
    b.send(null);
    expect(b.player.pauseVideo).toHaveBeenCalledTimes(1);
    expect(b.player.playVideo).toHaveBeenCalledTimes(2);
    expect(b.player.seekTo).toHaveBeenCalledWith(42, true);
    vi.useRealTimers();
  });

  it('does not ask a preview to play when it is ready, and copes without a video id', () => {
    const b = fakeBrowser('');
    b.ready();
    b.config().events.onReady?.({ target: b.player });
    expect(b.player.playVideo).not.toHaveBeenCalled();
    expect(b.config().playerVars).toMatchObject({ playlist: '' });
  });

  it('is a complete page carrying its own script', () => {
    expect(TRAILER_PAGE).toContain('<div id="player"></div>');
    expect(TRAILER_PAGE).toContain('iframe_api');
    expect(TRAILER_PAGE).toContain(`})(window, document, ${CLEAN_AFTER_MS}, ${HIDE_BEFORE_END_S});`);
  });
});
