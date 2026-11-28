/** @jsxImportSource @solidtv/solid */
// While a title starts, on the WebGL screens (the DOM's Starting, with the same behaviour from
// starting-state): the title's art, what is happening in a line, the versions racing with their peers,
// their speed and a meter each, the bar of the first minutes downloading, and a line at the foot. It asks
// the engine how the start goes itself, from the worker: the page only hears when the film can play.
import { Index, Show, Text, View } from '@solidtv/solid';
import { createMemo, createSignal } from 'solid-js';
import type { RaceEntry } from '../../service/engine';
import { COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import { formatSpeed, formatTime } from '../../ui/player/format';
import { START_PROBLEM_HINT, START_RACE_NOTE, createStartingState, type StartingState, type StartingStateProps } from '../../ui/screens/starting-state';
import type { Hint } from '../images/hint';
import { useKeys } from '../keys';
import { Kbd } from '../player/parts';
import { sized } from '../sized';
import { lineY, linesOf, normalLineHeight, textStyle } from '../text';
import { StartArt, StatusLine } from './Art';
import { RACER_STEP, STATUS_LINE, footLayout, progressLayout, racerColumns } from './layout';

/** The CSS's motion: a version's line changing ground (300 ms) and fading once it has lost (400), its
 * meter (300), the bar of the first minutes (200). */
const ground = { duration: 300, easing: 'ease' };
const lose = { duration: 400, easing: 'ease' };
const meter = { duration: 300, easing: 'ease' };
const bar = { duration: 200, easing: 'ease' };
/** A version that lost the race is faint (the CSS: opacity 0.35). */
const LOST_ALPHA = 0.35;
const COLUMNS = racerColumns();
const RACER_LINE = normalLineHeight(TYPE.racer);
const peersOf = (n: number) => `${n} ${n === 1 ? 'peer' : 'peers'}`;

export interface StartingProps extends StartingStateProps {
  title: string;
  /** The title's logo, shown instead of its name. */
  logo?: string | undefined;
  /** "S1:E3 · Name" for an episode. */
  subtitle?: string | undefined;
  backdrop?: string | undefined;
  /** Where playback will resume, if it will. */
  resumeAtMs?: number | undefined;
  image(url: string, hint?: Hint): string;
  /** Readies images (images/prepare.ts). */
  prepare?: ((srcs: string[]) => void) | undefined;
  /** False while another screen is on top or the page has the remote. */
  enabled(): boolean;
  onCancel(): void;
}

export function Starting(props: StartingProps) {
  const state = createStartingState(props);
  useKeys((action) => action === 'back' && props.onCancel(), props.enabled);
  const foot = footLayout();
  return (
    <>
      <StartArt title={props.title} logo={props.logo} subtitle={props.subtitle} backdrop={props.backdrop} image={props.image} prepare={props.prepare}>
        {(top) => (
          <Show when={state.problem()} fallback={<Progress state={state} top={top()} resumeAtMs={props.resumeAtMs} />}>
            {(message) => <Failure message={message()} top={top()} />}
          </Show>
        )}
      </StartArt>
      {/* The line at the foot: its words in their own line, the key's name on their baseline. */}
      <View x={SIZE.gutter} y={foot.words} display="flex" alignItems="flexStart">
        <Show when={state.racing()}>
          <Text marginTop={lineY(TYPE.startFoot, 0)} color={COLOR.muted} {...textStyle(TYPE.startFoot)}>
            {START_RACE_NOTE}
          </Text>
        </Show>
        <Kbd name="Back" marginTop={foot.kbd - foot.words} />
        <Text marginTop={lineY(TYPE.startFoot, 0)} color={COLOR.muted} {...textStyle(TYPE.startFoot)}>
          {' cancels'}
        </Text>
      </View>
    </>
  );
}

/** Why it cannot start (which may take more than one line), and what to press. */
function Failure(props: { message: string; top: number }) {
  const [lines, setLines] = createSignal(1);
  return (
    <>
      <StatusLine top={props.top} text={props.message} color={COLOR.bad} onLines={setLines} />
      <StatusLine top={props.top + lines() * STATUS_LINE + SIZE.startStatusTop} text={START_PROBLEM_HINT} color={COLOR.muted} />
    </>
  );
}

/** What is happening while it starts: one block under the other (layout.ts). */
function Progress(props: { state: StartingState; top: number; resumeAtMs: number | undefined }) {
  const { state } = props;
  const at = createMemo(() => progressLayout(props.top, { resume: !!props.resumeAtMs, racers: state.racers().length, bar: state.percent() !== undefined }));
  /** A speed as a share of the meters' full scale. */
  const share = (bps: number) => Math.min(1, bps / state.scale());
  const live = () => (state.racing() ? undefined : state.live());
  return (
    <>
      <Show when={props.resumeAtMs}>{(ms) => <StatusLine top={at().resume} text={`Resuming at ${formatTime(ms())}`} color={COLOR.muted} />}</Show>
      <StatusLine top={at().now} text={state.status()} color={COLOR.text} />
      <Show when={state.racing()}>
        {/* By their place in the list: the engine sends the versions anew twice a second, and each line
            changes in place (a line made anew would never show its meter move). */}
        <Index each={state.racers()}>{(racer, k) => <Racer racer={racer()} top={at().racers + k * RACER_STEP} won={state.winner() === racer().id} lost={!!state.winner() && state.winner() !== racer().id} share={share} />}</Index>
      </Show>
      <Show when={state.percent() !== undefined}>
        {/* The bar is centred in a row as tall as the figure after it. Its fill is cut by the track's round
            ends (the CSS: overflow hidden), so its own right end is square. */}
        <View x={SIZE.gutter} y={Math.round(at().bar + (at().barRow - SIZE.meterHeight) / 2)} w={SIZE.startBarWidth} h={SIZE.meterHeight} color={COLOR.meterTrack} borderRadius={SIZE.meterHeight / 2}>
          <View w={Math.round(((state.percent() as number) / 100) * SIZE.startBarWidth)} h={SIZE.meterHeight} color={COLOR.accent} borderRadius={[SIZE.meterHeight / 2, 0, 0, SIZE.meterHeight / 2]} transition={{ w: bar }} />
        </View>
        <Text x={SIZE.gutter + SIZE.startBarWidth + SIZE.startBarGap} y={lineY(TYPE.startPercent, at().bar)} color={COLOR.text} {...textStyle(TYPE.startPercent)}>
          {`${state.percent()}%`}
        </Text>
      </Show>
      <Show when={live()}>{(swarm) => <StatusLine top={at().live} text={`${peersOf(swarm().peers)} · ${formatSpeed(swarm().bps)}`} color={COLOR.muted} />}</Show>
    </>
  );
}

/** A version racing (the CSS: .racer): its name, its peers, its speed, and a meter of that speed against
 * the speed it needs to play smoothly (the white mark). `top` may lie between pixel rows. */
function Racer(props: { racer: RaceEntry; top: number; won: boolean; lost: boolean; share(bps: number): number }) {
  const [nameLines, setNameLines] = createSignal(1);
  const y = () => Math.round(props.top);
  /** A text's place in the line: its box centred down it (not its baseline), on the row the page draws it on. */
  const centred = (lines: number) => lineY(TYPE.racer, props.top + (SIZE.racerHeight - lines * RACER_LINE) / 2) - y();
  const cell = (x: number, text: () => string) => (
    <Text x={x} y={centred(1)} color={COLOR.text} {...textStyle(TYPE.racer)}>
      {text()}
    </Text>
  );
  const slow = () => props.racer.neededBps > 0 && props.racer.downloadBps < props.racer.neededBps;
  return (
    // The transition before the alpha it governs: they are applied in this order.
    <View x={SIZE.gutter} y={y()} w={SIZE.startInfoWidth} h={SIZE.racerHeight} transition={{ alpha: lose }} alpha={props.lost ? LOST_ALPHA : 1}>
      <View w={SIZE.startInfoWidth} h={SIZE.racerHeight} color={props.won ? COLOR.accentSoft : COLOR.racer} borderRadius={SIZE.racerRadius} transition={{ color: ground }} />
      <Show when={props.won}>
        <View w={SIZE.startInfoWidth} h={SIZE.racerHeight} color={0} border={{ width: SIZE.racerLine, color: COLOR.accent, align: 'inside' }} borderRadius={SIZE.racerRadius} />
      </Show>
      {/* The name wraps in its column when it is long. */}
      <Text
        x={COLUMNS.name}
        y={centred(nameLines())}
        maxWidth={SIZE.racerNameWidth}
        color={COLOR.text}
        {...textStyle(TYPE.racer, props.racer.label)}
        onEvent={{ loaded: sized((_w, h) => setNameLines(linesOf(h, RACER_LINE))) }}
      >
        {props.racer.label}
      </Text>
      {cell(COLUMNS.peers, () => peersOf(props.racer.peers))}
      {cell(COLUMNS.speed, () => formatSpeed(props.racer.downloadBps))}
      <View x={COLUMNS.meter} y={Math.round(props.top + (SIZE.racerHeight - SIZE.meterHeight) / 2) - y()} w={COLUMNS.meterWidth} h={SIZE.meterHeight} color={COLOR.meterTrack} borderRadius={SIZE.meterHeight / 2}>
        <View w={Math.round(props.share(props.racer.downloadBps) * COLUMNS.meterWidth)} h={SIZE.meterHeight} color={slow() ? COLOR.warn : COLOR.good} borderRadius={SIZE.meterHeight / 2} transition={{ w: meter }} />
        <Show when={props.racer.neededBps > 0}>
          <View x={Math.round(props.share(props.racer.neededBps) * COLUMNS.meterWidth)} y={-SIZE.meterMarkOutset} w={SIZE.meterMarkWidth} h={SIZE.meterHeight + 2 * SIZE.meterMarkOutset} color={COLOR.meterMark} />
        </Show>
      </View>
    </View>
  );
}
