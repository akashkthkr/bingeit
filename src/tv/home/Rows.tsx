/** @jsxImportSource @solidtv/solid */
// Home, Movies, TV and Anime on the WebGL screens (the DOM's BrowseTab, with the same behaviour from
// browse-state): the focused title fixed at the top, rows of posters sliding beneath it under one still
// focus ring.
import { For, Show, Text, View } from '@solidtv/solid';
import { createEffect, createMemo, on, type JSX } from 'solid-js';
import type { TitleCard } from '../../shared/catalog/catalog';
import type { PreviewSpot } from '../../shared/host-protocol';
import type { BrowseTabProps } from '../../ui/browse/BrowseTab';
import { SMALL_REACH, createBrowseState, type Line } from '../../ui/browse/browse-state';
import { EASE, SLIDE_MS, WIDEN_MS } from '../../ui/design/motion';
import { CANVAS, COLOR, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import { useKeys } from '../keys';
import type { Hint } from '../images/hint';
import { ascent, textStyle } from '../text';
import { Hero, heroImages } from './Hero';
import { Tile } from './Tile';
import { NO_SLOTS, nextSlots, type Slots } from './slots';
import { Wide, wideImages } from './Wide';

const slide = { duration: SLIDE_MS, easing: EASE };
const widen = { duration: WIDEN_MS, easing: EASE };
/** Rows above the focused one fade out under the hero (the CSS: 220 ms). */
const fade = { duration: 220 };
const SKELETONS = [0, 1, 2, 3, 4, 5];
/** Tiles this close to the focused one are in or near the screen. */
const NEAR_TILES = 7;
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
};

export function Rows(props: RowsProps) {
  const state = createBrowseState(props);
  useKeys(state.key, () => props.enabled?.() ?? true);
  createEffect(on(() => state.settled().card !== undefined, (ready) => ready && props.onReady?.()));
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
  createEffect(on(state.aimed, (card) => card && prepare(shown(card))));
  // The small ones first: they are what keeps a tile from opening empty; the full ones only sharpen it.
  createEffect(on(state.calm, () => prepare([...state.inReach(SMALL_REACH).map((card) => wideImages(card, props.image).small), ...state.neighbours().flatMap(shown)])));
  return (
    <View w={CANVAS.width} h={CANVAS.height} color={COLOR.bg}>
      {/* A container made once, so the hero is drawn under the rows. */}
      <View>
        <Show when={state.settled().card}>{(card) => <Hero card={card()} badges={state.settledBadges()} image={props.image} />}</Show>
      </View>
      <View y={SIZE.rowsTop} w={CANVAS.width} h={CANVAS.height - SIZE.rowsTop} clipping>
        <View y={-state.offset()} transition={{ y: slide }}>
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
          <For each={state.rows()}>{(line, i) => <Row line={line} i={i} state={state} props={props} />}</For>
        </View>
      </View>
    </View>
  );
}

function Row(p: { line: Line; i: () => number; state: ReturnType<typeof createBrowseState>; props: RowsProps }) {
  const { line, i, state, props } = p;
  const step = state.stepOf(line);
  const wide = state.wideIn(line, i);
  const top10 = line.spec.type === 'top10';
  /** Where a tile sits in the row: past the wide one, it stands aside. */
  const place = (c: number, aside: boolean) => c * step + (aside ? LAYOUT.wideExtra : 0);
  /** The row's two widened views: one opens on the focused tile as the other closes on the tile focus left. */
  const views = createMemo<Slots>((was) => nextSlots(was, wide()), NO_SLOTS);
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
        <View x={SIZE.gutter - (line.grid ? 0 : state.col(line) * step)} y={SIZE.trackInset} transition={{ x: slide }}>
          <Show when={line.items} fallback={<For each={SKELETONS}>{(k) => <View x={k * LAYOUT.tileStep} w={SIZE.tileWidth} h={SIZE.tileHeight} color={COLOR.surface} borderRadius={SIZE.tileRadius} />}</For>}>
            {(list) => (
              <For each={list()}>
                {(card, c) => (
                  <Tile
                    card={card}
                    x={place(c(), wide() >= 0 && c() > wide())}
                    wide={wide() === c()}
                    near={Math.abs(c() - state.col(line)) <= NEAR_TILES}
                    rank={top10 ? c() + 1 : undefined}
                    progress={props.progressOf?.(card)}
                    kindChip={!!props.kindChips}
                    image={props.image}
                  />
                )}
              </For>
            )}
          </Show>
          {/* Over the tiles: what the focused tile shows wide, and what the one before it showed, closing. */}
          <For each={[0, 1] as const}>
            {(k) => {
              const slot = () => views().slots[k];
              const rank = top10 ? SIZE.rankWidth : 0;
              return (
                <Show when={line.grid ? undefined : line.items?.[slot().col]}>
                  {(card) => (
                    <Wide
                      card={card()}
                      x={rank + place(slot().col, wide() >= 0 && slot().col > wide())}
                      from={rank + place(slot().col, slot().aside)}
                      open={slot().open}
                      progress={props.progressOf?.(card())}
                      image={props.image}
                    />
                  )}
                </Show>
              );
            }}
          </For>
        </View>
        {/* The focus ring, drawn once and still: the focused tile always sits here (the strip slides under it). */}
        <Show when={state.isFocusedRow(i())}>
          <View
            x={SIZE.gutter - SIZE.ringOutset + (line.grid ? state.col(line) * step : 0) + (top10 ? SIZE.rankWidth : 0)}
            y={SIZE.trackInset - SIZE.ringOutset}
            w={(wide() >= 0 ? SIZE.tileWideWidth : SIZE.tileWidth) + 2 * SIZE.ringOutset}
            h={SIZE.tileHeight + 2 * SIZE.ringOutset}
            color={0}
            border={{ width: SIZE.ringWidth, color: COLOR.text, align: 'inside' }}
            borderRadius={SIZE.ringRadius}
            transition={{ w: widen, x: slide }}
          />
        </Show>
      </View>
    </View>
  );
}
