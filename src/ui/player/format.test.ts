import { describe, expect, it } from 'vitest';
import { formatSpeed, formatTime } from './format';

describe('formatTime', () => {
  it('shows m:ss under an hour and h:mm:ss above', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65_400)).toBe('1:05');
    expect(formatTime(3_723_000)).toBe('1:02:03');
    expect(formatTime(-5)).toBe('0:00');
  });
});

describe('formatSpeed', () => {
  it('shows MB/s from one megabyte up, KB/s below', () => {
    expect(formatSpeed(4.2 * 1048576)).toBe('4.2 MB/s');
    expect(formatSpeed(820 * 1024)).toBe('820 KB/s');
    expect(formatSpeed(0)).toBe('0 KB/s');
  });
});
