/** @jsxImportSource @solidtv/solid */
// The pieces the player's interface and the full trailer's share (the CSS they share: .ov-top, .big-state,
// .ov-bottom's shade, .pbar, .bubble, .times, a button under the bar, .buffering's card, .kbd).
import { drawnSource } from '../picture';
import { Index, Show, Text, View, renderer, type ElementNode } from '@solidtv/solid';
import { createMemo, createSignal } from 'solid-js';
import { CANVAS, COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import type { Hint } from '../images/hint';
import { sized } from '../sized';
import { lineY, normalLineHeight, textStyle, type TypeToken } from '../text';
import { logoBox } from '../title/layout';
import { SPINNER, pauseMark, spinner, textWidth } from './drawn';
import { KBD_HEIGHT, bubbleLayout, cardLayout, tint } from './layout';

/** The CSS's motion: the bars fading (300 ms), the bar growing when focus is on it (150), a button growing
 * (120), the spinner's turn (900). */
export const fade = { duration: 300, easing: 'ease' };
export const grow = { duration: 150, easing: 'ease' };
const press = { duration: 120, easing: 'ease' };
const SPIN_MS = 900;
const BUTTON_GROW = 1.05;
/** The smaller words in a button are fainter (the CSS: opacity 0.8). */
const SMALL_ALPHA = 0.8;
/** The shades: the top bar's from 0.75 to clear; the bottom bar's to 0.85 by 45% of its height. */
const TOP_SHADE = 0.75;
const BOTTOM_SHADE = { alpha: 0.85, by: 0.45 };
/** The pause mark's centre, down the screen (the CSS: top 46%). */
const PAUSE_AT = 0.46;
export const BAR_WIDTH = CANVAS.width - 2 * SIZE.gutter;
const RING = SIZE.knobSize + 2 * SIZE.knobRing;

export type Image = (url: string, hint?: Hint) => string;

/** A text's width once drawn; until then (and whenever the text has changed since) as a canvas measures it. */
export function createWidth(type: () => TypeToken, text: () => string) {
  const [drawn, setDrawn] = createSignal<{ of: string; w: number } | undefined>(undefined);
  const key = () => `${type().size} ${text()}`;
  const width = createMemo(() => (drawn()?.of === key() ? (drawn() as { w: number }).w : textWidth(type(), text())));
  return {
    width,
    loaded: sized((w) => setDrawn({ of: key(), w })),
  };
}

/** The top bar (the CSS: .ov-top): a shade, the title's logo or name, and the episode's line under it. */
export function TopBar(props: { title: string; logo: string | undefined; subtitle: string | undefined; image: Image }) {
  // How tall the logo is once loaded, as the page lays it out; a name's line is known at once.
  const [logoHeight, setLogoHeight] = createSignal<number | undefined>(undefined);
  const head = () => (props.logo ? logoHeight() : normalLineHeight(TYPE.compactName));
  return (
    <>
      <View w={CANVAS.width} h={SIZE.playerTopHeight} colorTop={tint(COLOR.playerShade, TOP_SHADE)} colorBottom={tint(COLOR.playerShade, 0)} />
      <Show
        when={props.logo}
        fallback={
          <Text x={SIZE.gutter} y={lineY(TYPE.compactName, SIZE.playerTopPad)} color={COLOR.text} {...textStyle(TYPE.compactName, props.title)}>
            {props.title}
          </Text>
        }
      >
        {(logo) => (
          // Decoded to fit its box, and drawn at its own size from the box's top left, as the page does.
          <View
            x={SIZE.gutter}
            y={SIZE.playerTopPad}
            w={SIZE.playerLogoMaxWidth}
            h={SIZE.playerLogoMaxHeight}
            src={props.image(logo(), { fit: [SIZE.playerLogoMaxWidth, SIZE.playerLogoMaxHeight] })}
            textureOptions={{ resizeMode: { type: 'contain', x: 0, y: 0 } }}
            onEvent={{ loaded: sized((_w, h) => setLogoHeight(logoBox(h, SIZE.playerLogoMaxHeight))) }}
          />
        )}
      </Show>
      <Show when={head() !== undefined && props.subtitle}>
        {(line) => (
          <Text x={SIZE.gutter} y={lineY(TYPE.playerEpisode, SIZE.playerTopPad + (head() as number) + SIZE.playerEpisodeTop)} color={COLOR.playerText} {...textStyle(TYPE.playerEpisode, line())}>
            {line()}
          </Text>
        )}
      </Show>
    </>
  );
}

/** The large mark in the middle of the picture while it is paused (the CSS: .big-state). */
export function PauseMark() {
  const mark = renderer.createTexture('ImageTexture', { src: drawnSource(pauseMark) }) as never;
  return (
    <View x={(CANVAS.width - SIZE.pauseSize) / 2} y={Math.round(CANVAS.height * PAUSE_AT - SIZE.pauseSize / 2)} w={SIZE.pauseSize} h={SIZE.pauseSize} color={COLOR.pauseGround} borderRadius={SIZE.pauseSize / 2}>
      <View x={(SIZE.pauseSize - SIZE.pauseIcon) / 2} y={(SIZE.pauseSize - SIZE.pauseIcon) / 2} w={SIZE.pauseIcon} h={SIZE.pauseIcon} color={COLOR.knob} texture={mark} />
    </View>
  );
}

/** The shade behind the bottom bar (the CSS: .ov-bottom's ground), from `top` to the screen's foot. `move`
 * is how it follows what is above the bar when that moves. */
export function BottomShade(props: { top: number; move: typeof grow | false }) {
  const sheet = () => CANVAS.height - props.top;
  return (
    <>
      {/* The transition before the place it governs: they are applied in this order. */}
      <View transition={{ y: props.move, h: props.move }} y={props.top} w={CANVAS.width} h={sheet() * BOTTOM_SHADE.by} colorTop={tint(COLOR.playerShade, 0)} colorBottom={tint(COLOR.playerShade, BOTTOM_SHADE.alpha)} />
      <View transition={{ y: props.move, h: props.move }} y={props.top + sheet() * BOTTOM_SHADE.by} w={CANVAS.width} h={sheet() * (1 - BOTTOM_SHADE.by)} color={tint(COLOR.playerShade, BOTTOM_SHADE.alpha)} />
    </>
  );
}

export interface BarProps {
  /** Its top and height (it is taller while focus is on it). */
  y: number;
  h: number;
  /** The parts of the film that are downloaded, as [from, to] fractions. */
  cached?: Array<[number, number]> | undefined;
  /** How much is played, and how far in the knob sits, as percentages of the film. */
  elapsed: number;
  knob: number;
  /** A skip is settling: a mark at its target instead of the knob. */
  seeking: boolean;
}

/** The bar (the CSS: .pbar): its track, what is downloaded, what is played, and the knob or a skip's mark. */
export function Bar(props: BarProps) {
  const knob = () => Math.round((props.knob / 100) * BAR_WIDTH);
  return (
    <View x={SIZE.gutter} y={props.y} w={BAR_WIDTH} h={props.h} color={COLOR.barTrack} borderRadius={SIZE.barRadius} transition={{ y: grow, h: grow }}>
      {/* By their place in the list: the engine sends the parts anew every second. */}
      <Index each={props.cached ?? []}>{(part) => <View x={part()[0] * BAR_WIDTH} w={(part()[1] - part()[0]) * BAR_WIDTH} h={props.h} color={COLOR.barCached} borderRadius={SIZE.barRadius} transition={{ h: grow }} />}</Index>
      <View w={(props.elapsed / 100) * BAR_WIDTH} h={props.h} color={COLOR.accent} borderRadius={SIZE.barRadius} transition={{ h: grow }} />
      <Show when={!props.seeking} fallback={<View x={knob() - SIZE.ghostWidth / 2} y={-SIZE.ghostOutset} w={SIZE.ghostWidth} h={props.h + 2 * SIZE.ghostOutset} color={COLOR.knob} transition={{ h: grow }} />}>
        {/* The knob, and the ring around it (the CSS: a 6 unit shadow that does not spread). */}
        <View x={knob() - RING / 2} y={(props.h - RING) / 2} w={RING} h={RING} color={COLOR.knobRing} borderRadius={RING / 2} transition={{ y: grow }}>
          <View x={SIZE.knobRing} y={SIZE.knobRing} w={SIZE.knobSize} h={SIZE.knobSize} color={COLOR.knob} borderRadius={SIZE.knobSize / 2} />
        </View>
      </Show>
    </View>
  );
}

/** Under the bar (the CSS: .times): where the film is, and what is left against the right gutter. */
export function Times(props: { top: number; at: string; left: string }) {
  return (
    <>
      <Text x={SIZE.gutter} y={lineY(TYPE.playerTime, props.top)} color={COLOR.playerText} {...textStyle(TYPE.playerTime)}>
        {props.at}
      </Text>
      {/* What is left. Its minus by itself: the atlases do not hold it, and so it is drawn once, not with
          every second. */}
      <View x={CANVAS.width - SIZE.gutter} mountX={1} y={lineY(TYPE.playerTime, props.top)} display="flex">
        <Text color={COLOR.playerText} {...textStyle(TYPE.playerTime, '−')}>
          −
        </Text>
        <Text color={COLOR.playerText} {...textStyle(TYPE.playerTime)}>
          {props.left}
        </Text>
      </View>
    </>
  );
}

/** A text centred in a button under the bar, on the pixel row the page draws it on. */
const inButton = (type: TypeToken) => lineY(type, (SIZE.controlHeight - normalLineHeight(type)) / 2);

/** A button under the bar (the CSS: .controls .btn), with smaller, fainter words after its label when it has any. */
export function ControlButton(props: { label: string; small?: string | undefined; on: boolean }) {
  const ink = () => (props.on ? COLOR.onLight : COLOR.text);
  return (
    <View display="flex" alignItems="flexStart" gap={SIZE.buttonGap} h={SIZE.controlHeight} color={props.on ? COLOR.text : COLOR.control} borderRadius={SIZE.buttonRadius} scale={props.on ? BUTTON_GROW : 1} transition={{ scale: press }}>
      <Text marginLeft={SIZE.controlPad} marginRight={props.small ? 0 : SIZE.controlPad} marginTop={inButton(TYPE.control)} color={ink()} {...textStyle(TYPE.control, props.label)}>
        {props.label}
      </Text>
      <Show when={props.small}>
        {(words) => (
          <Text marginRight={SIZE.controlPad} marginTop={inButton(TYPE.buttonSmall)} color={ink()} alpha={SMALL_ALPHA} {...textStyle(TYPE.buttonSmall, words())}>
            {words()}
          </Text>
        )}
      </Show>
    </View>
  );
}

/**
 * The bubble over a skip's target (the CSS: .bubble): the time and, when there is one, a note under it.
 * `place` says where its left edge goes for its width: the player's slides with the knob so that it never
 * leaves the bar, a trailer's is centred on the target.
 */
export function Bubble(props: { time: string; note?: { text: string; color: number } | undefined; place(width: number): number }) {
  const time = createWidth(() => TYPE.scrubTime, () => props.time);
  const noted = createWidth(() => TYPE.scrubNote, () => props.note?.text ?? '');
  const at = createMemo(() => bubbleLayout(props.note !== undefined));
  const w = () => Math.max(time.width(), noted.width()) + 2 * SIZE.bubblePadX;
  return (
    <View x={Math.round(props.place(w()))} y={at().top} w={w()} h={at().height} color={COLOR.bubble} borderRadius={SIZE.bubbleRadius}>
      <Text x={w() / 2} mountX={0.5} y={lineY(TYPE.scrubTime, at().time) - at().top} color={COLOR.text} {...textStyle(TYPE.scrubTime)} onEvent={{ loaded: time.loaded }}>
        {props.time}
      </Text>
      <Show when={props.note}>
        {(note) => (
          <Text x={w() / 2} mountX={0.5} y={lineY(TYPE.scrubNote, at().note) - at().top} color={note().color} {...textStyle(TYPE.scrubNote)} onEvent={{ loaded: noted.loaded }}>
            {note().text}
          </Text>
        )}
      </Show>
    </View>
  );
}

/** A key's name in a line of text (the CSS: .kbd). */
export function Kbd(props: { name: string; marginTop?: number | undefined }) {
  return (
    <View display="flex" alignItems="flexStart" marginTop={props.marginTop ?? 0} h={KBD_HEIGHT} minWidth={SIZE.kbdMinWidth} color={COLOR.surface2} borderRadius={SIZE.kbdRadius}>
      <Text marginLeft={SIZE.kbdPadX} marginRight={SIZE.kbdPadX} marginTop={lineY(TYPE.kbd, SIZE.kbdPadY)} color={COLOR.text} {...textStyle(TYPE.kbd)}>
        {props.name}
      </Text>
    </View>
  );
}

/**
 * A card in the middle of the picture (the CSS: .buffering): a turning spinner or none, a title, and
 * muted lines under it. The film waiting for more of itself; a trailer loading, or one that cannot play.
 */
export function Card(props: { spinner: boolean; title: string; lines: string[] }) {
  const at = createMemo(() => cardLayout(props.spinner, props.lines.length));
  // Centred by a transform on the page, so possibly between pixel rows: drawn as one piece on the nearest.
  const top = () => Math.round(at().top);
  const turn = (node: ElementNode) => void node.animate({ rotation: 2 * Math.PI }, { duration: SPIN_MS, easing: 'linear', loop: true }).start();
  return (
    <View x={at().x} y={top()} w={at().w} h={at().height} color={COLOR.bufferingGround} borderRadius={SIZE.bufferingRadius}>
      <Show when={props.spinner}>
        <View x={(at().w - SPINNER) / 2} y={at().spinner - at().top} w={SPINNER} h={SPINNER} color={COLOR.knob} texture={renderer.createTexture('ImageTexture', { src: drawnSource(spinner) }) as never} onCreate={turn} />
      </Show>
      <Text x={at().w / 2} mountX={0.5} y={lineY(TYPE.rowTitle, at().title - at().top)} color={COLOR.text} {...textStyle(TYPE.rowTitle, props.title)}>
        {props.title}
      </Text>
      {/* By their place: a line that changes (the engine's, every second) changes in place. */}
      <Index each={props.lines}>
        {(line, k) => (
          <Text x={at().w / 2} mountX={0.5} y={lineY(TYPE.playerSwarm, at().first + k * at().line - at().top)} color={COLOR.muted} {...textStyle(TYPE.playerSwarm, line())}>
            {line()}
          </Text>
        )}
      </Index>
    </View>
  );
}
