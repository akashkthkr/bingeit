import { describe, expect, it } from 'vitest';
import { KBD_HEIGHT, barLayout, bubbleLayout, bufferingLayout, cardLayout, cueBottom, cueLayout, episodeTextLines, episodesLayout, nextLayout, stripLayout, tint } from './layout';

// The numbers here are worked out by hand from the stylesheet (src/ui/styles.css, from "Player" on).
describe('where the player\'s parts sit', () => {
  it('hangs the bottom bar from the screen\'s foot: buttons, times, the bar, the engine\'s line, the shade', () => {
    // 1080 - 64 - 60; then 22 and a 33 unit line; then 16; a bar of 12; then 18 and a 30 unit line; then 220.
    expect(barLayout(true, true)).toEqual({ controls: 956, times: 901, barBottom: 885, barHeight: 12, bar: 873, swarm: 825, shade: 605 });
    expect(barLayout(false, false)).toMatchObject({ barHeight: 8, bar: 877, shade: 657 });
  });

  it('puts the bubble 34 units over the bar\'s foot, a line taller with a note', () => {
    expect(bubbleLayout(true)).toEqual({ top: 757, height: 94, time: 769, note: 815 });
    expect(bubbleLayout(false)).toMatchObject({ top: 781, height: 70 });
  });

  it('lifts a subtitle over the bar, and over the Audio & Subtitles strip', () => {
    expect([cueBottom(false, false), cueBottom(true, false), cueBottom(false, true), cueBottom(true, true)]).toEqual([120, 330, 498, 498]);
    expect(cueLayout('medium', 2, 120)).toEqual({ top: 838, height: 122, line: 55, first: 844 });
    expect(cueLayout('small', 1, 330)).toMatchObject({ top: 697, height: 53, line: 41 });
    expect(cueLayout('large', 1, 120).line).toBe(71);
  });

  it('centres the buffering card, taller once the engine has something to say', () => {
    expect(bufferingLayout(false)).toEqual({ x: 536, w: 848, top: 414.5, height: 251, spinner: 450.5, title: 546.5, live: 599.5, note: 599.5 });
    expect(bufferingLayout(true)).toMatchObject({ top: 393.5, height: 293, live: 578.5, note: 620.5 });
  });

  it('centres a card of any make: with no spinner and no line under its title, only its padding and the title', () => {
    // 36 + a 41 unit line + 36; with a spinner 76 and 20 more; each line under the title 12 and 30.
    expect(cardLayout(false, 0)).toEqual({ x: 536, w: 848, top: 483.5, height: 113, spinner: 519.5, title: 519.5, first: 572.5, line: 42 });
    expect(cardLayout(true, 0)).toMatchObject({ top: 435.5, height: 209, title: 567.5 });
    expect(cardLayout(false, 1)).toMatchObject({ top: 462.5, height: 155, title: 498.5, first: 551.5 });
  });

  it('builds the next-episode card up from 120 units over the foot', () => {
    expect(KBD_HEIGHT).toBe(28);
    // Under the picture: 18, a 30 unit line, 6, a 38 unit line, 14, the bar's 6; then the keys' line with its
    // own 14 above and the card's padding again all round it (18 above, 22 beside, 22 below); then 22.
    expect(nextLayout(1)).toEqual({ x: 1280, top: 504, height: 456, label: 258, name: 294, bar: 346, keys: 384, keysX: 44 });
    expect(nextLayout(2)).toMatchObject({ top: 466, height: 494, bar: 384, keys: 422 });
  });

  it('makes the episodes\' sheet as tall as its tallest episode, so it may start between rows', () => {
    expect(episodesLayout(0)).toEqual({ top: 631, height: 449, title: 671, strip: 732 });
    expect(episodesLayout(2)).toEqual({ top: 577.8125, height: 502.1875, title: 617.8125, strip: 678.8125 });
    const width = (text: string) => text.length * 10;
    expect([episodeTextLines(undefined, width), episodeTextLines('', width), episodeTextLines('Short', width), episodeTextLines('x'.repeat(41), width)]).toEqual([0, 0, 1, 2]);
  });

  it('shares the Audio & Subtitles strip between three columns, on whole pixels', () => {
    expect(stripLayout()).toEqual({ top: 606, title: 641, headings: 693, list: 737, columns: [{ x: 120, w: 533 }, { x: 693, w: 534 }, { x: 1267, w: 533 }] });
  });

  it('keeps a colour\'s hue at another opacity', () => {
    expect([tint(0x08080cff, 0.96), tint(0x000000ff, 0)]).toEqual([0x08080cf5, 0]);
  });
});
