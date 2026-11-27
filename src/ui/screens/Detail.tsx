import { For, Match, Show, Switch, createSignal, onMount } from 'solid-js';
import type { Catalog, Episode, Playable, TitleCard, TitleDetail } from '../../shared/catalog/catalog';
import { chooseStream, raceCandidates, runtimeSeconds, versionLabel } from '../../shared/catalog/choose';
import type { FreeStream } from '../../shared/catalog/free';
import type { StreamOption } from '../../shared/catalog/streams';
import { moveFocus, type Focus } from '../remote/focus';
import { useKeys } from '../remote/use-keys';

export interface PlayRequest {
  /** The title it belongs to, for "Continue watching". */
  card: TitleCard;
  /** What exactly plays: the film's id, or the episode's. */
  playKey: string;
  episodeTitle?: string;
  title: string;
  magnet: string;
  /** The torrent's release name, to find subtitles timed for it. */
  release: string;
  /** A free copy to play straight over HTTPS, without the engine (then `magnet` is empty). */
  directUrl?: string;
  /** Versions to race (Play pressed): the engine keeps the best healthy one. `magnet` is the first. */
  candidates?: Array<{ magnet: string; fileIndex?: number; bitrateBps: number; height: number; label: string; preferred?: boolean }>;
  /** The version's quality and label, remembered for resuming. */
  height?: number;
  label?: string;
  fileIndex?: number;
  /** Where to look for subtitles. */
  subtitles: Playable;
}

export interface DetailProps {
  catalog: Pick<Catalog, 'detail' | 'streams' | 'free'>;
  card: TitleCard;
  bandwidthBps: number;
  onPlay(request: PlayRequest): void;
  onBack(): void;
}

type Versions = 'finding' | 'ready' | 'none' | 'failed' | 'idle';

const magnetOf = (s: StreamOption) => `magnet:?xt=urn:btih:${s.infoHash}&dn=${encodeURIComponent(s.release)}`;
const freeLabel = (f: FreeStream) => `Free ${f.height}p · ${f.source} · ${f.license}`;
/** An episode card's width plus the gap (styles.css), to keep the focused one in view. */
const EPISODE_STEP = 384;
const seasonName = (n: number) => (n === 0 ? 'Specials' : `Season ${n}`);

