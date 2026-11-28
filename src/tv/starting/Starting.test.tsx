/** @jsxImportSource @solidtv/solid */
import { Config, type ElementNode } from '@solidtv/solid';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EngineStatus, RaceEntry } from '../../service/engine';
import { COLOR, TYPE } from '../../ui/design/tokens';
import { Keys, createKeyHub } from '../keys';
import { nodes, renderTv, sayLoaded, screenText, textNode } from '../testing/render';
import { lineY } from '../text';
import { SOFT_BLUR, SOFT_BOX, softBackdrop } from './backdrop';
import { Starting, type StartingProps } from './Starting';

const BACK = 10009, OK = 13;
const stats = { peers: 3, discovered: 9, verifiedPieces: 0, badPieces: 0, evictedPieces: 0, downloadedBytes: 0, downloadBps: 2 * 1048576, errors: 0 };
const racer = (id: string, extra: Partial<RaceEntry> = {}): RaceEntry => ({ id, label: `${id} version`, neededBps: 1e6, height: 1080, metadata: true, peers: 4, downloadBps: 2e6, ...extra });
const image = (url: string, hint?: object) => (hint ? `${url}#${JSON.stringify(hint)}` : url);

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

/** The screen, with an engine that answers each of `statuses` in turn (the last one from then on). */
function mount(statuses: EngineStatus[], over: Partial<StartingProps> = {}) {
  const status = vi.fn(() => Promise.resolve(statuses.length > 1 ? (statuses.shift() as EngineStatus) : (statuses[0] as EngineStatus)));
  const heard = { onReady: vi.fn(), onCancel: vi.fn(), prepare: vi.fn() };
  const [enabled, setEnabled] = createSignal(true);
  const keys = createKeyHub(() => 0);
  dispose = renderTv(() => (
    <Keys.Provider value={keys}>
      <Starting engine={{ status }} title="Sintel" image={image} enabled={enabled} {...heard} {...over} />
    </Keys.Provider>
  ));
  return { ...heard, status, setEnabled, press: (code: number) => keys.press(code, false) };
}

const coloured = (color: number) => nodes((node) => node.color === color);
/** Checks some of a node's properties. */
const is = (node: ElementNode | undefined, expected: Record<string, unknown>) => expect(Object.fromEntries(Object.keys(expected).map((key) => [key, (node as unknown as Record<string, unknown>)[key]]))).toEqual(expected);
const parent = (node: ElementNode): ElementNode => node.parent as ElementNode;

describe('the backdrop a title starts on', () => {
  it('is the catalogue\'s small file where there is one, blurred by the square root of two of its pixels, drawn larger than the screen about its middle', () => {
    // sqrt(6^2 - 4^2 / 4) / 4: what is left of 6 units once making it small and stretching it have blurred it.
    expect(SOFT_BLUR).toBe(1.414);
    expect(SOFT_BOX).toEqual({ x: -48, y: -27, w: 2016, h: 1134 });
    expect(softBackdrop('https://images.metahub.space/background/medium/tt1/img', image)).toBe('https://images.metahub.space/background/medium/tt1/img#{"size":[480,270],"blur":1.414}');
    expect(softBackdrop('b/1', image)).toBe('b/1#{"size":[480,270],"blur":1.414}');
    expect(softBackdrop(undefined, image)).toBeUndefined();
  });
});

