// Trailer previews in the WebGL build: one player, loaded once and kept (docs/loading.md), shown over the
// widened tile the worker draws. A new player for every preview blocked the page for about a second on
// the TV; this one only changes its video. Over the video, the tile's foot shade, its logo or name and its
// time left are drawn again by the page, as the DOM tile draws them, in step with the video's own fade.
// A title page's trailer fills the screen under the canvas instead: the worker is told while it plays and
// stops drawing its backdrop there, so the page's text and shades stay over the video.
import { Show, createEffect, createMemo, createSignal, on, onCleanup, onMount, useContext } from 'solid-js';
import type { Surface } from '../../host/host';
import type { PreviewSpot } from '../../shared/host-protocol';
import { Img } from '../browse/meta';
import { u } from '../design/tokens';
import { Trailers } from '../trailer/availability';

export function PreviewLayer(props: { surface: Surface; engine: string }) {
  const trailers = useContext(Trailers);
  let frame: HTMLIFrameElement | undefined;
  const [spot, setSpot] = createSignal<PreviewSpot | undefined>(undefined);
  /** The player has loaded; and the video it reports as showing. */
  const [ready, setReady] = createSignal(false);
  const [showing, setShowing] = createSignal<string | undefined>(undefined);
  onCleanup(props.surface.on((event) => event.type === 'preview' && setSpot(event.spot)));
  /** The trailer to play there: the title's first not known to fail on this TV. */
  const wanted = createMemo(() => {
    const at = spot();
    return at ? trailers.usable(at.card) : undefined;
  });
  const send = (message: Record<string, unknown>) => (frame as HTMLIFrameElement).contentWindow?.postMessage({ target: 'bingeit-trailer', ...message }, '*');
  // A new place or title: its video; none: the last one pauses where it is.
  createEffect(
    on([wanted, ready], ([id, loaded]) => {
      setShowing(undefined);
      if (loaded) send(id ? { cmd: 'load', id } : { cmd: 'pause' });
    }),
  );
  const listener = (event: MessageEvent) => {
    const data = event.data as { source?: string; id?: string; state?: string } | null;
    if (event.source !== (frame as HTMLIFrameElement).contentWindow || data?.source !== 'bingeit-trailer') return;
    if (data.state === 'ready') return void setReady(true);
    // About another video than the one wanted now: too late to matter.
    if (data.id !== wanted() || data.state === 'time') return;
    if (data.state === 'error') return trailers.markUnplayable(data.id as string); // the title's next trailer, if it has one
    setShowing(data.state === 'clean' ? data.id : undefined);
  };
  onMount(() => window.addEventListener('message', listener));
  onCleanup(() => window.removeEventListener('message', listener));
  const on_ = () => showing() !== undefined;
  const under = () => !!spot()?.backdrop;
  createEffect(on(on_, (playing) => props.surface.previewing(playing), { defer: true }));
  return (
    <div class="tile expanded preview-spot" classList={{ cwatch: !!spot()?.progress, under: under() }} style={{ display: wanted() ? 'block' : 'none', left: u(spot()?.x ?? 0), top: u(spot()?.y ?? 0) }} data-testid="preview-spot">
      <div class="art">
        <div class="pv">
          <div class="yt" classList={{ on: on_() }}>
            <iframe ref={(el) => (frame = el)} src={`${props.engine}/trailer.html?mode=kept`} allow="autoplay; encrypted-media" tabindex="-1" title="Trailer preview" />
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
