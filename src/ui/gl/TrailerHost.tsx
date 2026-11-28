// The full trailer in the WebGL build: the page keeps the YouTube player (the one kept for previews, lent
// by PreviewLayer: under the canvas, over the whole screen) and the worker draws the interface over it.
// To the worker the trailer is a film as any other (docs/tv-rendering.md, "The player"): the page says
// what changes in it and does what the interface asks, through the same messages.
import { batch, createEffect, createMemo, createSignal, on, onCleanup, useContext } from 'solid-js';
import type { Surface } from '../../host/host';
import type { FilmAsk, TrailerScreen } from '../../shared/host-protocol';
import type { PageFilm } from '../player/film';
import { Trailers } from '../trailer/availability';
import type { TrailerCommand } from '../trailer/TrailerFrame';
import { forwardFilm } from './PlayerHost';
import type { TrailerReport, WholeTrailer } from './PreviewLayer';
import { SurfaceScreen } from './SurfaceScreen';

/** What a trailer never has or does: said once, never again. */
const still = <T,>(value: T) => (): T => value;
const nothing = (): void => {};

/**
 * The trailer `id` (none: YouTube plays none of the title's here) as a film. `stage` puts it in the kept
 * player, or takes it out. Whether it plays is what was last asked of it, not what YouTube last said: it
 * says "not playing" of a trailer that is paused and of one loading more of itself alike.
 */
export function createTrailerFilm(id: () => string | undefined, stage: (trailer: WholeTrailer | undefined) => void): PageFilm {
  const [started, setStarted] = createSignal(false);
  const [playing, setPlaying] = createSignal(true);
  const [ended, setEnded] = createSignal(false);
  const [duration, setDuration] = createSignal(0);
  const [position, setPosition] = createSignal(0);
  const [seeks, setSeeks] = createSignal(0);
  const [watched, setWatched] = createSignal(true);
  let send: (command: TrailerCommand) => void = nothing;
  function heard(report: TrailerReport): void {
    if (report.state === 'time') {
      setDuration(report.duration * 1000);
      setPosition(report.time * 1000);
    } else if (report.state === 'clean') {
      // Its picture shows: it has begun (again, after "Watch again").
      setStarted(true);
      setEnded(false);
    } else if (report.state === 'ended') {
      setEnded(true);
      setPlaying(false);
    }
  }
  // Another trailer of the title's (YouTube refused the last), or none left: from its start, playing.
  createEffect(
    on(id, (trailer) => {
      batch(() => {
        setStarted(false);
        setEnded(false);
        setPlaying(true);
        setDuration(0);
        setPosition(0);
      });
      stage(trailer === undefined ? undefined : { id: trailer, heard, control: (to) => (send = to) });
    }),
  );
  onCleanup(() => stage(undefined));
  return {
    started,
    // A trailer's picture moves from the moment it shows.
    rolling: started,
    playing,
    buffering: still(false),
    ended,
    error: () => (id() === undefined ? 'unplayable' : undefined),
    duration,
    position,
    ending: still(false),
    audio: still([]),
    subtitles: still([]),
    subtitle: still('off'),
    offsetMs: still(0),
    cue: still(undefined),
    subtitleFailures: still(0),
    swarm: still({}),
    cached: still([]),
    ahead: still(undefined),
    seeks,
    watched,
    play() {
      setPlaying(true);
      send({ cmd: 'play' });
    },
    pause() {
      setPlaying(false);
      send({ cmd: 'pause' });
    },
    seek(ms) {
      send({ cmd: 'seek', to: ms / 1000 });
      // The bar is there at once; the player's next word says where it really is.
      setPosition(ms);
      setSeeks((n) => n + 1);
      return Promise.resolve();
    },
    selectAudio: nothing,
    chooseSubtitle: nothing,
    shift: nothing,
    watch: (shows) => void setWatched(shows),
  };
}

export interface TrailerHostProps {
  surface: Surface;
  /** The worker's screen for this trailer: its key, and what it shows. */
  screen: TrailerScreen;
  /** The title: of its trailers, the first that plays on this TV is played. */
  title: { trailers?: string[] | undefined };
  /** Puts a trailer in the kept player to be played whole, or takes it out (PreviewLayer's `whole`). */
  stage(trailer: WholeTrailer | undefined): void;
  /** Its Play button: the title itself. */
  onPlay(): void;
  onBack(): void;
}

export function TrailerHost(props: TrailerHostProps) {
  const trailers = useContext(Trailers);
  // A memo: the trailer is put in the player anew only when it is another one.
  const film = createTrailerFilm(createMemo(() => trailers.usable(props.title)), props.stage);
  forwardFilm(film, (status) => props.surface.film(props.screen.key, status));
  function act(ask: FilmAsk): void {
    if (ask.do === 'play') film.play();
    else if (ask.do === 'pause') film.pause();
    else if (ask.do === 'seek') void film.seek(ask.ms);
    else if (ask.do === 'watch') film.watch(ask.on);
    else if (ask.do === 'title') props.onPlay();
    else if (ask.do === 'close') props.onBack();
  }
  return <SurfaceScreen screen={props.screen} surface={props.surface} onFilm={act} />;
}
