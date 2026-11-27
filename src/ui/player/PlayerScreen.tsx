import { For, Show, createSignal, onCleanup, onMount } from 'solid-js';
import type { EngineStatus } from '../../service/engine';
import { cueAt, type Cue } from '../../shared/subtitles/cues';
import { LoadingPanel, type LoadingInfo } from '../screens/LoadingPanel';
import { actionFor } from '../remote/keys';
import { formatSpeed, formatTime } from './format';
import type { VideoPlayer } from './video-player';

const SKIP_MS = 10_000;
/** Repeated skips within this pause add up into one seek. */
const SEEK_SETTLE_MS = 700;
const HIDE_AFTER_MS = 4_000;
/** How often the subtitle checks the player's position. */
const SUBTITLE_TICK_MS = 250;
const TOAST_MS = 2_000;
const PROGRESS_MS = 10_000;

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export interface PlayerScreenProps {
  player: VideoPlayer;
  url: string;
  title: string;
  onClose(): void;
  /** Where to report what the player does (the engine's log). */
  report?(message: string): void;
  /** Loads the subtitle cues to show; undefined when there are none. */
  subtitles?(): Promise<Cue[] | undefined>;
  /** Where to start, to resume a title stopped earlier. */
  startAt?: number;
  /** Told the position every so often and on leaving, to remember where to resume. */
  onProgress?(positionMs: number, durationMs: number): void;
  /** The engine's live state, shown while the picture is not moving. */
  status?(): Promise<EngineStatus>;
  backdrop?: string | undefined;
  subtitle?: string | undefined;
  /** The stream broke after playing (the engine was stopped by the TV): reconnect instead of showing an error. */
  onLost?(): void;
}

const STATUS_MS = 1000;

