/** @jsxImportSource @solidtv/solid */
// A title page's info (the DOM's .info): kind, logo or name, the meta line, the description, the
// credits and the buttons, each placed where the page's layout puts it (layout.ts).
import { drawnSource } from '../picture';
import { For, Show, Text, View, renderer } from '@solidtv/solid';
import { createMemo, createSignal } from 'solid-js';
import type { TitleDetail } from '../../shared/catalog/catalog';
import { KIND_NAME } from '../../ui/browse/describe';
import { COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import type { ActionButton } from '../../ui/title/title-state';
import { MetaLine } from '../home/Hero';
import type { Hint } from '../images/hint';
import { Paragraph } from '../Paragraph';
import { sized } from '../sized';
import { lineY, linesOf, normalLineHeight, textStyle } from '../text';
import { playMark } from './drawn';
import { NAME_LINE, infoLayout } from './layout';

/** A button grows a little when focused (the CSS: scale 1.05 over 120 ms). */
const GROW = { scale: 1.05, duration: 120 };
/** The smaller words in a button are fainter (the CSS: opacity 0.8). */
const SMALL_ALPHA = 0.8;

export interface InfoProps {
  title: TitleDetail;
  badges: string[] | undefined;
  /** "3 seasons", for a series. */
  seasons: string | undefined;
  actions: ActionButton[];
  /** The button focus is on; -1 while focus is elsewhere. */
  focused: number;
  image(url: string, hint?: Hint): string;
}

export function Info(props: InfoProps) {
  // What only shows once drawn: how tall the logo is, and how many lines the name and description take.
  const [logoHeight, setLogoHeight] = createSignal<number>(SIZE.heroLogoMaxHeight);
  const [logoWidth, setLogoWidth] = createSignal<number | undefined>(undefined);
  const [nameLines, setNameLines] = createSignal(1);
  const [descLines, setDescLines] = createSignal(0);
  const people = createMemo(() => {
    const lines: Array<{ strong: string; names: string }> = [];
    const director = props.title.director ?? [];
    if (director.length) lines.push({ strong: 'Director', names: director.slice(0, 2).join(', ') });
    if (props.title.cast.length) lines.push({ strong: 'Starring', names: props.title.cast.slice(0, 3).join(', ') });
    return lines;
  });
  const at = createMemo(() => infoLayout({ logoHeight: props.title.logo ? logoHeight() : undefined, nameLines: nameLines(), descLines: props.title.description ? descLines() : 0, peopleLines: people().length }));
  const logoLoaded = sized((w, h) => {
    setLogoHeight(h);
    setLogoWidth(w);
  });
  return (
    <>
      <Text y={lineY(TYPE.kind, 0)} color={COLOR.accent} {...textStyle(TYPE.kind)}>
        {KIND_NAME[props.title.kind].toUpperCase()}
      </Text>
      <Show
        when={props.title.logo}
        fallback={
          <Text
            y={lineY(TYPE.title, at().head, NAME_LINE, NAME_LINE)}
            maxWidth={SIZE.titleInfoWidth}
            color={COLOR.text}
            {...textStyle(TYPE.title, props.title.name)}
            lineHeight={NAME_LINE}
            onEvent={{ loaded: sized((_w, h) => setNameLines(linesOf(h, NAME_LINE))) }}
          >
            {props.title.name}
          </Text>
        }
      >
        {(logo) => (
          // Decoded to fit its box: once loaded it is drawn at its own size, from the box's top left, as the page does.
          <View
            y={at().head}
            w={logoWidth() ?? SIZE.heroLogoMaxWidth}
            h={logoHeight()}
            src={props.image(logo(), { fit: [SIZE.heroLogoMaxWidth, SIZE.heroLogoMaxHeight] })}
            alpha={logoWidth() === undefined ? 0 : 1}
            onEvent={{ loaded: logoLoaded }}
          />
        )}
      </Show>
      <MetaLine y={at().meta} card={props.title} badges={props.badges} extra={props.seasons} />
      <Show when={props.title.description}>{(desc) => <Paragraph type={TYPE.desc} top={at().desc} text={desc()} width={SIZE.descWidth} maxLines={SIZE.titleDescLines} color={COLOR.descText} onLines={setDescLines} />}</Show>
      <For each={people()}>
        {(line, k) => (
          <View y={lineY(TYPE.people, at().people + k() * SIZE.titlePeopleLine, SIZE.titlePeopleLine)} display="flex">
            <Text color={COLOR.text} {...textStyle(TYPE.peopleStrong)}>
              {line.strong}
            </Text>
            <Text color={COLOR.muted} {...textStyle(TYPE.people, line.names)}>
              {` ${line.names}`}
            </Text>
          </View>
        )}
      </For>
      <Buttons top={at().buttons} actions={props.actions} focused={props.focused} />
    </>
  );
}

/** A text centred in a button, on the pixel row the page draws it on. */
const centred = (type: Parameters<typeof lineY>[0], between: number) => lineY(type, between + (SIZE.buttonHeight - normalLineHeight(type)) / 2);

/** The buttons under the info: `top` may lie between pixel rows; the boxes sit on the nearest row. */
export function Buttons(props: { top: number; actions: ActionButton[]; focused: number }) {
  const y = () => Math.round(props.top);
  /** How far the text's own layout lies from the box it is drawn in. */
  const between = () => props.top - y();
  const mark = renderer.createTexture('ImageTexture', { src: drawnSource(playMark) }) as never;
  return (
    <View y={y()} display="flex" gap={SIZE.buttonsGap}>
      <For each={props.actions}>
        {(b, i) => {
          const on = () => props.focused === i();
          const ink = () => (on() ? COLOR.onLight : COLOR.text);
          return (
            <View
              display="flex"
              alignItems="flexStart"
              gap={SIZE.buttonGap}
              h={SIZE.buttonHeight}
              color={on() ? COLOR.text : b.primary ? COLOR.accent : COLOR.button}
              borderRadius={SIZE.buttonRadius}
              scale={on() ? GROW.scale : 1}
              transition={{ scale: { duration: GROW.duration, easing: 'ease' } }}
            >
              <Show when={b.icon}>
                <View marginLeft={SIZE.buttonPad} marginTop={(SIZE.buttonHeight - SIZE.buttonIcon) / 2} w={SIZE.buttonIcon} h={SIZE.buttonIcon} texture={mark} color={ink()} />
              </Show>
              <Text marginLeft={b.icon ? 0 : SIZE.buttonPad} marginRight={b.small ? 0 : SIZE.buttonPad} marginTop={centred(TYPE.button, between())} color={ink()} {...textStyle(TYPE.button, b.label)}>
                {b.label}
              </Text>
              <Show when={b.small}>
                {(small) => (
                  <Text marginRight={SIZE.buttonPad} marginTop={centred(TYPE.buttonSmall, between())} color={ink()} alpha={SMALL_ALPHA} {...textStyle(TYPE.buttonSmall, small())}>
                    {small()}
                  </Text>
                )}
              </Show>
            </View>
          );
        }}
      </For>
    </View>
  );
}
