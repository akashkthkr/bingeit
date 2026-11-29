// The time as the TV's own clock writes it, one minute's text at a time. One formatter for every reading:
// toLocaleTimeString makes one anew at each call, and on the TV that took ~50 ms (measured 2026-11-28),
// at Home's start and again every tick. And none at the start: making the first formatter loads the TV's
// locale data (an ~88 ms task on the page's thread in a TV trace, as the worker made its WebGL context, which
// waits on that thread). So the way the formatter writes a time is learnt once it is made (after Home is up),
// kept in storage, and a later start writes the time from it (`knowClock`), with no formatter.

const CLOCK: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };

/** Where the learnt way is kept (the page's storage). */
export const CLOCK_KEY = 'bingeit.clock';

/** The way a time is written: as 01:05 and as 13:05 are (any day). */
export interface Pattern {
  am: string;
  pm: string;
}

let formatter: Intl.DateTimeFormat | undefined;
let known: Pattern | undefined;
/** The last minute's text: a reading of the same minute is not formatted again. */
let last: { minute: number; text: string } | undefined;

const minuteOf = (date: Date) => date.getHours() * 60 + date.getMinutes();
const pad = (n: number) => String(n).padStart(2, '0');

/** Makes this thread's formatter, should it not have one yet. */
export function warmClock(): Intl.DateTimeFormat {
  formatter ??= new Intl.DateTimeFormat([], CLOCK);
  return formatter;
}

/**
 * `date` written as the pattern writes 01:05 and 13:05: the hour where it has 01 (or 1; 13 on a 24-hour clock),
 * the minute where it has 05, the rest as it has it (an AM or PM, the separator). Undefined where the pattern has
 * no such digits (another script's), or more than one of them.
 */
export function writeTime(pattern: Pattern, date: Date): string | undefined {
  const hours = date.getHours();
  const twelve = !pattern.pm.includes('13');
  const reading = hours < 12 ? pattern.am : pattern.pm;
  const hourToken = (twelve || hours < 12 ? /0?1(?!\d)/ : /13/).exec(reading)?.[0];
  const at = hourToken === undefined ? -1 : reading.indexOf(hourToken);
  const minuteAt = reading.indexOf('05');
  if (hourToken === undefined || minuteAt < 0 || reading.split(hourToken).length !== 2 || reading.split('05').length !== 2) return undefined;
  const hour = twelve ? hours % 12 || 12 : hours;
  const parts: Array<[number, number, string]> = [
    [at, hourToken.length, hourToken.length === 2 ? pad(hour) : String(hour)],
    [minuteAt, 2, pad(date.getMinutes())],
  ];
  parts.sort((a, b) => a[0] - b[0]);
  // (They cannot overlap: one starts with 0 or 1 and holds no 5, the other is 05.)
  const [first, second] = parts as [[number, number, string], [number, number, string]];
  return reading.slice(0, first[0]) + first[2] + reading.slice(first[0] + first[1], second[0]) + second[2] + reading.slice(second[0] + second[1]);
}

/** The time at `date`, as the clock writes it. */
export function clockText(date: Date): string {
  const minute = minuteOf(date);
  if (last?.minute !== minute) last = { minute, text: (known && writeTime(known, date)) ?? warmClock().format(date) };
  return last.text;
}

/** Times a learnt way is checked against before it is kept: around midnight, noon and the hours either side. */
const CHECKS = [0, 59, 9 * 60 + 30, 11 * 60 + 59, 12 * 60, 12 * 60 + 30, 13 * 60 + 5, 23 * 60 + 59].map((m) => new Date(2000, 0, 1, Math.floor(m / 60), m % 60));

/** The way `format` writes a time (this thread's formatter's unless given), as kept in storage (CLOCK_KEY):
 * empty where it cannot be written from a pattern (the formatter then always writes it). */
export function learnClock(format: (date: Date) => string = (date) => warmClock().format(date)): string {
  const pattern: Pattern = { am: format(new Date(2000, 0, 1, 1, 5)), pm: format(new Date(2000, 0, 1, 13, 5)) };
  return CHECKS.every((date) => writeTime(pattern, date) === format(date)) ? JSON.stringify(pattern) : '';
}

/** The way a time is written, as learnt before (CLOCK_KEY's value; nothing to know without one). */
export function knowClock(kept: string | undefined): void {
  if (!kept) return;
  try {
    const pattern = JSON.parse(kept) as Partial<Pattern>;
    if (typeof pattern.am === 'string' && typeof pattern.pm === 'string') known = { am: pattern.am, pm: pattern.pm };
  } catch {
    // Not a pattern: the formatter writes the time.
  }
}
