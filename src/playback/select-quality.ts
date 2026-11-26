/** One playable version of a title, e.g. the 1080p release. */
export interface QualityOption {
  label: string;
  /** Vertical resolution in pixels, used to rank options. */
  height: number;
  sizeBytes: number;
  seeds: number;
}

export interface SelectionContext {
  /** Measured download bandwidth in bits per second. */
  bandwidthBps: number;
  durationSeconds: number;
}

/** Fraction of the bandwidth a stream may use; the rest is headroom against stalls. */
const USABLE_BANDWIDTH = 0.8;

const bitrate = (option: QualityOption, durationSeconds: number): number =>
  (option.sizeBytes * 8) / durationSeconds;

/**
 * Picks the version to start playing: the highest resolution that is seeded
 * and fits the connection, or the lightest seeded one if none fits.
 */
export function selectQuality(
  options: readonly QualityOption[],
  { bandwidthBps, durationSeconds }: SelectionContext,
): QualityOption | undefined {
  const seeded = options.filter((option) => option.seeds > 0);
  const budget = bandwidthBps * USABLE_BANDWIDTH;
  const sustainable = seeded.filter((option) => bitrate(option, durationSeconds) <= budget);

  if (sustainable.length > 0) {
    return [...sustainable].sort((a, b) => b.height - a.height || b.seeds - a.seeds)[0];
  }
  return [...seeded].sort((a, b) => a.sizeBytes - b.sizeBytes)[0];
}
