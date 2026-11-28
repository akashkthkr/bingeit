// The player's interface, apart from how it is drawn: what shows over the film, where focus is, what each
// key does, the timers that hide the bar and settle a skip, and what it asks of the film (film.ts).
// Shared by the DOM screen (PlayerScreen.tsx) and the WebGL one (src/tv/player/Player.tsx).
import { createEffect, createMemo, createSignal, on, onCleanup } from 'solid-js';
import type { Episode } from '../../shared/catalog/catalog';
import type { Action } from '../remote/keys';
import type { VersionChoice, VersionOption } from '../title/model';
import type { Film } from './film';
import { formatSwarm } from './format';
import type { SubtitleSize } from './track-panel-state';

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
const TOAST_MS = 2_000;
/** The next-episode card counts down from this, in real seconds, checked this often. */
export const NEXT_COUNTDOWN_MS = 10_000;
const COUNTDOWN_TICK_MS = 250;
/** What the versions sheet says under its title. */
export const PLAYER_VERSIONS_SUB = 'Switching restarts on the one you pick, from here (a short pause).';

export interface PlayerStateProps {
  onClose(): void;
  /** Where to report what the player does (the engine's log). */
  report?: ((message: string) => void) | undefined;
  /** Where the viewer is about to seek, as a fraction of the film, so the engine can fetch it early. */
  onSeekHint?: ((fraction: number) => void) | undefined;
  /** The film downloads as it plays (a torrent, not a free copy): a seek target says whether it is there yet. */
  downloads?: boolean | undefined;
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

export type Panel = 'av' | 'episodes' | 'versions';
export type Control = 'av' | 'episodes' | 'next' | 'versions';
export const CONTROL_LABEL: Record<Control, string> = { av: 'Audio & Subtitles', episodes: 'Episodes', next: 'Next episode', versions: 'Version' };

export function createPlayerState(props: PlayerStateProps, film: Film) {
  const report = (message: string) => props.report?.(`player: ${message}`);
  const [target, setTarget] = createSignal<number | undefined>(undefined);
  const [visible, setVisible] = createSignal(true);
  const [size, setSize] = createSignal<SubtitleSize>('medium');
  const [panel, setPanel] = createSignal<Panel | undefined>(undefined);
  const [zone, setZone] = createSignal<'bar' | 'controls'>('bar');
  const [control, setControl] = createSignal(0);
  const [episodeAt, setEpisodeAt] = createSignal(0);
  const [versionOptions, setVersionOptions] = createSignal<VersionOption[] | undefined>(undefined);
  const [nextDismissed, setNextDismissed] = createSignal(false);
  const [nextLeft, setNextLeft] = createSignal(NEXT_COUNTDOWN_MS);
  const [toast, setToast] = createSignal<string | undefined>(undefined);
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  let seekTimer: ReturnType<typeof setTimeout> | undefined;
  let lastHint = -Infinity;
  let streak = 0;
  let lastSkip = { at: -Infinity, direction: 0 };
  /** Which look-up of the versions is the one awaited: an earlier one's answer is too late. */
  let looking = 0;

  // While a skip settles, the bar keeps where the film was when it began: the film itself plays on.
  const position = createMemo<number>((was) => (target() === undefined ? film.position() : was), 0);
  const shown = () => target() ?? position();

  function poke(): void {
    setVisible(true);
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => setVisible(!film.playing()), HIDE_AFTER_MS);
  }

  function play(): void {
    film.play();
    poke();
  }

  const hint = (to: number) => props.onSeekHint?.(to / film.duration());

  function skip(direction: -1 | 1): void {
    if (!film.started()) return; // nothing to seek in before the film opens
    const at = Date.now();
    streak = at - lastSkip.at < HELD_MS && direction === lastSkip.direction ? streak + 1 : 1;
    lastSkip = { at, direction };
    const step = (STEPS.find(([upTo]) => streak <= upTo) as [number, number])[1];
    const to = Math.min(film.duration(), Math.max(0, shown() + direction * step));
    setTarget(to);
    // While held, the engine hears where the target is at most every HINT_MS.
    if (at - lastHint >= HINT_MS) {
      lastHint = at;
      hint(to);
    }
    clearTimeout(seekTimer);
    seekTimer = setTimeout(() => {
      hint(to);
      // Unless another skip has set a new target meanwhile: that one's own seek clears it.
      void film.seek(to).then(() => target() === to && setTarget(undefined));
    }, SEEK_SETTLE_MS);
  }

