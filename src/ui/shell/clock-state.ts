// The time in the top bar, apart from how it is drawn: shared by the page's clock (Clock.tsx) and the
// WebGL one (src/tv/shell/TopBar.tsx).
import { createSignal, onCleanup } from 'solid-js';

/** How often the time is read: the clock is never more than this behind the TV's own. */
export const CLOCK_TICK_MS = 15_000;

/** The time as the TV's own clock shows it. It changes only when what it shows does: most ticks change nothing. */
export function createClock(now: () => Date = () => new Date()): () => string {
  const read = () => now().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const [time, setTime] = createSignal(read());
  const timer = setInterval(() => setTime(read()), CLOCK_TICK_MS);
  onCleanup(() => clearInterval(timer));
  return time;
}
