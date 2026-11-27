import { createSignal, onCleanup } from 'solid-js';

/** The time in the top bar, as the TV's own clock shows it. */
export function Clock(props: { now?: (() => Date) | undefined }) {
  const now = props.now ?? (() => new Date());
  const [time, setTime] = createSignal(now());
  const timer = setInterval(() => setTime(now()), 15_000);
  onCleanup(() => clearInterval(timer));
  return <span class="clock">{time().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>;
}
