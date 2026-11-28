// The time as the TV's own clock writes it, one minute's text at a time. One formatter for every reading:
// toLocaleTimeString makes one anew at each call, and on the TV that took ~50 ms (measured 2026-11-28),
// at Home's start and again every tick. The page reads the time as the worker starts and hands it over
// (InitMessage.clock): the worker's own formatter is made once Home is up (warmClock).

const CLOCK: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

let formatter: Intl.DateTimeFormat | undefined;
/** The last minute's text: a reading of the same minute is not formatted again. */
let last: ClockReading | undefined;

/** The text of one minute (minutes since midnight, local time). */
export interface ClockReading {
  minute: number;
  text: string;
}

const minuteOf = (date: Date) => date.getHours() * 60 + date.getMinutes();

/** Makes this thread's formatter, should it not have one yet. */
export function warmClock(): Intl.DateTimeFormat {
  formatter ??= new Intl.DateTimeFormat([], CLOCK);
  return formatter;
}

/** The time at `date`, as the clock writes it. */
export function clockText(date: Date): string {
  const minute = minuteOf(date);
  if (last?.minute !== minute) last = { minute, text: warmClock().format(date) };
  return last.text;
}

/** A reading of now, to hand to another thread. */
export const readClock = (date: Date = new Date()): ClockReading => ({ minute: minuteOf(date), text: clockText(date) });

/** A reading made by another thread: shown for its minute without a formatter of this thread's own. */
export function knowClock(reading: ClockReading): void {
  last = reading;
}
