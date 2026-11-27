import { For, Match, Show, Switch, createSignal, onMount } from 'solid-js';
import type { Catalog, Episode, Playable, TitleCard, TitleDetail } from '../../shared/catalog/catalog';
import { chooseStream, runtimeSeconds, versionLabel } from '../../shared/catalog/choose';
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
  fileIndex?: number;
  /** Where to look for subtitles. */
  subtitles: Playable;
}

export interface DetailProps {
  catalog: Pick<Catalog, 'detail' | 'streams'>;
  card: TitleCard;
  bandwidthBps: number;
  onPlay(request: PlayRequest): void;
  onBack(): void;
}

type Versions = 'finding' | 'ready' | 'none' | 'failed' | 'idle';

const magnetOf = (s: StreamOption) => `magnet:?xt=urn:btih:${s.infoHash}&dn=${encodeURIComponent(s.release)}`;
const seasonName = (n: number) => (n === 0 ? 'Specials' : `Season ${n}`);

/** A title's page: a film's best version and the others, or a series' seasons and episodes. */
export function Detail(props: DetailProps) {
  const [info, setInfo] = createSignal<TitleDetail | undefined>(undefined);
  const [versions, setVersions] = createSignal<StreamOption[]>([]);
  const [state, setState] = createSignal<Versions>('idle');
  const [focus, setFocus] = createSignal<Focus>({ row: 0, cols: [0, 0] });

  const title = () => info() ?? { ...props.card, genres: [], cast: [], episodes: [] };
  const episodic = () => title().episodes.length > 0;
  // Specials (season 0) after the regular seasons.
  const seasonKey = (n: number) => (n === 0 ? Number.MAX_SAFE_INTEGER : n);
  const seasons = () => [...new Set(title().episodes.map((e) => e.season))].sort((a, b) => seasonKey(a) - seasonKey(b));
  const season = () => seasons()[focus().cols[0] as number] as number;
  const episodes = () => title().episodes.filter((e) => e.season === season());
  const choose = (list: StreamOption[]) => chooseStream(list, { runtimeSeconds: runtimeSeconds(title().runtime), bandwidthBps: props.bandwidthBps });
  const best = () => choose(versions());
  const grid = () => (episodic() ? [seasons().length, episodes().length] : [best() ? 1 : 0, versions().length]);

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

  function play(s: StreamOption, name: string, subtitles: Playable, episodeTitle?: string): void {
    props.onPlay({
      card: props.card,
      playKey: subtitles.id,
      ...(episodeTitle === undefined ? {} : { episodeTitle }),
      title: name,
      magnet: magnetOf(s),
      release: s.release,
      ...(s.fileIndex === undefined ? {} : { fileIndex: s.fileIndex }),
      subtitles,
    });
  }

  async function playEpisode(e: Episode): Promise<void> {
    const s = choose(await find({ kind: 'series', id: e.id }));
    if (s) {
      setState('idle');
      const episode = `S${e.season} E${e.episode} · ${e.name}`;
      play(s, `${title().name} · ${episode}`, { kind: 'series', id: e.id }, episode);
    }
  }

  onMount(async () => {
    try {
      setInfo(await props.catalog.detail(props.card));
    } catch {
      // the card's own name and art are enough to go on
    }
    if (!episodic()) setVersions(await find({ kind: 'movie', id: props.card.id }));
  });

  useKeys((action) => {
    if (action === 'back') return props.onBack();
    const { row, cols } = focus();
    if (action !== 'select') return setFocus((f) => moveFocus(f, grid(), action));
    if (episodic()) {
      if (row === 1) void playEpisode(episodes()[cols[1] as number] as Episode);
      return undefined;
    }
    const pick = row === 0 ? best() : versions()[cols[1] as number];
    if (pick) play(pick, title().name, { kind: 'movie', id: props.card.id });
    return undefined;
  });

  const at = (row: number, col: number) => focus().row === row && focus().cols[row] === col;
  const meta = () => [title().year, title().runtime, title().rating ? `★ ${title().rating}` : undefined, title().genres.join(', ')].filter(Boolean).join(' · ');

  return (
    <main class="detail" style={{ 'background-image': title().background ? `url("${title().background}")` : undefined }}>
      <div class="detail-shade" />
      <div class="detail-body">
        <h1>{title().name}</h1>
        <p class="detail-meta" data-testid="meta">
          {meta()}
        </p>
        <Show when={title().description}>{(d) => <p class="detail-description">{d()}</p>}</Show>
        <Show when={title().cast.length > 0}>
          <p class="detail-cast" data-testid="cast">
            With {title().cast.slice(0, 4).join(', ')}
          </p>
        </Show>
        <Switch>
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
            <Show when={best()}>
              {(s) => (
                <>
                  <div class={at(0, 0) ? 'play-button focused' : 'play-button'} role="button">
                    Play · {s().quality}
                  </div>
                  <div class="versions">
                    <For each={versions()}>
                      {(v, i) => (
                        <span data-testid="version" class={at(1, i()) ? 'chip focused' : 'chip'}>
                          {versionLabel(v)}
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
          <div class="episodes">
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
        </Show>
      </div>
    </main>
  );
}
