/** @jsxImportSource @solidtv/solid */
// A plain message that something went wrong (the DOM's ProblemScreen; the CSS: .app, h1, p, .hint in
// legacy.css): a title, what went wrong (which may take several lines), and what to press. OK or Back
// returns.
import { Text, View } from '@solidtv/solid';
import { createSignal } from 'solid-js';
import { CANVAS, COLOR, SIZE, TYPE } from '../ui/design/tokens';
import { useKeys } from './keys';
import { sized } from './sized';
import { lineY, linesOf, normalLineHeight, textStyle } from './text';

const LINE = normalLineHeight(TYPE.message);
/** Where what went wrong starts: under the padding, the title's line and the space after it. */
const WORDS = SIZE.messagePadY + normalLineHeight(TYPE.problemTitle) + SIZE.messageTitleBottom;

export function Problem(props: { message: string; enabled(): boolean; onBack(): void }) {
  useKeys((action) => (action === 'back' || action === 'select') && props.onBack(), props.enabled);
  const [lines, setLines] = createSignal(1);
  return (
    <View w={CANVAS.width} h={CANVAS.height}>
      <View w={CANVAS.width} h={CANVAS.height} color={COLOR.bg} />
      <Text x={SIZE.messagePadX} y={lineY(TYPE.problemTitle, SIZE.messagePadY)} color={COLOR.text} {...textStyle(TYPE.problemTitle)}>
        Something went wrong
      </Text>
      <Text
        x={SIZE.messagePadX}
        y={lineY(TYPE.message, WORDS)}
        maxWidth={CANVAS.width - 2 * SIZE.messagePadX}
        color={COLOR.alert}
        {...textStyle(TYPE.message, props.message)}
        onEvent={{ loaded: sized((_w, h) => setLines(linesOf(h, LINE))) }}
      >
        {props.message}
      </Text>
      <Text x={SIZE.messagePadX} y={lineY(TYPE.messageHint, WORDS + lines() * LINE + SIZE.messageHintTop)} color={COLOR.muted} {...textStyle(TYPE.messageHint)}>
        Press OK or Back to return.
      </Text>
    </View>
  );
}
