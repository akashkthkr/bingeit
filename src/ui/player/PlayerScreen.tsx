import { For, Show, createEffect, createMemo, createSignal, onCleanup, onMount } from 'solid-js';
import type { EngineStatus } from '../../service/engine';
import type { Episode } from '../../shared/catalog/catalog';
import { cueAt, type Cue } from '../../shared/subtitles/cues';
import type { SubtitleMenu } from '../../shared/subtitles/load';
import { Img } from '../browse/meta';
import { LAYOUT, u } from '../design/tokens';
import { actionFor } from '../remote/keys';
import { Sheet } from '../shell/Sheet';
import type { VersionChoice, VersionOption } from '../title/model';
import { formatSpeed, formatTime } from './format';
import { TrackPanel, type SubtitleSize } from './TrackPanel';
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
  /** The title's logo, shown instead of its name. */
  logo?: string | undefined;
  /** The version playing ("1080p · BluRay · 2.1 GB · 300 seeds"): its first part names the Version button. */
  versionLabel?: string | undefined;
  /** A series: its episodes (once known) and the one playing; Episodes and Next episode then show. */
  episodes?: (() => Episode[] | undefined) | undefined;
  currentEpisode?: string | undefined;
  onEpisode?: ((episode: Episode) => void) | undefined;
  /** The versions of what plays, to switch to: it restarts on the one picked, where it is now. */
  versions?: (() => Promise<VersionOption[]>) | undefined;
  onVersion?: ((choice: VersionChoice, atMs: number) => void) | undefined;
}

const STATUS_MS = 1000;
/** A series: the next-episode card shows this long before the end, counting down from NEXT_COUNTDOWN_MS. */
export const NEXT_LEAD_MS = 22_000;
export const NEXT_COUNTDOWN_MS = 10_000;

