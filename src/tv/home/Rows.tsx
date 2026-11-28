/** @jsxImportSource @solidtv/solid */
// Home, Movies, TV and Anime on the WebGL screens (the DOM's BrowseTab, with the same behaviour from
// browse-state): the focused title fixed at the top, rows of posters sliding beneath it under one still
// focus ring.
import { For, Show, Text, View } from '@solidtv/solid';
import { createEffect, createMemo, on } from 'solid-js';
import type { TitleCard } from '../../shared/catalog/catalog';
import type { BrowseTabProps } from '../../ui/browse/BrowseTab';
import { SMALL_REACH, createBrowseState, type Line } from '../../ui/browse/browse-state';
import { EASE, SLIDE_MS, WIDEN_MS } from '../../ui/design/motion';
import { CANVAS, COLOR, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import { useKeys } from '../keys';
import type { Hint } from '../images/hint';
import { textStyle } from '../text';
import { Hero, heroImages } from './Hero';
import { Tile } from './Tile';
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

export type RowsProps = Omit<BrowseTabProps, 'preview' | 'header' | 'empty' | 'preload'> & {
  image(url: string, hint?: Hint): string;
  /** Readies images ahead (images/prepare.ts). */
  prepare?: ((srcs: string[]) => void) | undefined;
};

export function Rows(props: RowsProps) {
  const state = createBrowseState(props);
  useKeys(state.key, () => props.enabled?.() ?? true);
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
          <For each={state.rows()}>{(line, i) => <Row line={line} i={i} state={state} props={props} />}</For>
        </View>
      </View>
    </View>
  );
}

function Row(p: { line: Line; i: () => number; state: ReturnType<typeof createBrowseState>; props: RowsProps }) {
  const { line, i, state, props } = p;
  const step = state.stepOf(line);
  const wide = state.restedIn(line, i);
  const top10 = line.spec.type === 'top10';
  /** The tile last widened in this row (the first until then): the row's Wide stays on it while it closes. */
  const last = createMemo<number>((before) => (wide() >= 0 ? wide() : before), 0);
  const lastCard = () => (line.grid ? undefined : line.items?.[last()]);
  return (
    <View y={state.tops()[i()] as number} w={CANVAS.width} h={SIZE.rowHeight} alpha={i() < state.r() ? 0 : 1} transition={{ alpha: fade }}>
      <Show when={line.title}>
        <View x={SIZE.gutter} y={SIZE.rowTitleMargin} h={SIZE.rowTitleHeight} display="flex" gap={NOTE_GAP} alignItems="flexEnd">
          <Text color={COLOR.text} {...textStyle(TYPE.rowTitle, line.spec.title)}>
            {line.spec.title}
          </Text>
          <Show when={line.spec.note}>
            {(note) => (
              <Text color={COLOR.muted} {...textStyle(TYPE.rowNote, note())}>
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
                    x={c() * step + (wide() >= 0 && c() > wide() ? LAYOUT.wideExtra : 0)}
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
          {/* Over the tiles: the row's one widened view, on the tile that rests. */}
          <Show when={lastCard()}>{(card) => <Wide card={card()} x={last() * step + (top10 ? SIZE.rankWidth : 0)} open={wide() >= 0} progress={props.progressOf?.(card())} image={props.image} />}</Show>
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
