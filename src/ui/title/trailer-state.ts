// The full trailer's interface, apart from how it is drawn: whether the controls show, where focus is,
// what each key does, the timers that hide the controls and land a seek. Shared by the DOM screen
// (TrailerPage.tsx) and the WebGL one (src/tv/trailer/Trailer.tsx).
import { createEffect, createSignal, onCleanup, untrack } from 'solid-js';
import type { Action } from '../remote/keys';

/** The controls hide this long after the last key while it plays. */
export const TRAILER_CONTROLS_HIDE_MS = 3500;
/** A held key seeks further each time: 5 s, then 10 s, then 30 s. */
export const seekStep = (presses: number): number => (presses < 6 ? 5 : presses < 16 ? 10 : 30);
/** A seek lands once the keys rest this long. */
const SEEK_SETTLE_MS = 700;

/** The trailer's player as its interface knows it; times in seconds, as YouTube tells them. */
export interface TrailerPlayer {
  time(): number;
  duration(): number;
  playing(): boolean;
  play(): void;
  pause(): void;
  seek(to: number): void;
}

export interface TrailerStateProps {
  /** "Resume S1:E3" or "Play the film": what the first button does. */
  playLabel: string;
  onPlay(): void;
  onBack(): void;
}

export function createTrailerState(props: TrailerStateProps, player: TrailerPlayer) {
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
      if (player.playing()) setOverlay(false); // a seek has landed by now (0.7 s after the last key)
    }, TRAILER_CONTROLS_HIDE_MS);
  }
  // It plays with the controls still up from the start, no key pressed yet: they hide after a rest.
  createEffect(() => {
    if (player.playing() && untrack(overlay) && !hide) wake();
  });

  /** The seek lands: on OK, or once the keys rest. */
  function land(): void {
    clearTimeout(settle);
    player.seek((scrub() as { target: number }).target);
    setScrub(undefined);
  }

  const controls = () => [
    { id: 'play' as const, label: props.playLabel },
    { id: 'again' as const, label: 'Watch again' },
  ];

  function key(action: Action): void {
    if (action === 'back') return props.onBack();
    const hidden = !overlay();
    wake();
    if (hidden && action !== 'left' && action !== 'right') return; // the first key only shows the controls
    if (zone() === 'bar') {
      if (action === 'left' || action === 'right') {
        const presses = (scrub()?.presses ?? 0) + 1;
        const from = scrub()?.target ?? player.time();
        const to = from + (action === 'left' ? -1 : 1) * seekStep(presses);
        setScrub({ presses, target: Math.max(0, Math.min(Math.max(0, player.duration() - 1), to)) });
        clearTimeout(settle);
        settle = setTimeout(land, SEEK_SETTLE_MS);
      } else if (action === 'select') {
        if (scrub()) land();
        else if (player.playing()) player.pause();
        else player.play();
      } else if (action === 'down') setZone('controls');
      return;
    }
    if (action === 'up') setZone('bar');
    else if (action === 'left') setControl(0);
    else if (action === 'right') setControl(1);
    else if (action === 'select') {
      if (controls()[control()]?.id === 'play') return props.onPlay();
      player.seek(0);
      player.play();
      setZone('bar');
    }
  }

  return {
    key,
    /** The controls show: a key was pressed a moment ago, or it is not playing. */
    overlay,
    zone,
    control,
    controls,
    /** The moment a seek is heading for, until it lands. */
    scrub: () => scrub()?.target,
    /** Where the bar says the trailer is: a seek's target, or where it is. */
    shown: () => scrub()?.target ?? player.time(),
  };
}

export type TrailerState = ReturnType<typeof createTrailerState>;
