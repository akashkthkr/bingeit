export interface OrderOptions {
  /** The piece the player is reading or waiting for. */
  playhead: number;
  /** The selected file's last piece. */
  lastPiece: number;
  have(piece: number): boolean;
  /** How many pieces from the playhead the cache can hold; fetching further would evict what plays next. */
  window: number;
}

/** The pieces to download, most urgent first: the playhead onward, within the cache window. */
export function streamingOrder({ playhead, lastPiece, have, window }: OrderOptions): number[] {
  const out: number[] = [];
  const end = Math.min(lastPiece, playhead + window - 1);
  for (let piece = playhead; piece <= end; piece++) if (!have(piece)) out.push(piece);
  return out;
}
