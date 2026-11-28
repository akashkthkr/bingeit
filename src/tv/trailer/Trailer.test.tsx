/** @jsxImportSource @solidtv/solid */
import { Config, type ElementNode } from '@solidtv/solid';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilmAsk, FilmStatus } from '../../shared/host-protocol';
import { COLOR, TYPE } from '../../ui/design/tokens';
import { TRAILER_CONTROLS_HIDE_MS } from '../../ui/title/trailer-state';
import { Keys, createKeyHub } from '../keys';
import { createRemoteFilm } from '../player/remote-film';
import { nodes, renderTv, screenText, textNode } from '../testing/render';
import { lineY } from '../text';
import { Trailer, type TrailerProps } from './Trailer';

const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
/** A trailer playing, half a minute into two. */
const PLAYING: Partial<FilmStatus> = { started: true, rolling: true, playing: true, duration: 120_000, position: 30_000 };

let dispose = () => {};
beforeEach(() => {
  vi.useFakeTimers();
  // What moves is set at once: the tests read where things end up.
  Config.animationsEnabled = false;
});
afterEach(() => {
  Config.animationsEnabled = true;
  dispose();
  vi.useRealTimers();
});

function mount(over: Partial<TrailerProps> = {}, first: Partial<FilmStatus> = PLAYING) {
  const asked: FilmAsk[] = [];
  const [status, setStatus] = createSignal<Partial<FilmStatus>>({});
  /** The page says more of the trailer: added to what it said before, as the worker's entry does. */
  const say = (more: Partial<FilmStatus>) => void setStatus({ ...status(), ...more });
  const [enabled, setEnabled] = createSignal(true);
  const heard = { onPlay: vi.fn(), onBack: vi.fn() };
  const keys = createKeyHub(() => 0);
  dispose = renderTv(() => (
    <Keys.Provider value={keys}>
      <Trailer film={createRemoteFilm(status, (ask) => asked.push(ask))} name="Dune" playLabel="Play the film" image={(url, hint) => (hint ? `${url}#${JSON.stringify(hint)}` : url)} enabled={enabled} {...heard} {...over} />
    </Keys.Provider>
  ));
  say(first);
  const press = (...codes: number[]) => codes.forEach((code) => keys.press(code, false));
  return { ...heard, asked, say, press, setEnabled };
}

const parent = (node: ElementNode, up = 1): ElementNode => (up === 0 ? node : parent(node.parent as ElementNode, up - 1));
const coloured = (color: number) => nodes((node) => node.color === color);
/** The controls: everything that fades with them. */
const overlay = () => parent(textNode('Trailer'));
const asks = (asked: FilmAsk[], what: FilmAsk['do']) => asked.filter((ask) => ask.do === what);
/** Whether anything drawn now says this (what has gone leaves the page a moment later than the screen). */
const says = (text: string) => nodes((node) => (node as { text?: string }).text === text).length > 0;

