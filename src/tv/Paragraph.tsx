/** @jsxImportSource @solidtv/solid */
// A text of several lines at a fractional line height (a title's description: 26 at 1.45), on the pixel
// rows the page draws each line on (text.ts, lineRuns): one copy of the text per run of lines.
import { For, Text, View } from '@solidtv/solid';
import { createMemo, createSignal } from 'solid-js';
import { sized } from './sized';
import { lineRuns, linesOf, textStyle, type TypeToken } from './text';

export interface ParagraphProps {
  type: TypeToken & { lineHeight: number };
  /** Where its first line box starts (design units; may lie between pixel rows). */
  top: number;
  text: string;
  width: number;
  /** The most lines it may take (0: as many as it needs). */
  maxLines: number;
  color: number;
  /** Told how many lines it took, once laid out. */
  onLines?: ((lines: number) => void) | undefined;
}

export function Paragraph(props: ParagraphProps) {
  const [lines, setLines] = createSignal(1);
  const at = createMemo(() => lineRuns(props.type, props.top, lines()));
  const laidOut = sized((_w, h) => {
    const n = linesOf(h, at().lineHeight);
    setLines(n);
    props.onLines?.(n);
  });
  return (
    <For each={at().runs}>
      {(run, k) => (
        <View y={run.from} w={props.width} h={run.to - run.from} clipping>
          <Text
            y={run.y - run.from}
            maxWidth={props.width}
            maxLines={props.maxLines}
            overflowSuffix="…"
            color={props.color}
            {...textStyle(props.type, props.text)}
            lineHeight={at().lineHeight}
            onEvent={k() === 0 ? { loaded: laidOut } : {}}
          >
            {props.text}
          </Text>
        </View>
      )}
    </For>
  );
}
