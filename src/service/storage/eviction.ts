export interface EvictionContext {
  /** The piece the player is reading now. */
  playhead: number;
  /** Pieces from the playhead on that playback needs soon; never evicted. */
  readAhead: number;
  pinned(piece: number): boolean;
}

/**
 * Which stored piece to drop when the cache is full: what was already
 * watched goes first (oldest first), then what is furthest ahead of the
 * read-ahead window. Undefined if everything stored is needed.
 */
export function pickVictim(stored: Iterable<number>, { playhead, readAhead, pinned }: EvictionContext): number | undefined {
  let behind: number | undefined;
  let ahead: number | undefined;
  for (const piece of stored) {
    if (pinned(piece)) continue;
    if (piece < playhead) {
      if (behind === undefined || piece < behind) behind = piece;
    } else if (piece >= playhead + readAhead && (ahead === undefined || piece > ahead)) {
      ahead = piece;
    }
  }
  return behind ?? ahead;
}
