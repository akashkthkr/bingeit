/** @jsxImportSource @solidtv/solid */
// The left side of the Search tab (the DOM's .search-left): the field with what is typed and its cursor,
// the keyboard, and recent searches as chips beneath it.
import { For, Show, Text, View, type ElementNode } from '@solidtv/solid';
import { createEffect, createSignal, onCleanup } from 'solid-js';
import { CURSOR_BLINK_MS, EASE, GRID_SLIDE_MS } from '../../ui/design/motion';
import { CANVAS, COLOR, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import { KEYS, KEY_COLUMNS, KEY_LABEL, LETTERS, PLACEHOLDER } from '../../ui/screens/search-state';
import { chipColors } from '../browse/Chips';
import { sized } from '../sized';
import { lineY, normalLineHeight, textStyle, type TypeToken } from '../text';

/** A text centred in a box's height (the CSS: align-items: center), on the pixel row the page draws it on. */
const centred = (type: TypeToken, height: number): number => lineY(type, (height - normalLineHeight(type)) / 2);

/** The field's box, border and all (the CSS states its height inside the border), and how far in its words start. */
const FIELD_HEIGHT = SIZE.searchFieldHeight + 2 * SIZE.searchFieldBorder;
const FIELD_EDGE = SIZE.searchFieldPad + SIZE.searchFieldBorder;
/** The room for what is typed, between the field's paddings. */
const FIELD_ROOM = SIZE.searchLeftWidth - 2 * FIELD_EDGE;
/** The cursor and the space before it. */
const CURSOR_ROOM = SIZE.searchCursorGap + SIZE.searchCursorWidth;

export interface FieldProps {
  query: string;
  /** Focus is on the keyboard: the cursor is drawn. */
  cursor: boolean;
  /** The tab is on screen: the cursor blinks only then. */
  blinking: boolean;
}

export function Field(props: FieldProps) {
  // How wide what is typed is drawn: the cursor stands after it.
  const [drawn, setDrawn] = createSignal(0);
  createEffect(() => props.query || setDrawn(0));
  const width = () => (props.query ? drawn() : 0);
  // Where what is typed starts: more than the field holds slides left, so its end and the cursor stay in
  // view. (The page wraps it onto a second line, out of the field.)
  const start = () => Math.min(0, FIELD_ROOM - CURSOR_ROOM - width());
  // There for half the time, gone for the other half, from the moment it appears (the CSS: blink 1s steps(1)).
  const [lit, setLit] = createSignal(true);
  createEffect(() => {
    if (!props.cursor || !props.blinking) return;
    setLit(true);
    const timer = setInterval(() => setLit((on) => !on), CURSOR_BLINK_MS / 2);
    onCleanup(() => clearInterval(timer));
  });
  return (
    <View w={SIZE.searchLeftWidth} h={FIELD_HEIGHT} color={COLOR.surface} border={{ width: SIZE.searchFieldBorder, color: COLOR.line, align: 'inside' }} borderRadius={SIZE.searchFieldRadius}>
      <View x={FIELD_EDGE} y={SIZE.searchFieldBorder} w={FIELD_ROOM} h={SIZE.searchFieldHeight} clipping>
        {/* The keyboard types only what the atlases hold. */}
        <Text x={start()} y={centred(TYPE.searchQuery, SIZE.searchFieldHeight)} color={COLOR.text} {...textStyle(TYPE.searchQuery)} onEvent={{ loaded: sized((w) => setDrawn(w)) }}>
          {props.query}
        </Text>
        <View
          x={start() + width() + SIZE.searchCursorGap}
          y={(SIZE.searchFieldHeight - SIZE.searchCursorHeight) / 2}
          w={SIZE.searchCursorWidth}
          h={SIZE.searchCursorHeight}
          color={COLOR.accent}
          alpha={props.cursor && lit() ? 1 : 0}
        />
        <Show when={!props.query}>
          {/* After the cursor, which keeps its place while it is there. */}
          <Text x={props.cursor ? CURSOR_ROOM : 0} y={centred(TYPE.searchPlaceholder, SIZE.searchFieldHeight)} color={COLOR.dim} {...textStyle(TYPE.searchPlaceholder)}>
            {PLACEHOLDER}
          </Text>
        </Show>
      </View>
    </View>
  );
}

/** Under the field (the CSS: .keys { margin-top }). */
const KEYS_TOP = FIELD_HEIGHT + SIZE.searchKeysTop;
/** The focused key grows a little inside a ring (the CSS: scale(1.06), box-shadow 0 0 0 4px). Nothing eases. */
const KEY_GROW = 1.06;
const LETTER_ROWS = LETTERS.length / KEY_COLUMNS;
/** The keyboard's height: the rows of letters and digits, then Space, Delete and Clear. */
const KEYS_HEIGHT = LETTER_ROWS * LAYOUT.searchKeyStep + SIZE.searchKey;

/** Where a key sits in the keyboard: six to a row, then the three wide ones. */
export function keyBox(i: number): { x: number; y: number; w: number } {
  if (i < LETTERS.length) return { x: (i % KEY_COLUMNS) * LAYOUT.searchKeyStep, y: Math.floor(i / KEY_COLUMNS) * LAYOUT.searchKeyStep, w: SIZE.searchKey };
  return { x: (i - LETTERS.length) * (LAYOUT.searchWideKey + SIZE.searchKeyGap), y: LETTER_ROWS * LAYOUT.searchKeyStep, w: LAYOUT.searchWideKey };
}

/** `at` is the key focus is on; -1 while focus is elsewhere. */
export function Keyboard(props: { at: number }) {
  const ring = () => keyBox(Math.max(0, props.at));
  return (
    <View y={KEYS_TOP} w={SIZE.searchLeftWidth} h={KEYS_HEIGHT}>
      <For each={KEYS}>
        {(k, i) => {
          const box = keyBox(i());
          const wide = i() >= LETTERS.length;
          const type = wide ? TYPE.searchWideKey : TYPE.searchKey;
          // The CSS draws letters in capitals; Space, Delete and Clear as written.
          const label = wide ? (KEY_LABEL[k] ?? k) : k.toUpperCase();
          const on = () => props.at === i();
          return (
            <View x={box.x} y={box.y} w={box.w} h={SIZE.searchKey} color={on() ? COLOR.text : COLOR.surface} borderRadius={SIZE.searchKeyRadius} scale={on() ? KEY_GROW : 1}>
              <Text x={box.w / 2} mountX={0.5} y={centred(type, SIZE.searchKey)} color={on() ? COLOR.onLight : COLOR.text} {...textStyle(type, label)}>
                {label}
              </Text>
            </View>
          );
        }}
      </For>
      {/* One ring, made once and moved to the focused key: it grows with the key, about the same centre. */}
      <View
        x={ring().x - SIZE.searchKeyRing}
        y={ring().y - SIZE.searchKeyRing}
        w={ring().w + 2 * SIZE.searchKeyRing}
        h={SIZE.searchKey + 2 * SIZE.searchKeyRing}
        scale={KEY_GROW}
        color={0}
        border={{ width: SIZE.searchKeyRing, color: COLOR.accent, align: 'inside' }}
        borderRadius={SIZE.searchKeyRadius + SIZE.searchKeyRing}
        alpha={props.at >= 0 ? 1 : 0}
      />
    </View>
  );
}

/** Under the keyboard (the CSS: .recent { margin-top }); its chips start under the heading's line and margin. */
const RECENT_TOP = KEYS_TOP + KEYS_HEIGHT + SIZE.searchRecentTop;
const CHIPS_TOP = normalLineHeight(TYPE.searchHeading) + SIZE.searchHeadingBottom;
/** A chip, border and all, and how far in its words start. */
const CHIP_HEIGHT = SIZE.recentChipHeight + 2 * SIZE.filterChipBorder;
const CHIP_EDGE = SIZE.filterChipPad + SIZE.filterChipBorder;
/** From one line of chips to the next. */
const CHIP_LINE = CHIP_HEIGHT + SIZE.chipsGap;
/** The chips' window reaches the foot of the screen. */
const CHIPS_ROOM = CANVAS.height - SIZE.searchTop - RECENT_TOP - CHIPS_TOP;
const slide = { duration: GRID_SLIDE_MS, easing: EASE };

/** Where the chips' first line goes so the focused chip is in view, from each chip's top: two lines fit
 * above the foot of the screen, and a chip on a later line comes up to the second. (On the page such a
 * chip lies off the screen.) */
export const recentSlide = (tops: number[], at: number): number => Math.min(0, CHIP_LINE - (tops[at] ?? 0));

/** Searches made before, as chips that wrap; `at` is the one focus is on, -1 while focus is elsewhere. */
export function Recent(props: { list: string[]; at: number }) {
  // Each chip's line, once the chips are laid out.
  const [tops, setTops] = createSignal<number[]>([]);
  const laidOut = (node: ElementNode) => {
    const next = (node.children as ElementNode[]).map((chip) => chip.y);
    if (next.join() !== tops().join()) setTops(next);
    return false;
  };
  return (
    <View y={RECENT_TOP} w={SIZE.searchLeftWidth} h={CHIPS_TOP + CHIPS_ROOM}>
      <Text y={lineY(TYPE.searchHeading, 0)} color={COLOR.text} {...textStyle(TYPE.searchHeading)}>
        Recent searches
      </Text>
      <View y={CHIPS_TOP} w={SIZE.searchLeftWidth} h={CHIPS_ROOM} clipping>
        <View y={recentSlide(tops(), props.at)} w={SIZE.searchLeftWidth} h={CHIP_HEIGHT} display="flex" flexWrap="wrap" gap={SIZE.chipsGap} onLayout={laidOut} transition={{ y: slide }}>
          <For each={props.list}>
            {(text, i) => {
              const colors = () => chipColors(props.at === i(), false);
              return (
                <View display="flex" alignItems="flexStart" h={CHIP_HEIGHT} color={colors().ground} border={{ width: SIZE.filterChipBorder, color: colors().border, align: 'inside' }} borderRadius={CHIP_HEIGHT / 2}>
                  <Text marginTop={centred(TYPE.recentChip, CHIP_HEIGHT)} marginLeft={CHIP_EDGE} marginRight={CHIP_EDGE} color={colors().text} {...textStyle(TYPE.recentChip, text)}>
                    {text}
                  </Text>
                </View>
              );
            }}
          </For>
        </View>
      </View>
    </View>
  );
}
