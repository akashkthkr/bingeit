import { describe, expect, it } from 'vitest';
import { footLayout, headLayout, progressLayout, racerColumns } from './layout';

describe('where the parts of the starting screen sit', () => {
  it('puts the head 200 units down: a logo or a name, the episode, then the first line of what is happening', () => {
    // A name of one line: 12 above it, 76 tall, 18 under it (the episode's own 8 falls into them).
    expect(headLayout({ logoHeight: undefined, nameLines: 1, episodeLines: 0 })).toEqual({ head: 212, episode: 306, status: 306 });
    expect(headLayout({ logoHeight: undefined, nameLines: 2, episodeLines: 1 })).toEqual({ head: 212, episode: 382, status: 382 + 61 + 18 });
    // A logo: 10 above it and 14 under it, into which the episode's 8 falls; a line of what is happening
    // has 18 above it, which the logo's 14 falls into.
    expect(headLayout({ logoHeight: 100, nameLines: 1, episodeLines: 0 })).toEqual({ head: 210, episode: 324, status: 328 });
    expect(headLayout({ logoHeight: 100, nameLines: 1, episodeLines: 2 })).toEqual({ head: 210, episode: 324, status: 324 + 122 + 18 });
  });

  it('stacks what is happening under it: each line 38 tall and 18 after the last, the versions 40 after, the bar 44', () => {
    expect(progressLayout(328, { resume: false, racers: 0, bar: false })).toEqual({ resume: 328, now: 328, racers: 406, bar: 410, barRow: 36, live: 384 });
    expect(progressLayout(328, { resume: true, racers: 1, bar: true })).toEqual({ resume: 328, now: 384, racers: 462, bar: 466, barRow: 36, live: 520 });
    // Three versions: 64 each and 14 between them; then the bar, 44 under the last.
    expect(progressLayout(306, { resume: false, racers: 3, bar: true })).toEqual({ resume: 306, now: 306, racers: 384, bar: 384 + 220 + 44, barRow: 36, live: 384 + 220 + 44 + 36 + 18 });
  });

  it('gives a racing version its columns: 420, 120 and 150 wide, 24 apart, the meter in what is left of 1100', () => {
    expect(racerColumns()).toEqual({ name: 24, peers: 468, speed: 612, meter: 786, meterWidth: 290 });
  });

  it('ends the line at the foot 90 units above the screen\'s: 30 tall, the key\'s box 2 units into it', () => {
    expect(footLayout()).toEqual({ words: 960, kbd: 962 });
  });
});
