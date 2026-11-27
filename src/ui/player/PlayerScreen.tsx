import { For, Show, createSignal, onCleanup, onMount } from 'solid-js';
import type { EngineStatus } from '../../service/engine';
import { cueAt, type Cue } from '../../shared/subtitles/cues';
import type { SubtitleMenu } from '../../shared/subtitles/load';
import { TrackPanel, type SubtitleSize } from './TrackPanel';
import { LoadingPanel, type LoadingInfo } from '../screens/LoadingPanel';
import { actionFor } from '../remote/keys';
import { formatSpeed, formatTime } from './format';
import type { VideoPlayer } from './video-player';

/** A held skip key speeds up: the step for the nth press in a row. */
const STEPS: Array<[number, number]> = [
  [3, 10_000],
  [8, 30_000],
  [15, 60_000],
  [Infinity, 300_000],
];
/** Presses closer together than this are one held key. */
const HELD_MS = 450;
/** Repeated skips within this pause add up into one seek. */
const SEEK_SETTLE_MS = 700;
const HINT_MS = 250;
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
  /** Where subtitles come from; English is turned on when there is one. */
  subtitles?: SubtitleMenu;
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
  /** Where the viewer is about to seek, as a fraction of the film, so the engine can fetch it early. */
  onSeekHint?(fraction: number): void;
}

const STATUS_MS = 1000;

export function PlayerScreen(props: PlayerScreenProps) {
  // Taken once: a prop is re-read on every access, and the menu keeps the list it loaded.
  const { player, subtitles: menu } = props;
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
  const [choices, setChoices] = createSignal<string[]>([]);
  const [subtitle, setSubtitle] = createSignal<number | 'off'>('off');
  const [lastSubtitle, setLastSubtitle] = createSignal(0);
  const [offsetMs, setOffsetMs] = createSignal(0);
  const [size, setSize] = createSignal<SubtitleSize>('medium');
  const [panel, setPanel] = createSignal(false);
  let loading = 0;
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
  let lastHint = -Infinity;
  let seekStarted: number | undefined;
  let streak = 0;
  let lastSkip = { at: -Infinity, direction: 0 };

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

  const hint = (to: number) => props.onSeekHint?.(to / duration());

  function skip(direction: -1 | 1): void {
    if (!started()) return; // nothing to seek in before the film opens
    const at = Date.now();
    streak = at - lastSkip.at < HELD_MS && direction === lastSkip.direction ? streak + 1 : 1;
    lastSkip = { at, direction };
    const step = (STEPS.find(([upTo]) => streak <= upTo) as [number, number])[1];
    const to = Math.min(duration(), Math.max(0, shown() + direction * step));
    setTarget(to);
    // While held, the engine hears where the target is at most every HINT_MS.
    if (at - lastHint >= HINT_MS) {
      lastHint = at;
      hint(to);
    }
    clearTimeout(seekTimer);
    seekTimer = setTimeout(async () => {
      hint(to);
      report(`seek to ${formatTime(to)}`);
      seekStarted = Date.now();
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

  function chooseSubtitle(choice: number | 'off'): void {
    const mine = ++loading;
    setSubtitle(choice);
    setCues(undefined);
    if (choice === 'off') return;
    setLastSubtitle(choice);
    (menu as SubtitleMenu).load(choice).then(
      (list) => {
        if (mine === loading) setCues(list);
      },
      () => {
        if (mine === loading) say('These subtitles could not be loaded');
      },
    );
  }

  function toggleSubtitles(): void {
    if (choices().length === 0) return say('No subtitles found');
    chooseSubtitle(subtitle() === 'off' ? lastSubtitle() : 'off');
    say(subtitle() === 'off' ? 'Subtitles off' : `Subtitles: ${choices()[subtitle() as number]}`);
  }

  const cue = () => {
    const list = cues();
    return list && subtitle() !== 'off' ? cueAt(list, now() - offsetMs()) : undefined;
  };

  function onKey(event: KeyboardEvent): void {
    const action = actionFor(event);
    poke();
    if (panel()) return; // the panel has the keys while it is open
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
        return skip(-1);
      case 'right':
      case 'forward':
        return skip(1);
      case 'up':
        return toggleSubtitles();
      case 'down':
        if (!rolling()) return undefined;
        report(`panel: audio ${player.audioTracks().map((t) => t.label).join(', ') || 'none listed'}; subtitles ${choices().length}`);
        return void setPanel(true);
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
        if (seekStarted !== undefined && target() === undefined) {
          report(`seek done in ${Date.now() - seekStarted} ms`);
          seekStarted = undefined;
        }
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
    menu?.choices().then(
      (labels) => {
        setChoices(labels);
        if (labels[0]?.startsWith('English')) chooseSubtitle(0);
      },
      () => setChoices([]),
    );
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
        {(c) => <div class={`subtitle ${size()}${visible() ? ' raised' : ''}`} data-testid="subtitle" innerHTML={escapeHtml(c().text).replace(/\n/g, '<br>')} />}
      </Show>
      <Show when={panel()}>
        <TrackPanel
          audio={player.audioTracks()}
          subtitles={choices()}
          subtitle={subtitle()}
          offsetMs={offsetMs()}
          size={size()}
          onAudio={(index) => {
            player.selectAudio(index);
            setPanel(false);
          }}
          onSubtitle={(choice) => {
            chooseSubtitle(choice);
            setPanel(false);
          }}
          onOffset={(delta) => setOffsetMs((o) => o + delta)}
          onSize={setSize}
          onClose={() => setPanel(false)}
        />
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
          <Show when={target() !== undefined}>
            <div class="scrub-thumb" data-testid="scrub-thumb" style={{ left: `${played()}%` }} />
          </Show>
        </div>
        <Show when={target()}>
          {(t) => (
            <div class="scrub-time" data-testid="scrub-time" style={{ left: `${played()}%` }}>
              {formatTime(t())}
            </div>
          )}
        </Show>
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
            <span>▲ Subtitles {choices().length === 0 ? 'unavailable' : subtitle() === 'off' ? 'off' : 'on'}</span>
            <span>▼ Audio &amp; subtitles</span>
            <span>Back Exit</span>
          </div>
        </div>
      </div>
    </div>
  );
}
