import { Show, createSignal, onCleanup, onMount } from 'solid-js';
import { actionFor } from '../remote/keys';
import { formatTime } from './format';
import type { VideoPlayer } from './video-player';

const SKIP_MS = 10_000;
/** Repeated skips within this pause add up into one seek. */
const SEEK_SETTLE_MS = 700;
const HIDE_AFTER_MS = 4_000;

export interface PlayerScreenProps {
  player: VideoPlayer;
  url: string;
  title: string;
  onClose(): void;
  /** Where to report what the player does (the engine's log). */
  report?(message: string): void;
}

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
      case 'back':
      case 'stop':
        return props.onClose();
      default:
        return undefined;
    }
  }

  onMount(() => {
    player.onEvent((event) => {
      if (event.type === 'time') {
        if (target() === undefined) setPosition(event.ms);
      } else if (event.type === 'buffering') {
        report(event.on ? 'buffering' : 'buffered');
        setBuffering(event.on);
      } else if (event.type === 'ended') {
        report('ended');
        props.onClose();
      } else {
        report(`error ${event.message}`);
        setError(event.message);
      }
    });
    document.addEventListener('keydown', onKey);
    player.open(props.url).then(
      ({ durationMs }) => {
        report(`opened, ${durationMs} ms`);
        setDuration(durationMs);
        setStarted(true);
        play();
      },
      (e: Error) => {
        report(`open failed: ${e.message}`);
        setError(e.message);
      },
    );
  });

  onCleanup(() => {
    document.removeEventListener('keydown', onKey);
    clearTimeout(hideTimer);
    clearTimeout(seekTimer);
    player.close();
  });

  const played = () => (duration() > 0 ? (shown() / duration()) * 100 : 0);

  return (
    <div class="player">
      <Show when={buffering()}>
        <div class="player-buffering" role="status">
          Buffering…
        </div>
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
      <div class={`player-overlay${visible() ? '' : ' hidden'}`} data-testid="overlay">
        <h1 class="player-title">{props.title}</h1>
        <div class="player-bar">
          <div class="player-played" data-testid="played" style={{ width: `${played()}%` }} />
        </div>
        <div class="player-time" data-testid="time">
          {formatTime(shown())} / {formatTime(duration())}
        </div>
      </div>
    </div>
  );
}
