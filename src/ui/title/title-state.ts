// A title's page, apart from how it is drawn: what it loads, where focus is, what each key does, what
// plays. Shared by the DOM screen (TitlePage.tsx) and the WebGL one (src/tv/title/TitlePage.tsx).
import { createEffect, createMemo, createSignal, on, onCleanup, onMount } from 'solid-js';
import type { Catalog, Episode, Playable, TitleCard, TitleDetail } from '../../shared/catalog/catalog';
import type { FreeStream } from '../../shared/catalog/free';
import type { StreamOption } from '../../shared/catalog/streams';
import { badgesFrom } from '../browse/describe';
import { PREVIEW_REST_MS } from '../design/motion';
import { SIZE } from '../design/tokens';
import { episodeOf, progressOf } from '../history/progress';
import type { Library } from '../library/library';
import type { Action as Key } from '../remote/keys';
import type { TrailerAvailability } from '../trailer/availability';
import { crewOf, seasonsOf, sectionsOf, versionOptions, type Person, type Section, type VersionChoice, type VersionOption } from './model';
import type { PlayRequest } from './play';
import { bestRequest, freeRequest, requestFor, targetOf, type TitleBasics } from './requests';

export interface TitleStateProps {
  catalog: Pick<Catalog, 'detail' | 'streams' | 'free' | 'list'>;
  card: TitleCard;
  bandwidthBps: number;
  /** Where this title was stopped (the film, or the episode last watched). */
  watching?: { playKey: string; positionMs: number; durationMs: number } | undefined;
  library: Pick<Library, 'inList' | 'toggleList' | 'liked' | 'toggleLike'>;
  toast(message: string): void;
  onPlay(request: PlayRequest): void;
  /** The full trailer; its Play button plays the title as this page's Play or Resume would. */
  onTrailer(title: TitleDetail, playLabel: string, play: () => void): void;
  onPerson(person: Person): void;
  onOpen(card: TitleCard): void;
  onBack(): void;
}

/** Resting this long on the info starts the trailer behind it. */
export const BACKDROP_TRAILER_REST_MS = 2500; // as PREVIEW_REST_MS: its load stalls the TV
export const SECTION_HEIGHT: Record<Exclude<Section, 'info'>, number> = {
  seasons: SIZE.seasonsHeight,
  episodes: SIZE.episodesHeight,
  cast: SIZE.castHeight,
  more: SIZE.moreHeight,
};
/** What the versions sheet says under its title. */
export const VERSIONS_SUB = 'Green dots show how well each version is shared right now. Versions this TV cannot play are listed but cannot be picked.';

export type ActionId = 'play' | 'resume' | 'restart' | 'trailer' | 'list' | 'like' | 'versions';

/** A button under the info: its words, the smaller ones after them, and the play mark before them. */
export interface ActionButton {
  id: ActionId;
  label: string;
  small?: string;
  primary?: boolean;
  icon?: boolean;
}

/** The versions on offer, of the film or of one episode. */
export interface VersionsSheet {
  episode?: Episode;
  options: VersionOption[];
}

export const versionsTitle = (sheet: VersionsSheet): string => (sheet.episode ? `Versions of S${sheet.episode.season}:E${sheet.episode.episode}` : 'Versions');

const seasonsText = (n: number) => `${n} season${n > 1 ? 's' : ''}`;

