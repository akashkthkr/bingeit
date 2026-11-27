import { Show, createEffect, createSignal, on, onCleanup, onMount, useContext } from 'solid-js';
import { Trailers } from './availability';
import { OnScreen } from './on-screen';

/** What the engine's trailer page reports (src/service/http/trailer-page.ts). */
export interface TrailerStatus {
  /** Playing: shown (YouTube's own controls may be on it for its first seconds). */
  clean: boolean;
  time: number;
  duration: number;
  playing: boolean;
  ended: boolean;
  /** YouTube refused to play it here (error 150: embedding forbidden, often an age-restricted trailer). */
  failed: boolean;
}

export type TrailerCommand = { cmd: 'play' } | { cmd: 'pause' } | { cmd: 'seek'; to: number };

export interface TrailerFrameProps {
  /** The trailer's YouTube id. */
  id: string;
  /** A looping preview, or the full trailer; both with sound. */
  mode: 'preview' | 'full';
  /** The engine's address: its page is the one YouTube accepts (it has a referrer). */
  engine: string;
  class?: string;
  onStatus?(status: TrailerStatus): void;
  /** False pauses it (a preview whose tile lost focus); true plays it again. */
  active?: (() => boolean) | undefined;
  /** Hands over a way to send play, pause and seek (the full trailer's controls). */
  control?(send: (command: TrailerCommand) => void): void;
}

/** A trailer from the engine's page; it exists only while its screen can be seen (see OnScreen). */
export function TrailerFrame(props: TrailerFrameProps) {
  const onScreen = useContext(OnScreen);
  return (
    <Show when={onScreen()}>
      <Frame {...props} />
    </Show>
  );
}

function Frame(props: TrailerFrameProps) {
  let frame: HTMLIFrameElement | undefined;
  const trailers = useContext(Trailers);
  const [status, setStatus] = createSignal<TrailerStatus>({ clean: false, time: 0, duration: 0, playing: false, ended: false, failed: false });
  const listener = (event: MessageEvent) => {
    const data = event.data as { source?: string; state?: string; time?: number; duration?: number; playing?: boolean } | null;
    if (!frame || event.source !== frame.contentWindow || data?.source !== 'bingeit-trailer') return;
    const now = status();
    const next =
      data.state === 'time'
        ? { ...now, time: data.time ?? 0, duration: data.duration ?? 0, playing: data.playing === true }
        : { ...now, clean: data.state === 'clean', ended: data.state === 'ended', failed: data.state === 'error' };
    setStatus(next);
    props.onStatus?.(next);
    // Remembered on this TV: the screens stop offering it, and try the title's next trailer if it has one.
    if (next.failed) trailers.markUnplayable(props.id);
  };
  onMount(() => {
    window.addEventListener('message', listener);
    props.control?.((command) => (frame as HTMLIFrameElement).contentWindow?.postMessage({ target: 'bingeit-trailer', ...command }, '*'));
  });
  onCleanup(() => window.removeEventListener('message', listener));
  const send = (cmd: 'play' | 'pause') => (frame as HTMLIFrameElement).contentWindow?.postMessage({ target: 'bingeit-trailer', cmd }, '*');
  createEffect(on(() => props.active?.() ?? true, (playing) => send(playing ? 'play' : 'pause'), { defer: true }));
  return (
    <div class={`yt ${props.class ?? ''}`} classList={{ on: status().clean }} data-testid="trailer">
      <iframe
        ref={(el) => (frame = el)}
        src={`${props.engine}/trailer.html?v=${encodeURIComponent(props.id)}&mode=${props.mode}`}
        allow="autoplay; encrypted-media"
        tabindex="-1"
        title="Trailer"
      />
    </div>
  );
}
