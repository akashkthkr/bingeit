/** @jsxImportSource @solidtv/solid */
// Posters in a grid, each with its title's name beneath (the DOM's .grid of .cell): search results and a
// person's titles. The grid slides line by line under a window that reaches the foot of the screen; the
// focused poster wears a ring.
import { For, Show, Text, View } from '@solidtv/solid';
import { createEffect, createMemo, createSignal, on, onCleanup } from 'solid-js';
import type { TitleCard } from '../shared/catalog/catalog';
import { EASE, GRID_SLIDE_MS } from '../ui/design/motion';
import { COLOR, SIZE, TYPE } from '../ui/design/tokens';
import { KindChip, Poster } from './home/Tile';
import type { Hint } from './images/hint';
import { lineY, textStyle } from './text';

/** The CSS: .grid { transition: transform 300ms var(--ease) }. */
const slide = { duration: GRID_SLIDE_MS, easing: EASE };
/** Under a poster: the space above its name, then the name's one line (.cell .name). */
const NAME_BLOCK = SIZE.searchNameGap + SIZE.searchNameHeight;
/** Lines drawn around the focused one: results can be hundreds. Enough that a step either way shows only
 * lines already there: those in view, the one sliding away, and one more below. */
const BEFORE = 2;
const AFTER = 3;
/** How far focus may run from the lines drawn before they must follow at once. */
const REACH = 1;

export interface PostersProps {
  items: TitleCard[];
  columns: number;
  /** The poster focus is on, or was last while focus is elsewhere. */
  at: number;
  /** Focus is in the grid: the ring is drawn, and the focused title's name is lit. */
  focused: boolean;
  /** The line at the top of the window: those before it have slid away above. */
  top: number;
  /** A poster's size; from one to the next along a line; from one line to the next. */
  w: number;
  h: number;
  step: number;
  lineStep: number;
  /** How far down the window reaches from the grid's top (to the foot of the screen). */
  room: number;
  image(url: string, hint?: Hint): string;
}

/** Placed by its parent at the grid's top left corner. */
export function Posters(props: PostersProps) {
  const line = createMemo(() => Math.floor(props.at / props.columns));
  // The lines drawn follow focus once the grid has slid to it: a step makes no nodes while anything moves
  // (making a row's worth cost the TV 10-83 ms). They follow at once when focus runs past what is drawn.
  const [around, setAround] = createSignal(line());
  createEffect(
    on(
      line,
      (now) => {
        if (Math.abs(now - around()) > REACH) return void setAround(now);
        const timer = setTimeout(() => setAround(now), GRID_SLIDE_MS);
        onCleanup(() => clearTimeout(timer));
      },
      { defer: true },
    ),
  );
  // A cell for each place near focus, kept as long as its place is near: a new list (each search typed)
  // gives the cells there its titles, posters and names, rather than making them all anew. Made anew, a
  // search's twenty cells took the worker ~70 ms on a slowed laptop, most of it collecting what they left
  // (2026-11-28), and on the TV a key pressed meanwhile waited: it seemed lost, then acted with the next.
  const items = createMemo(() => props.items);
  const near = createMemo(() => {
    const from = Math.max(0, around() - BEFORE) * props.columns;
    const to = Math.min(items().length, (around() + AFTER + 1) * props.columns);
    return Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);
  });
  const width = () => (props.columns - 1) * props.step + props.w;
  const place = (i: number) => ({ x: (i % props.columns) * props.step, y: Math.floor(i / props.columns) * props.lineStep });
  return (
    // The window: the grid's own box and room for the focus ring around it. (The page cuts the ring off at
    // the grid's left edge, and at its top on a person's page.)
    <View x={-SIZE.ringOutset} y={-SIZE.ringOutset} w={width() + 2 * SIZE.ringOutset} h={props.room + SIZE.ringOutset} clipping>
      {/* Its size stated: the renderer skips what lies outside the screen by its box. */}
      <View x={SIZE.ringOutset} y={SIZE.ringOutset - props.top * props.lineStep} w={width()} h={Math.ceil(props.items.length / props.columns) * props.lineStep} transition={{ y: slide }}>
        <For each={near()}>
          {(i) => {
            // (A list too short for this place takes the cell away first: it never reads past the list.)
            const card = () => items()[i] as TitleCard;
            const on = () => props.focused && props.at === i;
            return (
              <View x={place(i).x} y={place(i).y} w={props.w} h={props.h + NAME_BLOCK}>
                <View w={props.w} h={props.h} color={COLOR.surface} borderRadius={SIZE.tileRadius} />
                <Poster card={card()} x={0} w={props.w} h={props.h} cover image={props.image} />
                <KindChip card={card()} x={0} />
                <Text y={lineY(TYPE.posterName, props.h + SIZE.searchNameGap)} maxWidth={props.w} maxLines={1} overflowSuffix="…" wordBreak="break-all" color={on() ? COLOR.text : COLOR.muted} {...textStyle(TYPE.posterName, card().name)}>
                  {card().name}
                </Text>
              </View>
            );
          }}
        </For>
        {/* The focused poster's ring (the CSS's .tile.focused::after): one, moved from poster to poster at once. */}
        <Show when={props.focused && props.items.length > 0}>
          <View
            x={place(props.at).x - SIZE.ringOutset}
            y={place(props.at).y - SIZE.ringOutset}
            w={props.w + 2 * SIZE.ringOutset}
            h={props.h + 2 * SIZE.ringOutset}
            color={0}
            border={{ width: SIZE.ringWidth, color: COLOR.text, align: 'inside' }}
            borderRadius={SIZE.ringRadius}
          />
        </Show>
      </View>
    </View>
  );
}

/** What stands in a grid's place when there is nothing to show (the DOM's .empty paragraph): `width` is
 * the room it has, of which it keeps a gutter on each side, and it never runs wider than the CSS allows. */
export function EmptyLine(props: { text: string; top: number; width: number }) {
  return (
    <Text x={SIZE.gutter} y={lineY(TYPE.empty, props.top + SIZE.emptyPad)} maxWidth={Math.min(SIZE.emptyWidth, props.width - 2 * SIZE.gutter)} color={COLOR.muted} {...textStyle(TYPE.empty, props.text)}>
      {props.text}
    </Text>
  );
}
