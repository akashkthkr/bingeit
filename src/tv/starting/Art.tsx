/** @jsxImportSource @solidtv/solid */
// The picture a title starts on, and the player opens on until the film's own moves (the DOM's .starting:
// its .backdrop and the head of its .start-info): the title's backdrop, blurred and darkened (backdrop.ts)
// under a shade, then its logo or name and the episode's line. What is under them is the screen's own.
import { Show, Text, View } from '@solidtv/solid';
import { createEffect, createMemo, createSignal, type JSX } from 'solid-js';
import { CANVAS, COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import type { Hint } from '../images/hint';
import { sized } from '../sized';
import { lineY, linesOf, textStyle } from '../text';
import { NAME_LINE, logoBox } from '../title/layout';
import { createArt } from '../title/TitlePage';
import { SOFT_BOX, softBackdrop } from './backdrop';
import { EPISODE_LINE, STATUS_LINE, headLayout } from './layout';

type Image = (url: string, hint?: Hint) => string;

export interface StartArtProps {
  title: string;
  /** The title's logo, shown instead of its name. */
  logo?: string | undefined;
  /** "S1:E3 · Name" for an episode. */
  subtitle?: string | undefined;
  backdrop?: string | undefined;
  image: Image;
  /** Readies images (images/prepare.ts): the backdrop loads while still hidden, to fade in if it comes late. */
  prepare?: ((srcs: string[]) => void) | undefined;
  /** What is under the head, told where its first line starts (which may lie between pixel rows). */
  children(top: () => number): JSX.Element;
}

export function StartArt(props: StartArtProps) {
  const soft = createMemo(() => softBackdrop(props.backdrop, props.image));
  // Shown at once when it was ready as the screen opened (a title's page readies it), faded in when it
  // comes late, as the page's does. Hidden until then, and a hidden node loads nothing of its own.
  const art = createArt(1);
  createEffect(() => soft() && props.prepare?.([soft() as string]));
  // Until the logo is there, the room it may take; a name's and the episode's lines once laid out.
  const [logoHeight, setLogoHeight] = createSignal<number>(SIZE.heroLogoMaxHeight);
  const [nameLines, setNameLines] = createSignal(1);
  const [episodeLines, setEpisodeLines] = createSignal(1);
  const at = createMemo(() => headLayout({ logoHeight: props.logo ? logoBox(logoHeight(), SIZE.heroLogoMaxHeight) : undefined, nameLines: nameLines(), episodeLines: props.subtitle ? episodeLines() : 0 }));
  return (
    <View w={CANVAS.width} h={CANVAS.height}>
      {/* The page's own colour under the backdrop: over the film too, which is not moving yet. */}
      <View w={CANVAS.width} h={CANVAS.height} color={COLOR.bg} />
      <Show when={soft()}>
        {(src) => (
          // The transition before the alpha it governs: they are applied in this order.
          <View {...SOFT_BOX} src={src()} color={COLOR.startDim} transition={{ alpha: art.fade() }} alpha={art.alpha()} onEvent={{ loaded: art.loaded }} />
        )}
      </Show>
      {/* The CSS: .starting .backdrop::after, a shade from the left edge (0.9) to the right (0.4). */}
      <View w={CANVAS.width} h={CANVAS.height} colorLeft={COLOR.startShadeLeft} colorRight={COLOR.startShadeRight} />
      <Show
        when={props.logo}
        fallback={
          <Text
            x={SIZE.gutter}
            y={lineY(TYPE.title, at().head, NAME_LINE, NAME_LINE)}
            maxWidth={SIZE.startInfoWidth}
            color={COLOR.text}
            {...textStyle(TYPE.title, props.title)}
            lineHeight={NAME_LINE}
            onEvent={{ loaded: sized((_w, h) => setNameLines(linesOf(h, NAME_LINE))) }}
          >
            {props.title}
          </Text>
        }
      >
        {(logo) => (
          // Decoded to fit its box, and drawn at its own size from the box's top left, as the page does.
          <View
            x={SIZE.gutter}
            y={at().head}
            w={SIZE.heroLogoMaxWidth}
            h={SIZE.heroLogoMaxHeight}
            src={props.image(logo(), { fit: [SIZE.heroLogoMaxWidth, SIZE.heroLogoMaxHeight] })}
            textureOptions={{ resizeMode: { type: 'contain', x: 0, y: 0 } }}
            onEvent={{ loaded: sized((_w, h) => setLogoHeight(h)) }}
          />
        )}
      </Show>
      <Show when={props.subtitle}>
        {(line) => (
          <Text
            x={SIZE.gutter}
            y={lineY(TYPE.startEpisode, at().episode)}
            maxWidth={SIZE.startInfoWidth}
            color={COLOR.text}
            {...textStyle(TYPE.startEpisode, line())}
            onEvent={{ loaded: sized((_w, h) => setEpisodeLines(linesOf(h, EPISODE_LINE))) }}
          >
            {line()}
          </Text>
        )}
      </Show>
      {props.children(() => at().status)}
    </View>
  );
}

/** A line of what is happening (the CSS: .status), its line box starting at `top`. */
export function StatusLine(props: { top: number; text: string; color: number; onLines?: ((lines: number) => void) | undefined }) {
  return (
    <Text
      x={SIZE.gutter}
      y={lineY(TYPE.startStatus, props.top)}
      maxWidth={SIZE.startInfoWidth}
      color={props.color}
      {...textStyle(TYPE.startStatus, props.text)}
      onEvent={{ loaded: sized((_w, h) => props.onLines?.(linesOf(h, STATUS_LINE))) }}
    >
      {props.text}
    </Text>
  );
}
