// The film as the worker's player knows it (src/ui/player/film.ts, `Film`): the page plays it and says
// what changes; what the interface asks of it goes back to the page (docs/tv-rendering.md, "The player").
import { createEffect, createMemo, createSignal, on, untrack } from 'solid-js';
import type { FilmAsk, FilmStatus } from '../../shared/host-protocol';
import type { Film } from '../../ui/player/film';

/** Before the page has said anything: a film not yet open. */
const UNHEARD: FilmStatus = {
  started: false,
  rolling: false,
  playing: false,
  buffering: false,
  ended: false,
  error: undefined,
  duration: 0,
  position: 0,
  ending: false,
  audio: [],
  subtitles: [],
  subtitle: 'off',
  offsetMs: 0,
  cue: undefined,
  subtitleFailures: 0,
  swarm: {},
  cached: [],
  ahead: undefined,
  seeks: 0,
};

/**
 * `status` is everything the page has said of the film so far (each message adds what changed); `ask`
 * sends the page something to do. Playing or pausing, and choosing subtitles, show here at once: the
 * page's word follows. The position is heard only while the bar shows, so when the bar comes back it is
 * first worked out from the last one heard and the time since, until the page says where the film is.
 */
export function createRemoteFilm(status: () => Partial<FilmStatus>, ask: (ask: FilmAsk) => void, now: () => number = () => performance.now()): Film {
  const heard = <K extends keyof FilmStatus>(key: K) =>
    createMemo((): FilmStatus[K] => {
      const said = status();
      return key in said ? (said[key] as FilmStatus[K]) : UNHEARD[key];
    });
  const film = Object.fromEntries((Object.keys(UNHEARD) as Array<keyof FilmStatus>).map((key) => [key, heard(key)])) as { [K in keyof FilmStatus]: () => FilmStatus[K] };

  const [playing, setPlaying] = createSignal(false);
  createEffect(on(film.playing, (is) => setPlaying(is)));
  const [subtitle, setSubtitle] = createSignal<number | 'off'>('off');
  createEffect(on(film.subtitle, (choice) => setSubtitle(choice)));

  const [position, setPosition] = createSignal(0);
  let last = { ms: 0, at: now() };
  createEffect(() => {
    const ms = status().position;
    if (ms === undefined) return;
    last = { ms, at: now() };
    setPosition(ms);
  });
  const moving = () => film.rolling() && playing() && !film.buffering();

  // Seeks are done in the order they were asked for.
  const waiting: Array<() => void> = [];
  let done = 0;
  createEffect(() => {
    for (const seeks = film.seeks(); done < seeks; done++) (waiting.shift() as () => void)();
  });

  return {
    ...film,
    playing,
    subtitle,
    position,
    play() {
      setPlaying(true);
      ask({ do: 'play' });
    },
    pause() {
      setPlaying(false);
      ask({ do: 'pause' });
    },
    seek(ms) {
      ask({ do: 'seek', ms });
      return new Promise((resolve) => waiting.push(resolve));
    },
    selectAudio: (index) => ask({ do: 'audio', index }),
    chooseSubtitle(choice) {
      setSubtitle(choice);
      ask({ do: 'subtitle', choice });
    },
    shift: (ms) => ask({ do: 'shift', ms }),
    watch(shows) {
      // Untracked: whoever tells of the bar must not be told again when the film pauses.
      if (shows && untrack(moving)) setPosition(Math.min(untrack(film.duration), last.ms + now() - last.at));
      ask({ do: 'watch', on: shows });
    },
  };
}
