import { For, Show, createEffect, createMemo, createSignal, on, onCleanup, onMount, type JSX } from 'solid-js';
import type { Catalog, Episode, Playable, TitleCard, TitleDetail } from '../../shared/catalog/catalog';
import { chooseStream, raceCandidates, runtimeSeconds, versionLabel } from '../../shared/catalog/choose';
import type { FreeStream } from '../../shared/catalog/free';
import type { StreamOption } from '../../shared/catalog/streams';
import { Img, KIND_NAME, MetaLine, badgesFrom } from '../browse/meta';
import { Tile } from '../browse/Tile';
import { LAYOUT, SIZE, u } from '../design/tokens';
import { episodeOf, progressOf } from '../history/progress';
import type { Library } from '../library/library';
import { useKeys } from '../remote/use-keys';
import { Sheet } from '../shell/Sheet';
import { crewOf, seasonName, seasonsOf, sectionsOf, versionOptions, watched, type Person, type Section, type VersionChoice } from './model';
import { faceColour, initials } from './PersonPage';
import type { PlayRequest } from './play';

export interface TitlePageProps {
  catalog: Pick<Catalog, 'detail' | 'streams' | 'free' | 'list'>;
  card: TitleCard;
  bandwidthBps: number;
  /** Where this title was stopped (the film, or the episode last watched). */
  watching?: { playKey: string; positionMs: number; durationMs: number } | undefined;
  library: Pick<Library, 'inList' | 'toggleList' | 'liked' | 'toggleLike'>;
  toast(message: string): void;
  /** The trailer, muted, behind the info after a rest. */
  preview?: ((card: TitleCard) => JSX.Element) | undefined;
  onPlay(request: PlayRequest): void;
  /** The full trailer; its Play button plays the title as this page's Play or Resume would. */
  onTrailer(title: TitleDetail, playLabel: string, play: () => void): void;
  onPerson(person: Person): void;
  onOpen(card: TitleCard): void;
  onBack(): void;
}

/** Resting this long on the info starts the trailer behind it. */
export const BACKDROP_TRAILER_REST_MS = 1200;
const magnetOf = (s: StreamOption) => `magnet:?xt=urn:btih:${s.infoHash}&dn=${encodeURIComponent(s.release)}`;
const SECTION_HEIGHT: Record<Exclude<Section, 'info'>, number> = {
  seasons: SIZE.seasonsHeight,
  episodes: SIZE.episodesHeight,
  cast: SIZE.castHeight,
  more: SIZE.moreHeight,
};

type Action = 'play' | 'resume' | 'restart' | 'trailer' | 'list' | 'like' | 'versions';

