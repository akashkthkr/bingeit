import { describe, expect, it, vi } from 'vitest';
import { choosePlayer, createAvPlayer, createHtmlVideoPlayer, placeAvPlayer, type AvPlayApi, type PlayerEvent } from './video-player';

function fakeAvPlay(overrides: Partial<AvPlayApi> = {}) {
  let listener: Parameters<AvPlayApi['setListener']>[0] = {};
  const api: AvPlayApi & { fire: typeof listener } = {
    open: vi.fn(),
    setDisplayRect: vi.fn(),
    setStreamingProperty: vi.fn(),
    setListener: vi.fn((l) => (listener = l)),
    prepareAsync: vi.fn((ok) => ok()),
    play: vi.fn(),
    pause: vi.fn(),
    seekTo: vi.fn((_ms, ok) => ok()),
    getDuration: vi.fn(() => 5000),
    getCurrentTime: vi.fn(() => 1200),
    stop: vi.fn(),
    close: vi.fn(),
    get fire() {
      return listener;
    },
    ...overrides,
  };
  return api;
}

describe('createAvPlayer (Samsung AVPlay)', () => {
  it('opens full screen, prepares, and reports duration', async () => {
    const api = fakeAvPlay();
    const player = createAvPlayer(api);
    expect(await player.open('http://127.0.0.1:8642/stream/x')).toEqual({ durationMs: 5000 });
    expect(api.open).toHaveBeenCalledWith('http://127.0.0.1:8642/stream/x');
    expect(api.setDisplayRect).toHaveBeenCalledWith(0, 0, 1920, 1080);
    expect(api.setStreamingProperty).toHaveBeenCalledWith('SET_MODE_4K', 'TRUE');
  });

  it('switches to the English audio track when a dubbed one comes first', async () => {
    const track = (index: number, type: string, language: string) => ({ index, type, extra_info: JSON.stringify({ language }) });
    const api = fakeAvPlay({
      getTotalTrackInfo: vi.fn(() => [track(0, 'VIDEO', ''), track(1, 'AUDIO', 'pol'), track(2, 'AUDIO', 'eng'), track(3, 'TEXT', 'eng')]),
      setSelectTrack: vi.fn(),
    });
    await createAvPlayer(api).open('u');
    expect(api.setSelectTrack).toHaveBeenCalledWith('AUDIO', 2);
  });

  it('lists the audio tracks by language, codec and channels, and switches between them', async () => {
    const track = (index: number, language: string, fourCC: string, channels: number) => ({ index, type: 'AUDIO', extra_info: JSON.stringify({ language, fourCC, channels }) });
    const api = fakeAvPlay({
      getTotalTrackInfo: vi.fn(() => [track(1, 'pol', 'AC3', 6), track(2, 'eng', 'EAC3', 6), track(3, 'xx', 'audio/x-dts', 3), track(4, '', 'audio/mpeg', 2)]),
      setSelectTrack: vi.fn(),
    });
    const player = createAvPlayer(api);
    await player.open('u');
    expect(player.audioTracks()).toEqual([
      { index: 1, label: 'Polish · Dolby Digital · 5.1', language: 'pol', selected: false },
      { index: 2, label: 'English · Dolby Digital Plus · 5.1', language: 'eng', selected: true },
      { index: 3, label: 'xx · DTS · 3 ch', language: 'xx', selected: false },
      { index: 4, label: 'Track 4 · AAC · Stereo', language: '', selected: false },
    ]);
    player.selectAudio(1);
    expect(api.setSelectTrack).toHaveBeenLastCalledWith('AUDIO', 1);
    expect(player.audioTracks().find((t) => t.selected)?.index).toBe(1);
  });

  it('lists no audio tracks without track info, or when it throws', async () => {
    expect(createAvPlayer(fakeAvPlay()).audioTracks()).toEqual([]);
    const throwing = createAvPlayer(fakeAvPlay({ getTotalTrackInfo: vi.fn(() => { throw new Error('x'); }) }));
    expect(throwing.audioTracks()).toEqual([]);
    const unnamed = createAvPlayer(fakeAvPlay({ getTotalTrackInfo: vi.fn(() => [{ index: 0, type: 'AUDIO', extra_info: '{}' }]) }));
    expect(unnamed.audioTracks()[0]!.label).toBe('Track 1');
  });

  it('leaves the audio alone when English is already first, absent, or the firmware has no track info', async () => {
    const track = (index: number, language: string) => ({ index, type: 'AUDIO', extra_info: language === 'bad' ? '{' : JSON.stringify({ language }) });
    for (const tracks of [[track(1, 'en'), track(2, 'pol')], [track(1, 'pol'), track(2, 'bad')], []]) {
      const api = fakeAvPlay({ getTotalTrackInfo: vi.fn(() => tracks), setSelectTrack: vi.fn() });
      await createAvPlayer(api).open('u');
      expect(api.setSelectTrack).not.toHaveBeenCalled();
    }
    await createAvPlayer(fakeAvPlay()).open('u'); // no track API at all
    const throwing = fakeAvPlay({ getTotalTrackInfo: vi.fn(() => { throw new Error('not ready'); }) });
    await expect(createAvPlayer(throwing).open('u')).resolves.toEqual({ durationMs: 5000 });
  });

  it('plays, pauses, seeks and reads the position', async () => {
    const api = fakeAvPlay();
    const player = createAvPlayer(api);
    await player.open('u');
    player.play();
    player.pause();
    await player.seek(3000);
    expect(api.play).toHaveBeenCalled();
    expect(api.pause).toHaveBeenCalled();
    expect(api.seekTo).toHaveBeenCalledWith(3000, expect.any(Function), expect.any(Function));
    expect(player.currentMs()).toBe(1200);
  });

  it('turns AVPlay callbacks into events', async () => {
    const api = fakeAvPlay();
    const player = createAvPlayer(api);
    const events: PlayerEvent[] = [];
    player.onEvent((e) => events.push(e));
    await player.open('u');
    api.fire.onbufferingstart?.();
    api.fire.onbufferingcomplete?.();
    api.fire.oncurrentplaytime?.(4000);
    api.fire.onstreamcompleted?.();
    api.fire.onerror?.('PLAYER_ERROR_CONNECTION_FAILED');
    expect(events).toEqual([
      { type: 'buffering', on: true },
      { type: 'buffering', on: false },
      { type: 'time', ms: 4000 },
      { type: 'ended' },
      { type: 'error', message: 'PLAYER_ERROR_CONNECTION_FAILED' },
    ]);
  });

  it('works on sets without 4K mode, and rejects failed prepares and seeks', async () => {
    const api = fakeAvPlay({
      setStreamingProperty: vi.fn(() => {
        throw new Error('no 4K');
      }),
      prepareAsync: vi.fn((_ok, fail) => fail(new Error('bad stream'))),
      seekTo: vi.fn((_ms, _ok, fail) => fail(new Error('seek failed'))),
    });
    const player = createAvPlayer(api);
    await expect(player.open('u')).rejects.toThrow('bad stream');
    await expect(player.seek(1)).rejects.toThrow('seek failed');
  });

  it('close stops and releases the player, even if it was never started', () => {
    const api = fakeAvPlay({
      stop: vi.fn(() => {
        throw new Error('not playing');
      }),
    });
    createAvPlayer(api).close();
    expect(api.close).toHaveBeenCalled();
  });
});