  function say(message: string): void {
    setToast(message);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setToast(undefined), TOAST_MS);
  }

  /** The subtitles last shown, to turn back on. */
  const lastSubtitle = createMemo<number>((was) => {
    const now = film.subtitle();
    return now === 'off' ? was : now;
  }, 0);

  function toggleSubtitles(): void {
    if (film.subtitles().length === 0) return say('No subtitles found');
    const choice = film.subtitle() === 'off' ? lastSubtitle() : 'off';
    film.chooseSubtitle(choice);
    say(choice === 'off' ? 'Subtitles off' : `Subtitles: ${film.subtitles()[choice]}`);
  }
  createEffect(on(film.subtitleFailures, () => say('These subtitles could not be loaded'), { defer: true }));

  // A series' episodes, the one after this, and the controls row.
  const episodes = () => props.episodes?.() ?? [];
  const seasonEpisodes = createMemo(() => {
    const now = episodes().find((e) => e.id === props.currentEpisode);
    return now ? episodes().filter((e) => e.season === now.season) : [];
  });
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
  const nextCard = createMemo(() => !!next() && !!props.onEpisode && !nextDismissed() && film.started() && film.playing() && film.ending());
  /** Only reached with a next episode and somewhere to play it (the card, the control and the end check both). */
  function playNext(): void {
    (props.onEpisode as (e: Episode) => void)(next() as Episode);
  }
  // The card counts down in real time, from when it shows; at nothing left, the next episode plays.
  createEffect(() => {
    if (!nextCard()) return;
    const shownAt = Date.now();
    setNextLeft(NEXT_COUNTDOWN_MS);
    const tick = setInterval(() => {
      const left = Math.max(0, NEXT_COUNTDOWN_MS - (Date.now() - shownAt));
      setNextLeft(left);
      if (left > 0) return;
      clearInterval(tick);
      playNext();
    }, COUNTDOWN_TICK_MS);
    onCleanup(() => clearInterval(tick));
  });
  // A series plays on into the next episode.
  createEffect(
    on(film.ended, (ended) => {
      if (!ended) return;
      if (next() && props.onEpisode) playNext();
      else props.onClose();
    }),
  );
  // The bar shows as the film starts, and hides a while after; the film hears whether it shows.
  createEffect(on(film.started, (started) => started && poke()));
  createEffect(on(visible, (shows) => film.watch(shows)));

  function openControl(c: Control): void {
    if (c === 'av') {
      report(`panel: audio ${film.audio().map((t) => t.label).join(', ') || 'none listed'}; subtitles ${film.subtitles().length}`);
      return void setPanel('av');
    }
    if (c === 'episodes') {
      setEpisodeAt(Math.max(0, seasonEpisodes().findIndex((e) => e.id === props.currentEpisode)));
      return void setPanel('episodes');
    }
    if (c === 'next') return playNext();
    const mine = ++looking;
    setVersionOptions(undefined);
    setPanel('versions');
    (props.versions as () => Promise<VersionOption[]>)().then(
      (options) => {
        if (mine === looking) setVersionOptions(options);
      },
      () => {
        if (mine !== looking) return;
        setPanel(undefined);
        say('Could not look up versions');
      },
    );
  }

  const closePanel = () => {
    looking++;
    setPanel(undefined);
  };

  /** A key from the remote (or one that is no action of the app's: any key brings the bar back). */
  function key(action: Action | undefined): void {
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
    // Still finding the versions: Back gives up waiting. (Once found, their sheet has the keys.)
    if (panel() === 'versions' && !versionOptions() && action === 'back') return closePanel();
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
        return film.playing() ? film.pause() : play();
      case 'play':
        return film.playing() ? undefined : play();
      case 'pause':
        return film.playing() ? film.pause() : undefined;
      case 'left':
      case 'rewind':
        return skip(-1);
      case 'right':
      case 'forward':
        return skip(1);
      case 'up':
        return toggleSubtitles();
      case 'down':
        if (!film.rolling()) return undefined;
        return void setZone('controls');
      default:
        return undefined;
    }
  }

  onCleanup(() => {
    clearTimeout(hideTimer);
    clearTimeout(seekTimer);
    clearTimeout(toastTimer);
  });

  const fraction = (ms: number) => ms / film.duration(); // seeking needs a duration: it waits for the film to open

  return {
    key,
    /** The bars show: a key was pressed a moment ago (or the film is paused), the picture moves, no panel is open. */
    overlay: () => visible() && film.rolling() && !panel(),
    /** The moment a skip is heading for, while it settles and the film gets there. */
    target,
    /** Where the bar says the film is: the target of a skip, or the film's own position. */
    shown,
    /** How far in the knob sits, and how much of the bar is played, as percentages of the film. */
    played: () => (film.duration() > 0 ? (shown() / film.duration()) * 100 : 0),
    elapsed: () => (Math.min(position(), film.duration()) / Math.max(1, film.duration())) * 100,
    /** The large mark in the middle: paused, and not skipping. */
    paused: () => film.started() && !film.playing() && target() === undefined,
    /** Whether a moment of the film is downloaded already; undefined when nothing downloads (a free copy). */
    downloaded: (ms: number) => (props.downloads ? film.cached().some(([from, to]) => fraction(ms) >= from && fraction(ms) <= to) : undefined),
    /** "4 peers · 3.0 MB/s", once the engine has said. */
    swarmLine: () => formatSwarm(film.swarm()),
    zone,
    control,
    controls,
    /** "1080p", after the Version button's name. */
    quality: () => props.versionLabel?.split(' · ')[0],
    panel,
    seasonEpisodes,
    episodeAt,
    next,
    nextCard,
    nextLeft,
    toast,
    size,
    /** Subtitles while the strip is open: the real line, or a sample so size and timing show at once. */
    cue: () => film.cue() ?? (panel() === 'av' && film.subtitle() !== 'off' ? `${film.subtitles()[film.subtitle() as number] as string} subtitles look like this` : undefined),
    /** What the Audio & Subtitles strip does with a choice. */
    tracks: {
      onAudio(index: number): void {
        film.selectAudio(index);
        setPanel(undefined);
      },
      onSubtitle(choice: number | 'off'): void {
        film.chooseSubtitle(choice);
        setPanel(undefined);
      },
      onOffset: (deltaMs: number) => film.shift(deltaMs),
      onSize: (to: SubtitleSize) => void setSize(to),
      onClose: () => void setPanel(undefined),
    },
    /** The versions to offer, once found (while the versions panel is open). */
    versionOptions,
    /** A version picked: the panel closes and the film restarts on it, from where the bar says it is. */
    pickVersion(choice: VersionChoice): void {
      closePanel();
      props.onVersion?.(choice, shown());
    },
    closePanel,
    say,
  };
}

export type PlayerState = ReturnType<typeof createPlayerState>;
