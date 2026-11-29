/** @jsxImportSource @solidtv/solid */
// A row of posters under one still focus ring: the strip slides so the focused tile sits at the ring,
// which widens with it. A browse row's (Rows.tsx) and a title page's More like this.
import { For, Show, View } from '@solidtv/solid';
import { createMemo } from 'solid-js';
import type { TitleCard } from '../../shared/catalog/catalog';
import type { Progress } from '../../ui/browse/Tile';
import { EASE, GLIDE_EASE, GLIDE_MS, SLIDE_MS, WIDEN_MS } from '../../ui/design/motion';
import { COLOR, LAYOUT, SIZE } from '../../ui/design/tokens';
import type { Hint } from '../images/hint';
import { useGliding } from '../keys';
import { Tile } from './Tile';
import { NO_SLOTS, nextSlots, type Slots } from './slots';
import { Wide } from './Wide';

const slide = { duration: SLIDE_MS, easing: EASE };
/** Under a held Left or Right: one tile every GLIDE_MS, at one speed. */
const glide = { duration: GLIDE_MS, easing: GLIDE_EASE };
const widen = { duration: WIDEN_MS, easing: EASE };
const SKELETONS = [0, 1, 2, 3, 4, 5];
/** Tiles this close to the focused one are in or near the screen. */
const NEAR_TILES = 7;

export interface StripProps {
  /** The row's titles; while they load, six empty tiles. */
  items: TitleCard[] | undefined;
  /** The tile focus is on (or was last, while focus is in another row). */
  col: number;
  /** The tile shown widened; -1 when none is. */
  wide: number;
  /** Focus is in this row: the ring is drawn. */
  focused: boolean;
  /** From one tile to the next. */
  step: number;
  /** A line of a grid: it stays put and the ring moves along it. */
  grid?: boolean | undefined;
  /** Top 10: each poster with its rank beside it. */
  top10?: boolean | undefined;
  kindChips?: boolean | undefined;
  progressOf?: ((card: TitleCard) => Progress | undefined) | undefined;
  image(url: string, hint?: Hint): string;
  /** How many of its tiles are made, from the first (the rows make theirs a screen at a time: making.ts); all
   * when not given. Each stays at its own place: those not made yet leave theirs empty. */
  made?: number | undefined;
  /** Whether its two widened views are made: the rows make them once focus is in the row, or once their first
   * screen is drawn (making.ts); always when not given. Shut, a view shows nothing. Once made, they stay. */
  viewsMade?: boolean | undefined;
}

export function Strip(props: StripProps) {
  const rank = props.top10 ? SIZE.rankWidth : 0;
  /** Where a tile sits in the row: past the wide one, it stands aside. */
  const place = (c: number, aside: boolean) => c * props.step + (aside ? LAYOUT.wideExtra : 0);
  /** The row's two widened views: one opens on the focused tile as the other closes on the tile focus left. */
  const views = createMemo<Slots>((was) => nextSlots(was, props.wide), NO_SLOTS);
  const viewsMade = createMemo((was: boolean) => was || props.viewsMade !== false, false);
  const width = () => rank + Math.max(SKELETONS.length, props.items?.length ?? 0) * props.step + LAYOUT.wideExtra;
  const made = (list: TitleCard[]) => (props.made === undefined || props.made >= list.length ? list : list.slice(0, props.made));
  const gliding = useGliding();
  const along = () => gliding() === 'left' || gliding() === 'right';
  return (
    <>
      {/* Sized to hold every tile: a sliding node keeps the box it is given (docs/tv-rendering.md). */}
      {/* (The transition before the place it governs: they are applied in this order.) */}
      <View transition={{ x: along() ? glide : slide }} x={SIZE.gutter - (props.grid ? 0 : props.col * props.step)} y={SIZE.trackInset} w={width()} h={SIZE.tileHeight}>
        {/* A container made once, as big as the strip: tiles made later are drawn under the widened views all
            the same (a node made later is drawn later). */}
        <View w={width()} h={SIZE.tileHeight}>
          <Show when={props.items} fallback={<For each={SKELETONS}>{(k) => <View x={k * LAYOUT.tileStep} w={SIZE.tileWidth} h={SIZE.tileHeight} color={COLOR.surface} borderRadius={SIZE.tileRadius} />}</For>}>
            {(list) => (
              <For each={made(list())}>
                {(card, c) => (
                  <Tile
                    card={card}
                    x={place(c(), props.wide >= 0 && c() > props.wide)}
                    wide={props.wide === c()}
                    near={Math.abs(c() - props.col) <= NEAR_TILES}
                    rank={props.top10 ? c() + 1 : undefined}
                    progress={props.progressOf?.(card)}
                    kindChip={!!props.kindChips}
                    image={props.image}
                  />
                )}
              </For>
            )}
          </Show>
        </View>
        {/* Over the tiles: what the focused tile shows wide, and what the one before it showed, closing. Made
            later, they are still drawn over the tiles, which are in the container made before them. */}
        <Show when={viewsMade()}>
          <For each={[0, 1] as const}>
            {(k) => {
              const slot = () => views().slots[k];
              return (
                <Show when={props.grid ? undefined : props.items?.[slot().col]}>
                  {(card) => (
                    <Wide
                      card={card()}
                      x={rank + place(slot().col, props.wide >= 0 && slot().col > props.wide)}
                      from={rank + place(slot().col, slot().aside)}
                      open={slot().open}
                      progress={props.progressOf?.(card())}
                      sharp={!along()}
                      image={props.image}
                    />
                  )}
                </Show>
              );
            }}
          </For>
        </Show>
      </View>
      {/* The focus ring, drawn once and still: the focused tile always sits here (the strip slides under it). */}
      <Show when={props.focused}>
        <View
          x={SIZE.gutter - SIZE.ringOutset + (props.grid ? props.col * props.step : 0) + rank}
          y={SIZE.trackInset - SIZE.ringOutset}
          w={(props.wide >= 0 ? SIZE.tileWideWidth : SIZE.tileWidth) + 2 * SIZE.ringOutset}
          h={SIZE.tileHeight + 2 * SIZE.ringOutset}
          color={0}
          border={{ width: SIZE.ringWidth, color: COLOR.text, align: 'inside' }}
          borderRadius={SIZE.ringRadius}
          transition={{ w: widen, x: slide }}
        />
      </Show>
    </>
  );
}
