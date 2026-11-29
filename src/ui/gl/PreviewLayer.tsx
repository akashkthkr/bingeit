// Trailer previews in the WebGL build: one player, loaded once and kept (docs/loading.md), shown over the
// widened tile the worker draws. A new player for every preview blocked the page for about a second on
// the TV; this one only changes its video. Over the video, the tile's foot shade, its logo or name and its
// time left are drawn again by the page, as the DOM tile draws them, in step with the video's own fade.
// A title page's trailer fills the screen under the canvas instead: the worker is told while it plays and
// stops drawing its backdrop there, so the page's text and shades stay over the video.
// The full trailer plays in this same player (a second one would block the page for another second): it
// is lent to the trailer's host (TrailerHost.tsx) while that is on screen, which has its video played
// whole, under the canvas, hears what the player says of it and commands it.
import { Show, createEffect, createMemo, createSignal, on, onCleanup, onMount, useContext } from 'solid-js';
import type { Surface } from '../../host/host';
import type { PreviewSpot } from '../../shared/host-protocol';
import { Img } from '../browse/meta';
import { u } from '../design/tokens';
import { Trailers } from '../trailer/availability';
import type { TrailerCommand } from '../trailer/TrailerFrame';

/** What the player says of a trailer played whole: it shows its picture, or no longer (paused, loading
 * more of itself), or has played to its end; and, twice a second, where it is (seconds). */
export type TrailerReport = { state: 'clean' | 'hidden' | 'ended' } | { state: 'time'; time: number; duration: number };

/** A trailer to play whole in the kept player, instead of any preview: under the canvas, over the whole
 * screen, to its end. */
export interface WholeTrailer {
  /** Its YouTube id. */
  id: string;
  heard(report: TrailerReport): void;
  /** Handed how to tell the player to play, pause and seek. */
  control(send: (command: TrailerCommand) => void): void;
}

export function PreviewLayer(props: { surface: Surface; engine: string; whole?: (() => WholeTrailer | undefined) | undefined; after?: (() => boolean) | undefined }) {
  const trailers = useContext(Trailers);
  const [spot, setSpot] = createSignal<PreviewSpot | undefined>(undefined);
  onCleanup(props.surface.on((event) => event.type === 'preview' && setSpot(event.spot)));
  // The player loads when it is first wanted: for a preview (once the app is up: `after`) or for the full
  // trailer; without `after`, at once. Loading it is about a second of YouTube's script on the page's thread,
  // where the remote's keys arrive (1.1-3.4 s in blocks of up to ~750 ms on the TV, 2026-11-28). Loaded after
  // 2.5 s of stillness wherever the viewer was, it held their next press on Search, where nothing previews:
  // the press seemed lost, and acted with the next one.
  const [loadPlayer, setLoadPlayer] = createSignal(!props.after);
  createEffect(() => (props.whole?.() || (props.after?.() && spot())) && setLoadPlayer(true));
  let frame: HTMLIFrameElement | undefined;
  /** The player has loaded; and the video it reports as showing. */
  const [ready, setReady] = createSignal(false);
  const [showing, setShowing] = createSignal<string | undefined>(undefined);
  const whole = () => props.whole?.();
  /** Whether the full trailer has the player: its video plays whole, under the canvas. */
  const lent = createMemo(() => !!whole());
  /** The trailer to play: the full trailer's while it is on screen; otherwise the title's first not known
   * to fail on this TV, where its preview plays. */
  const wanted = createMemo(() => {
    const at = spot();
    return whole()?.id ?? (at ? trailers.usable(at.card) : undefined);
  });
  const send = (message: Record<string, unknown>) => (frame as HTMLIFrameElement).contentWindow?.postMessage({ target: 'bingeit-trailer', ...message }, '*');
  // A new place or title: its video; none: the last one pauses where it is. The full trailer of the video
  // already playing as a preview is loaded anew: it plays from its start, and to its end.
  // The preview the player holds, paused once focus moved on: back on its title, it plays on from there,
  // which costs the TV ~50 ms where loading a video costs 1-1.6 s of the page's thread (measured 2026-11-28).
  let held: string | undefined;
  createEffect(
    on([wanted, ready, lent], ([id, loaded, full]) => {
      setShowing(undefined);
      if (!loaded) return;
      if (!id) return send({ cmd: 'pause' });
      if (id === held && !full) return send({ cmd: 'play' });
      held = full ? undefined : id;
      send({ cmd: 'load', id, ...(full ? { whole: true } : {}) });
    }),
  );
  createEffect(() => whole()?.control(send));
  const listener = (event: MessageEvent) => {
    const data = event.data as { source?: string; id?: string; state?: string; time?: number; duration?: number } | null;
    if (!frame || event.source !== frame.contentWindow || data?.source !== 'bingeit-trailer') return;
    if (data.state === 'ready') return void setReady(true);
    // About another video than the one wanted now: too late to matter.
    if (data.id !== wanted()) return;
    // Where it is matters to the full trailer alone.
    if (data.state === 'time') return whole()?.heard({ state: 'time', time: data.time as number, duration: data.duration as number });
    if (data.state === 'error') return trailers.markUnplayable(data.id as string); // the title's next trailer, if it has one
    whole()?.heard({ state: data.state === 'clean' || data.state === 'ended' ? data.state : 'hidden' });
    setShowing(data.state === 'clean' ? data.id : undefined);
  };
  onMount(() => window.addEventListener('message', listener));
  onCleanup(() => window.removeEventListener('message', listener));
  const on_ = () => showing() !== undefined;
  const under = () => lent() || !!spot()?.backdrop;
  createEffect(on(on_, (playing) => props.surface.previewing(playing), { defer: true }));
  return (
    <div class="tile expanded preview-spot" classList={{ cwatch: !!spot()?.progress, under: under() }} style={{ display: wanted() ? 'block' : 'none', left: u(spot()?.x ?? 0), top: u(spot()?.y ?? 0) }} data-testid="preview-spot">
      <div class="art">
        <div class="pv">
          <div class="yt" classList={{ on: on_() }}>
            <Show when={loadPlayer()}>
              <iframe ref={(el) => (frame = el)} src={`${props.engine}/trailer.html?mode=kept`} allow="autoplay; encrypted-media" tabindex="-1" title="Trailer preview" />
            </Show>
          </div>
        </div>
        <Show when={under() ? undefined : spot()}>
          {(at) => (
            <>
              <div class="wide-top" classList={{ on: on_() }}>
                <div class="wide-in">
                  <div class="wide-shade" />
                  <Show when={at().card.logo} fallback={<span class="wide-name">{at().card.name}</span>}>
                    <Img class="wide-logo" src={at().card.logo} alt={at().card.name} />
                  </Show>
                </div>
              </div>
              <Show when={at().progress}>
                {(p) => (
                  <div class="cw" classList={{ on: on_() }}>
                    {p().label}
                    <span class="bar">
                      <i style={{ width: `${Math.round(p().fraction * 100)}%` }} />
                    </span>
                  </div>
                )}
              </Show>
            </>
          )}
        </Show>
      </div>
    </div>
  );
}
