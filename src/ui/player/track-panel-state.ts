// The Audio & Subtitles strip, apart from how it is drawn: where focus is in its three columns and what
// each key does. Shared by the DOM strip (TrackPanel.tsx) and the WebGL one (src/tv/player/TrackPanel.tsx).
import { createSignal } from 'solid-js';
import type { AudioTrack } from '../../shared/play';
import type { Action } from '../remote/keys';

export type SubtitleSize = 'small' | 'medium' | 'large';

export interface TrackPanelProps {
  audio: AudioTrack[];
  /** Subtitle labels, in menu order. */
  subtitles: string[];
  /** The subtitle showing: its position in `subtitles`, or 'off'. */
  subtitle: number | 'off';
  offsetMs: number;
  size: SubtitleSize;
  onAudio(index: number): void;
  onSubtitle(choice: number | 'off'): void;
  /** Shifts subtitles by this many ms (negative: earlier). */
  onOffset(deltaMs: number): void;
  onSize(size: SubtitleSize): void;
  onClose(): void;
}

export const SIZES: SubtitleSize[] = ['small', 'medium', 'large'];
export const SIZE_LABEL: Record<SubtitleSize, string> = { small: 'Small', medium: 'Medium', large: 'Large' };
const STEP_MS = 500;
// Settings column rows: Earlier, Later, then the sizes.
const SETTINGS = 2 + SIZES.length;

export function createTrackPanelState(props: TrackPanelProps) {
  // Column 0 audio, 1 subtitles (row 0 is Off), 2 settings.
  const [column, setColumn] = createSignal(1);
  const [rows, setRows] = createSignal([
    Math.max(
      0,
      props.audio.findIndex((a) => a.selected),
    ),
    props.subtitle === 'off' ? 0 : props.subtitle + 1,
    0,
  ]);
  const lengths = () => [props.audio.length, props.subtitles.length + 1, SETTINGS];
  const row = (c: number) => rows()[c] as number;

  function key(action: Action): void {
    const c = column();
    if (action === 'back') return props.onClose();
    if (action === 'left' || action === 'right') {
      const next = c + (action === 'left' ? -1 : 1);
      // Only the audio column can be empty (a player that lists no tracks).
      if (next >= 0 && next <= 2 && (lengths()[next] as number) > 0) setColumn(next);
      return undefined;
    }
    if (action === 'up' || action === 'down') {
      const moved = Math.min(Math.max(0, row(c) + (action === 'up' ? -1 : 1)), (lengths()[c] as number) - 1);
      setRows((r) => r.map((v, i) => (i === c ? moved : v)));
      return undefined;
    }
    if (action !== 'select') return undefined;
    if (c === 0) return props.onAudio((props.audio[row(0)] as AudioTrack).index);
    if (c === 1) return props.onSubtitle(row(1) === 0 ? 'off' : row(1) - 1);
    if (row(2) < 2) return props.onOffset(row(2) === 0 ? -STEP_MS : STEP_MS);
    return props.onSize(SIZES[row(2) - 2] as SubtitleSize);
  }

  return {
    column,
    row,
    /** Whether focus is on this row of this column. */
    focused: (c: number, r: number) => column() === c && row(c) === r,
    /** How many rows a column has scrolled: by whole rows, once its focus passes the last row in view. */
    scrolled: (c: number, visible: number) => Math.max(0, row(c) - (visible - 1)),
    /** How far the subtitles are shifted: "+0.5 s". */
    offset: () => `${props.offsetMs < 0 ? '−' : '+'}${(Math.abs(props.offsetMs) / 1000).toFixed(1)} s`,
    key,
  };
}

export type TrackPanelState = ReturnType<typeof createTrackPanelState>;