describe('the full trailer\'s interface on the WebGL screens', () => {
  it('says the trailer is loading until its picture shows; then draws the player\'s bars over it, which hide while it plays', async () => {
    const { say, press, asked, setEnabled, onBack } = mount({}, { playing: true });
    // A card in the middle: the spinner over its title, and no line under it.
    const card = coloured(COLOR.bufferingGround)[0] as ElementNode;
    expect([card.x, card.y, card.w, card.h]).toEqual([536, 436, 848, 209]);
    expect(textNode('Loading trailer…').y).toBe(lineY(TYPE.rowTitle, 567.5 - 435.5));
    expect(card.children).toHaveLength(2);
    expect(overlay().alpha).toBe(1);
    await vi.advanceTimersByTimeAsync(2 * TRAILER_CONTROLS_HIDE_MS);
    expect(overlay().alpha).toBe(1); // not playing yet: the controls stay
    say({ started: true, rolling: true, duration: 120_000, position: 30_000 });
    expect(coloured(COLOR.bufferingGround)).toHaveLength(0);
    // The player's own pieces, in their places: the name, "Trailer" under it, the bar (focus is on it), the times, the buttons.
    expect(textNode('Dune').y).toBe(lineY(TYPE.compactName, 64));
    expect(textNode('Trailer').y).toBe(lineY(TYPE.playerEpisode, 64 + 55 + 12));
    const bar = coloured(COLOR.barTrack)[0] as ElementNode;
    expect([bar.x, bar.y, bar.w, bar.h]).toEqual([120, 873, 1680, 12]);
    expect((bar.children as ElementNode[]).find((node) => node.color === COLOR.accent)?.w).toBe(0.25 * 1680);
    expect(coloured(COLOR.knobRing)[0]?.x).toBe(420 - 19);
    for (const text of ['0:30', '−', '1:30', 'Play the film', 'Watch again']) expect(screenText()).toContain(text);
    expect(textNode('0:30').y).toBe(lineY(TYPE.playerTime, 901));
    expect(parent(textNode('Play the film'), 2).y).toBe(956);
    expect(parent(textNode('Play the film')).color).toBe(COLOR.control);
    // The controls hide a while after it starts, and the page stops saying where the trailer is.
    await vi.advanceTimersByTimeAsync(TRAILER_CONTROLS_HIDE_MS);
    expect(overlay().alpha).toBe(0);
    expect(asks(asked, 'watch').at(-1)).toEqual({ do: 'watch', on: false });
    press(OK); // the first key only shows them
    expect(overlay().alpha).toBe(1);
    expect(asks(asked, 'watch').at(-1)).toEqual({ do: 'watch', on: true });
    expect(asks(asked, 'pause')).toHaveLength(0);
    setEnabled(false); // another screen is on top
    press(BACK);
    expect(onBack).not.toHaveBeenCalled();
    setEnabled(true);
    press(BACK);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('pauses and plays with OK: the pause mark while paused by the viewer, and the controls kept up', async () => {
    const { press, asked, say } = mount();
    press(OK);
    expect(asked.at(-1)).toEqual({ do: 'pause' });
    const mark = coloured(COLOR.pauseGround)[0] as ElementNode;
    expect([mark.x, mark.y, mark.w]).toEqual([890, 427, 140]);
    await vi.advanceTimersByTimeAsync(2 * TRAILER_CONTROLS_HIDE_MS);
    expect(overlay().alpha).toBe(1);
    press(OK);
    expect(asked.at(-1)).toEqual({ do: 'play' });
    expect(coloured(COLOR.pauseGround)).toHaveLength(0);
    // Played to its end: not playing, and no mark either.
    say({ playing: false, ended: true });
    expect(coloured(COLOR.pauseGround)).toHaveLength(0);
  });

  it('seeks in growing steps with a held key, with a mark and a bubble centred on the target; the knob stays there until the trailer is', async () => {
    const { press, asked, say } = mount({}, { ...PLAYING, position: 60_000 });
    for (let i = 0; i < 7; i++) press(RIGHT); // five steps of 5 s, then 10 s
    expect(coloured(COLOR.knobRing)).toHaveLength(0); // the mark instead of the knob
    const time = nodes((node) => (node as { text?: string }).text === '1:45');
    expect(time).toHaveLength(2); // in the bubble and under the bar
    const bubble = parent(time[0] as ElementNode);
    // As wide as its time and its padding (under test a character is half its size wide): centred on 105 of 120 s.
    expect([bubble.color, bubble.y, bubble.h, bubble.w]).toEqual([COLOR.bubble, 781, 70, 4 * 17 + 36]);
    expect(bubble.x).toBe(Math.round(120 + (105 / 120) * 1680 - 52));
    expect(screenText()).toContain('0:15'); // what is left, from the target
    // What is played stays where the trailer is until the seek lands.
    const played = () => (coloured(COLOR.barTrack)[0]?.children as ElementNode[]).find((node) => node.color === COLOR.accent)?.w;
    expect(played()).toBe(0.5 * 1680);
    await vi.advanceTimersByTimeAsync(700);
    expect(asked.at(-1)).toEqual({ do: 'seek', ms: 105_000 });
    expect(coloured(COLOR.bubble)).toHaveLength(0);
    // The knob is at the target, though the page has not said the trailer is there yet.
    expect(coloured(COLOR.knobRing)[0]?.x).toBe(Math.round((105 / 120) * 1680) - 19);
    expect(played()).toBe((105 / 120) * 1680);
    say({ seeks: 1, position: 104_000 });
    await vi.advanceTimersByTimeAsync(0);
    expect(coloured(COLOR.knobRing)[0]?.x).toBe(Math.round((104 / 120) * 1680) - 19);
    // OK lands a seek at once. Two in a row: the knob waits for the last.
    press(LEFT, OK);
    press(LEFT, OK);
    expect(asks(asked, 'seek').slice(1)).toEqual([{ do: 'seek', ms: 99_000 }, { do: 'seek', ms: 94_000 }]);
    say({ seeks: 2, position: 99_000 });
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).toContain('1:34');
    say({ seeks: 3, position: 94_500 });
    await vi.advanceTimersByTimeAsync(0);
    for (let i = 0; i < 40; i++) press(LEFT); // stops at the start
    press(OK);
    expect(asked.at(-1)).toEqual({ do: 'seek', ms: 0 });
  });

  it('plays the title or watches again from the buttons under the bar', () => {
    const { press, asked, onPlay } = mount({ logo: 'l/1' });
    expect(nodes((node) => node.src === 'l/1#{"fit":[360,70]}')).toHaveLength(1);
    press(DOWN);
    expect(coloured(COLOR.barTrack)[0]?.h).toBe(8); // focus has left the bar
    expect(parent(textNode('Play the film')).color).toBe(COLOR.text);
    press(RIGHT);
    expect(parent(textNode('Watch again')).color).toBe(COLOR.text);
    press(OK); // from its start, playing; focus back on the bar
    expect(asked.slice(-2)).toEqual([{ do: 'seek', ms: 0 }, { do: 'play' }]);
    expect(coloured(COLOR.barTrack)[0]?.h).toBe(12);
    press(DOWN, LEFT, OK);
    expect(onPlay).toHaveBeenCalledTimes(1);
    press(UP);
    expect(coloured(COLOR.barTrack)[0]?.h).toBe(12);
  });

  it('says so when YouTube lets none of the title\'s trailers play here; the title still plays from it', () => {
    const { press, onPlay, say } = mount({}, { error: 'unplayable', playing: true });
    const card = coloured(COLOR.bufferingGround)[0] as ElementNode;
    // No spinner: the title, and one line under it.
    expect([card.y, card.h, (card.children as ElementNode[]).length]).toEqual([463, 155, 2]);
    expect(textNode('This trailer can\'t play on the TV').y).toBe(lineY(TYPE.rowTitle, 498.5 - 462.5));
    expect(textNode('YouTube allows it only in its own app')).toMatchObject({ y: lineY(TYPE.playerSwarm, 551.5 - 462.5), color: COLOR.muted });
    expect(says('Loading trailer…')).toBe(false);
    // Nothing to show where it is: a bar at nothing, of no length.
    expect(coloured(COLOR.knobRing)[0]?.x).toBe(-19);
    press(DOWN, OK);
    expect(onPlay).toHaveBeenCalled();
    say({ error: undefined }); // another of its trailers after all
    expect([says('Loading trailer…'), says('This trailer can\'t play on the TV')]).toEqual([true, false]);
  });
});
