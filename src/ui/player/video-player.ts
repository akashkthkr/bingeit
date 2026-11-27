// One interface over the TV's two ways to play video: Samsung's AVPlay
// (hardware decoding, MKV, 4K/HDR) and a plain <video> element as fallback.

export type PlayerEvent =
  | { type: 'time'; ms: number }
  | { type: 'buffering'; on: boolean }
  | { type: 'ended' }
  | { type: 'error'; message: string };

export interface VideoPlayer {
  open(url: string): Promise<{ durationMs: number }>;
  play(): void;
  pause(): void;
  seek(ms: number): Promise<void>;
  currentMs(): number;
  onEvent(listener: (event: PlayerEvent) => void): void;
  close(): void;
}

/** The slice of webapis.avplay used here (Samsung TV web API). */
export interface AvPlayApi {
  open(url: string): void;
  setDisplayRect(x: number, y: number, width: number, height: number): void;
  setStreamingProperty(name: string, value: string): void;
  setListener(listener: {
    onbufferingstart?(): void;
    onbufferingcomplete?(): void;
    oncurrentplaytime?(ms: number): void;
    onstreamcompleted?(): void;
    onerror?(type: string): void;
  }): void;
  prepareAsync(ok: () => void, fail: (error: Error) => void): void;
  play(): void;
  pause(): void;
  seekTo(ms: number, ok: () => void, fail: (error: Error) => void): void;
  getDuration(): number;
  getCurrentTime(): number;
  /** Every track in the file; extra_info is JSON with e.g. {"language":"eng"}. */
  getTotalTrackInfo?(): Array<{ index: number; type: string; extra_info: string }>;
  setSelectTrack?(type: 'AUDIO' | 'TEXT', index: number): void;
  stop(): void;
  close(): void;
}

const isEnglish = (extraInfo: string) => {
  try {
    return /^(eng?|english)$/i.test(String((JSON.parse(extraInfo) as { language?: unknown }).language));
  } catch {
    return false;
  }
};

/** Multi-language releases often start on a dubbed track: switch to English if there is one and it is not first. */
function preferEnglishAudio(avplay: AvPlayApi): void {
  try {
    const audio = (avplay.getTotalTrackInfo?.() ?? []).filter((t) => t.type === 'AUDIO');
    const english = audio.find((t) => isEnglish(t.extra_info));
    if (english && english !== audio[0]) avplay.setSelectTrack?.('AUDIO', english.index);
  } catch {
    // older firmware without track info: keep the default track
  }
}

export function createAvPlayer(avplay: AvPlayApi): VideoPlayer {
  const listeners: Array<(event: PlayerEvent) => void> = [];
  const emit = (event: PlayerEvent) => listeners.forEach((l) => l(event));
  return {
    open(url) {
      avplay.open(url);
      avplay.setDisplayRect(0, 0, 1920, 1080);
      try {
        avplay.setStreamingProperty('SET_MODE_4K', 'TRUE'); // lets UHD files decode at full resolution
      } catch {
        // a set without 4K
      }
      avplay.setListener({
        onbufferingstart: () => emit({ type: 'buffering', on: true }),
        onbufferingcomplete: () => emit({ type: 'buffering', on: false }),
        oncurrentplaytime: (ms) => emit({ type: 'time', ms }),
        onstreamcompleted: () => emit({ type: 'ended' }),
        onerror: (type) => emit({ type: 'error', message: type }),
      });
      return new Promise((resolve, reject) =>
        avplay.prepareAsync(() => {
          preferEnglishAudio(avplay);
          resolve({ durationMs: avplay.getDuration() });
        }, reject),
      );
    },
    play: () => avplay.play(),
    pause: () => avplay.pause(),
    seek: (ms) => new Promise((resolve, reject) => avplay.seekTo(ms, resolve, reject)),
    currentMs: () => avplay.getCurrentTime(),
    onEvent: (listener) => void listeners.push(listener),
    close() {
      try {
        avplay.stop();
      } catch {
        // never started
      }
      avplay.close();
    },
  };
}

export function createHtmlVideoPlayer(video: HTMLVideoElement): VideoPlayer {
  const listeners: Array<(event: PlayerEvent) => void> = [];
  const emit = (event: PlayerEvent) => listeners.forEach((l) => l(event));
  video.addEventListener('timeupdate', () => emit({ type: 'time', ms: video.currentTime * 1000 }));
  video.addEventListener('waiting', () => emit({ type: 'buffering', on: true }));
  video.addEventListener('playing', () => emit({ type: 'buffering', on: false }));
  video.addEventListener('ended', () => emit({ type: 'ended' }));
  video.addEventListener('error', () => emit({ type: 'error', message: 'the video could not be played' }));
  return {
    open(url) {
      return new Promise((resolve, reject) => {
        const loaded = () => {
          video.removeEventListener('error', failed);
          resolve({ durationMs: video.duration * 1000 });
        };
        const failed = () => {
          video.removeEventListener('loadedmetadata', loaded);
          reject(new Error('the video could not be loaded'));
        };
        video.addEventListener('loadedmetadata', loaded, { once: true });
        video.addEventListener('error', failed, { once: true });
        video.src = url;
        video.load();
      });
    },
    play: () => void video.play(),
    pause: () => video.pause(),
    seek: (ms) =>
      new Promise((resolve) => {
        video.addEventListener('seeked', () => resolve(), { once: true });
        video.currentTime = ms / 1000;
      }),
    currentMs: () => video.currentTime * 1000,
    onEvent: (listener) => void listeners.push(listener),
    close() {
      video.pause();
      video.removeAttribute('src');
      video.load();
    },
  };
}

/** Samsung's player on the TV; a <video> element in a desktop browser during development. */
export function choosePlayer(webapis: { avplay?: AvPlayApi } | undefined, doc: Document): VideoPlayer {
  if (webapis?.avplay) return createAvPlayer(webapis.avplay);
  const video = doc.createElement('video');
  video.className = 'fallback-video';
  doc.body.prepend(video);
  return createHtmlVideoPlayer(video);
}
