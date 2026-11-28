/** @jsxImportSource @solidtv/solid */
// The filter chips above a tab's rows (the DOM's .chips): each a pill with its label and a small arrow;
// one set shows its choice in the accent, the focused one is white.
import { For, Show, Text, View } from '@solidtv/solid';
import { chipLabel, chipSet, type ChipKey, type Filters } from '../../ui/browse/filters';
import { COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import { normalLineHeight, textStyle } from '../text';

/** The arrow is drawn fainter than its label (the CSS: opacity 0.7). */
const CARET_ALPHA = 0.7;
const EDGE = SIZE.filterChipPad + SIZE.filterChipBorder;
const HEIGHT = SIZE.filterChipHeight + 2 * SIZE.filterChipBorder;
/** A text centred in the chip, on a whole pixel row as the page draws it (a half rounds up). */
const centred = (type: { family: string; size: number }) => Math.round((HEIGHT - normalLineHeight(type)) / 2);

/** A chip's ground, border and text: focused, showing a choice, or plain. */
export function chipColors(focused: boolean, set: boolean): { ground: number; border: number; text: number } {
  if (focused) return { ground: COLOR.text, border: COLOR.text, text: COLOR.onLight };
  return set ? { ground: COLOR.accentSoft, border: COLOR.accent, text: COLOR.text } : { ground: COLOR.surface, border: COLOR.line, text: COLOR.muted };
}

export function Chips(props: { keys: ChipKey[]; filters: Filters; focused: number }) {
  const h = HEIGHT;
  return (
    <View x={SIZE.gutter} y={SIZE.chipsTop} display="flex" gap={SIZE.chipsGap}>
      <For each={props.keys}>
        {(key, i) => {
          const colors = () => chipColors(i() === props.focused, chipSet(key, props.filters));
          return (
            <View display="flex" alignItems="flexStart" h={h} color={colors().ground} border={{ width: SIZE.filterChipBorder, color: colors().border, align: 'inside' }} borderRadius={h / 2}>
              <Text marginTop={centred(TYPE.filterChip)} marginLeft={EDGE} marginRight={key === 'clear' ? EDGE : 0} color={colors().text} {...textStyle(TYPE.filterChip, chipLabel(key, props.filters))}>
                {chipLabel(key, props.filters)}
              </Text>
              <Show when={key !== 'clear'}>
                <Text marginTop={centred(TYPE.chipCaret)} marginLeft={SIZE.filterChipCaretGap} marginRight={EDGE} color={colors().text} alpha={CARET_ALPHA} {...textStyle(TYPE.chipCaret)}>
                  ▾
                </Text>
              </Show>
            </View>
          );
        }}
      </For>
    </View>
  );
}
