import { For, Show, createEffect, createMemo, createSelector, createSignal, on, onCleanup, useContext, type JSX } from 'solid-js';
import { createStore } from 'solid-js/store';
import type { TitleCard } from '../../shared/catalog/catalog';
import { LAYOUT, SIZE, u } from '../design/tokens';
import { useKeys } from '../remote/use-keys';
import { Trailers } from '../trailer/availability';
import { Img, KIND_NAME, MetaLine } from './meta';
import { Tile, type Progress } from './Tile';

/** A row of titles: given outright (Continue watching) or loaded when first shown. */
export interface RowSpec {
  id: string;
  title: string;
  /** Muted words beside the title, e.g. "Because you watch Drama". */
  note?: string;
  /** 'grid': all its titles five across (filter results, My List), one title line on top. */
  type?: 'row' | 'top10' | 'continue' | 'grid';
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
  progressOf?: ((card: TitleCard) => Progress | undefined) | undefined;
  /** Quality badges for the top section, looked up once focus rests on a title. */
  badgesOf?: ((card: TitleCard) => Promise<string[]>) | undefined;
  /** SERIES or ANIME chips on posters (Home mixes kinds). */
  kindChips?: boolean;
  /** The trailer preview for the focused tile, after a short rest; `active` is false once focus moves on (it pauses). */
  preview?: ((card: TitleCard, active: () => boolean) => JSX.Element) | undefined;
  header?: RowsHeader;
  /** Shown when there are no rows at all (an empty My List). */
  empty?: JSX.Element;
  /** False while something on top (a sheet) has the remote. */
  enabled?(): boolean;
  onOpen(card: TitleCard): void;
  /** OK on Continue watching: play on from where it stopped. */
  onResume?: ((card: TitleCard) => void) | undefined;
  onUp(): void;
}

export const GRID_COLUMNS = 5;
/** Focus must rest this long on a tile before its trailer starts: scrolling past loads nothing. */
export const PREVIEW_REST_MS = 500;
/**
 * The top section and the widened tile follow focus once it rests this long: skimming along a row
 * then moves only the focus ring and the row (composited, no repaint), as smooth TV interfaces do.
 */
export const REST_MS = 300;
/** And this long before the top section looks up quality badges. */
const BADGES_REST_MS = 700;

