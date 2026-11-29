/** @jsxImportSource @solidtv/solid */
// Home, Movies, TV and Anime on the WebGL screens (the DOM's BrowseTab, with the same behaviour from
// browse-state): the focused title fixed at the top, rows of posters sliding beneath it under one still
// focus ring. Made a screen at a time (making.ts).
import { For, Show, Text, View } from '@solidtv/solid';
import { createEffect, on, type JSX } from 'solid-js';
import type { TitleCard } from '../../shared/catalog/catalog';
import type { PreviewSpot } from '../../shared/host-protocol';
import type { BrowseTabProps } from '../../ui/browse/BrowseTab';
import { SMALL_REACH, createBrowseState, type BrowseStateProps, type Line } from '../../ui/browse/browse-state';
import { EASE, GLIDE_EASE, GLIDE_ROW_MS, SLIDE_MS } from '../../ui/design/motion';
import { CANVAS, COLOR, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import { useGliding, useKeys } from '../keys';
import type { Hint } from '../images/hint';
import { ascent, textStyle } from '../text';
import { Hero, heroImages } from './Hero';
import { createMaking, type Making } from './making';
import { Strip } from './Strip';
import { wideImages } from './Wide';

const slide = { duration: SLIDE_MS, easing: EASE };
/** Under a held Up or Down: one row every GLIDE_ROW_MS, at one speed. */
const glide = { duration: GLIDE_ROW_MS, easing: GLIDE_EASE };
/** At every step along a row, the pictures of its next tiles are readied (images/prepare.ts): the posters as
 * far as two seconds of a held key take it beyond the screen's edge, and what the next tiles show widened. */
export const POSTERS_AHEAD = 14;
export const WIDE_AHEAD = 5;
/** And those of the rows a held Up or Down brings next, each from its own place. */
export const ROWS_AHEAD = 3;
const ROW_POSTERS = 7;
/** Rows above the focused one fade out under the hero (the CSS: 220 ms). */
const fade = { duration: 220 };
/** Between a row's title and its note. */
const NOTE_GAP = 16;
/** The note sits on the title's baseline (CSS's align-items: baseline): lower by the difference of their ascents. */
const NOTE_DROP = ascent(TYPE.rowTitle) - ascent(TYPE.rowNote);

/** Something above the rows that scrolls with them (the filter chips): it gets the keys while focused. */
export interface RowsHeader {
  height: number;
  element: (focused: () => boolean) => JSX.Element;
  /** A key while the header is focused; false when it does not use it (Down leaves it). */
  key(action: string): boolean;
}

export type RowsProps = Omit<BrowseTabProps, 'preview' | 'header' | 'empty' | 'preload'> & {
  header?: RowsHeader | undefined;
  /** Where a trailer preview plays: over the widened tile focus has rested on; nowhere once it moves on. */
  onPreview?: ((spot: PreviewSpot | undefined) => void) | undefined;
  /** Shown when there are no rows at all. */
  empty?: JSX.Element;
  image(url: string, hint?: Hint): string;
  /** Readies images ahead (images/prepare.ts). */
  prepare?: ((srcs: string[]) => void) | undefined;
  /** How many rows, from the top, have their lists asked for now (browse-state.ts); all when not given. */
  asking?: BrowseStateProps['asking'];
  /** Its first screen with titles has been drawn (making.ts). */
  onShown?: (() => void) | undefined;
};

export function Rows(props: RowsProps) {
  const state = createBrowseState(props);
  // A held key in steps (keys.ts).
  useKeys(state.key, () => props.enabled?.() ?? true, true);
  const gliding = useGliding();
  const making = createMaking(state, !!props.header);
  createEffect(on(() => state.settled().card !== undefined, (ready) => ready && props.onReady?.()));
  createEffect(on(making.shown, (shown) => shown && props.onShown?.()));
  // The preview belongs to the tile focus has rested on, while focus is still there (the DOM's .pv). The
  // focused row always sits at the top of the rows, its focused tile at the gutter.
  createEffect(
    on(
      () => (state.resting() === state.where() ? state.resting() : undefined),
      (at) => {
        const [i, c] = (at ?? '').split(':').map(Number) as [number, number];
        const line = at === undefined ? undefined : state.rows()[i];
        // Focus rests only on a row that has titles.
        const card = line && !line.grid ? (line.items as TitleCard[])[c] : undefined;
        if (!line || !card) return props.onPreview?.(undefined);
        const progress = props.progressOf?.(card);
        props.onPreview?.({
          card,
          x: SIZE.gutter + (line.spec.type === 'top10' ? SIZE.rankWidth : 0),
          y: SIZE.rowsTop + LAYOUT.rowTitleBlock + SIZE.trackInset, // a row of tiles always has its title above it
          ...(progress ? { progress } : {}),
        });
      },
    ),
  );
  // What the next moments show is readied before they come (docs/loading.md): decoded, and on the GPU
  // while nothing moves. The focused title's images as soon as focus pauses on it; after each rest, once
  // its motion has ended, those of the titles one key away and the small backdrops further along the row.
  const shown = (card: TitleCard) => {
    const hero = heroImages(card, props.image);
    const wide = wideImages(card, props.image);
    return [wide.small, wide.backdrop, wide.logo, ...hero.art, hero.logo];
  };
  const prepare = (srcs: Array<string | undefined>) => props.prepare?.(srcs.filter((src): src is string => src !== undefined));
  // (Not under a held key: every title it passes would have its large pictures cut, and the posters wait.)
  createEffect(on([state.aimed, () => gliding() === undefined] as const, ([card, still]) => card && still && prepare(shown(card))));
  // The small ones first: they are what keeps a tile from opening empty; the full ones only sharpen it.
  createEffect(on(state.calm, () => prepare([...state.inReach(SMALL_REACH).map((card) => wideImages(card, props.image).small), ...state.neighbours().flatMap(shown)])));
  // At every step, what the next steps the same way bring: a held key never reaches a tile without its picture.
  const poster = (card: TitleCard) => (card.poster ? props.image(card.poster) : undefined);
  const widened = (card: TitleCard) => {
    const wide = wideImages(card, props.image);
    return [wide.small, wide.logo];
  };
  createEffect(
    on(state.where, (at, before) => {
      if (at === undefined) return;
      const [i, c] = at.split(':').map(Number) as [number, number];
      const [wasRow, wasCol] = (before ?? at).split(':').map(Number) as [number, number];
      const all = state.rows();
      const line = all[i] as Line;
      if (line.grid) return;
      const items = line.items as TitleCard[]; // focus is on one of them
      // Along the row, the way focus goes (to the right, when it has just come to the row).
      const back = wasRow === i && wasCol > c;
      const next = (count: number) => (back ? items.slice(Math.max(0, c - count), c).reverse() : items.slice(c + 1, c + 1 + count));
      // And the rows the same way (below, when it has not changed row), each from its own place.
      const down = wasRow > i ? -1 : 1;
      const rows = Array.from({ length: ROWS_AHEAD }, (_, k) => all[i + down * (k + 1)]).filter((other): other is Line => !!other?.items && !other.grid);
      const firsts = rows.map((other) => (other.items as TitleCard[]).slice(state.col(other), state.col(other) + ROW_POSTERS));
      prepare([...next(WIDE_AHEAD).flatMap(widened), ...firsts.flatMap((cards) => [...widened(cards[0] as TitleCard), ...cards.map(poster)]), ...next(POSTERS_AHEAD).map(poster)]);
    }),
  );
  return (
    <View w={CANVAS.width} h={CANVAS.height} color={COLOR.bg}>
      {/* A container made once, so the hero is drawn under the rows. */}
      <View>
        <Show when={state.settled().card}>{(card) => <Hero card={card()} badges={state.settledBadges()} image={props.image} />}</Show>
      </View>
      <View y={SIZE.rowsTop} w={CANVAS.width} h={CANVAS.height - SIZE.rowsTop} clipping>
        {/* (The transition before the place it governs: they are applied in this order.) */}
        <View transition={{ y: gliding() === 'up' || gliding() === 'down' ? glide : slide }} y={-state.offset()} w={CANVAS.width} h={Math.max(1, state.height())}>
          <Show when={props.header}>
            {(header) => (
              <View alpha={state.r() >= 0 ? 0 : 1} transition={{ alpha: fade }}>
                {header().element(() => state.r() < 0)}
              </View>
            )}
          </Show>
          <Show when={state.rows().length === 0 && props.empty}>
            <View y={props.header ? props.header.height : 0}>{props.empty}</View>
          </Show>
          <For each={state.rows()}>
            {(line, i) => (
              <Show when={making.row(line)}>
                <Row line={line} i={i} state={state} making={making} props={props} />
              </Show>
            )}
          </For>
        </View>
      </View>
    </View>
  );
}

function Row(p: { line: Line; i: () => number; state: ReturnType<typeof createBrowseState>; making: Making; props: RowsProps }) {
  const { line, i, state, making, props } = p;
  const step = state.stepOf(line);
  const wide = state.wideIn(line, i);
  const top10 = line.spec.type === 'top10';
  return (
    <View y={state.tops()[i()] as number} w={CANVAS.width} h={SIZE.rowHeight} alpha={i() < state.r() ? 0 : 1} transition={{ alpha: fade }}>
      <Show when={line.title}>
        <View x={SIZE.gutter} y={SIZE.rowTitleMargin} h={SIZE.rowTitleHeight} display="flex" gap={NOTE_GAP}>
          <Text color={COLOR.text} {...textStyle(TYPE.rowTitle, line.spec.title)}>
            {line.spec.title}
          </Text>
          <Show when={line.spec.note}>
            {(note) => (
              <Text y={NOTE_DROP} color={COLOR.muted} {...textStyle(TYPE.rowNote, note())}>
                {note()}
              </Text>
            )}
          </Show>
        </View>
      </Show>
      <View y={line.title ? LAYOUT.rowTitleBlock : 0}>
        <Strip
          items={line.items}
          col={state.col(line)}
          wide={wide()}
          focused={state.isFocusedRow(i())}
          step={step}
          grid={line.grid}
          top10={top10}
          kindChips={!!props.kindChips}
          progressOf={props.progressOf}
          image={props.image}
          made={making.tiles(line)}
          viewsMade={making.shown() || state.isFocusedRow(i())}
        />
      </View>
    </View>
  );
}
