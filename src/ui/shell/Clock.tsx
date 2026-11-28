import { createClock } from './clock-state';

/** The time in the top bar, as the TV's own clock shows it. */
export function Clock(props: { now?: (() => Date) | undefined }) {
  const time = createClock(props.now);
  return <span class="clock">{time()}</span>;
}
