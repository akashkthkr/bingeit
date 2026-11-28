/** @jsxImportSource @solidtv/solid */
// A short message over the worker's screens (the DOM's .toast): one at a time, in the middle under the
// top edge, rising into place as it fades in; gone after a few seconds (createToasts, shared with the page).
import { Show, Text, View } from '@solidtv/solid';
import { createSignal } from 'solid-js';
import { EASE } from '../ui/design/motion';
import { CANVAS, COLOR, SIZE, TYPE } from '../ui/design/tokens';
import type { Toasts } from '../ui/shell/toasts';
import { sized } from './sized';
import { OVER, lineY, linesOf, normalLineHeight, textStyle } from './text';

/** The CSS: rise, over 250 ms. */
const rise = { duration: 250, easing: EASE };
const LINE = normalLineHeight(TYPE.toast);
/** Its words wrap past this width: the page fits the box into the half of the screen right of the middle
 * (the CSS: left 50%, before it is moved back by half its own width). */
const MAX_WORDS = CANVAS.width / 2 - 2 * SIZE.toastPadX;

export function Toast(props: { toasts: Pick<Toasts, 'text'> }) {
  // Not keyed: a message that replaces another changes in place, without rising again, as the page's does.
  return <Show when={props.toasts.text()}>{(message) => <Message text={message()} />}</Show>;
}

function Message(props: { text: string }) {
  // The box is fitted to its words once they are laid out, and shows from then. The words are laid out
  // while still hidden themselves: a text under a hidden box would never be.
  const [words, setWords] = createSignal<{ w: number; h: number } | undefined>(undefined);
  const laidOut = sized((w, h) => {
    const lines = linesOf(h, LINE);
    // Wrapped, the page's box is as wide as it may be, whatever the lines' own widths.
    setWords({ w: lines > 1 ? MAX_WORDS : w, h: lines * LINE });
  });
  const w = () => (words()?.w ?? 0) + 2 * SIZE.toastPadX;
  const h = () => (words()?.h ?? LINE) + 2 * SIZE.toastPadY;
  const alpha = () => (words() ? 1 : 0);
  return (
    // Centred on a whole unit, so its words stay sharp.
    <View x={Math.round((CANVAS.width - w()) / 2)} y={SIZE.toastTop + (words() ? 0 : SIZE.rise)} w={w()} h={h()} transition={{ y: rise }}>
      {/* The transition before the alpha it governs: they are applied in this order. */}
      <View w={w()} h={h()} color={COLOR.toast} borderRadius={SIZE.toastRadius} zIndex={OVER} transition={{ alpha: rise }} alpha={alpha()} />
      {/* Its words after its box: the box's z-index draws the text before it, and would put it over them. */}
      <Text x={SIZE.toastPadX} y={lineY(TYPE.toast, SIZE.toastPadY)} maxWidth={MAX_WORDS} color={COLOR.text} zIndex={OVER} transition={{ alpha: rise }} alpha={alpha()} {...textStyle(TYPE.toast, props.text)} onEvent={{ loaded: laidOut }}>
        {props.text}
      </Text>
    </View>
  );
}