/** A title's page: backdrop and info, then seasons and episodes, cast and crew, and more like it. */
export function TitlePage(props: TitlePageProps) {
  const [info, setInfo] = createSignal<TitleDetail | undefined>(undefined);
  const title = (): TitleDetail => info() ?? { ...props.card, genres: props.card.genres ?? [], cast: props.card.cast ?? [], episodes: [] };
  const [free, setFree] = createSignal<FreeStream[]>([]);
  const [filmVersions, setFilmVersions] = createSignal<StreamOption[] | undefined>(undefined);
  const [more, setMore] = createSignal<TitleCard[] | undefined>(undefined);
  const [sheet, setSheet] = createSignal<{ episode?: Episode; options: ReturnType<typeof versionOptions> } | undefined>(undefined);
  // Focus: the section, and the place in each.
  const [s, setS] = createSignal(0);
  const [a, setA] = createSignal(0);
  const [seasonAt, setSeasonAt] = createSignal(0);
  const [epAt, setEpAt] = createSignal(0);
  const [castAt, setCastAt] = createSignal(0);
  const [moreAt, setMoreAt] = createSignal(0);
  const [changes, setVersion] = createSignal(0); // My List and likes change outside this page's signals
  const refresh = () => setVersion((n) => n + 1);

  const sections = () => sectionsOf(title());
  const section = () => sections()[s()] as Section;
  const seasons = () => seasonsOf(title().episodes);
  const season = () => seasons()[seasonAt()] as number;
  const episodes = () => title().episodes.filter((e) => e.season === season());
  const current = () => (props.watching ? episodeOf(props.watching.playKey) : undefined);
  const episodic = () => title().episodes.length > 0;
  /** The episode Play, Start over and Versions are about: the one picked in the episodes row. */
  const picked = () => episodes()[epAt()];
  const crew = () => crewOf(title());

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
      setInfo({ ...detail, logo: detail.logo ?? props.card.logo, background: detail.background ?? props.card.background, trailer: detail.trailer ?? props.card.trailer } as TitleDetail);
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

  const choose = (list: StreamOption[]) => chooseStream(list, { runtimeSeconds: runtimeSeconds(title().runtime), bandwidthBps: props.bandwidthBps });
  const badges = () => (filmVersions() ? badgesFrom(filmVersions() as StreamOption[]) : undefined);

  function request(stream: StreamOption, target: Playable, episode: Episode | undefined, race: StreamOption[] | undefined, fromStart: boolean): PlayRequest {
    const label = episode ? `S${episode.season}:E${episode.episode} · ${episode.name}` : undefined;
    const candidates = race
      ? raceCandidates(race, { runtimeSeconds: runtimeSeconds(title().runtime), bandwidthBps: props.bandwidthBps }).map((c) => ({
          magnet: magnetOf(c.stream),
          ...(c.stream.fileIndex === undefined ? {} : { fileIndex: c.stream.fileIndex }),
          bitrateBps: c.bitrateBps,
          height: c.stream.height,
          label: c.label,
        }))
      : [];
    return {
      ...(candidates.length > 1 ? { candidates } : {}),
      card: { ...props.card, ...(title().logo ? { logo: title().logo } : {}) },
      playKey: target.id,
      ...(label ? { episodeTitle: label } : {}),
      title: label ? `${title().name} · ${label}` : title().name,
      magnet: magnetOf(stream),
      release: stream.release,
      height: stream.height,
      label: versionLabel(stream),
      ...(stream.fileIndex === undefined ? {} : { fileIndex: stream.fileIndex }),
      subtitles: target,
      ...(fromStart ? { fromStart } : {}),
    };
  }

  /** Plays a choice: the best version (racing the top ones), a free copy, or one version picked. */
  async function play(choice: VersionChoice, episode: Episode | undefined, fromStart: boolean): Promise<void> {
    if (choice.kind === 'free') {
      props.onPlay({ card: props.card, playKey: props.card.id, title: title().name, magnet: '', release: '', directUrl: choice.free.url, subtitles: { kind: 'movie', id: props.card.id }, ...(fromStart ? { fromStart } : {}) });
      return;
    }
    const target: Playable = episode ? { kind: 'series', id: episode.id } : { kind: 'movie', id: props.card.id };
    if (choice.kind === 'torrent') return props.onPlay(request(choice.stream, target, episode, undefined, fromStart));
    const freeCopy = episode ? undefined : free()[0];
    if (freeCopy) return play({ kind: 'free', free: freeCopy }, undefined, fromStart);
    let list: StreamOption[];
    try {
      list = await versionsOf(target);
    } catch {
      props.toast('Could not look up versions. Check the TV\'s connection and try again.');
      return;
    }
    const best = choose(list);
    if (!best) return props.toast('Nobody is sharing this right now. Try again later or another version.');
    props.onPlay(request(best, target, episode, list, fromStart));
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

  const actions = (): Array<{ id: Action; label: JSX.Element; primary?: boolean }> => {
    changes(); // redraw the labels after My List or Like
    const list: Array<{ id: Action; label: JSX.Element; primary?: boolean }> = [];
    const w = props.watching;
    const ep = picked();
    if (w) {
      list.push({ id: 'resume', primary: true, label: <>{playIcon()} Resume <small>{progressOf(w).label}</small></> });
      list.push({ id: 'restart', label: 'Start over' });
    } else list.push({ id: 'play', primary: true, label: <>{playIcon()} Play {ep ? <small>S{ep.season}:E{ep.episode}</small> : null}</> });
    if (title().trailer) list.push({ id: 'trailer', label: 'Trailer' });
    list.push({ id: 'list', label: props.library.inList(props.card.id) ? '✓ In My List' : '＋ My List' });
    list.push({ id: 'like', label: props.library.liked(props.card.id) ? '♥ Liked' : '♡ Like' });
    list.push({ id: 'versions', label: <>Versions <small>{ep && episodic() ? `· S${ep.season}:E${ep.episode}` : '· Best automatically'}</small></> });
    return list;
  };

  function act(id: Action): void {
    const card = { ...props.card, ...(title().genres.length ? { genres: title().genres } : {}) };
    if (id === 'play') void play({ kind: 'auto' }, episodic() ? picked() : undefined, false);
    else if (id === 'resume') void play({ kind: 'auto' }, episodic() ? (watchedEpisode() ?? picked()) : undefined, false);
    else if (id === 'restart') void play({ kind: 'auto' }, episodic() ? (watchedEpisode() ?? picked()) : undefined, true);
    else if (id === 'trailer') {
      const ep = picked();
      const label = props.watching ? `Resume ${progressOf(props.watching).label}` : episodic() && ep ? `Play S${ep.season}:E${ep.episode}` : 'Play the film';
      props.onTrailer(title(), label, () => act(props.watching ? 'resume' : 'play'));
    }
    else if (id === 'list') {
      const added = props.library.toggleList(card);
      props.toast(added ? `Added ${title().name} to My List` : `Removed ${title().name} from My List`);
      refresh();
    } else if (id === 'like') {
      const liked = props.library.toggleLike(card);
      props.toast(liked ? `Liked. Your “for you” rows will lean towards ${title().genres[0] ?? 'titles like this'}` : 'Removed from your likes');
      refresh();
    } else void openVersions();
  }

  useKeys(
    (action) => {
      if (action === 'back') return props.onBack();
      if (action === 'up') return void (s() > 0 && setS(s() - 1));
      if (action === 'down') return void (s() < sections().length - 1 && setS(s() + 1));
      const step = action === 'left' ? -1 : action === 'right' ? 1 : 0;
      const clamp = (n: number, length: number) => Math.max(0, Math.min(length - 1, n));
      switch (section()) {
        case 'info':
          if (step) setA(clamp(a() + step, actions().length));
          else if (action === 'select') act((actions()[clamp(a(), actions().length)] as { id: Action }).id);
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
    },
    () => !sheet(),
  );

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
      const t = setTimeout(() => setMoreResting(card.id), 500);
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
  const seasonsCount = () => seasons().length;

  return (
    <div class="page" classList={{ scrolled: s() > 0 }}>
      <div class="backdrop">
        <Img src={title().background} />
        <Show when={backdropTrailer() && s() === 0 && title().trailer && props.preview}>{props.preview?.(title())}</Show>
      </div>
      <div class="compact">
        <Show when={title().logo} fallback={<b class="compact-name">{title().name}</b>}>
          <Img src={title().logo} alt={title().name} />
        </Show>
        <span>
          {title().year}
          {episodic() ? ` · ${seasonsCount()} season${seasonsCount() > 1 ? 's' : ''}` : ''}
        </span>
      </div>
      <div class="info">
        <div class="kind">{KIND_NAME[props.card.kind]}</div>
        <Show when={title().logo} fallback={<div class="title-text">{title().name}</div>}>
          <Img class="logo" src={title().logo} alt={title().name} />
        </Show>
        <MetaLine card={title()} badges={badges()} extra={episodic() ? <span>{seasonsCount()} season{seasonsCount() > 1 ? 's' : ''}</span> : undefined} />
        <p class="desc long">{title().description}</p>
        <div class="people">
          <Show when={title().director?.length}>
            <div>
              <b>Director</b> {(title().director as string[]).slice(0, 2).join(', ')}
            </div>
          </Show>
          <Show when={title().cast.length}>
            <div>
              <b>Starring</b> {title().cast.slice(0, 3).join(', ')}
            </div>
          </Show>
        </div>
        <div class="actions">
          <For each={actions()}>{(b, i) => <span class="btn" classList={{ primary: !!b.primary, focused: s() === 0 && a() === i() }}>{b.label}</span>}</For>
        </div>
      </div>
      <div class="sections" style={s() === 0 ? { top: u(SIZE.titleSectionsPeek) } : undefined}>
        <div class="column" style={{ transform: `translateY(${u(-offset())})` }}>
          <Show when={sections().includes('seasons')}>
            <div class="row" style={{ top: u(tops().seasons as number) }} classList={{ above: sections().indexOf('seasons') < s() - 1 }}>
              <div class="seasons">
                <For each={seasons()}>
                  {(n, i) => <span class="chip" classList={{ set: n === season(), focused: section() === 'seasons' && seasonAt() === i() }}>{seasonName(n)}</span>}
                </For>
              </div>
            </div>
            <div class="row" style={{ top: u(tops().episodes as number) }} classList={{ above: sections().indexOf('episodes') < s() }}>
              <h3 class="sec-title">
                Episodes <small>· {seasonName(season())} · {episodes().length} episodes</small>
              </h3>
              <div class="eps" style={{ transform: `translateX(${u(-Math.max(0, epAt() - 1) * LAYOUT.episodeStep)})` }}>
                <For each={episodes()}>
                  {(e, i) => {
                    const now = () => {
                      const c = current();
                      return !!c && c.season === e.season && c.episode === e.episode;
                    };
                    return (
                      <div class="ep" classList={{ focused: section() === 'episodes' && epAt() === i() }} data-testid="episode">
                        <div class="still">
                          <Img src={e.thumbnail ?? title().background} />
                          <span class="num">{e.episode}</span>
                          <Show when={watched(e, current())}>
                            <span class="watched">✓ WATCHED</span>
                          </Show>
                          <Show when={now() && props.watching}>
                            {(w) => (
                              <span class="bar">
                                <i style={{ width: `${Math.round(progressOf(w()).fraction * 100)}%` }} />
                              </span>
                            )}
                          </Show>
                        </div>
                        <h4>{e.name}</h4>
                        <p>{e.overview ?? ''}</p>
                      </div>
                    );
                  }}
                </For>
              </div>
            </div>
          </Show>
          <Show when={sections().includes('cast')}>
            <div class="row" style={{ top: u(tops().cast as number) }} classList={{ above: sections().indexOf('cast') < s() }}>
              <h3 class="sec-title">Cast &amp; crew</h3>
              <div class="people-row" style={{ transform: `translateX(${u(-Math.max(0, castAt() - SIZE.personsBeforeScroll) * LAYOUT.personStep)})` }}>
                <For each={crew()}>
                  {(p, i) => (
                    <div class="person" classList={{ focused: section() === 'cast' && castAt() === i() }} data-testid="person">
                      <div class="face" style={{ background: faceColour(p.name) }}>
                        {initials(p.name)}
                      </div>
                      <b>{p.name}</b>
                      <small>{p.role}</small>
                    </div>
                  )}
                </For>
              </div>
            </div>
          </Show>
          <section class="row" style={{ top: u(tops().more as number) }} data-testid="more">
            <h3 class="row-title">More like this</h3>
            <div class="track">
              <div class="strip" style={{ transform: `translateX(${u(-moreAt() * LAYOUT.tileStep)})` }}>
                <Show when={more()} fallback={<For each={[0, 1, 2, 3, 4, 5]}>{() => <div class="skeleton" />}</For>}>
                  {(list) => (
                    <For each={list()}>
                      {(card, i) => {
                        const on = () => section() === 'more' && moreAt() === i();
                        const preview = createMemo(() => (on() && moreResting() === card.id && card.trailer && props.preview ? props.preview(card) : undefined));
                        return <Tile card={card} focused={on()} expanded={on()} kindChip preview={preview()} />;
                      }}
                    </For>
                  )}
                </Show>
              </div>
            </div>
          </section>
        </div>
      </div>
      <Show when={sheet()}>
        {(open) => (
          <Sheet
            title={open().episode ? `Versions of S${(open().episode as Episode).season}:E${(open().episode as Episode).episode}` : 'Versions'}
            sub="Green dots show how well each version is shared right now. Versions this TV cannot play are listed but cannot be picked."
            width={SIZE.versionsSheetWidth}
            options={open().options.map((o) => ({
              value: o.value,
              label: o.label,
              sub: o.off ?? o.sub,
              off: !!o.off,
              right: o.detail ? (
                <>
                  {o.detail}
                  <Show when={o.dots}>
                    <br />
                  </Show>
                  <Show when={o.dots}>
                    {(dots) => (
                      <span class="dots">
                        <For each={[1, 2, 3, 4]}>{(n) => <i classList={{ on: n <= dots() }} />}</For>
                      </span>
                    )}
                  </Show>
                </>
              ) : undefined,
            }))}
            current={open().options[0]?.value as VersionChoice}
            onPick={(choice) => {
              const episode = open().episode; // read before closing: the sheet's contents go with it
              setSheet(undefined);
              void play(choice, episode, false);
            }}
            onBlocked={(o) => props.toast(o.sub as string)} // a blocked version's line says why
            onClose={() => setSheet(undefined)}
          />
        )}
      </Show>
    </div>
  );
}

function playIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}
