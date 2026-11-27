// The start-up race: several versions of a title open at once, and the
// highest quality that is healthy wins. Pure, so the rules are tested alone.

export interface Sample {
  /** The torrent's metadata arrived (some peer answered). */
  metadata: boolean;
  /** Connected peers. */
  peers: number;
  /** Measured download speed, in bytes per second. */
  rateBps: number;
  /** What the version needs to play without stalling, in bytes per second; 0 when unknown. */
  bitrateBps: number;
  height: number;
  /** The version played last time (resuming): it wins as soon as it is healthy. */
  preferred?: boolean;
}

export type Verdict =
  | { decision: 'wait' }
  | { decision: 'nobody' }
  /** `order`: every candidate, best first, for falling back later. */
  | { decision: 'commit'; winner: number; order: number[] };

/** Too early to judge: peers take a few seconds to connect. */
const EARLIEST_MS = 3000;
/** By now the best healthy version is taken, or the best of the rest. */
const DEADLINE_MS = 10_000;
/** Metadata comes from the first peer that connects; none by now means nobody is reachable. */
const NOBODY_MS = 25_000;
const MIN_PEERS = 3;
/** A version is fast enough when it downloads this many times faster than it plays. */
export const HEADROOM = 1.5;

const headroom = (c: Sample) => c.rateBps / Math.max(1, c.bitrateBps);
/** An unknown size gives no bitrate (0): then any measured speed will do. */
const fast = (c: Sample) => (c.bitrateBps === 0 ? c.rateBps > 0 : headroom(c) >= HEADROOM);
const healthy = (c: Sample) => c.metadata && c.peers >= MIN_PEERS && fast(c);

function ranked(samples: readonly Sample[]): number[] {
  const score = (c: Sample) => (healthy(c) ? 2 : c.metadata ? 1 : 0);
  return samples
    .map((c, i) => i)
    .sort((a, b) => {
      const x = samples[a] as Sample;
      const y = samples[b] as Sample;
      // Healthy first, highest quality among them; otherwise by headroom. With no speed to tell
      // them apart, the least demanding first: answering first says nothing about playing smoothly.
      if (score(x) !== score(y)) return score(y) - score(x);
      if (score(x) === 2 && x.height !== y.height) return y.height - x.height;
      return headroom(y) - headroom(x) || x.bitrateBps - y.bitrateBps;
    });
}

export function judgeRace(samples: readonly Sample[], elapsedMs: number): Verdict {
  if (elapsedMs < EARLIEST_MS) return { decision: 'wait' };
  const order = ranked(samples);
  const preferred = samples.findIndex((c) => c.preferred && healthy(c));
  if (preferred >= 0) return { decision: 'commit', winner: preferred, order: [preferred, ...order.filter((i) => i !== preferred)] };
  const best = samples[order[0] as number] as Sample;
  if (healthy(best)) {
    // Commit early only if no unhealthy version of higher quality could still turn healthy.
    const better = samples.some((c) => !healthy(c) && c.height > best.height);
    if (!better || elapsedMs >= DEADLINE_MS) return { decision: 'commit', winner: order[0] as number, order };
    return { decision: 'wait' };
  }
  if (elapsedMs < DEADLINE_MS) return { decision: 'wait' };
  if (best.metadata) return { decision: 'commit', winner: order[0] as number, order };
  return elapsedMs >= NOBODY_MS ? { decision: 'nobody' } : { decision: 'wait' };
}
