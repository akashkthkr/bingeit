import { afterAll, describe, expect, it, vi } from 'vitest';
import { clockText, knowClock, learnClock, warmClock, writeTime } from './clock-text';

/** A formatter that counts what it is asked: made, and each reading formatted. */
const made = vi.fn();
const formatted = vi.fn();
class Counting {
  constructor(...args: unknown[]) {
    made(...args);
  }
  format(date?: Date | number) {
    formatted();
    const d = new Date(date ?? 0);
    return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}
const RealFormat = Intl.DateTimeFormat;
vi.stubGlobal('Intl', Object.create(Intl, { DateTimeFormat: { value: Counting } }));
afterAll(() => void vi.unstubAllGlobals());

const minutes = Array.from({ length: 24 * 60 }, (_, m) => new Date(2026, 10, 28, Math.floor(m / 60), m % 60));

describe('the clock\'s text', () => {
  it('formats with one formatter, made once, and a minute once', () => {
    expect(warmClock()).toBe(warmClock());
    expect(made).toHaveBeenCalledTimes(1);
    expect(made).toHaveBeenCalledWith([], { hour: '2-digit', minute: '2-digit' });
    expect(clockText(new Date(2026, 10, 28, 14, 5, 1))).toBe('14:05');
    expect(clockText(new Date(2026, 10, 28, 14, 5, 59))).toBe('14:05');
    expect(formatted).toHaveBeenCalledTimes(1);
    expect(clockText(new Date(2026, 10, 28, 14, 6))).toBe('14:06');
    expect(formatted).toHaveBeenCalledTimes(2);
  });

  it('writes every minute of the day as the TV\'s formatter does, from its pattern, in the usual locales', () => {
    for (const locale of ['en-US', 'en-GB', 'de-DE', 'fr-FR', 'es-ES', 'it-IT', 'nl-NL', 'pt-BR', 'ko-KR', 'ja-JP', 'zh-CN', 'hi-IN', 'tr-TR', 'pl-PL', 'sv-SE']) {
      const format = new RealFormat(locale, { hour: '2-digit', minute: '2-digit' });
      const kept = learnClock((date) => format.format(date));
      expect(kept, locale).not.toBe('');
      const pattern = JSON.parse(kept);
      for (const date of minutes) expect(writeTime(pattern, date), `${locale} ${date.toTimeString()}`).toBe(format.format(date));
    }
  });

  it('keeps no pattern where the time cannot be written from one, and none for odd patterns', () => {
    const arabic = new RealFormat('ar-EG', { hour: '2-digit', minute: '2-digit' });
    expect(learnClock((date) => arabic.format(date))).toBe('');
    expect(writeTime({ am: '01:05:01', pm: '13:05' }, new Date(2000, 0, 1, 1, 5))).toBeUndefined(); // two 01s
    expect(writeTime({ am: 'x', pm: 'y' }, new Date(2000, 0, 1, 1, 5))).toBeUndefined();
    expect(writeTime({ am: '01:15', pm: '13:15' }, new Date(2000, 0, 1, 1, 5))).toBeUndefined(); // no 05
    expect(writeTime({ am: '0105', pm: '1305' }, new Date(2000, 0, 1, 9, 30))).toBeUndefined(); // run together: whose 1?
    expect(writeTime({ am: '01h05', pm: '13h05' }, new Date(2000, 0, 1, 15, 30))).toBe('15h30');
    expect(writeTime({ am: '05 past 01', pm: '05 past 13' }, new Date(2000, 0, 1, 14, 7))).toBe('07 past 14'); // minute first
    expect(writeTime({ am: '1051', pm: '13 05' }, new Date(2000, 0, 1, 9, 30))).toBeUndefined(); // two 1s
  });

  it('writes the time from the pattern learnt before, with no formatter, once it knows it', () => {
    formatted.mockClear();
    knowClock(undefined);
    knowClock('not json');
    knowClock('{"am":1}');
    expect(clockText(new Date(2026, 10, 28, 9, 30))).toBe('9:30'); // still the formatter
    expect(formatted).toHaveBeenCalledTimes(1);
    knowClock(JSON.stringify({ am: '01:05 AM', pm: '01:05 PM' }));
    expect(clockText(new Date(2026, 10, 28, 21, 7))).toBe('09:07 PM');
    expect(formatted).toHaveBeenCalledTimes(1);
    expect(learnClock()).toBe(JSON.stringify({ am: '1:05', pm: '13:05' })); // this thread's own (here: the counting one)
  });
});
