import { For, Match, Show, Switch, createSignal, onMount } from 'solid-js';
import type { Catalog, Row, TitleCard } from '../../shared/catalog/catalog';
import { moveFocus, type Focus } from '../remote/focus';
import { useKeys } from '../remote/use-keys';
import { metaLine } from './labels';

/** Card and row sizes in px (styles.css): used to keep the focused card in view. */
const CARD_STEP = 264;
const ROW_STEP = 430;

export interface BrowseProps {
  catalog: Pick<Catalog, 'rows'>;
  /** Rows shown above the catalogue's, kept up to date (Continue watching). */
  extraRows?(): Row[];
  onOpen(card: TitleCard): void;
  onSearch(): void;
}

/** Home: a preview of the focused title above rows of posters; a Search tile above the rows. */
export function Browse(props: BrowseProps) {
  const [loaded, setLoaded] = createSignal<Row[]>([]);
  const rows = () => [...(props.extraRows?.() ?? []), ...loaded()];
  const [state, setState] = createSignal<'loading' | 'ready' | 'failed'>('loading');
  const [focus, setFocus] = createSignal<Focus>({ row: 1, cols: [] });

  // Row 0 is the Search tile; rows 1.. are the catalogue rows.
  const grid = () => [1, ...rows().map((r) => r.items.length)];
  const col = (row: number) => focus().cols[row] as number;
  const focused = (): TitleCard | undefined => {
    const { row } = focus();
    const r = rows()[Math.max(0, row - 1)];
    return r?.items[row === 0 ? 0 : col(row)];
  };

  async function load(): Promise<void> {
    setState('loading');
    try {
      setLoaded(await props.catalog.rows());
      setFocus({ row: 1, cols: [0, ...rows().map(() => 0)] });
      setState('ready');
    } catch {
      setState('failed');
    }
  }

  useKeys((action) => {
    if (state() === 'failed') {
      if (action === 'select') void load();
      return;
    }
    if (state() !== 'ready') return;
    if (action === 'select') {
      if (focus().row === 0) props.onSearch();
      else props.onOpen(focused() as TitleCard);
      return;
    }
    setFocus((f) => moveFocus(f, grid(), action));
  });

  onMount(() => void load());

  return (
    <main class="browse">
      <Switch>
        <Match when={state() === 'failed'}>
          <div class="browse-problem" role="alert">
            <h1>Could not load titles</h1>
            <p>Check the TV's internet connection, then press OK to try again.</p>
          </div>
        </Match>
        <Match when={state() === 'loading'}>
          <div class="browse-loading" data-testid="loading">
            <div class="skeleton hero-skeleton" />
            <div class="skeleton-row">
              <For each={[0, 1, 2, 3, 4, 5]}>{() => <div class="skeleton card-skeleton" />}</For>
            </div>
          </div>
        </Match>
        <Match when={focused()}>
          {(card) => (
            <>
              <section class="hero" data-testid="hero" style={{ 'background-image': card().background ? `url("${card().background}")` : undefined }}>
                <div class="hero-shade" />
                <div class="hero-text">
                  <h1 data-testid="hero-name">{card().name}</h1>
                  <p data-testid="hero-meta">{metaLine(card())}</p>
                </div>
              </section>
              <div class={focus().row === 0 ? 'search-tile focused' : 'search-tile'} role="button" aria-label="Search">
                Search
              </div>
              <div class="rows" style={{ transform: `translateY(-${Math.max(0, focus().row - 1) * ROW_STEP}px)` }}>
                <For each={rows()}>
                  {(row, r) => (
                    <section class="row">
                      <h2>{row.title}</h2>
                      <div class="track" style={{ transform: `translateX(-${Math.max(0, col(r() + 1) - 1) * CARD_STEP}px)` }}>
                        <For each={row.items}>
                          {(item, i) => (
                            <div data-testid="card" class={focus().row === r() + 1 && col(r() + 1) === i() ? 'card focused' : 'card'}>
                              <Show when={item.poster} fallback={<span class="card-name">{item.name}</span>}>
                                {(poster) => <img src={poster()} alt={item.name} loading="lazy" />}
                              </Show>
                            </div>
                          )}
                        </For>
                      </div>
                    </section>
                  )}
                </For>
              </div>
            </>
          )}
        </Match>
      </Switch>
    </main>
  );
}