export function createTitleState(props: TitleStateProps, trailers: Pick<TrailerAvailability, 'usable'>) {
  const [info, setInfo] = createSignal<TitleDetail | undefined>(undefined);
  const title = (): TitleDetail => info() ?? { ...props.card, genres: props.card.genres ?? [], cast: props.card.cast ?? [], episodes: [] };
  const [free, setFree] = createSignal<FreeStream[]>([]);
  const [filmVersions, setFilmVersions] = createSignal<StreamOption[] | undefined>(undefined);
  const [more, setMore] = createSignal<TitleCard[] | undefined>(undefined);
  const [sheet, setSheet] = createSignal<VersionsSheet | undefined>(undefined);
  // Focus: the section, and the place in each.
  const [s, setS] = createSignal(0);
  const [a, setA] = createSignal(0);
  const [seasonAt, setSeasonAt] = createSignal(0);
  const [epAt, setEpAt] = createSignal(0);
  const [castAt, setCastAt] = createSignal(0);
  const [moreAt, setMoreAt] = createSignal(0);
  const [changes, setVersion] = createSignal(0); // My List and likes change outside this page's signals
  const refresh = () => setVersion((n) => n + 1);

  const sections = createMemo(() => sectionsOf(title()));
  const section = () => sections()[s()] as Section;
  const seasons = createMemo(() => seasonsOf(title().episodes));
  const season = () => seasons()[seasonAt()] as number;
  const episodes = createMemo(() => title().episodes.filter((e) => e.season === season()));
  const current = () => (props.watching ? episodeOf(props.watching.playKey) : undefined);
  const episodic = () => title().episodes.length > 0;
  /** The episode Play, Start over and Versions are about: the one picked in the episodes row. */
  const picked = () => episodes()[epAt()];
  const crew = createMemo(() => crewOf(title()));

  // Episode versions, looked up once each.
  const lookups = new Map<string, Promise<StreamOption[]>>();
  const versionsOf = (target: Playable): Promise<StreamOption[]> => {
    let found = lookups.get(target.id);
    if (!found) {
      found = props.catalog.streams(target);
      lookups.set(target.id, found);
      found.catch(() => lookups.delete(target.id));
    }
    return found;
  };

  onMount(async () => {
    try {
      const detail = await props.catalog.detail(props.card);
      setInfo({ ...detail, logo: detail.logo ?? props.card.logo, background: detail.background ?? props.card.background, trailers: detail.trailers ?? props.card.trailers } as TitleDetail);
    } catch {
      // the card's own name and art are enough to go on
    }
    const now = current();
    if (now) {
      const at = seasons().indexOf(now.season);
      if (at >= 0) setSeasonAt(at);
      setEpAt(Math.max(0, episodes().findIndex((e) => e.episode === now.episode)));
    }
    const genre = title().genres[0];
    const similar = props.card.kind === 'anime' ? props.catalog.list('anime', 'kitsu-anime-popular', genre ? { genre } : {}) : props.catalog.list(props.card.kind, 'top', genre ? { genre } : {});
    similar.then(
      (list) => setMore(list.filter((c) => c.id !== props.card.id).slice(0, 20)),
      () => setMore([]),
    );
    if (episodic()) return;
    props.catalog.free(title()).then(setFree, () => setFree([]));
    versionsOf({ kind: 'movie', id: props.card.id }).then(setFilmVersions, () => setFilmVersions([]));
  });

  const badges = () => (filmVersions() ? badgesFrom(filmVersions() as StreamOption[]) : undefined);
  const basics = (): TitleBasics => ({ card: props.card, name: title().name, logo: title().logo, runtime: title().runtime });

  /** Plays a choice: the best version (racing the top ones), a free copy, or one version picked. */
  async function play(choice: VersionChoice, episode: Episode | undefined, fromStart: boolean): Promise<void> {
    if (choice.kind === 'free') {
      props.onPlay(freeRequest(basics(), choice.free, { fromStart }));
      return;
    }
    const target = targetOf(basics(), episode);
    const options = { bandwidthBps: props.bandwidthBps, fromStart };
    if (choice.kind === 'torrent') return props.onPlay(requestFor(basics(), choice.stream, episode, undefined, options));
    const freeCopy = episode ? undefined : free()[0];
    if (freeCopy) return play({ kind: 'free', free: freeCopy }, undefined, fromStart);
    let list: StreamOption[];
    try {
      list = await versionsOf(target);
    } catch {
      props.toast('Could not look up versions. Check the TV\'s connection and try again.');
      return;
    }
    const best = bestRequest(basics(), list, episode, options);
    if (!best) return props.toast('Nobody is sharing this right now. Try again later or another version.');
    props.onPlay(best);
  }

  async function openVersions(): Promise<void> {
    const episode = episodic() ? picked() : undefined;
    let list: StreamOption[];
    try {
      list = await versionsOf(episode ? { kind: 'series', id: episode.id } : { kind: 'movie', id: props.card.id });
    } catch {
      props.toast('Could not look up versions. Check the TV\'s connection and try again.');
      return;
    }
    setSheet({ ...(episode ? { episode } : {}), options: versionOptions(episode ? [] : free(), list) });
  }

  /** The episode a Resume or Start over is about: the one being watched. */
  const watchedEpisode = () => {
    const now = current();
    return now ? title().episodes.find((e) => e.season === now.season && e.episode === now.episode) : undefined;
  };

  const actions = createMemo((): ActionButton[] => {
    changes(); // redraw the labels after My List or Like
    const list: ActionButton[] = [];
    const w = props.watching;
    const ep = picked();
    if (w) {
      list.push({ id: 'resume', primary: true, icon: true, label: 'Resume', small: progressOf(w).label });
      list.push({ id: 'restart', label: 'Start over' });
    } else list.push({ id: 'play', primary: true, icon: true, label: 'Play', ...(ep ? { small: `S${ep.season}:E${ep.episode}` } : {}) });
    // Only a trailer known (or not yet known not) to play here: one YouTube refuses takes the button away.
    if (trailers.usable(title())) list.push({ id: 'trailer', label: 'Trailer' });
    list.push({ id: 'list', label: props.library.inList(props.card.id) ? '✓ In My List' : '＋ My List' });
    list.push({ id: 'like', label: props.library.liked(props.card.id) ? '♥ Liked' : '♡ Like' });
    list.push({ id: 'versions', label: 'Versions', small: ep && episodic() ? `· S${ep.season}:E${ep.episode}` : '· Best automatically' });
    return list;
  });

  function act(id: ActionId): void {
    const card = { ...props.card, ...(title().genres.length ? { genres: title().genres } : {}) };
    if (id === 'play') void play({ kind: 'auto' }, episodic() ? picked() : undefined, false);
    else if (id === 'resume') void play({ kind: 'auto' }, episodic() ? (watchedEpisode() ?? picked()) : undefined, false);
    else if (id === 'restart') void play({ kind: 'auto' }, episodic() ? (watchedEpisode() ?? picked()) : undefined, true);
    else if (id === 'trailer') {
      const ep = picked();
      const label = props.watching ? `Resume ${progressOf(props.watching).label}` : episodic() && ep ? `Play S${ep.season}:E${ep.episode}` : 'Play the film';
      props.onTrailer(title(), label, () => act(props.watching ? 'resume' : 'play'));
    } else if (id === 'list') {
      const added = props.library.toggleList(card);
      props.toast(added ? `Added ${title().name} to My List` : `Removed ${title().name} from My List`);
      refresh();
    } else if (id === 'like') {
      const liked = props.library.toggleLike(card);
      props.toast(liked ? `Liked. Your “for you” rows will lean towards ${title().genres[0] ?? 'titles like this'}` : 'Removed from your likes');
      refresh();
    } else void openVersions();
  }

  const clamp = (n: number, length: number) => Math.max(0, Math.min(length - 1, n));
  /** The button focus is on: the last one, should the one it was on have gone (a trailer found not to play). */
  const focusedAction = () => clamp(a(), actions().length);

  /** A key from the remote, while the page has it (not its versions sheet). */
  function key(action: Key): void {
    if (action === 'back') return props.onBack();
    if (action === 'up') return void (s() > 0 && setS(s() - 1));
    if (action === 'down') return void (s() < sections().length - 1 && setS(s() + 1));
    const step = action === 'left' ? -1 : action === 'right' ? 1 : 0;
    switch (section()) {
      case 'info':
        if (step) setA(clamp(a() + step, actions().length));
        else if (action === 'select') act((actions()[focusedAction()] as ActionButton).id);
        return;
      case 'seasons':
        if (step) {
          setSeasonAt(clamp(seasonAt() + step, seasons().length));
          setEpAt(0);
        }
        return;
      case 'episodes':
        if (step) setEpAt(clamp(epAt() + step, episodes().length));
        else if (action === 'select') void play({ kind: 'auto' }, picked(), false);
        return;
      case 'cast':
        if (step) setCastAt(clamp(castAt() + step, crew().length));
        else if (action === 'select') props.onPerson(crew()[castAt()] as Person);
        return;
      default: {
        const list = more() ?? [];
        if (step) setMoreAt(clamp(moreAt() + step, list.length));
        else if (action === 'select' && list.length > 0) props.onOpen(list[moreAt()] as TitleCard);
      }
    }
  }

  // The trailer behind the info after a rest there; a More like this tile's after a rest on it.
  const [backdropTrailer, setBackdropTrailer] = createSignal(false);
  createEffect(
    on([s, a], () => {
      setBackdropTrailer(false);
      if (s() !== 0) return;
      const t = setTimeout(() => setBackdropTrailer(true), BACKDROP_TRAILER_REST_MS);
      onCleanup(() => clearTimeout(t));
    }),
  );
  const [moreResting, setMoreResting] = createSignal<string | undefined>(undefined);
  createEffect(
    on([section, moreAt, more], () => {
      setMoreResting(undefined);
      const card = section() === 'more' ? more()?.[moreAt()] : undefined;
      if (!card) return;
      const t = setTimeout(() => setMoreResting(card.id), PREVIEW_REST_MS);
      onCleanup(() => clearTimeout(t));
    }),
  );

  // Layout: sections stack in a column; scrolled, the focused one sits under the compact header.
  const tops = createMemo(() => {
    let y = 0;
    const out: Partial<Record<Section, number>> = {};
    for (const sec of sections().slice(1) as Array<Exclude<Section, 'info'>>) {
      out[sec] = y;
      y += SECTION_HEIGHT[sec];
    }
    return out;
  });
  const offset = () => (s() === 0 ? 0 : (tops()[section()] as number) - (section() === 'episodes' ? SIZE.seasonsHeight : 0));

  return {
    title,
    sections,
    section,
    s,
    focusedAction,
    actions,
    seasons,
    season,
    seasonAt,
    /** "3 seasons", for a series. */
    seasonsLine: () => (episodic() ? seasonsText(seasons().length) : undefined),
    episodes,
    epAt,
    current,
    crew,
    castAt,
    more,
    moreAt,
    badges,
    /** The trailer plays behind the info: focus has rested there, and the title has one that plays. */
    backdropTrailer: () => backdropTrailer() && s() === 0 && !!trailers.usable(title()),
    /** The More like this title focus has rested on, if it has a trailer that plays. */
    morePreview: () => {
      const card = section() === 'more' ? more()?.[moreAt()] : undefined;
      return card && moreResting() === card.id && trailers.usable(card) ? card : undefined;
    },
    tops,
    offset,
    key,
    sheet,
    /** A version picked in the sheet: the sheet closes and it plays. */
    pick(choice: VersionChoice): void {
      const episode = sheet()?.episode; // read before closing: the sheet's contents go with it
      setSheet(undefined);
      void play(choice, episode, false);
    },
    closeSheet: () => void setSheet(undefined),
  };
}

export type TitleState = ReturnType<typeof createTitleState>;
