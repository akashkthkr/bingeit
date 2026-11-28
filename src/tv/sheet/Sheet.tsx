/** @jsxImportSource @solidtv/solid */
// A list of choices in a sheet from the right, over the screen that asked for it (the DOM's Sheet, and
// its CSS under "Side sheet"): Up and Down move, OK picks, Back closes without changing anything. The
// screen dims behind it; over the video it does not, and the sheet is see-through.
import { For, Show, Text, View } from '@solidtv/solid';
import { createMemo, createSignal } from 'solid-js';
import type { SheetAsk } from '../../shared/host-protocol';
import { EASE } from '../../ui/design/motion';
import { CANVAS, COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import { useKeys } from '../keys';
import { Paragraph } from '../Paragraph';
import { sized } from '../sized';
import { OVER, lineY, linesOf, textStyle, type TypeToken } from '../text';
import { DOTS, DOTS_WIDTH, LABEL_LINE, SUB_LINE, WORDS_LEFT, listShift, optionLayout, optionTops, shadowPatches, sheetLayout, type OptionParts } from './layout';

/** The CSS: the sheet slides in as it fades in (slidein, 260 ms); the dimming fades in (200); the list
 * slides to keep the focused option in view (240). */
const slideIn = { duration: 260, easing: EASE };
const dim = { duration: 200, easing: 'ease' };
const scroll = { duration: 240, easing: EASE };
/** Options are drawn this far beyond the list's edges, for the slide: a list may have forty. */
const AROUND = 3 * SIZE.sheetOptionHeight;
const SHADOW = shadowPatches();
const DOT_STEP = SIZE.sheetDot + SIZE.sheetDotGap;

type Option = SheetAsk['options'][number];

/** What an option shows on its right: a version's size and sharing, or a role. */
const rightOf = (option: Option): string | undefined => option.detail || option.right;
/** How many of a version's dots are lit; none for an option without them. */
const dotsOf = (option: Option): number => (option.detail && option.dots) || 0;
/** An option's parts, each text on `lines` lines. */
const partsOf = (option: Option, ticked: boolean, labelLines = 1, subLines = 1): OptionParts => ({
  ticked,
  labelLines,
  subLines: option.sub ? subLines : 0,
  right: dotsOf(option) ? 'dots' : rightOf(option) ? 'line' : 'none',
});

/** An option's colours: focused (on a white ground), one that cannot be picked, or plain. */
export function optionColors(focused: boolean, off: boolean): { label: number; tick: number; sub: number; right: number; dot: number; dotLit: number } {
  // The CSS gives an option that cannot be picked its dim colour after the focused one's: it stays dim on white.
  const label = off ? COLOR.dim : focused ? COLOR.onLight : COLOR.text;
  if (focused) return { label, tick: COLOR.onLight, sub: COLOR.onLightMuted, right: COLOR.onLight, dot: COLOR.dotOnLight, dotLit: COLOR.goodOnLight };
  return { label, tick: COLOR.accent, sub: COLOR.muted, right: COLOR.muted, dot: COLOR.dot, dotLit: COLOR.good };
}

export interface SheetProps {
  sheet: SheetAsk;
  /** While the screen that asked is on top and the worker has the remote. */
  enabled(): boolean;
  onPick(value: Option['value']): void;
  /** OK on an option that cannot be picked: its second line says why. */
  onBlocked(reason: string): void;
  onClose(): void;
}

export function Sheet(props: SheetProps) {
  // Asked once: what a sheet offers never changes while it is open.
  const sheet = props.sheet;
  const options = sheet.options;
  const width = sheet.width ?? SIZE.sheetWidth;
  const inner = width - 2 * SIZE.sheetPadX;
  const [i, setI] = createSignal(Math.max(0, options.findIndex((o) => o.value === sheet.current)));
  useKeys((action) => {
    if (action === 'back') return props.onClose();
    if (action === 'up') return void setI(Math.max(0, i() - 1));
    if (action === 'down') return void setI(Math.min(options.length - 1, i() + 1));
    const option = options[i()];
    if (action !== 'select' || !option) return;
    if (!option.off) return props.onPick(option.value);
    if (option.sub) props.onBlocked(option.sub);
  }, props.enabled);

  // In place once drawn: it slides and fades in from there.
  const [arrived, setArrived] = createSignal(false);
  // The list starts after the text under the title: how many lines that takes shows once it is laid out.
  const [noteLines, setNoteLines] = createSignal(sheet.sub ? 1 : 0);
  const at = createMemo(() => sheetLayout(noteLines()));
  /** The list is drawn from the nearest pixel row; its own layout starts this far from there. */
  const listY = () => Math.round(at().list);
  const between = () => at().list - listY();
  // An option whose texts wrap is taller than one whose texts do not: each tells its height once they are laid out.
  const [measured, setMeasured] = createSignal<Record<number, number>>({});
  const heights = createMemo(() => options.map((option, k) => measured()[k] ?? optionLayout(partsOf(option, option.value === sheet.current)).height));
  const tops = createMemo(() => optionTops(heights()));
  /** The list's window: from the pixel row it starts on to the padding at the sheet's foot. */
  const room = () => at().bottom - listY();
  const shift = () => listShift(tops(), i(), room());
  const rows = options.map((option, k) => ({ option, k }));
  /** The options in the list's window, or about to slide into it. */
  const near = createMemo(() => rows.filter(({ k }) => (tops()[k + 1] as number) > shift() - AROUND && (tops()[k] as number) < shift() + room() + AROUND));

  return (
    <>
      <Show when={!sheet.overVideo}>
        {/* Over the text under it: the renderer draws all text last, in one run, unless a rectangle has a
            z-index, which draws the text so far first (OVER; the panel's is one more, to stay above the scrim).
            The transition before the alpha it governs: they are applied in this order. */}
        <View w={CANVAS.width} h={CANVAS.height} color={COLOR.scrim} zIndex={OVER} transition={{ alpha: dim }} alpha={arrived() ? 1 : 0} />
      </Show>
      <View
        x={CANVAS.width - width + (arrived() ? 0 : SIZE.slideIn)}
        w={width}
        h={CANVAS.height}
        color={sheet.overVideo ? COLOR.sheetOverVideo : COLOR.sheet}
        zIndex={OVER + 1}
        transition={{ alpha: slideIn, x: slideIn }}
        alpha={arrived() ? 1 : 0}
        onCreate={() => setArrived(true)}
      >
        <Show when={!sheet.overVideo}>
          <For each={SHADOW}>{(p) => <View x={p.x} y={p.y} w={p.w} h={p.h} colorTl={p.tl} colorTr={p.tr} colorBl={p.bl} colorBr={p.br} />}</For>
        </Show>
        <Text x={SIZE.sheetPadX} y={lineY(TYPE.sheetTitle, at().title)} color={COLOR.text} {...textStyle(TYPE.sheetTitle, sheet.title)}>
          {sheet.title}
        </Text>
        <Show when={sheet.sub}>
          <View x={SIZE.sheetPadX}>
            <Paragraph type={TYPE.sheetSub} top={at().note} text={sheet.sub} width={inner} maxLines={0} color={COLOR.muted} onLines={setNoteLines} />
          </View>
        </Show>
        <View x={SIZE.sheetPadX} y={listY()} w={inner} h={room()} clipping>
          {/* With its size stated: the renderer skips what lies outside the screen by its box. */}
          <View y={-shift()} w={inner} h={tops()[options.length] as number} transition={{ y: scroll }}>
            <Show when={options.length}>
              <View y={tops()[i()] as number} w={inner} h={heights()[i()] as number} color={COLOR.text} borderRadius={SIZE.sheetOptionRadius} />
            </Show>
            <For each={near()}>
              {({ option, k }) => (
                <OptionRow
                  option={option}
                  ticked={option.value === sheet.current}
                  focused={k === i()}
                  y={tops()[k] as number}
                  width={inner}
                  between={between()}
                  onHeight={(height) => heights()[k] !== height && setMeasured({ ...measured(), [k]: height })}
                />
              )}
            </For>
          </View>
        </View>
      </View>
    </>
  );
}

interface OptionRowProps {
  option: Option;
  ticked: boolean;
  focused: boolean;
  /** Where it starts in the list, and how wide it runs. */
  y: number;
  width: number;
  /** How far the list's own layout lies from the pixel row it is drawn from. */
  between: number;
  /** Told its height, each time one of its texts is laid out. */
  onHeight(height: number): void;
}

/** One option (the DOM's .opt): its tick, its words, what is on its right. The focused one's white ground is the list's. */
function OptionRow(props: OptionRowProps) {
  const option = props.option;
  const right = rightOf(option);
  const lit = dotsOf(option);
  const [labelLines, setLabelLines] = createSignal(1);
  const [subLines, setSubLines] = createSignal(1);
  const [rightWidth, setRightWidth] = createSignal(0);
  const at = createMemo(() => optionLayout(partsOf(option, props.ticked, labelLines(), subLines())));
  /** A text of lines `line` tall is laid out: its count is kept, and the list told the height it makes. */
  const laidOut = (keep: (lines: number) => void, line: number) =>
    sized((_w, h) => {
      keep(linesOf(h, line));
      props.onHeight(at().height);
    });
  const dots = Array.from({ length: lit ? DOTS : 0 }, (_, n) => n);
  const colors = () => optionColors(props.focused, !!option.off);
  /** A text whose line box starts `top` under the option's own, on the pixel row the page draws it on. */
  const y = (type: TypeToken, top: number) => lineY(type, props.between + top);
  const edge = () => props.width - SIZE.sheetOptionPadX;
  /** What is on the right keeps its width and its one line; the words have the rest, and wrap in it. */
  const wordsWidth = () => edge() - WORDS_LEFT - (right ? SIZE.sheetOptionGap + Math.max(rightWidth(), lit ? DOTS_WIDTH : 0) : 0);
  return (
    <View y={props.y} w={props.width} h={at().height}>
      <Show when={props.ticked}>
        <Text x={SIZE.sheetOptionPadX} y={y(TYPE.sheetTick, at().tick)} color={colors().tick} {...textStyle(TYPE.sheetTick)}>
          ✓
        </Text>
      </Show>
      <Text
        x={WORDS_LEFT}
        y={y(TYPE.sheetOption, at().label)}
        maxWidth={wordsWidth()}
        color={colors().label}
        {...textStyle(TYPE.sheetOption, option.label)}
        onEvent={{ loaded: laidOut(setLabelLines, LABEL_LINE) }}
      >
        {option.label}
      </Text>
      <Show when={option.sub}>
        {(sub) => (
          <Text
            x={WORDS_LEFT}
            y={y(TYPE.sheetOptionSub, at().sub)}
            maxWidth={wordsWidth()}
            color={colors().sub}
            {...textStyle(TYPE.sheetOptionSub, sub())}
            onEvent={{ loaded: laidOut(setSubLines, SUB_LINE) }}
          >
            {sub()}
          </Text>
        )}
      </Show>
      <Show when={right}>
        {(text) => (
          // Against the right edge, as the page aligns it.
          <Text x={edge()} mountX={1} y={y(TYPE.sheetRight, at().right)} color={colors().right} {...textStyle(TYPE.sheetRight, text())} onEvent={{ loaded: sized((w) => setRightWidth(w)) }}>
            {text()}
          </Text>
        )}
      </Show>
      <For each={dots}>
        {(n) => <View x={edge() - DOTS_WIDTH + n * DOT_STEP} y={Math.round(props.between + at().dots)} w={SIZE.sheetDot} h={SIZE.sheetDot} color={n < lit ? colors().dotLit : colors().dot} borderRadius={SIZE.sheetDot / 2} />}
      </For>
    </View>
  );
}
