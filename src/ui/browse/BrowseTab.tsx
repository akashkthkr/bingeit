import { For, Show, createEffect, createMemo, createSignal, on, onCleanup, type JSX } from 'solid-js';
import { createStore } from 'solid-js/store';
import type { TitleCard } from '../../shared/catalog/catalog';
import { useKeys } from '../remote/use-keys';
import { Img, KIND_NAME, MetaLine } from './meta';
import { Tile, type Progress } from './Tile';

/** A row of titles: given outright (Continue watching) or loaded when first shown. */
export interface RowSpec {
  id: string;
  title: string;
  /** Muted words beside the title, e.g. "Because you watch Drama". */
  note?: string;
  type?: 'row' | 'top10' | 'continue';
  items?: TitleCard[];
  load?(): Promise<TitleCard[]>;
}

/** Something above the rows that scrolls with them (the filter chips): it gets the keys while focused. */
export interface RowsHeader {
  height: number;
  element: (focused: () => boolean) => JSX.Element;
  /** A key while the header is focused; false when it does not use it (Down leaves it). */
  key(action: string): boolean;
}

export interface BrowseTabProps {
  rows(): RowSpec[];
  progressOf?(card: TitleCard): Progress | undefined;
  /** Quality badges for the top section, looked up once focus rests on a title. */
  badgesOf?(card: TitleCard): Promise<string[]>;
  /** SERIES or ANIME chips on posters (Home mixes kinds). */
  kindChips?: boolean;
  /** The trailer preview for the focused tile, after a short rest. */
  preview?(card: TitleCard): JSX.Element;
  header?: RowsHeader;
  onOpen(card: TitleCard): void;
  /** OK on Continue watching: play on from where it stopped. */
  onResume?(card: TitleCard): void;
  onUp(): void;
}

/** Row height (title, tile, gap) and the step between tiles, in px (styles.css). */
export const ROW_HEIGHT = 548;
const STEP = 316;
const RANKED_STEP = 426;
/** Focus must rest this long on a tile before its trailer starts: scrolling past loads nothing. */
export const PREVIEW_REST_MS = 500;
/** And this long before the top section looks up quality badges. */
const BADGES_REST_MS = 700;