describe('createHtmlVideoPlayer (<video> fallback)', () => {
  function video() {
    const el = document.createElement('video');
    let time = 0;
    Object.defineProperty(el, 'duration', { value: 12.5 });
    Object.defineProperty(el, 'currentTime', { get: () => time, set: (v: number) => { time = v; el.dispatchEvent(new Event('seeked')); } });
    el.play = vi.fn(() => Promise.resolve());
    el.pause = vi.fn();
    el.load = vi.fn(() => el.dispatchEvent(new Event('loadedmetadata')));
    return el;
  }

  it('loads, plays, pauses, seeks and reports events', async () => {
    const el = video();
    const player = createHtmlVideoPlayer(el);
    const events: PlayerEvent[] = [];
    player.onEvent((e) => events.push(e));
    expect(await player.open('http://x/v.mp4')).toEqual({ durationMs: 12500 });
    expect(el.src).toBe('http://x/v.mp4');
    player.play();
    player.pause();
    await player.seek(2000);
    expect(player.currentMs()).toBe(2000);
    el.dispatchEvent(new Event('timeupdate'));
    el.dispatchEvent(new Event('waiting'));
    el.dispatchEvent(new Event('playing'));
    el.dispatchEvent(new Event('ended'));
    el.dispatchEvent(new Event('error'));
    expect(events).toEqual([
      { type: 'time', ms: 2000 },
      { type: 'buffering', on: true },
      { type: 'buffering', on: false },
      { type: 'ended' },
      { type: 'error', message: 'the video could not be played' },
    ]);
    expect(player.audioTracks()).toEqual([]);
    player.selectAudio(1); // nothing to switch
    player.close();
    expect(el.getAttribute('src')).toBeNull();
  });

  it('rejects a video that fails to load', async () => {
    const el = video();
    el.load = vi.fn(() => el.dispatchEvent(new Event('error')));
    await expect(createHtmlVideoPlayer(el).open('http://x/bad')).rejects.toThrow('the video could not be loaded');
  });
});

describe('choosePlayer', () => {
  it('uses AVPlay on a TV and a <video> element elsewhere', async () => {
    const api = fakeAvPlay();
    await choosePlayer({ webapis: { avplay: api } }, document).open('u');
    expect(api.open).toHaveBeenCalledWith('u');
    choosePlayer({}, document);
    expect(document.body.firstElementChild?.className).toBe('fallback-video');
  });

  it('puts AVPlay\'s element first in the page before AVPlay plays (the WebGL build\'s page holds none), once', () => {
    document.body.innerHTML = '<canvas id="screen"></canvas><div id="root"></div>'; // as gl.html has it
    choosePlayer({ webapis: { avplay: fakeAvPlay() } }, document);
    choosePlayer({ webapis: { avplay: fakeAvPlay() } }, document);
    expect([...document.body.children].map((e) => e.id)).toEqual(['av-player', 'screen', 'root']);
    expect(document.body.firstElementChild?.getAttribute('type')).toBe('application/avplayer');
  });

  it('keeps the element the page holds (the DOM build\'s), and makes none for a <video> element', () => {
    document.body.innerHTML = '<div id="root"></div><object id="av-player" type="application/avplayer"></object>';
    placeAvPlayer(document);
    expect([...document.body.children].map((e) => e.id)).toEqual(['root', 'av-player']);
    document.body.innerHTML = '<div id="root"></div>';
    choosePlayer({}, document);
    expect(document.getElementById('av-player')).toBeNull();
  });
});