/** A title's page: a film's best version and the others, or a series' seasons and episodes. */
export function Detail(props: DetailProps) {
  const [info, setInfo] = createSignal<TitleDetail | undefined>(undefined);
  const [versions, setVersions] = createSignal<StreamOption[]>([]);
  const [free, setFree] = createSignal<FreeStream[]>([]);
  const [state, setState] = createSignal<Versions>('idle');
  const [focus, setFocus] = createSignal<Focus>({ row: 0, cols: [0, 0, 0] });
  /** The episode chosen and its versions, shown in a third row to pick from. */
  const [picked, setPicked] = createSignal<{ episode: Episode; versions: StreamOption[] } | undefined>(undefined);

  const title = () => info() ?? { ...props.card, genres: [], cast: [], episodes: [] };
  const episodic = () => title().episodes.length > 0;
  // Specials (season 0) after the regular seasons.
  const seasonKey = (n: number) => (n === 0 ? Number.MAX_SAFE_INTEGER : n);
  const seasons = () => [...new Set(title().episodes.map((e) => e.season))].sort((a, b) => seasonKey(a) - seasonKey(b));
  const season = () => seasons()[focus().cols[0] as number] as number;
  const episodes = () => title().episodes.filter((e) => e.season === season());
  const choose = (list: StreamOption[]) => chooseStream(list, { runtimeSeconds: runtimeSeconds(title().runtime), bandwidthBps: props.bandwidthBps });
  const best = () => choose(versions());
  /** Free copies first, then torrents: what Play and the versions row offer. */
  const choices = () => [
    ...free().map((f) => ({ label: freeLabel(f), play: () => playFree(f) })),
    ...versions().map((v) => ({ label: versionLabel(v), play: () => play(v, title().name, { kind: 'movie', id: props.card.id }) })),
  ];
  const primary = () => {
    const f = free()[0];
    if (f) return { label: `Free ${f.height}p`, play: () => playFree(f) };
    const b = best();
    return b ? { label: b.quality, play: () => play(b, title().name, { kind: 'movie', id: props.card.id }, undefined, versions()) } : undefined;
  };
  const pickedBest = () => {
    const p = picked();
    return p ? choose(p.versions) : undefined;
  };
  const grid = () =>
    episodic() ? [seasons().length, episodes().length, pickedBest() ? 1 + (picked() as { versions: StreamOption[] }).versions.length : 0] : [primary() ? 1 : 0, choices().length];

  function find(target: Playable): Promise<StreamOption[]> {
    setState('finding');
    return props.catalog.streams(target).then(
      (list) => {
        setState(list.length > 0 ? 'ready' : 'none');
        return list;
      },
      () => {
        setState('failed');
        return [];
      },
    );
  }

  function play(s: StreamOption, name: string, subtitles: Playable, episodeTitle?: string, race?: StreamOption[]): void {
    const candidates = race
      ? raceCandidates(race, { runtimeSeconds: runtimeSeconds(title().runtime), bandwidthBps: props.bandwidthBps }).map((c) => ({
          magnet: magnetOf(c.stream),
          ...(c.stream.fileIndex === undefined ? {} : { fileIndex: c.stream.fileIndex }),
          bitrateBps: c.bitrateBps,
          height: c.stream.height,
          label: c.label,
        }))
      : [];
    props.onPlay({
      ...(candidates.length > 1 ? { candidates } : {}),
      card: props.card,
      playKey: subtitles.id,
      ...(episodeTitle === undefined ? {} : { episodeTitle }),
      title: name,
      magnet: magnetOf(s),
      release: s.release,
      height: s.height,
      label: versionLabel(s),
      ...(s.fileIndex === undefined ? {} : { fileIndex: s.fileIndex }),
      subtitles,
    });
  }

  function playFree(f: FreeStream): void {
    props.onPlay({ card: props.card, playKey: props.card.id, title: title().name, magnet: '', release: '', directUrl: f.url, subtitles: { kind: 'movie', id: props.card.id } });
  }

  /** Finds an episode's versions and offers them in the row below, like a film's. */
  async function pickEpisode(e: Episode): Promise<void> {
    setPicked(undefined);
    const versions = await find({ kind: 'series', id: e.id });
    if (versions.length === 0) return;
    setState('idle');
    setPicked({ episode: e, versions });
    setFocus((f) => ({ row: 2, cols: [f.cols[0] as number, f.cols[1] as number, 0] }));
  }

  function playEpisode(e: Episode, s: StreamOption, race?: StreamOption[]): void {
    const episode = `S${e.season} E${e.episode} · ${e.name}`;
    play(s, `${title().name} · ${episode}`, { kind: 'series', id: e.id }, episode, race);
  }

  onMount(async () => {
    try {
      setInfo(await props.catalog.detail(props.card));
    } catch {
      // the card's own name and art are enough to go on
    }
    if (episodic()) return;
    props.catalog.free(title()).then(setFree, () => setFree([]));
    setVersions(await find({ kind: 'movie', id: props.card.id }));
  });

  useKeys((action) => {
    if (action === 'back') return props.onBack();
    const { row, cols } = focus();
    if (action !== 'select') return setFocus((f) => moveFocus(f, grid(), action));
    if (episodic()) {
      if (row === 1) void pickEpisode(episodes()[cols[1] as number] as Episode);
      if (row === 2) {
        const p = picked() as { episode: Episode; versions: StreamOption[] };
        const col = cols[2] as number;
        if (col === 0) playEpisode(p.episode, pickedBest() as StreamOption, p.versions);
        else playEpisode(p.episode, p.versions[col - 1] as StreamOption);
      }
      return undefined;
    }
    const pick = row === 0 ? primary() : choices()[cols[1] as number];
    pick?.play();
    return undefined;
  });

  const at = (row: number, col: number) => focus().row === row && focus().cols[row] === col;
  const meta = () => [title().year, title().runtime, title().rating ? `★ ${title().rating}` : undefined, title().genres.join(', ')].filter(Boolean).join(' · ');

  return (
    <main class={episodic() ? 'detail series' : 'detail'} style={{ 'background-image': title().background ? `url("${title().background}")` : undefined }}>
      <div class="detail-shade" />
      <div class="detail-body">
        <h1>{title().name}</h1>
        <p class="detail-meta" data-testid="meta">
          {meta()}
        </p>
        <Show when={title().description}>{(d) => <p class="detail-description">{d()}</p>}</Show>
        <Show when={title().cast.length > 0 && !episodic()}>
          <p class="detail-cast" data-testid="cast">
            With {title().cast.slice(0, 4).join(', ')}
          </p>
        </Show>
        <Switch>
          <Match when={free().length > 0}>{null}</Match>
          <Match when={state() === 'finding'}>
            <p role="status">Finding versions…</p>
          </Match>
          <Match when={state() === 'none'}>
            <p role="status">No versions found yet. Try again later.</p>
          </Match>
          <Match when={state() === 'failed'}>
            <p role="alert">Could not find versions to play. Check the connection and try again.</p>
          </Match>
        </Switch>
        <Show
          when={episodic()}
          fallback={
            <Show when={primary()}>
              {(p) => (
                <>
                  <div class={at(0, 0) ? 'play-button focused' : 'play-button'} role="button">
                    Play · {p().label}
                  </div>
                  <div class="versions">
                    <For each={choices()}>
                      {(c, i) => (
                        <span data-testid="version" class={at(1, i()) ? 'chip focused' : 'chip'}>
                          {c.label}
                        </span>
                      )}
                    </For>
                  </div>
                </>
              )}
            </Show>
          }
        >
          <div class="seasons">
            <For each={seasons()}>
              {(n, i) => (
                <span data-testid="season" class={`chip${season() === n ? ' selected' : ''}${at(0, i()) ? ' focused' : ''}`}>
                  {seasonName(n)}
                </span>
              )}
            </For>
          </div>
          <p class="episode-count" data-testid="episode-count">
            {episodes().length} {episodes().length === 1 ? 'episode' : 'episodes'}
          </p>
          <div class="episodes" style={{ transform: `translateX(-${Math.max(0, (focus().cols[1] as number) - 1) * EPISODE_STEP}px)` }}>
            <For each={episodes()}>
              {(e, i) => (
                <div data-testid="episode" class={at(1, i()) ? 'episode focused' : 'episode'}>
                  <Show when={e.thumbnail}>{(t) => <img src={t()} alt="" loading="lazy" />}</Show>
                  <span class="episode-number">{e.episode}</span>
                  <span class="episode-name">{e.name}</span>
                </div>
              )}
            </For>
          </div>
          <Show when={picked()}>
            {(p) => (
              <div class="episode-versions">
                <p class="episode-picked">
                  S{p().episode.season} E{p().episode.episode} · {p().episode.name}
                </p>
                <span class={at(2, 0) ? 'play-button small focused' : 'play-button small'} role="button">
                  Play · {(pickedBest() as StreamOption).quality}
                </span>
                <For each={p().versions}>
                  {(v, i) => (
                    <span data-testid="episode-version" class={at(2, i() + 1) ? 'chip focused' : 'chip'}>
                      {versionLabel(v)}
                    </span>
                  )}
                </For>
              </div>
            )}
          </Show>
        </Show>
      </div>
    </main>
  );
}
