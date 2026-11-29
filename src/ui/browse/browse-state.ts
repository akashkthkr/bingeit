// The rows' behaviour, shared by the DOM screens and the WebGL screens (docs/tv-rendering.md): which
// rows there are, where focus is, where it rested, the keys. No drawing here.
import { createEffect, createMemo, createSelector, createSignal, on, onCleanup } from 'solid-js';
import { createStore } from 'solid-js/store';
import type { TitleCard } from '../../shared/catalog/catalog';
import { AIM_MS, BADGES_REST_MS, CALM_MS, PREVIEW_REST_MS, REST_MS } from '../design/motion';
import { LAYOUT, SIZE } from '../design/tokens';
import type { BrowseTabProps, RowSpec } from './BrowseTab';

export const GRID_COLUMNS = 5;
/** At rest, the small backdrop of every title in reach is fetched, so a tile opens on a picture wherever
 * focus lands next: this many tiles each side of each row's place, in the rows on screen and one beyond. */
export const SMALL_REACH = 5;
/** A row waits this long for the rows above it; after that it shows without them. */
export const ROW_PATIENCE_MS = 4000;
/** The rows in reach of a rest, nearest first: its own, those on screen with it, and the next to slide in
 * either way, as far as three quick presses down. */
const ROWS_IN_REACH = [0, 1, -1, 2, -2, 3];

/** Rows still loading show skeletons; rows that came back empty are left out; a grid becomes lines of five. */
export interface Line {
  key: string;
  spec: RowSpec;
  items: TitleCard[] | undefined;
  grid: boolean;
  title: boolean;
}

const NONE: TitleCard[] = [];
const sameTitles = (a: TitleCard[] = NONE, b: TitleCard[] = NONE) => a.length === b.length && a.every((card, k) => card === b[k]);
const heading = (line: Line) => `${line.spec.type}|${line.spec.title}|${line.spec.note}`;
/** Whether two lines with the same key would be drawn the same. */
const sameLine = (a: Line, b: Line) => heading(a) === heading(b) && sameTitles(a.items, b.items);

export type BrowseStateProps = Pick<BrowseTabProps, 'rows' | 'badgesOf' | 'onOpen' | 'onResume' | 'onUp'> & {
  /** Something above the rows that takes the keys while focused (the filter chips). */
  header?: Pick<NonNullable<BrowseTabProps['header']>, 'height' | 'key'> | undefined;
  /** How many rows, from the top, have their lists asked for now; all when not said. The WebGL Home asks for
   * its first screen's alone until that screen is drawn: lists parsed while it was being made held it back. */
  asking?: (() => number) | undefined;
};