/** Home, Movies, TV and Anime: a fixed top section for the focused title, rows of posters sliding beneath it. */
export function BrowseTab(props: BrowseTabProps) {
  const [loaded, setLoaded] = createStore<Record<string, TitleCard[] | undefined>>({});
  const asked = new Set<string>();
  const items = (spec: RowSpec) => spec.items ?? loaded[spec.id];
  createEffect(() => {
    for (const spec of props.rows()) {
      if (spec.items || asked.has(spec.id) || !spec.load) continue;
      asked.add(spec.id);
      spec.load().then(
        (list) => setLoaded(spec.id, list),
        () => setLoaded(spec.id, []),
      );
    }
  });
  /** Rows still loading show skeletons; rows that came back empty are left out. */
  const rows = () => props.rows().filter((s) => items(s) === undefined || (items(s) as TitleCard[]).length > 0);

  // Focus: -1 is the header (when there is one); 0.. the rows. Each row remembers its tile.
  const [want, setR] = createSignal(props.header ? -1 : 0);
  /** The focused row, kept inside the rows there are (they change: Continue watching shrinks). */
  const r = () => Math.max(props.header ? -1 : 0, Math.min(want(), rows().length - 1));
  const [cols, setCols] = createStore<Record<string, number>>({});
  const row = () => rows()[r()];
  const col = (spec: RowSpec) => Math.min(cols[spec.id] ?? 0, Math.max(0, (items(spec)?.length ?? 1) - 1));
  const focusedCard = (): TitleCard | undefined => {
    const spec = r() >= 0 ? row() : undefined;
    const list = spec && items(spec);
    if (spec && list?.length) return list[col(spec)];
    const first = rows().map(items).find((l) => l?.length);
    return first?.[0];
  };

  useKeys((action) => {
    if (r() < 0 && props.header) {
      if (props.header.key(action)) return;
      if (action === 'up' || action === 'back') return props.onUp();
      if (action === 'down' && rows().length > 0) setR(0);
      return;
    }
    const spec = row();
    if (action === 'up') return r() > 0 ? setR(r() - 1) : props.header ? setR(-1) : props.onUp();
    if (action === 'back') return props.onUp();
    if (action === 'down') return void (r() < rows().length - 1 && setR(r() + 1));
    if (!spec) return;
    const list = items(spec) ?? [];
    if (action === 'left') setCols(spec.id, Math.max(0, col(spec) - 1));
    else if (action === 'right') setCols(spec.id, Math.min(list.length - 1, col(spec) + 1));
    else if (action === 'select' && list.length > 0) {
      const card = list[col(spec)] as TitleCard;
      if (spec.type === 'continue' && props.onResume) props.onResume(card);
      else props.onOpen(card);
    }
  });

  // After a rest on one tile: its trailer, and the top section's badges.
  const [resting, setResting] = createSignal<string | undefined>(undefined);
  const [badges, setBadges] = createSignal<{ id: string; list: string[] } | undefined>(undefined);
  createEffect(
    on(
      () => (r() >= 0 ? focusedCard()?.id : undefined),
      (id) => {
        setResting(undefined);
        if (!id) return;
        const card = focusedCard() as TitleCard;
        const preview = setTimeout(() => setResting(id), PREVIEW_REST_MS);
        const lookup = setTimeout(() => {
          props.badgesOf?.(card).then(
            (list) => setBadges({ id, list }),
            () => undefined,
          );
        }, BADGES_REST_MS);
        onCleanup(() => {
          clearTimeout(preview);
          clearTimeout(lookup);
        });
      },
    ),
  );

  const headerHeight = () => (props.header ? props.header.height : 0);
  const offset = () => (r() < 0 ? 0 : headerHeight() + r() * ROW_HEIGHT);

  return (
    <div class="browse-tab">
      <Show when={focusedCard()} keyed>
        {(card) => <Hero card={card} badges={badges()?.id === card.id ? badges()?.list : undefined} />}
      </Show>
      <div class="region">
        <div class="column" style={{ transform: `translateY(${-offset()}px)` }}>
          <Show when={props.header}>
            {(header) => (
              <section class="row" style={{ top: '0px' }} classList={{ above: r() >= 0 }}>
                {header().element(() => r() < 0)}
              </section>
            )}
          </Show>
          <For each={rows()}>
            {(spec, i) => {
              const focused = () => r() === i();
              const step = spec.type === 'top10' ? RANKED_STEP : STEP;
              return (
                <section class="row" style={{ top: `${headerHeight() + i() * ROW_HEIGHT}px` }} classList={{ above: i() < r() }} data-testid="row">
                  <h3 class="row-title">
                    {spec.title}
                    <Show when={spec.note}>{(note) => <small>{note()}</small>}</Show>
                  </h3>
                  <div class="track">
                    <div class="strip" style={{ transform: `translateX(${-col(spec) * step}px)` }}>
                      <Show when={items(spec)} fallback={<For each={[0, 1, 2, 3, 4, 5]}>{() => <div class="skeleton" data-testid="skeleton" />}</For>}>
                        {(list) => (
                          <For each={list()}>
                            {(card, c) => {
                              const on = () => focused() && c() === col(spec);
                              // One preview per rest: created once, not on every read (each is a video player).
                              const preview = createMemo(() => (on() && resting() === card.id && card.trailer && props.preview ? props.preview(card) : undefined));
                              return (
                                <Tile
                                  card={card}
                                  focused={on()}
                                  expanded={on()}
                                  rank={spec.type === 'top10' ? c() + 1 : undefined}
                                  progress={props.progressOf?.(card)}
                                  kindChip={!!props.kindChips}
                                  preview={preview()}
                                />
                              );
                            }}
                          </For>
                        )}
                      </Show>
                    </div>
                  </div>
                </section>
              );
            }}
          </For>
        </div>
      </div>
    </div>
  );
}

/** The focused title, fixed at the top while the rows move beneath it. */
function Hero(props: { card: TitleCard; badges?: string[] | undefined }) {
  return (
    <div class="hero" data-testid="hero">
      <div class="hero-art">
        <Img src={props.card.background} />
      </div>
      <div class="hero-info">
        <div class="kind">{KIND_NAME[props.card.kind]}</div>
        <Show when={props.card.logo} fallback={<div class="title-text">{props.card.name}</div>}>
          <Img class="logo" src={props.card.logo} alt={props.card.name} />
        </Show>
        <MetaLine card={props.card} badges={props.badges} />
        <p class="desc">{props.card.description}</p>
      </div>
    </div>
  );
}
