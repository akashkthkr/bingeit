import { For, Show, createSignal, onCleanup } from 'solid-js';
import type { TitleCard } from '../../shared/catalog/catalog';
import { Img } from '../browse/meta';
import { formatTime } from '../player/format';
import { useKeys } from '../remote/use-keys';
import { TrailerFrame, type TrailerCommand, type TrailerStatus } from '../trailer/TrailerFrame';

/** The controls hide this long after the last key while it plays. */
export const TRAILER_CONTROLS_HIDE_MS = 3500;
/** A held key seeks further each time: 5 s, then 10 s, then 30 s. */
export const seekStep = (presses: number): number => (presses < 6 ? 5 : presses < 16 ? 10 : 30);
/** A seek lands once the keys rest this long. */
const SEEK_SETTLE_MS = 700;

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
  const [status, setStatus] = createSignal<TrailerStatus>({ clean: false, time: 0, duration: 0, playing: false, ended: false });
  const [overlay, setOverlay] = createSignal(true);
  const [zone, setZone] = createSignal<'bar' | 'controls'>('bar');
  const [control, setControl] = createSignal(0);
  const [scrub, setScrub] = createSignal<{ presses: number; target: number } | undefined>(undefined);
  let hide: ReturnType<typeof setTimeout> | undefined;
  let settle: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => {
    clearTimeout(hide);
    clearTimeout(settle);
  });

  /** Shows the controls, and hides them again after a rest while playing. */
  function wake(): void {
    setOverlay(true);
    clearTimeout(hide);
    hide = setTimeout(() => {
      if (status().playing) setOverlay(false); // a seek has landed by now (0.7 s after the last key)
    }, TRAILER_CONTROLS_HIDE_MS);
  }

  /** The seek lands: on OK, or once the keys rest. */
  function land(): void {
    clearTimeout(settle);
    send({ cmd: 'seek', to: (scrub() as { target: number }).target });
    setScrub(undefined);
  }

  const controls = () => [
    { id: 'play' as const, label: props.playLabel },
    { id: 'again' as const, label: 'Watch again' },
  ];

  useKeys((action) => {
    if (action === 'back') return props.onBack();
    const hidden = !overlay();
    wake();
    if (hidden && action !== 'left' && action !== 'right') return; // the first key only shows the controls
    if (zone() === 'bar') {
      if (action === 'left' || action === 'right') {
        const presses = (scrub()?.presses ?? 0) + 1;
        const from = scrub()?.target ?? status().time;
        const to = from + (action === 'left' ? -1 : 1) * seekStep(presses);
        setScrub({ presses, target: Math.max(0, Math.min(Math.max(0, status().duration - 1), to)) });
        clearTimeout(settle);
        settle = setTimeout(land, SEEK_SETTLE_MS);
      } else if (action === 'select') {
        if (scrub()) land();
        else send({ cmd: status().playing ? 'pause' : 'play' });
      } else if (action === 'down') setZone('controls');
      return;
    }
    if (action === 'up') setZone('bar');
    else if (action === 'left') setControl(0);
    else if (action === 'right') setControl(1);
    else if (action === 'select') {
      if (controls()[control()]?.id === 'play') return props.onPlay();
      send({ cmd: 'seek', to: 0 });
      send({ cmd: 'play' });
      setZone('bar');
    }
  });

  const at = () => scrub()?.target ?? status().time;
  const pct = (t: number) => `${status().duration ? (100 * t) / status().duration : 0}%`;
  return (
    <div class="player trailer-page">
      <TrailerFrame
        id={props.title.trailer as string}
        mode="full"
        engine={props.engine}
        class="full"
        control={(s) => (send = s)}
        onStatus={(s) => {
          setStatus(s);
          if (s.playing && overlay() && !hide) wake();
        }}
      />
      <div class="ov" classList={{ hidden: !overlay() }}>
        <div class="ov-top">
          <Show when={props.title.logo} fallback={<b class="compact-name">{props.title.name}</b>}>
            <Img src={props.title.logo} alt={props.title.name} />
          </Show>
          <div class="ep-line">Trailer</div>
        </div>
        <Show when={status().clean && !status().playing && !scrub()}>
          <div class="big-state" data-testid="paused">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </Show>
        <div class="ov-bottom">
          <div class="pbar" classList={{ focused: zone() === 'bar' }}>
            <span class="played" style={{ width: pct(status().time) }} />
            <Show when={scrub()} fallback={<span class="knob" style={{ left: pct(at()) }} />}>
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
