import { afterAll, describe, expect, it, vi } from 'vitest';
import { clockText, knowClock, readClock, warmClock } from './clock-text';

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
vi.stubGlobal('Intl', Object.create(Intl, { DateTimeFormat: { value: Counting } }));
afterAll(() => void vi.unstubAllGlobals());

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

  it('shows another thread\'s reading for its minute, and its own after', () => {
    expect(readClock(new Date(2026, 10, 28, 9, 30))).toEqual({ minute: 9 * 60 + 30, text: '9:30' });
    knowClock({ minute: 9 * 60 + 31, text: 'the page\'s' });
    expect(clockText(new Date(2026, 10, 28, 9, 31, 20))).toBe('the page\'s');
    expect(clockText(new Date(2026, 10, 28, 9, 32))).toBe('9:32');
    expect(readClock().text).toMatch(/\d/); // now
  });
});
