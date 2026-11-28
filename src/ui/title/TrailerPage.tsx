import { For, Show, createEffect, createSignal, on, useContext } from 'solid-js';
import type { TitleCard } from '../../shared/catalog/catalog';
import { Img } from '../browse/meta';
import { formatTime } from '../player/format';
import { useKeys } from '../remote/use-keys';
import { Trailers } from '../trailer/availability';
import { TrailerFrame, type TrailerCommand, type TrailerStatus } from '../trailer/TrailerFrame';
import { createTrailerState } from './trailer-state';

export { TRAILER_CONTROLS_HIDE_MS, seekStep } from './trailer-state';

export interface TrailerPageProps {
  title: TitleCard;
  engine: string;
  /** "Resume S1:E3" or "Play the film": what the first button does. */
  playLabel: string;
  onPlay(): void;
  onBack(): void;
}

/** The full trailer with the player's interface: the bar, seeking, pause, Play the title, Watch again. */
export function TrailerPage(props: TrailerPageProps) {
  let send!: (command: TrailerCommand) => void; // set by the frame as it mounts
  const trailers = useContext(Trailers);
  /** The title's trailer to play: the next one if YouTube refuses it, none if it refuses them all. */
  const id = () => trailers.usable(props.title);
  const [status, setStatus] = createSignal<TrailerStatus>({ clean: false, time: 0, duration: 0, playing: false, ended: false, failed: false });
  /** It has shown a picture: until then the page says it is loading. */
  const [started, setStarted] = createSignal(false);
  createEffect(on(id, () => setStarted(false), { defer: true }));
  // What shows, where focus is and what each key does: trailer-state.ts.
  const state = createTrailerState(props, {
    time: () => status().time,
    duration: () => status().duration,
    playing: () => status().playing,
    play: () => send({ cmd: 'play' }),
    pause: () => send({ cmd: 'pause' }),
    seek: (to) => send({ cmd: 'seek', to }),
  });
  const { overlay, zone, control, controls, scrub, shown: at } = state;
  useKeys(state.key);

  const pct = (t: number) => `${status().duration ? (100 * t) / status().duration : 0}%`;
  return (
    <div class="player trailer-page">
      <Show when={id()} keyed>
        {(trailer) => (
          <TrailerFrame
            id={trailer}
            mode="full"
            engine={props.engine}
            class="full"
            control={(s) => (send = s)}
            onStatus={(s) => {
              setStatus(s);
              if (s.clean) setStarted(true);
            }}
          />
        )}
      </Show>
      <Show when={!started()}>
        <div class="buffering trailer-state" role="status">
          <Show when={id()}>
            <div class="spinner" aria-hidden="true" />
          </Show>
          <b data-testid="trailer-state">{id() ? 'Loading trailer…' : "This trailer can't play on the TV"}</b>
          <Show when={!id()}>
            <p>YouTube allows it only in its own app</p>
          </Show>
        </div>
      </Show>
      <div class="ov" classList={{ hidden: !overlay() }}>
        <div class="ov-top">
          <Show when={props.title.logo} fallback={<b class="compact-name">{props.title.name}</b>}>
            <Img src={props.title.logo} alt={props.title.name} />
          </Show>
          <div class="ep-line">Trailer</div>
        </div>
        <Show when={status().clean && !status().playing && scrub() === undefined}>
          <div class="big-state" data-testid="paused">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </Show>
        <div class="ov-bottom">
          <div class="pbar" classList={{ focused: zone() === 'bar' }}>
            <span class="played" style={{ width: pct(status().time) }} />
            <Show when={scrub() !== undefined} fallback={<span class="knob" style={{ left: pct(at()) }} />}>
              <span class="ghost" style={{ left: pct(at()) }} />
              <div class="bubble" style={{ left: pct(at()) }}>
                <b>{formatTime(at() * 1000)}</b>
              </div>
            </Show>
          </div>
          <div class="times">
            <span>{formatTime(at() * 1000)}</span>
            <span>−{formatTime(Math.max(0, status().duration - at()) * 1000)}</span>
          </div>
          <div class="controls">
            <For each={controls()}>{(c, i) => <span class="btn" classList={{ focused: zone() === 'controls' && control() === i() }}>{c.label}</span>}</For>
          </div>
        </div>
      </div>
    </div>
  );
}
