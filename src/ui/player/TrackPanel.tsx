import { For, Show } from "solid-js";
import { SIZE, u } from "../design/tokens";
import { useKeys } from "../remote/use-keys";
import {
  SIZES,
  SIZE_LABEL,
  createTrackPanelState,
  type TrackPanelProps,
} from "./track-panel-state";

export type { SubtitleSize, TrackPanelProps } from "./track-panel-state";

/** Netflix-style Audio & Subtitles menu over the playing video (its logic: track-panel-state.ts). */
export function TrackPanel(props: TrackPanelProps) {
  const state = createTrackPanelState(props);
  useKeys(state.key);

  /** A column scrolls by whole rows once its focus passes the last row in view. */
  const scroll = (c: number) => ({
    transform: `translateY(${u(-state.scrolled(c, SIZE.avVisibleOptions) * SIZE.avOptionHeight)})`,
  });
  const cls = (c: number, r: number, chosen: boolean) =>
    `opt track-item${state.focused(c, r) ? " focused" : ""}${chosen ? " chosen" : ""}`;
  const tick = (chosen: boolean) => (
    <span class="tick">{chosen ? "✓" : ""}</span>
  );

  // A translucent strip along the bottom: the picture keeps playing, undimmed above it.
  return (
    <div class="glass track-panel">
      <h2>
        Audio &amp; Subtitles
        <small>
          English is picked for you when the file has it · the preview above
          shows your choice
        </small>
      </h2>
      <div class="cols">
        <div>
          <h3>Audio</h3>
          <div class="av-list">
            <div class="list-inner" style={scroll(0)}>
              <Show
                when={props.audio.length > 0}
                fallback={<p class="track-note">Only the default track</p>}
              >
                <For each={props.audio}>
                  {(a, i) => (
                    <div class={cls(0, i(), a.selected)}>
                      {tick(a.selected)}
                      {a.label}
                    </div>
                  )}
                </For>
              </Show>
            </div>
          </div>
        </div>
        <div>
          <h3>Subtitles</h3>
          <div class="av-list">
            <div class="list-inner" style={scroll(1)}>
              <div class={cls(1, 0, props.subtitle === "off")}>
                {tick(props.subtitle === "off")}Off
              </div>
              <For each={props.subtitles}>
                {(label, i) => (
                  <div class={cls(1, i() + 1, props.subtitle === i())}>
                    {tick(props.subtitle === i())}
                    {label}
                  </div>
                )}
              </For>
              <Show when={props.subtitles.length === 0}>
                <p class="track-note">None found</p>
              </Show>
            </div>
          </div>
        </div>
        <div>
          <h3>
            Style · {SIZE_LABEL[props.size].toLowerCase()} ·{" "}
            <span data-testid="offset">{state.offset()}</span>
          </h3>
          <div class="av-list">
            <div class="list-inner" style={scroll(2)}>
              <div class={cls(2, 0, false)}>
                {tick(false)}Show 0.5 s earlier
              </div>
              <div class={cls(2, 1, false)}>{tick(false)}Show 0.5 s later</div>
              <For each={SIZES}>
                {(s, i) => (
                  <div class={cls(2, i() + 2, props.size === s)}>
                    {tick(props.size === s)}
                    {SIZE_LABEL[s]} text
                  </div>
                )}
              </For>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