/** Home, Movies, TV and Anime: a fixed top section for the focused title, rows of posters sliding beneath it. */
export function BrowseTab(props: BrowseTabProps) {
  const trailers = useContext(Trailers);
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
  /** Rows still loading show skeletons; rows that came back empty are left out; a grid becomes lines of five. */
  interface Line {
    key: string;
    spec: RowSpec;
    items: TitleCard[] | undefined;
    grid: boolean;
    title: boolean;
  }
  const rows = createMemo<Line[]>(() =>
    props.rows().flatMap((spec): Line[] => {
      const list = items(spec);
      if (list && list.length === 0) return [];
      if (spec.type !== 'grid' || !list) return [{ key: spec.id, spec, items: list, grid: spec.type === 'grid', title: true }];
      const lines: Line[] = [];
      for (let at = 0; at < list.length; at += GRID_COLUMNS) lines.push({ key: `${spec.id}#${at}`, spec, items: list.slice(at, at + GRID_COLUMNS), grid: true, title: at === 0 });
      return lines;
    }),
  );
  const heightOf = (line: Line) => (!line.grid ? SIZE.rowHeight : line.title ? LAYOUT.gridFirstHeight : LAYOUT.gridLineHeight);
  const tops = createMemo(() => {
    let y = props.header ? props.header.height : 0;
    return rows().map((line) => {
      const at = y;
      y += heightOf(line);
      return at;
    });
  });

  // Focus: -1 is the header (when there is one); 0.. the rows. Each row remembers its tile.
  const [want, setR] = createSignal(props.header ? -1 : 0);
  /** The focused row, kept inside the rows there are (they change: Continue watching shrinks). */
  const r = () => Math.max(props.header ? -1 : 0, Math.min(want(), rows().length - 1));
  const [cols, setCols] = createStore<Record<string, number>>({});
  const row = () => rows()[r()];
  // A grid's lines share one column, so moving down keeps it.
  const col = (line: Line) => Math.min(cols[line.spec.id] ?? 0, Math.max(0, (line.items?.length ?? 1) - 1));
  const focusedCard = (): TitleCard | undefined => {
    const line = r() >= 0 ? row() : undefined;
    if (line?.items?.length) return line.items[col(line)];
    return rows().find((l) => l.items?.length)?.items?.[0];
  };

  /** Where focus is (row:column), and the title it has rested on. */
  const where = () => {
    const line = r() >= 0 ? row() : undefined;
    return line?.items?.length ? `${r()}:${col(line)}` : undefined;
  };
  const [settled, setSettled] = createSignal<{ at: string | undefined; card: TitleCard | undefined }>({ at: undefined, card: undefined });
  createEffect(
    on([where, () => focusedCard()?.id], ([at]) => {
      const card = focusedCard();
      const settle = () => setSettled({ at, card });
      if (settled().card === undefined) return settle(); // the first title shows at once
      const timer = setTimeout(settle, REST_MS);
      onCleanup(() => clearTimeout(timer));
    }),
  );

  // Each key touches only what changes: with selectors, a move notifies the tile losing focus and the one
  // gaining it, not every tile (on the TV, re-running every tile's bindings cost ~50-70 ms a key).
  const isFocused = createSelector(where);
  const isFocusedRow = createSelector(r);

  useKeys((action) => {
    if (r() < 0 && props.header) {
      if (props.header.key(action)) return;
      if (action === 'up' || action === 'back') return props.onUp();
      if (action === 'down' && rows().length > 0) setR(0);
      return;
    }
    const line = row();
    if (action === 'up') return r() > 0 ? setR(r() - 1) : props.header ? setR(-1) : props.onUp();
    if (action === 'back') return props.onUp();
    if (action === 'down') return void (r() < rows().length - 1 && setR(r() + 1));
    if (!line) return;
    const list = line.items ?? [];
    if (action === 'left') setCols(line.spec.id, Math.max(0, col(line) - 1));
    else if (action === 'right') setCols(line.spec.id, Math.min(list.length - 1, col(line) + 1));
    else if (action === 'select' && list.length > 0) {
      const card = list[col(line)] as TitleCard;
      if (line.spec.type === 'continue' && props.onResume) props.onResume(card);
      else props.onOpen(card);
    }
  }, () => props.enabled?.() ?? true);

  // After a rest on one tile: its trailer, and the top section's badges. `resting` is where focus last rested:
  // moving on keeps that preview (paused, hidden) until the next rest, so a key never pays for removing a
  // YouTube player, which on the TV runs on the screens' own thread (~150 ms).
  const [resting, setResting] = createSignal<string | undefined>(undefined);
  const [badges, setBadges] = createSignal<{ id: string; list: string[] } | undefined>(undefined);
  createEffect(
    on(
      () => (r() >= 0 ? focusedCard()?.id : undefined),
      (id) => {
        const at = where();
        const preview = setTimeout(() => setResting(at), PREVIEW_REST_MS); // undefined on the header: no preview
        if (!id) return void onCleanup(() => clearTimeout(preview));
        const card = focusedCard() as TitleCard;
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

  const offset = () => (r() < 0 ? 0 : (tops()[r()] as number));

  return (
    <div class="browse-tab">
      <Show when={settled().card} keyed>
        {(card) => <Hero card={card} badges={badges()?.id === card.id ? badges()?.list : undefined} />}
      </Show>
      <div class="region">
        <div class="column" style={{ transform: `translateY(${u(-offset())})` }}>
          <Show when={props.header}>
            {(header) => (
              <section class="row" style={{ top: '0' }} classList={{ above: r() >= 0 }}>
                {header().element(() => r() < 0)}
              </section>
            )}
          </Show>
          <Show when={rows().length === 0 && props.empty}>
            <section class="row" style={{ top: u(props.header ? props.header.height : 0) }} data-testid="empty">
              {props.empty}
            </section>
          </Show>
          <For each={rows()}>
            {(line, i) => {
              const step = line.spec.type === 'top10' ? LAYOUT.rankedStep : LAYOUT.tileStep;
              /** The column widened at rest in this row, or -1: the tiles after it move aside. A memo: it
               * changes when focus settles or leaves, so the tiles' positions do not follow every key. */
              const wide = createMemo(() => {
                const at = settled().at;
                return !line.grid && at !== undefined && at === where() && at.startsWith(`${i()}:`) ? Number(at.slice(at.indexOf(':') + 1)) : -1;
              });
              return (
                <section class="row" classList={{ above: i() < r(), grid: line.grid }} style={{ top: u(tops()[i()] as number) }} data-testid="row">
                  <Show when={line.title}>
                    <h3 class="row-title">
                      {line.spec.title}
                      <Show when={line.spec.note}>{(note) => <small>{note()}</small>}</Show>
                    </h3>
                  </Show>
                  <div class="track">
                    <div class="strip" style={{ transform: `translateX(${u(line.grid ? 0 : -col(line) * step)})` }}>
                      <Show when={line.items} fallback={<For each={[0, 1, 2, 3, 4, 5]}>{() => <div class="skeleton" data-testid="skeleton" />}</For>}>
                        {(list) => (
                          <For each={list()}>
                            {(card, c) => {
                              const on = () => isFocused(`${i()}:${c()}`);
                              // One preview per rest: created once, not on every read (each is a video player).
                              const preview = createMemo(() =>
                                !line.grid && resting() === `${i()}:${c()}` && trailers.usable(card) && props.preview ? props.preview(card, on) : undefined,
                              );
                              return (
                                <Tile
                                  card={card}
                                  focused={on()}
                                  expanded={wide() === c()}
                                  x={c() * step + (wide() >= 0 && c() > wide() ? LAYOUT.wideExtra : 0)}
                                  rank={line.spec.type === 'top10' ? c() + 1 : undefined}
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
                    {/* The focus ring, drawn once and still: the focused tile always sits here (the strip slides
                        under it), so a move repaints no tile. Only a grid line, which does not slide, moves it. */}
                    <Show when={isFocusedRow(i())}>
                      <div
                        class="focus-ring"
                        classList={{ widened: wide() >= 0 }}
                        style={{ transform: `translateX(${u((line.grid ? col(line) * step : 0) + (line.spec.type === 'top10' ? SIZE.rankWidth : 0))})` }}
                      />
                    </Show>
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
