import { describe, expect, it, vi } from 'vitest';
import { SCRIPT_MAX_MS, SCRIPT_STILL_MS, loadWhenStill } from './later-script';

describe('loadWhenStill', () => {
  it('reads the script once the remote has been still, once', () => {
    vi.useFakeTimers();
    document.head.innerHTML = '';
    loadWhenStill(document, 'later.js');
    vi.advanceTimersByTime(SCRIPT_STILL_MS - 100);
    document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 39 })); // a key: wait again
    vi.advanceTimersByTime(SCRIPT_STILL_MS - 100);
    expect(document.head.querySelectorAll('script')).toHaveLength(0);
    vi.advanceTimersByTime(200);
    expect([...document.head.querySelectorAll('script')].map((s) => s.getAttribute('src'))).toEqual(['later.js']);
    vi.advanceTimersByTime(SCRIPT_MAX_MS);
    document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 39 })); // no longer heard
    vi.advanceTimersByTime(SCRIPT_MAX_MS);
    expect(document.head.querySelectorAll('script')).toHaveLength(1);
    vi.useRealTimers();
  });

  it('puts what the script needs in the page just before it is asked for, once', () => {
    vi.useFakeTimers();
    document.head.innerHTML = '';
    const scriptsBefore: number[] = [];
    loadWhenStill(document, 'later.js', () => scriptsBefore.push(document.head.querySelectorAll('script').length));
    vi.advanceTimersByTime(SCRIPT_MAX_MS * 2);
    expect(scriptsBefore).toEqual([0]);
    expect(document.head.querySelectorAll('script')).toHaveLength(1);
    vi.useRealTimers();
  });

  it('reads it after SCRIPT_MAX_MS at the latest, however busy the remote', () => {
    vi.useFakeTimers();
    document.head.innerHTML = '';
    loadWhenStill(document, 'later.js');
    for (let t = 0; t < SCRIPT_MAX_MS; t += 500) {
      document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 39 }));
      vi.advanceTimersByTime(500);
    }
    expect(document.head.querySelectorAll('script')).toHaveLength(1);
    vi.useRealTimers();
  });
});