describe('a title starting, on the WebGL screens', () => {
  it('shows the title\'s art, where it resumes and what is happening, then the first minutes downloading, and says when the film can play', async () => {
    const { onReady, prepare, status } = mount(
      [
        { phase: 'idle' },
        { phase: 'finding', id: 'x', stats },
        { phase: 'ready', id: 'x', name: 'Sintel.2010', stats, files: [], fileIndex: 5, fileLength: 1e9, bufferedBytes: 2 * 1048576 },
        { phase: 'ready', id: 'x', name: 'Sintel.2010', stats, files: [], fileIndex: 5, fileLength: 1e9, bufferedBytes: 8 * 1048576 },
      ],
      { logo: 'l/1', subtitle: 'S1:E1 · Pilot', backdrop: 'b/1', resumeAtMs: 600_000, label: '1080p · 2 GB' },
    );
    // Nothing has started yet: asked again half a second later. (By then, under test, every text has been
    // laid out once, at no size: what a test says of a text's size after that stays.)
    await vi.advanceTimersByTimeAsync(600);
    // The backdrop: readied while hidden, tinted to 0.4 of itself, under the shade from the left.
    const soft = 'b/1#{"size":[480,270],"blur":1.414}';
    expect(prepare).toHaveBeenCalledWith([soft]);
    const art = nodes((node) => node.src === soft)[0] as ElementNode;
    expect([art.x, art.y, art.w, art.h, art.color, art.alpha]).toEqual([-48, -27, 2016, 1134, COLOR.startDim, 0]);
    sayLoaded(art, 480, 270);
    expect(art.alpha).toBe(1);
    expect(nodes((node) => (node as { colorLeft?: number }).colorLeft === COLOR.startShadeLeft && (node as { colorRight?: number }).colorRight === COLOR.startShadeRight)).toHaveLength(1);
    // The logo 10 units under the top of the words; until it is there, the room it may take is kept.
    const logo = nodes((node) => node.src === 'l/1#{"fit":[480,100]}')[0] as ElementNode;
    expect([logo.x, logo.y]).toEqual([120, 210]);
    expect(textNode('S1:E1 · Pilot').y).toBe(lineY(TYPE.startEpisode, 324));
    expect(textNode('Resuming at 10:00').y).toBe(lineY(TYPE.startStatus, 403)); // 324 + 61 + 18
    sayLoaded(logo, 200, 60); // a smaller logo: everything under it moves up
    expect(textNode('S1:E1 · Pilot').y).toBe(lineY(TYPE.startEpisode, 284));
    sayLoaded(textNode('S1:E1 · Pilot'), 900, 122); // the episode's line wraps
    is(textNode('Resuming at 10:00'), { y: lineY(TYPE.startStatus, 424), color: COLOR.muted }); // 284 + 122 + 18
    is(textNode('Connecting to 1080p · 2 GB…'), { y: lineY(TYPE.startStatus, 480), color: COLOR.text });
    expect(textNode('3 peers · 2.0 MB/s').y).toBe(lineY(TYPE.startStatus, 536));
    // The first minutes: a bar of 640, centred in a row as tall as the figure after it, 44 under the line.
    await vi.advanceTimersByTimeAsync(400);
    expect(screenText()).toContain('Playing 1080p · 2 GB · downloading the first minutes');
    const track = coloured(COLOR.meterTrack)[0] as ElementNode;
    expect([track.x, track.y, track.w, track.h]).toEqual([120, 480 + 38 + 44 + 13, 640, 10]);
    is((track.children as ElementNode[])[0], { w: 160, color: COLOR.accent, borderRadius: [5, 0, 0, 5] });
    is(textNode('25%'), { x: 120 + 640 + 24, y: lineY(TYPE.startPercent, 562) });
    expect(textNode('3 peers · 2.0 MB/s').y).toBe(lineY(TYPE.startStatus, 562 + 36 + 18));
    expect(onReady).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(onReady).toHaveBeenCalledWith('x', 'Sintel.2010', 5);
    await vi.advanceTimersByTimeAsync(2000);
    expect(status).toHaveBeenCalledTimes(4); // nothing is asked once it can play
    // The line at the foot: the key's name on the words' baseline.
    expect(screenText()).not.toContain('White mark');
    const foot = parent(textNode(' cancels'));
    expect([foot.x, foot.y]).toEqual([120, 960]);
    is(parent(textNode('Back')), { marginTop: 2, color: COLOR.surface2 });
    expect(textNode(' cancels').marginTop).toBe(lineY(TYPE.startFoot, 0));
  });

  it('shows the versions racing: each with its peers, its speed and a meter against the speed it needs; then the winner', async () => {
    const long = 'Last played · 2160p · BluRay REMUX · 58.4 GB · 300 seeds';
    const nobody = { phase: 'racing' as const, id: 'race', candidates: [racer('a', { metadata: false, peers: 0, downloadBps: 0 }), racer('b', { metadata: false, peers: 0, downloadBps: 0, label: long })] };
    const { press, onCancel, setEnabled } = mount([
      nobody,
      nobody,
      { phase: 'racing', id: 'race', candidates: [racer('a', { downloadBps: 0.5e6, peers: 1 }), racer('b', { neededBps: 0, label: long })] },
      { phase: 'ready', id: 'b', name: 'B', stats, files: [], fileIndex: 0, fileLength: 1e9, bufferedBytes: 0 },
    ]);
    await vi.advanceTimersByTimeAsync(100);
    // No logo: the name 12 units under the top, one line of 76, then 18.
    expect(textNode('Sintel').y).toBe(lineY(TYPE.title, 212, 76, 76));
    expect(textNode('Connecting to people sharing it…').y).toBe(lineY(TYPE.startStatus, 306));
    const rows = () => coloured(COLOR.racer).map(parent);
    expect(rows().map((row) => [row.x, row.y, row.w, row.h])).toEqual([[120, 384, 1100, 64], [120, 462, 1100, 64]]); // 306 + 38 + 40; then 64 + 14
    // Each text's box is centred down its line, in its column.
    is(textNode('a version'), { x: 24, y: lineY(TYPE.racer, 384 + 15.5) - 384 });
    is(nodes((node) => (node as { text?: string }).text === '0 peers')[0], { x: 468, y: lineY(TYPE.racer, 384 + 15.5) - 384 });
    expect(nodes((node) => (node as { text?: string }).text === '0 KB/s')[0]?.x).toBe(612);
    await vi.advanceTimersByTimeAsync(500);
    sayLoaded(textNode(long), 420, 66); // a long name takes two lines of its column
    expect(textNode(long).y).toBe(lineY(TYPE.racer, 462 - 1) - 462);
    sayLoaded(textNode('Sintel'), 1000, 152); // and a long title two: everything moves down a line
    expect(rows().map((row) => row.y)).toEqual([460, 538]);
    expect(screenText()).toContain('White mark: the speed a version needs to play smoothly · ');
    await vi.advanceTimersByTimeAsync(400);
    expect(screenText()).toContain('Trying the best versions at once…');
    expect(screenText()).toContain('1 peer');
    // The meters: the fastest version or the highest need is four fifths of the scale. A version slower
    // than it needs is amber, and its white mark 8 units taller than the meter each way.
    const meters = coloured(COLOR.meterTrack);
    expect(meters.map((m) => [m.x, m.y, m.w, m.h])).toEqual([[786, 27, 290, 10], [786, 27, 290, 10]]);
    const [slow, mark] = meters[0]?.children as [ElementNode, ElementNode];
    is(slow, { w: Math.round((0.5 / 2.5) * 290), color: COLOR.warn });
    is(mark, { x: Math.round((1 / 2.5) * 290), y: -8, w: 3, h: 26, color: COLOR.meterMark });
    expect(meters[1]?.children).toHaveLength(1); // no speed it needs is known: no mark
    is((meters[1]?.children as ElementNode[])[0], { w: 232, color: COLOR.good });
    // The winner: lit, with a line around it; the other fades. Its figures go on live.
    await vi.advanceTimersByTimeAsync(500);
    const won = parent(coloured(COLOR.accentSoft)[0] as ElementNode);
    expect(won.y).toBe(538);
    expect(nodes((node) => (node as { border?: { color: number } }).border?.color === COLOR.accent)).toHaveLength(1);
    expect(rows().map((row) => row.alpha)).toEqual([0.35]);
    expect(screenText()).toContain('3 peers');
    expect(screenText()).toContain(`Playing ${long} · downloading the first minutes`);
    expect(screenText()).not.toContain('3 peers · 2.0 MB/s'); // the versions' lines say it
    // Back cancels, while the remote is this screen's.
    press(OK);
    setEnabled(false);
    press(BACK);
    expect(onCancel).not.toHaveBeenCalled();
    setEnabled(true);
    press(BACK);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('says so when it cannot start, however many lines that takes, and stops asking', async () => {
    const { status } = mount([{ phase: 'failed', id: 'x', error: 'This torrent has no video file' }]);
    await vi.advanceTimersByTimeAsync(600);
    is(textNode('This torrent has no video file'), { y: lineY(TYPE.startStatus, 306), color: COLOR.bad });
    is(textNode('Press Back to choose another version.'), { y: lineY(TYPE.startStatus, 306 + 38 + 18), color: COLOR.muted });
    sayLoaded(textNode('This torrent has no video file'), 1100, 76);
    expect(textNode('Press Back to choose another version.').y).toBe(lineY(TYPE.startStatus, 306 + 76 + 18));
    await vi.advanceTimersByTimeAsync(2000);
    expect(status).toHaveBeenCalledTimes(1);
    expect(coloured(COLOR.bg)).toHaveLength(1); // the page's colour under it all: no backdrop to show
    expect(nodes((node) => node.color === COLOR.startDim)).toHaveLength(0);
  });
});