export function PlayerScreen(props: PlayerScreenProps) {
  const { player } = props;
  const report = (message: string) => props.report?.(`player: ${message}`);
  const [duration, setDuration] = createSignal(0);
  const [position, setPosition] = createSignal(0);
  const [target, setTarget] = createSignal<number | undefined>(undefined);
  const [started, setStarted] = createSignal(false);
  const [playing, setPlaying] = createSignal(false);
  const [buffering, setBuffering] = createSignal(false);
  const [visible, setVisible] = createSignal(true);
  const [error, setError] = createSignal<string | undefined>(undefined);
  const [cues, setCues] = createSignal<Cue[] | undefined>(undefined);
  const [subtitlesOn, setSubtitlesOn] = createSignal(true);
  const [now, setNow] = createSignal(0);
  const [toast, setToast] = createSignal<string | undefined>(undefined);
  // The picture is moving: the first position report after opening.
  const [rolling, setRolling] = createSignal(false);
  const [live, setLive] = createSignal<Omit<LoadingInfo, 'label'>>({});
  const [cached, setCached] = createSignal<Array<[number, number]>>([]);
  const [ahead, setAhead] = createSignal<number | undefined>(undefined);
  let statusTimer: ReturnType<typeof setTimeout> | undefined;
  let gone = false;
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  let tick: ReturnType<typeof setInterval> | undefined;
  let progress: ReturnType<typeof setInterval> | undefined;
  const tell = () => {
    if (started()) props.onProgress?.(player.currentMs(), duration());
  };
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  let seekTimer: ReturnType<typeof setTimeout> | undefined;

  const shown = () => target() ?? position();

  function poke(): void {
    setVisible(true);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => setVisible(!playing()), HIDE_AFTER_MS);
  }

  function play(): void {
    player.play();
    setPlaying(true);
    poke();
  }

  function pause(): void {
    player.pause();
    setPlaying(false);
  }

  function skip(delta: number): void {
    const to = Math.min(duration(), Math.max(0, shown() + delta));
    setTarget(to);
    clearTimeout(seekTimer);
    seekTimer = setTimeout(async () => {
      await player.seek(to);
      setPosition(to);
      setTarget(undefined);
    }, SEEK_SETTLE_MS);
  }

  function say(message: string): void {
    setToast(message);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setToast(undefined), TOAST_MS);
  }

  function toggleSubtitles(): void {
    if (cues() === undefined) return say('No English subtitles found');
    setSubtitlesOn((on) => !on);
    say(subtitlesOn() ? 'Subtitles on' : 'Subtitles off');
  }

  const cue = () => {
    const list = cues();
    return list && subtitlesOn() ? cueAt(list, now()) : undefined;
  };

  function onKey(event: KeyboardEvent): void {
    const action = actionFor(event);
    poke();
    switch (action) {
      case 'select':
      case 'playPause':
        return playing() ? pause() : play();
      case 'play':
        return playing() ? undefined : play();
      case 'pause':
        return playing() ? pause() : undefined;
      case 'left':
      case 'rewind':
        return skip(-SKIP_MS);
      case 'right':
      case 'forward':
        return skip(SKIP_MS);
      case 'up':
        return toggleSubtitles();
      case 'back':
      case 'stop':
        return props.onClose();
      default:
        return undefined;
    }
  }

  async function watchEngine(): Promise<void> {
    // Polled while anything shows it: loading, buffering, or the bar (paused, seeking, a key pressed).
    if (!rolling() || buffering() || visible()) {
      try {
        const status = await (props.status as () => Promise<EngineStatus>)();
        if (status.phase !== 'idle' && status.stats) {
          setLive({ peers: status.stats.peers, discovered: status.stats.discovered, downloadBps: status.stats.downloadBps });
          setCached(status.cached ?? []);
          // Bytes to time, assuming an even bitrate: close enough for "how much is ready".
          setAhead(status.aheadBytes !== undefined && status.fileLength ? (status.aheadBytes / status.fileLength) * duration() : undefined);
        }
      } catch {
        // the engine is busy: ask again
      }
    }
    // An answer that arrives after the player has gone must not start another round.
    if (!gone) statusTimer = setTimeout(() => void watchEngine(), STATUS_MS);
  }

  onMount(() => {
    if (props.status) void watchEngine();
    player.onEvent((event) => {
      if (event.type === 'time') {
        if (started()) setRolling(true);
        if (target() === undefined) setPosition(event.ms);
      } else if (event.type === 'buffering') {
        report(event.on ? 'buffering' : 'buffered');
        setBuffering(event.on);
      } else if (event.type === 'ended') {
        report('ended');
        props.onClose();
      } else {
        report(`error ${event.message}`);
        if (rolling() && props.onLost) props.onLost();
        else setError(event.message);
      }
    });
    document.addEventListener('keydown', onKey);
    props.subtitles?.().then(setCues, () => setCues(undefined));
    tick = setInterval(() => setNow(player.currentMs()), SUBTITLE_TICK_MS);
    player.open(props.url).then(
      async ({ durationMs }) => {
        report(`opened, ${durationMs} ms`);
        setDuration(durationMs);
        if (props.startAt) {
          await player.seek(props.startAt);
          setPosition(props.startAt);
        }
        setStarted(true);
        play();
        progress = setInterval(tell, PROGRESS_MS);
      },
      (e: Error) => {
        report(`open failed: ${e.message}`);
        setError(e.message);
      },
    );
  });

  onCleanup(() => {
    gone = true;
    clearTimeout(statusTimer);
    document.removeEventListener('keydown', onKey);
    clearTimeout(hideTimer);
    clearTimeout(seekTimer);
    clearTimeout(toastTimer);
    clearInterval(tick);
    clearInterval(progress);
    tell();
    player.close();
  });

  const played = () => (duration() > 0 ? (shown() / duration()) * 100 : 0);

  return (
    <div class="player">
      <Show when={!rolling() && !error()}>
        <LoadingPanel
          title={props.title}
          subtitle={props.subtitle}
          backdrop={props.backdrop}
          info={{ label: 'Starting playback…', ...live() }}
        />
      </Show>
      <Show when={rolling() && buffering()}>
        <LoadingPanel title="" overlay info={{ label: 'Buffering', ...live() }} />
      </Show>
      <Show when={error()}>
        {(message) => (
          <div class="player-error" role="alert">
            <h2>This video can't be played</h2>
            <p>{message()}</p>
            <p>Press Back to return.</p>
          </div>
        )}
      </Show>
      <Show when={started() && !playing()}>
        <div class="player-paused" data-testid="paused" aria-label="Paused" />
      </Show>
      <Show when={cue()}>
        {(c) => <div class={`subtitle${visible() ? ' raised' : ''}`} data-testid="subtitle" innerHTML={escapeHtml(c().text).replace(/\n/g, '<br>')} />}
      </Show>
      <Show when={toast()}>
        {(message) => (
          <div class="player-toast" data-testid="toast">
            {message()}
          </div>
        )}
      </Show>
      <div class={`player-overlay${visible() && rolling() ? '' : ' hidden'}`} data-testid="overlay">
        <h1 class="player-title">{props.title}</h1>
        <div class="player-bar">
          <For each={cached()}>
            {([from, to]) => <div class="player-cached" data-testid="cached" style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }} />}
          </For>
          <div class="player-played" data-testid="played" style={{ width: `${played()}%` }} />
        </div>
        <Show when={live().peers !== undefined}>
          <p class="player-live" data-testid="live">
            {live().peers} peers · {formatSpeed(live().downloadBps as number)}
            {ahead() === undefined ? '' : ` · ${formatTime(ahead() as number)} ready ahead`}
          </p>
        </Show>
        <div class="player-footer">
          <div class="player-time" data-testid="time">
            {formatTime(shown())} / {formatTime(duration())}
          </div>
          <div class="player-hints" data-testid="hints">
            <span>OK {playing() ? 'Pause' : 'Play'}</span>
            <span>◀ ▶ 10 s</span>
            <span>▲ Subtitles {cues() === undefined ? 'unavailable' : subtitlesOn() ? 'on' : 'off'}</span>
            <span>Back Exit</span>
          </div>
        </div>
      </div>
    </div>
  );
}
