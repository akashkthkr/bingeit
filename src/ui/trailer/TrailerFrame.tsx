import { createSignal, onCleanup, onMount } from 'solid-js';

/** What the engine's trailer page reports (src/service/http/trailer-page.ts). */
export interface TrailerStatus {
  /** Visible with nothing of YouTube's on top. */
  clean: boolean;
  time: number;
  duration: number;
  playing: boolean;
  ended: boolean;
}

export type TrailerCommand = { cmd: 'play' } | { cmd: 'pause' } | { cmd: 'seek'; to: number };

export interface TrailerFrameProps {
  /** The trailer's YouTube id. */
  id: string;
  /** A muted, looping preview; or the full trailer with sound. */
  mode: 'preview' | 'full';
  /** The engine's address: its page is the one YouTube accepts (it has a referrer). */
  engine: string;
  class?: string;
  onStatus?(status: TrailerStatus): void;
  /** Hands over a way to send play, pause and seek (the full trailer's controls). */
  control?(send: (command: TrailerCommand) => void): void;
}

/** A trailer from the engine's page, shown only while YouTube's own controls cannot be on it. */
export function TrailerFrame(props: TrailerFrameProps) {
  let frame: HTMLIFrameElement | undefined;
  const [status, setStatus] = createSignal<TrailerStatus>({ clean: false, time: 0, duration: 0, playing: false, ended: false });
  const listener = (event: MessageEvent) => {
    const data = event.data as { source?: string; state?: string; time?: number; duration?: number; playing?: boolean } | null;
    if (!frame || event.source !== frame.contentWindow || data?.source !== 'bingeit-trailer') return;
    const now = status();
    const next =
      data.state === 'time'
        ? { ...now, time: data.time ?? 0, duration: data.duration ?? 0, playing: data.playing === true }
        : { ...now, clean: data.state === 'clean', ended: data.state === 'ended' };
    setStatus(next);
    props.onStatus?.(next);
  };
  onMount(() => {
    window.addEventListener('message', listener);
    props.control?.((command) => (frame as HTMLIFrameElement).contentWindow?.postMessage({ target: 'bingeit-trailer', ...command }, '*'));
  });
  onCleanup(() => window.removeEventListener('message', listener));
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
