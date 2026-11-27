import { For, Show, createSignal } from "solid-js";
import { SIZE, u } from "../design/tokens";
import { useKeys } from "../remote/use-keys";
import type { AudioTrack } from "./video-player";

export type SubtitleSize = "small" | "medium" | "large";

export interface TrackPanelProps {
  audio: AudioTrack[];
  /** Subtitle labels, in menu order. */
  subtitles: string[];
  /** The subtitle showing: its position in `subtitles`, or 'off'. */
  subtitle: number | "off";
  offsetMs: number;
  size: SubtitleSize;
  onAudio(index: number): void;
  onSubtitle(choice: number | "off"): void;
  /** Shifts subtitles by this many ms (negative: earlier). */
  onOffset(deltaMs: number): void;
  onSize(size: SubtitleSize): void;
  onClose(): void;
}

const SIZES: SubtitleSize[] = ["small", "medium", "large"];
const SIZE_LABEL: Record<SubtitleSize, string> = {
  small: "Small",
  medium: "Medium",
  large: "Large",
};
const STEP_MS = 500;
// Settings column rows: Earlier, Later, then the sizes.
const SETTINGS = 2 + SIZES.length;

/** Netflix-style Audio & Subtitles menu over the playing video. */
export function TrackPanel(props: TrackPanelProps) {
  // Column 0 audio, 1 subtitles (row 0 is Off), 2 settings.
  const [column, setColumn] = createSignal(1);
  const [rows, setRows] = createSignal([
    Math.max(
      0,
      props.audio.findIndex((a) => a.selected),
    ),
    props.subtitle === "off" ? 0 : props.subtitle + 1,
    0,
  ]);
  const lengths = () => [
    props.audio.length,
    props.subtitles.length + 1,
    SETTINGS,
  ];
  const row = (c: number) => rows()[c] as number;

  useKeys((action) => {
    const c = column();
    if (action === "back") return props.onClose();
    if (action === "left" || action === "right") {
      const next = c + (action === "left" ? -1 : 1);
      // Only the audio column can be empty (a player that lists no tracks).
      if (next >= 0 && next <= 2 && (lengths()[next] as number) > 0)
        setColumn(next);
      return undefined;
    }
    if (action === "up" || action === "down") {
      const moved = Math.min(
        Math.max(0, row(c) + (action === "up" ? -1 : 1)),
        (lengths()[c] as number) - 1,
      );
      setRows((r) => r.map((v, i) => (i === c ? moved : v)));
      return undefined;
    }
    if (action !== "select") return undefined;
    if (c === 0)
      return props.onAudio((props.audio[row(0)] as AudioTrack).index);
    if (c === 1) return props.onSubtitle(row(1) === 0 ? "off" : row(1) - 1);
    if (row(2) < 2) return props.onOffset(row(2) === 0 ? -STEP_MS : STEP_MS);
    return props.onSize(SIZES[row(2) - 2] as SubtitleSize);
  });

  /** A column scrolls by whole rows once its focus passes the last row in view. */
  const scroll = (c: number) => ({
    transform: `translateY(${u(-Math.max(0, row(c) - (SIZE.avVisibleOptions - 1)) * SIZE.avOptionHeight)})`,
  });
  const cls = (c: number, r: number, chosen: boolean) =>
    `opt track-item${column() === c && row(c) === r ? " focused" : ""}${chosen ? " chosen" : ""}`;
  const tick = (chosen: boolean) => (
    <span class="tick">{chosen ? "✓" : ""}</span>
  );
  const offset = () =>
    `${props.offsetMs < 0 ? "−" : "+"}${(Math.abs(props.offsetMs) / 1000).toFixed(1)} s`;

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
            <span data-testid="offset">{offset()}</span>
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
