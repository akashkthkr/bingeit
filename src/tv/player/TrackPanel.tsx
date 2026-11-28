/** @jsxImportSource @solidtv/solid */
// The Audio & Subtitles strip on the WebGL screens (the DOM's TrackPanel, with the same behaviour from
// track-panel-state): see-through along the foot of the picture, three columns of a heading over a list.
// Its words have a soft shadow, drawn once each on a canvas and laid under them (drawn.ts).
import { drawnSource } from '../picture';
import { For, Show, Text, View, renderer } from '@solidtv/solid';
import { createMemo } from 'solid-js';
import { EASE } from '../../ui/design/motion';
import { CANVAS, COLOR, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import { SIZES, SIZE_LABEL, createTrackPanelState, type TrackPanelProps } from '../../ui/player/track-panel-state';
import { entering } from '../enter';
import { useKeys } from '../keys';
import { ascent, lineY, normalLineHeight, textStyle, type TypeToken } from '../text';
import { textShadow, textWidth } from './drawn';
import { stripLayout, tint } from './layout';

/** The strip's ground (the CSS: .glass): from 0.42 at its top to 0.88 at its foot. Its top line lies over the
 * ground's foot colour: the page's shade starts under the line and is repeated behind it. */
const GROUND = { top: 0.42, foot: 0.88 };
const scroll = { duration: 200, easing: EASE };
const TITLE = 'Audio & Subtitles';
const NOTE = 'English is picked for you when the file has it · the preview above shows your choice';

/** A line of text with the strip's shadow under it (none where `plain`: a focused option). */
function Lit(props: { type: TypeToken; text: string; x: number; y: number; color: number; plain?: boolean; css?: number }) {
  const shadow = createMemo(() => textShadow(props.type, props.text));
  /** Where the line box of the text starts: a heading is centred in a taller line. */
  const top = () => props.y + ((props.css ?? normalLineHeight(props.type)) - normalLineHeight(props.type)) / 2;
  return (
    <>
      <View x={props.x + shadow().x} y={top() + shadow().y} w={shadow().w} h={shadow().h} color={COLOR.knob} texture={renderer.createTexture('ImageTexture', { src: drawnSource(shadow().src) }) as never} alpha={props.plain ? 0 : 1} />
      <Text x={props.x} y={lineY(props.type, props.y, props.css ?? normalLineHeight(props.type))} color={props.color} {...textStyle(props.type, props.text)}>
        {props.text}
      </Text>
    </>
  );
}

export function TrackPanel(props: TrackPanelProps & { /** False while another screen is on top. */ enabled(): boolean }) {
  const state = createTrackPanelState(props);
  useKeys(state.key, props.enabled);
  const at = stripLayout();
  const text = SIZE.avOptionPad + SIZE.avTickWidth + SIZE.avTickGap;
  const inOption = (SIZE.avOptionHeight - normalLineHeight(TYPE.avOption)) / 2;

  /** One row of a column: a tick when it is the choice now, and its words; white under dark words when focused. */
  const option = (c: number, r: number, label: () => string, chosen: () => boolean) => {
    const on = () => state.focused(c, r);
    return (
      <View y={r * SIZE.avOptionHeight} w={(at.columns[c] as { w: number }).w} h={SIZE.avOptionHeight} color={on() ? COLOR.text : 0} borderRadius={SIZE.avOptionRadius}>
        <Show when={chosen()}>
          <Lit type={TYPE.avTick} text="✓" x={SIZE.avOptionPad} y={inOption} color={on() ? COLOR.onLight : COLOR.accent} plain={on()} />
        </Show>
        <Lit type={TYPE.avOption} text={label()} x={text} y={inOption} color={on() ? COLOR.onLight : COLOR.text} plain={on()} />
      </View>
    );
  };
  const note = (words: string, y: number) => <Lit type={TYPE.note} text={words} x={SIZE.avOptionPad} y={y + SIZE.avTrackNoteTop} color={COLOR.muted} />;
  const heading = (c: number) => (c === 0 ? 'Audio' : c === 1 ? 'Subtitles' : `Style · ${SIZE_LABEL[props.size]} · ${state.offset()}`).toUpperCase();
  const rows = () => [props.audio.length, props.subtitles.length + 1, 2 + SIZES.length];
  const lists = [
    () => (
      <Show when={props.audio.length > 0} fallback={note('Only the default track', 0)}>
        <For each={props.audio}>{(track, i) => option(0, i(), () => track.label, () => track.selected)}</For>
      </Show>
    ),
    () => (
      <>
        {option(1, 0, () => 'Off', () => props.subtitle === 'off')}
        <For each={props.subtitles}>{(label, i) => option(1, i() + 1, () => label, () => props.subtitle === i())}</For>
        <Show when={props.subtitles.length === 0}>{note('None found', SIZE.avOptionHeight)}</Show>
      </>
    ),
    () => (
      <>
        {option(2, 0, () => 'Show 0.5 s earlier', () => false)}
        {option(2, 1, () => 'Show 0.5 s later', () => false)}
        <For each={SIZES}>{(size, i) => option(2, i() + 2, () => `${SIZE_LABEL[size]} text`, () => props.size === size)}</For>
      </>
    ),
  ];

  return (
    <View {...entering({ y: 12 }, 260)}>
      <View y={at.top} w={CANVAS.width} h={SIZE.avLine} color={tint(COLOR.sheetShade, GROUND.foot)} />
      <View y={at.top} w={CANVAS.width} h={SIZE.avLine} color={COLOR.glassLine} />
      <View y={at.top + SIZE.avLine} w={CANVAS.width} h={LAYOUT.avStripHeight - SIZE.avLine} colorTop={tint(COLOR.sheetShade, GROUND.top)} colorBottom={tint(COLOR.sheetShade, GROUND.foot)} />
      <Lit type={TYPE.avTitle} text={TITLE} x={SIZE.gutter} y={at.title} color={COLOR.text} />
      {/* Beside the title, on its baseline. */}
      <Lit type={TYPE.avNote} text={NOTE} x={SIZE.gutter + textWidth(TYPE.avTitle, TITLE) + SIZE.avNoteLeft} y={at.title + ascent(TYPE.avTitle) - ascent(TYPE.avNote)} color={COLOR.muted} />
      <For each={at.columns}>
        {(column, c) => (
          <>
            <Lit type={TYPE.avHeading} text={heading(c())} x={column.x + SIZE.avOptionPad} y={at.headings} css={SIZE.avHeadingHeight} color={COLOR.muted} />
            {/* A fixed number of rows in view: a long column scrolls by whole rows. */}
            <View x={column.x} y={at.list} w={column.w} h={SIZE.avVisibleOptions * SIZE.avOptionHeight} clipping>
              {/* Its whole height stated: the renderer skips a box that has left the screen, and what is in it. */}
              <View y={-state.scrolled(c(), SIZE.avVisibleOptions) * SIZE.avOptionHeight} w={column.w} h={Math.max(SIZE.avVisibleOptions, rows()[c()] as number) * SIZE.avOptionHeight} transition={{ y: scroll }}>
                {(lists[c()] as () => unknown)() as never}
              </View>
            </View>
          </>
        )}
      </For>
    </View>
  );
}
