import { describe, expect, it } from 'vitest';
import { cueAt, parseSubtitles } from './cues';

const SRT = '﻿1\r\n00:05:57,000 --> 00:05:58,235\r\nDamn it\r\n\r\n2\r\n00:07:00,529 --> 00:07:01,615\r\n<i>Turn</i> around.\r\nNow!\r\n\r\n';

describe('parseSubtitles', () => {
  it('reads SRT with a byte-order mark, CRLF lines, several lines per cue, and strips tags', () => {
    expect(parseSubtitles(SRT)).toEqual([
      { start: 357_000, end: 358_235, text: 'Damn it' },
      { start: 420_529, end: 421_615, text: 'Turn around.\nNow!' },
    ]);
  });

  it('reads WebVTT, with hours left out and cue settings after the times', () => {
    const vtt = 'WEBVTT\n\nNOTE a comment\n\n00:01.500 --> 00:02.000 align:start\nHi\n\nintro\n01:00:00.000 --> 01:00:01.250\n{\\an8}Top\n';
    expect(parseSubtitles(vtt)).toEqual([
      { start: 1500, end: 2000, text: 'Hi' },
      { start: 3_600_000, end: 3_601_250, text: 'Top' },
    ]);
  });

  it('skips broken blocks and empty cues, and sorts by start', () => {
    const messy = '1\n00:00:05,000 --> 00:00:06,000\nlater\n\n2\nnot a time\nx\n\n3\n00:00:01,000 --> 00:00:02,000\n\n\n4\n00:00:03,000 --> 00:00:04,000\nsooner\n';
    expect(parseSubtitles(messy).map((c) => c.text)).toEqual(['sooner', 'later']);
  });
});

describe('cueAt', () => {
  const cues = parseSubtitles(SRT);
  it('finds the cue showing at a time, or none between cues', () => {
    expect(cueAt(cues, 357_500)?.text).toBe('Damn it');
    expect(cueAt(cues, 420_529)?.text).toBe('Turn around.\nNow!');
    expect(cueAt(cues, 400_000)).toBeUndefined();
    expect(cueAt(cues, 0)).toBeUndefined();
    expect(cueAt(cues, 999_999)).toBeUndefined();
    expect(cueAt([], 5)).toBeUndefined();
  });
});