type Panel = 'av' | 'episodes' | 'versions';
type Control = 'av' | 'episodes' | 'next' | 'versions';
const CONTROL_LABEL: Record<Control, string> = { av: 'Audio & Subtitles', episodes: 'Episodes', next: 'Next episode', versions: 'Version' };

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
  const [panel, setPanel] = createSignal<Panel | undefined>(undefined);
  const [zone, setZone] = createSignal<'bar' | 'controls'>('bar');
  const [control, setControl] = createSignal(0);
  const [episodeAt, setEpisodeAt] = createSignal(0);
  const [versionOptions, setVersionOptions] = createSignal<VersionOption[] | undefined>(undefined);
  const [nextDismissed, setNextDismissed] = createSignal(false);
  const [nextShownAt, setNextShownAt] = createSignal<number | undefined>(undefined);
  /** Real time, ticking with the subtitles: the next-episode countdown is in real seconds. */
  const [clock, setClock] = createSignal(Date.now());
  let loading = 0;
  const [now, setNow] = createSignal(0);
  const [toast, setToast] = createSignal<string | undefined>(undefined);
  // The picture is moving: the first position report after opening.
  const [rolling, setRolling] = createSignal(false);
  const [live, setLive] = createSignal<{ peers?: number; discovered?: number; downloadBps?: number }>({});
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

  // A series' episodes, the one after this, and the controls row.
  const episodes = () => props.episodes?.() ?? [];
  const seasonEpisodes = () => {
    const now = episodes().find((e) => e.id === props.currentEpisode);
    return now ? episodes().filter((e) => e.season === now.season) : [];
  };
  const next = createMemo(() => {
    const list = episodes().filter((e) => e.season !== 0);
    const i = list.findIndex((e) => e.id === props.currentEpisode);
    return i >= 0 ? list[i + 1] : undefined;
  });
  const controls = (): Control[] => [
    'av',
    ...(seasonEpisodes().length > 0 && props.onEpisode ? (['episodes'] as Control[]) : []),
    ...(next() && props.onEpisode ? (['next'] as Control[]) : []),
    ...(props.versions && props.onVersion ? (['versions'] as Control[]) : []),
  ];
  const quality = () => props.versionLabel?.split(' · ')[0];
  const nextCard = () => !!next() && !!props.onEpisode && !nextDismissed() && started() && playing() && duration() > 0 && duration() - position() <= NEXT_LEAD_MS;
  const nextLeft = () => Math.max(0, NEXT_COUNTDOWN_MS - (clock() - (nextShownAt() ?? clock())));
  createEffect(() => {
    if (nextCard()) {
      if (nextShownAt() === undefined) setNextShownAt(clock());
    } else setNextShownAt(undefined);
  });
  createEffect(() => {
    if (nextCard() && nextShownAt() !== undefined && nextLeft() === 0) playNext();
  });
  /** Only reached with a next episode and somewhere to play it (the card, the control and the end check both). */
  function playNext(): void {
    (props.onEpisode as (e: Episode) => void)(next() as Episode);
  }

  function openControl(c: Control): void {
    if (c === 'av') {
      report(`panel: audio ${player.audioTracks().map((t) => t.label).join(', ') || 'none listed'}; subtitles ${choices().length}`);
      return void setPanel('av');
    }
    if (c === 'episodes') {
      setEpisodeAt(Math.max(0, seasonEpisodes().findIndex((e) => e.id === props.currentEpisode)));
      return void setPanel('episodes');
    }
    if (c === 'next') return playNext();
    setVersionOptions(undefined);
    setPanel('versions');
    (props.versions as () => Promise<VersionOption[]>)().then(setVersionOptions, () => {
      setPanel(undefined);
      say('Could not look up versions');
    });
  }

  function onKey(event: KeyboardEvent): void {
    const action = actionFor(event);
    poke();
    if (panel() === 'episodes') {
      const list = seasonEpisodes();
      if (action === 'back') setPanel(undefined);
      else if (action === 'left') setEpisodeAt(Math.max(0, episodeAt() - 1));
      else if (action === 'right') setEpisodeAt(Math.min(list.length - 1, episodeAt() + 1));
      else if (action === 'select') {
        setPanel(undefined);
        props.onEpisode?.(list[episodeAt()] as Episode);
      }
      return;
    }
    if (panel()) return; // the panel has the keys while it is open
    if (nextCard()) {
      if (action === 'select') return playNext();
      if (action === 'back') return void setNextDismissed(true);
    }
    if (action === 'back' || action === 'stop') return props.onClose();
    if (zone() === 'controls') {
      const list = controls();
      if (action === 'up') setZone('bar');
      else if (action === 'left') setControl(Math.max(0, control() - 1));
      else if (action === 'right') setControl(Math.min(list.length - 1, control() + 1));
      else if (action === 'select') openControl(list[Math.min(control(), list.length - 1)] as Control);
      return;
    }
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
        return void setZone('controls');
      default:
        return undefined;
    }
  }

  async function watchEngine(): Promise<void> {
    // Polled while anything shows it: loading, buffering, or the bar (paused, seeking, a key pressed).
    if (!rolling() || buffering() || visible()) {
      try {
        const status = await (props.status as () => Promise<EngineStatus>)();
        if ('stats' in status && status.stats) {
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
        // A series plays on into the next episode.
        if (next() && props.onEpisode) playNext();
        else props.onClose();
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
    tick = setInterval(() => {
      setNow(player.currentMs());
      setClock(Date.now());
    }, SUBTITLE_TICK_MS);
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
  const fraction = (ms: number) => ms / duration(); // seeking needs a duration: it waits for the film to open
  const downloaded = (ms: number) => cached().some(([from, to]) => fraction(ms) >= from && fraction(ms) <= to);
  const liveLine = () => {
    const l = live();
    return l.peers === undefined ? '' : `${l.peers} ${l.peers === 1 ? 'peer' : 'peers'} · ${formatSpeed(l.downloadBps as number)}`;
  };
  // Subtitles while the panel is open: the real line, or a sample so size and timing show at once.
  const shownCue = () => cue()?.text ?? (panel() === 'av' && subtitle() !== 'off' ? `${choices()[subtitle() as number] as string} subtitles look like this` : undefined);

  return (
    <div class="player" classList={{ 'av-open': panel() === 'av' }}>
      <Show when={!rolling() && !error()}>
        <div class="starting player-opening">
          <div class="backdrop">
            <Img src={props.backdrop} />
          </div>
          <div class="start-info">
            <Show when={props.logo} fallback={<div class="title-text">{props.title}</div>}>
              <Img class="logo" src={props.logo} alt={props.title} />
            </Show>
            <Show when={props.subtitle}>{(sub) => <h2>{sub()}</h2>}</Show>
            <div class="status now" data-testid="loading-label" role="status">
              Starting playback…
            </div>
            <div class="status live" data-testid="loading-stats">
              {liveLine()}
            </div>
          </div>
        </div>
      </Show>
      <Show when={rolling() && buffering()}>
        <div class="buffering" role="status">
          <div class="spinner" aria-hidden="true" />
          <b data-testid="loading-label">Waiting for the download</b>
          <p data-testid="loading-stats">{liveLine()}</p>
          <p>Keeps playing as soon as enough is here</p>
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
      <div class="ov" classList={{ hidden: !(visible() && rolling()) || !!panel() }} data-testid="overlay">
        <div class="ov-top">
          <Show when={props.logo} fallback={<b class="compact-name">{props.title}</b>}>
            <Img src={props.logo} alt={props.title} />
          </Show>
          <Show when={props.subtitle}>{(sub) => <div class="ep-line">{sub()}</div>}</Show>
        </div>
        <Show when={started() && !playing() && target() === undefined}>
          <div class="big-state" data-testid="paused" aria-label="Paused">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </Show>
        <div class="ov-bottom">
          <Show when={live().peers !== undefined}>
            <div class="swarm" data-testid="live">
              <Show when={ahead() !== undefined}>
                <span classList={{ ok: (ahead() as number) > 60_000 }}>● {formatTime(ahead() as number)} downloaded ahead</span>
              </Show>
              <span>{formatSpeed(live().downloadBps as number)}</span>
              <span>
                {live().peers} {live().peers === 1 ? 'peer' : 'peers'}
              </span>
              <Show when={props.versionLabel}>{(v) => <span>{v()}</span>}</Show>
            </div>
          </Show>
          <div class="pbar" classList={{ focused: zone() === 'bar' }}>
            <For each={cached()}>{([from, to]) => <span class="seg" data-testid="cached" style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }} />}</For>
            <span class="played" data-testid="played" style={{ width: `${(Math.min(position(), duration()) / Math.max(1, duration())) * 100}%` }} />
            <Show when={target()} fallback={<span class="knob" style={{ left: `${played()}%` }} />}>
              {(t) => (
                <>
                  <span class="ghost" data-testid="scrub-thumb" style={{ left: `${played()}%` }} />
                  {/* Slides with the knob, so it never leaves the bar: hangs right at the start, left at the end. */}
                  <div class="bubble" data-testid="scrub-time" style={{ left: `${played()}%`, transform: `translateX(-${played()}%)` }}>
                    <b>{formatTime(t())}</b>
                    {/* Only a torrent downloads: a free copy streams from its site. */}
                    <Show when={props.status}>
                      <Show when={downloaded(t())} fallback={<small class="wait">Not downloaded yet · starts in a moment</small>}>
                        <small class="ok">Downloaded · plays instantly</small>
                      </Show>
                    </Show>
                  </div>
                </>
              )}
            </Show>
          </div>
          <div class="times" data-testid="time">
            <span>{formatTime(shown())}</span>
            <span>−{formatTime(Math.max(0, duration() - shown()))}</span>
          </div>
          <div class="controls" data-testid="hints">
            <For each={controls()}>
              {(c, i) => (
                <span class="btn" classList={{ focused: zone() === 'controls' && control() === i() }}>
                  {CONTROL_LABEL[c]}
                  <Show when={c === 'versions' && quality()}>
                    <small> · {quality()}</small>
                  </Show>
                </span>
              )}
            </For>
          </div>
        </div>
      </div>
      <Show when={shownCue()}>
        {(text) => (
          <div class={`cue ${size()}`} data-testid="subtitle">
            <span innerHTML={escapeHtml(text()).replace(/\n/g, '<br>')} />
          </div>
        )}
      </Show>
      <Show when={nextCard()}>
        <div class="next-card" data-testid="next">
          <Img src={(next() as Episode).thumbnail ?? props.backdrop} />
          <div>
            <b>Next episode in {Math.ceil(nextLeft() / 1000)} s</b>
            <h4>
              S{(next() as Episode).season}:E{(next() as Episode).episode} · {(next() as Episode).name}
            </h4>
            <span class="bar">
              <i style={{ width: `${(100 * (NEXT_COUNTDOWN_MS - nextLeft())) / NEXT_COUNTDOWN_MS}%` }} />
            </span>
            <div class="next-keys">
              <span class="kbd">OK</span> play now · <span class="kbd">Back</span> stay
            </div>
          </div>
        </div>
      </Show>
      <Show when={panel() === 'av'}>
        <TrackPanel
          audio={player.audioTracks()}
          subtitles={choices()}
          subtitle={subtitle()}
          offsetMs={offsetMs()}
          size={size()}
          onAudio={(index) => {
            player.selectAudio(index);
            setPanel(undefined);
          }}
          onSubtitle={(choice) => {
            chooseSubtitle(choice);
            setPanel(undefined);
          }}
          onOffset={(delta) => setOffsetMs((o) => o + delta)}
          onSize={setSize}
          onClose={() => setPanel(undefined)}
        />
      </Show>
      <Show when={panel() === 'episodes'}>
        <div class="bottom-sheet" data-testid="episodes">
          <h2>Season {seasonEpisodes()[0]?.season}</h2>
          <div class="eps-track">
            <div class="eps" style={{ transform: `translateX(${u(-Math.max(0, episodeAt() - 1) * LAYOUT.episodeStep)})` }}>
              <For each={seasonEpisodes()}>
                {(e, i) => (
                  <div class="ep" classList={{ focused: episodeAt() === i() }}>
                    <div class="still">
                      <Img src={e.thumbnail ?? props.backdrop} />
                      <span class="num">{e.episode}</span>
                      <Show when={e.id === props.currentEpisode}>
                        <span class="watched playing-now">PLAYING</span>
                      </Show>
                    </div>
                    <h4>{e.name}</h4>
                    <p>{e.overview ?? ''}</p>
                  </div>
                )}
              </For>
            </div>
          </div>
        </div>
      </Show>
      <Show when={panel() === 'versions'}>
        <Show when={versionOptions()} fallback={<div class="toast">Finding versions…</div>}>
            {(options) => (
              <Sheet
                title="Versions"
                sub="Switching restarts on the one you pick, from here (a short pause)."
                overVideo
                options={options().map((o) => ({ value: o.value, label: o.label, sub: o.off ?? o.sub, off: !!o.off, right: o.detail }))}
                current={options()[0]?.value as VersionChoice}
                onPick={(choice) => {
                  setPanel(undefined);
                  props.onVersion?.(choice, shown());
                }}
                onBlocked={(o) => say(o.sub as string)}
                onClose={() => setPanel(undefined)}
              />
            )}
        </Show>
      </Show>
      <Show when={toast()}>
        {(message) => (
          <div class="toast" data-testid="toast">
            {message()}
          </div>
        )}
      </Show>
    </div>
  );
}
