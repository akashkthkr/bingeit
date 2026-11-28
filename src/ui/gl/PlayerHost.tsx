// The player in the WebGL build: the page keeps the film (the video, its subtitles, the engine's status,
// how far it got: src/ui/player/film.ts) and the worker draws the interface over it. The page tells the
// worker what changes in the film, does what the interface asks of it, and still draws what stands in
// place of the film: the title's art until the picture moves, and why a film cannot be played.
import { Show, createEffect, onCleanup } from 'solid-js';
import type { Surface } from '../../host/host';
import type { Episode } from '../../shared/catalog/catalog';
import type { FilmAsk, FilmStatus, PlayerScreen } from '../../shared/host-protocol';
import type { VersionChoice } from '../../shared/play';
import { createFilm, type FilmProps, type PageFilm } from '../player/film';
import { formatSwarm } from '../player/format';
import { Opening, PlayerError } from '../player/Opening';
import { SurfaceScreen } from './SurfaceScreen';

/** While the bar shows, the worker hears where the film is at most this often. */
export const POSITION_MS = 250;

/** Everything the worker is told of as it changes; the position goes with each, and by itself while the bar shows. */
const TOLD: Array<Exclude<keyof FilmStatus, 'position'>> = ['started', 'rolling', 'playing', 'buffering', 'ended', 'error', 'duration', 'ending', 'audio', 'subtitles', 'subtitle', 'offsetMs', 'cue', 'subtitleFailures', 'swarm', 'cached', 'ahead', 'seeks'];

/**
 * Tells the worker what changes in the film: what changed within one turn goes in one message, with where
 * the film is. The position alone is sent only while the bar shows, a few times a second at most; with
 * the bar hidden and the film playing, nothing is sent but a subtitle's line when it changes.
 */
export function forwardFilm(film: PageFilm, send: (status: Partial<FilmStatus>) => void, now: () => number = () => performance.now()): void {
  let pending: Partial<FilmStatus> | undefined;
  let gone = false;
  onCleanup(() => (gone = true));
  const flush = () => {
    const status = pending as Partial<FilmStatus>;
    pending = undefined;
    if (!gone) send({ ...status, position: film.position() });
  };
  const changed = (status: Partial<FilmStatus>) => {
    if (!pending) void Promise.resolve().then(flush);
    pending = { ...pending, ...status };
  };
  for (const key of TOLD) createEffect(() => changed({ [key]: film[key]() }));
  let sent = -Infinity;
  let watching = false;
  createEffect(() => {
    film.position();
    // The bar is back: where the film is goes at once, however lately it was last sent.
    const back = film.watched() && !watching;
    watching = film.watched();
    if (!watching || (!back && now() - sent < POSITION_MS)) return;
    sent = now();
    changed({});
  });
}

export interface PlayerHostProps extends FilmProps {
  surface: Surface;
  /** The worker's screen for this film: its key, and what plays. */
  screen: PlayerScreen;
  onClose(): void;
  onEpisode(episode: Episode): void;
  onVersion(choice: VersionChoice, atMs: number): void;
  /** A message from the versions sheet: why a version cannot be picked. */
  onToast(message: string): void;
}

export function PlayerHost(props: PlayerHostProps) {
  const film = createFilm(props);
  forwardFilm(film, (status) => props.surface.film(props.screen.key, status));
  function act(ask: FilmAsk): void {
    if (ask.do === 'play') film.play();
    else if (ask.do === 'pause') film.pause();
    else if (ask.do === 'seek') void film.seek(ask.ms);
    else if (ask.do === 'audio') film.selectAudio(ask.index);
    else if (ask.do === 'subtitle') film.chooseSubtitle(ask.choice);
    else if (ask.do === 'shift') film.shift(ask.ms);
    else if (ask.do === 'watch') film.watch(ask.on);
    else if (ask.do === 'episode') props.onEpisode(ask.episode);
    else if (ask.do === 'version') props.onVersion(ask.choice, ask.atMs ?? film.position());
    else props.onClose();
  }
  const request = props.screen.request;
  return (
    <div class="player">
      <Show when={!film.rolling() && !film.error()}>
        <Opening title={request.title} logo={request.card.logo} subtitle={request.episodeTitle} backdrop={request.card.background} live={formatSwarm(film.swarm())} />
      </Show>
      <Show when={film.error()}>{(message) => <PlayerError message={message()} />}</Show>
      <SurfaceScreen screen={props.screen} surface={props.surface} onFilm={act} onToast={props.onToast} />
    </div>
  );
}
