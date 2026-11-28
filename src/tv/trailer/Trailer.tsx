/** @jsxImportSource @solidtv/solid */
// The full trailer's interface on the WebGL screens (the DOM's TrailerPage, with the same behaviour from
// trailer-state): the player's top bar, pause mark, bar and buttons (player/parts.tsx), over the YouTube
// player the page keeps under the canvas. The canvas is clear wherever nothing here is drawn. The trailer
// is known here as a film (player/remote-film.ts): the page says what it is doing and is asked through it.
import { For, Show, View } from '@solidtv/solid';
import { createEffect, createMemo, createSignal, on } from 'solid-js';
import { CANVAS, SIZE } from '../../ui/design/tokens';
import type { Film } from '../../ui/player/film';
import { formatTime } from '../../ui/player/format';
import { createTrailerState, type TrailerStateProps } from '../../ui/title/trailer-state';
import { useKeys } from '../keys';
import { barLayout } from '../player/layout';
import { BAR_WIDTH, Bar, BottomShade, Bubble, Card, ControlButton, PauseMark, Times, TopBar, fade, grow, type Image } from '../player/parts';

export interface TrailerProps extends TrailerStateProps {
  /** The trailer the page plays, as the worker hears of it. */
  film: Film;
  /** The title's name, and its logo (shown instead). */
  name: string;
  logo?: string | undefined;
  image: Image;
  /** False while another screen is on top or the page has the remote. */
  enabled(): boolean;
}

export function Trailer(props: TrailerProps) {
  const film = props.film;
  // A seek asked for: the knob stays at its target until the page says the trailer is there, rather than
  // going back to where it was for a moment.
  const [landing, setLanding] = createSignal<number | undefined>(undefined);
  const time = () => landing() ?? film.position() / 1000;
  const duration = () => film.duration() / 1000;
  const state = createTrailerState(props, {
    time,
    duration,
    // Before its picture shows it is not playing yet: the controls stay up while it loads.
    playing: () => film.rolling() && film.playing(),
    play: () => film.play(),
    pause: () => film.pause(),
    seek(to) {
      setLanding(to);
      void film.seek(to * 1000).then(() => landing() === to && setLanding(undefined));
    },
  });
  useKeys(state.key, props.enabled);
  // The page says where the trailer is only while the bar shows.
  createEffect(on(state.overlay, (shows) => film.watch(shows)));
  const at = createMemo(() => barLayout(state.zone() === 'bar', false));
  /** A moment as a percentage of the trailer. */
  const share = (t: number) => (duration() ? (100 * t) / duration() : 0);
  /** The large mark: paused by the viewer. Not while it loads, seeks, or has played to its end. */
  const paused = () => film.rolling() && !film.playing() && !film.ended() && state.scrub() === undefined;
  return (
    <View w={CANVAS.width} h={CANVAS.height}>
      <Show when={!film.started()}>
        <Show when={film.error()} fallback={<Card spinner title="Loading trailer…" lines={[]} />}>
          <Card spinner={false} title="This trailer can't play on the TV" lines={['YouTube allows it only in its own app']} />
        </Show>
      </Show>
      {/* The transition before the alpha it governs: they are applied in this order. */}
      <View w={CANVAS.width} h={CANVAS.height} transition={{ alpha: fade }} alpha={state.overlay() ? 1 : 0}>
        <TopBar title={props.name} logo={props.logo} subtitle="Trailer" image={props.image} />
        <Show when={paused()}>
          <PauseMark />
        </Show>
        <BottomShade top={at().shade} move={grow} />
        <Bar y={at().bar} h={at().barHeight} elapsed={share(time())} knob={share(state.shown())} seeking={state.scrub() !== undefined} />
        <Show when={state.scrub() !== undefined}>
          {/* Centred on the target (the CSS: translateX(-50%)), on a whole unit so its figures stay sharp. */}
          <Bubble time={formatTime(state.shown() * 1000)} place={(w) => SIZE.gutter + (share(state.shown()) / 100) * BAR_WIDTH - w / 2} />
        </Show>
        <Times top={at().times} at={formatTime(state.shown() * 1000)} left={formatTime(Math.max(0, duration() - state.shown()) * 1000)} />
        <View x={SIZE.gutter} y={at().controls} display="flex" gap={SIZE.buttonsGap}>
          <For each={state.controls()}>{(c, i) => <ControlButton label={c.label} on={state.zone() === 'controls' && state.control() === i()} />}</For>
        </View>
      </View>
    </View>
  );
}