export function createBrowseState(props: BrowseStateProps) {
  const [loaded, setLoaded] = createStore<Record<string, TitleCard[] | undefined>>({});
  const [late, setLate] = createStore<Record<string, boolean>>({});
  const asked = new Set<string>();
  const patience: Array<ReturnType<typeof setTimeout>> = [];
  onCleanup(() => patience.forEach(clearTimeout));
  const lines = (): Line[] => {
    // Rows show from the top down: one whose list has come waits for the rows above it (unless they are
    // late). Lists arrive in any order; shown as they came, the screen filled at random, the top section
    // changed title as earlier rows arrived, and rows jumped up when one above came back empty.
    let held = false;
    return props.rows().flatMap((spec): Line[] => {
      const list = spec.items ?? (held ? undefined : loaded[spec.id]);
      if (!list && !late[spec.id]) held = true;
      if (list && list.length === 0) return [];
      if (spec.type !== 'grid' || !list) return [{ key: spec.id, spec, items: list, grid: spec.type === 'grid', title: true }];
      const lines: Line[] = [];
      for (let at = 0; at < list.length; at += GRID_COLUMNS) lines.push({ key: `${spec.id}#${at}`, spec, items: list.slice(at, at + GRID_COLUMNS), grid: true, title: at === 0 });
      return lines;
    });
  };
  // A row that has not changed stays the very same line, so it is not drawn again: each list that arrived
  // used to remake every row, and with them every tile and image on the screen, eight times at launch.
  const rows = createMemo<Line[]>((before) => {
    const drawn = new Map(before.map((line) => [line.key, line]));
    return lines().map((line) => {
      const was = drawn.get(line.key);
      return was && sameLine(was, line) ? was : line;
    });
  }, []);
  createEffect(() => {
    const most = props.asking?.() ?? Infinity;
    for (const spec of props.rows()) {
      if (spec.items || asked.has(spec.id) || !spec.load) continue;
      // By where the row stands now: should one above it come back empty, it is gone and this one moves up.
      if (most < Infinity && rows().findIndex((line) => line.spec.id === spec.id) >= most) continue;
      asked.add(spec.id);
      patience.push(setTimeout(() => setLate(spec.id, true), ROW_PATIENCE_MS));
      spec.load().then(
        (list) => setLoaded(spec.id, list),
        () => setLoaded(spec.id, []),
      );
    }
  });
  const heightOf = (line: Line) => (!line.grid ? SIZE.rowHeight : line.title ? LAYOUT.gridFirstHeight : LAYOUT.gridLineHeight);
  const tops = createMemo(() => {
    let y = props.header ? props.header.height : 0;
    return rows().map((line) => {
      const at = y;
      y += heightOf(line);
      return at;
    });
  });
  /** The header and every row, top to bottom. */
  const height = () => {
    const all = rows();
    const last = all[all.length - 1];
    return last ? (tops()[all.length - 1] as number) + heightOf(last) : props.header ? props.header.height : 0;
  };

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
  /** The title focus has paused on (AIM_MS), before it rests: its images start loading then. */
  const [aimed, setAimed] = createSignal<TitleCard | undefined>(undefined);
  createEffect(
    on([where, () => focusedCard()?.id], ([at]) => {
      const card = focusedCard();
      const settle = () => setSettled({ at, card });
      if (settled().card === undefined) {
        setAimed(card);
        return settle(); // the first title shows at once
      }
      const aim = setTimeout(() => setAimed(card), AIM_MS);
      const timer = setTimeout(settle, REST_MS);
      onCleanup(() => {
        clearTimeout(aim);
        clearTimeout(timer);
      });
    }),
  );

  /** Where focus rested, once that rest's own motion has ended (CALM_MS): the next moves are readied then. */
  const [calm, setCalm] = createSignal<string | undefined>(undefined);
  createEffect(
    on(
      () => settled().at,
      (at) => {
        const timer = setTimeout(() => setCalm(at), CALM_MS);
        onCleanup(() => clearTimeout(timer));
      },
    ),
  );

  // Each key touches only what changes: with selectors, a move notifies the tile losing focus and the one
  // gaining it, not every tile (on the TV, re-running every tile's bindings cost ~50-70 ms a key).
  const isFocused = createSelector(where);
  const isFocusedRow = createSelector(r);

  function key(action: string): void {
    if (r() < 0 && props.header) {
      if (props.header.key(action)) return;
      if (action === 'up' || action === 'back') return props.onUp();
      if (action === 'down' && rows().length > 0) void setR(0);
      return;
    }
    const line = row();
    if (action === 'up') return void (r() > 0 ? setR(r() - 1) : props.header ? setR(-1) : props.onUp());
    if (action === 'back') return props.onUp();
    if (action === 'down') return void (r() < rows().length - 1 && setR(r() + 1));
    if (!line) return;
    const list = line.items ?? [];
    if (action === 'left') void setCols(line.spec.id, Math.max(0, col(line) - 1));
    else if (action === 'right') void setCols(line.spec.id, Math.min(list.length - 1, col(line) + 1));
    else if (action === 'select' && list.length > 0) {
      const card = list[col(line)] as TitleCard;
      if (line.spec.type === 'continue' && props.onResume) props.onResume(card);
      else props.onOpen(card);
    }
  }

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

  /** The column widened in row `i`, or -1: the focused tile, from the key that lands on it (the product
   * owner: "as soon as I press right and left the select should zoom"). The tiles after it stand aside. */
  const wideIn = (line: Line, i: () => number) => createMemo(() => (!line.grid && r() === i() && line.items?.length ? col(line) : -1));

  /** The titles one key away from where focus rested: each side, and where Up and Down would land. */
  const neighbours = (): TitleCard[] => {
    const at = settled().at;
    if (at === undefined) return [];
    const [i, c] = at.split(':').map(Number) as [number, number];
    const all = rows();
    const line = all[i] as Line;
    const beside = [line.items?.[c - 1], line.items?.[c + 1]];
    for (const other of [all[i - 1], all[i + 1]]) if (other) beside.push(other.items?.[col(other)]);
    return beside.filter((card): card is TitleCard => card !== undefined);
  };

  /** The titles in reach of where focus rested: within `reach` tiles of each nearby row's place. A grid's
   * tiles do not widen, and a row still loading has none yet. */
  const inReach = (reach: number): TitleCard[] => {
    const at = settled().at;
    if (at === undefined) return [];
    const i = Number(at.slice(0, at.indexOf(':')));
    return ROWS_IN_REACH.flatMap((step) => {
      const line = rows()[i + step];
      if (!line?.items || line.grid) return [];
      const c = col(line);
      return line.items.slice(Math.max(0, c - reach), c + reach + 1);
    });
  };

  /** The badges of the settled title, once looked up. */
  const settledBadges = () => (badges()?.id === settled().card?.id ? badges()?.list : undefined);
  const offset = () => (r() < 0 ? 0 : (tops()[r()] as number));
  const stepOf = (line: Line) => (line.spec.type === 'top10' ? LAYOUT.rankedStep : LAYOUT.tileStep);

  return { rows, tops, height, r, col, where, settled, aimed, calm, settledBadges, neighbours, inReach, isFocused, isFocusedRow, resting, wideIn, offset, stepOf, key };
}
