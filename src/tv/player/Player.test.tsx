/** @jsxImportSource @solidtv/solid */
import { Config, type ElementNode } from '@solidtv/solid';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Episode } from '../../shared/catalog/catalog';
import type { FilmAsk, FilmStatus, SheetAnswer, SheetAsk } from '../../shared/host-protocol';
import { COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import type { VersionOption } from '../../ui/title/model';
import { Keys, createKeyHub } from '../keys';
import { nodes, renderTv, sayLoaded, screenText, textNode } from '../testing/render';
import { lineY } from '../text';
import { Player, type PlayerProps } from './Player';
import { createRemoteFilm } from './remote-film';

const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009, PLAY = 415, PAUSE = 19, STOP = 413, FORWARD = 417, REWIND = 412, PLAY_PAUSE = 10252;
const ep = (season: number, episode: number, extra: Partial<Episode> = {}): Episode => ({ id: `tt2:${season}:${episode}`, season, episode, name: `Ep ${episode}`, ...extra });
const episodes = [ep(1, 1, { thumbnail: 'still/1', overview: 'A first episode whose text runs on to a second line under its still' }), ep(1, 2), ep(1, 3, { overview: 'Short' }), ep(2, 1), ep(0, 1)];
const swarm = { peers: 4, discovered: 300, downloadBps: 3 * 1048576 };
/** A film that plays, a minute and five seconds into ten minutes. */
const ROLLING: Partial<FilmStatus> = { started: true, rolling: true, playing: true, duration: 600_000, position: 65_000 };

let dispose = () => {};
beforeEach(() => {
  vi.useFakeTimers();
  // What moves is set at once: the tests read where things end up.
  Config.animationsEnabled = false;
});
afterEach(() => {
  Config.animationsEnabled = true;
  dispose();
  vi.advanceTimersByTime(100);
  vi.useRealTimers();
});

function mount(over: Partial<PlayerProps> = {}, first: Partial<FilmStatus> = ROLLING) {
  const asked: FilmAsk[] = [];
  const [status, setStatus] = createSignal<Partial<FilmStatus>>({});
  /** The page says more of the film: added to what it said before, as the worker's entry does. */
  const say = (more: Partial<FilmStatus>) => void setStatus({ ...status(), ...more });
  const sheets: SheetAsk[] = [];
  let answer: (answer: SheetAnswer | undefined) => void = () => {};
  const [enabled, setEnabled] = createSignal(true);
  const heard = { onClose: vi.fn(), onEpisode: vi.fn(), onVersion: vi.fn(), onSeekHint: vi.fn(), report: vi.fn() };
  const keys = createKeyHub(() => 0);
  dispose = renderTv(() => (
    <Keys.Provider value={keys}>
      <Player
        film={createRemoteFilm(status, (ask) => asked.push(ask))}
        title="Dune"
        image={(url, hint) => (hint ? `${url}#${JSON.stringify(hint)}` : url)}
        enabled={enabled}
        ask={(sheet) => (sheets.push(sheet), new Promise((resolve) => (answer = resolve)))}
        {...heard}
        {...over}
      />
    </Keys.Provider>
  ));
  say(first);
  const press = (...codes: number[]) => codes.forEach((code) => keys.press(code, false));
  const pick = async (picked: number | undefined) => {
    answer(picked === undefined ? undefined : { picked });
    await vi.advanceTimersByTimeAsync(0);
  };
  return { ...heard, asked, say, sheets, press, pick, setEnabled };
}

const parent = (node: ElementNode, up = 1): ElementNode => (up === 0 ? node : parent(node.parent as ElementNode, up - 1));
const texts = (text: string) => nodes((node) => (node as { text?: string }).text === text);
const coloured = (color: number) => nodes((node) => node.color === color);
/** The bars: everything that fades with them. (Until the picture moves, the name is also in the art under them.) */
const overlay = () => parent(texts('Dune').at(-1) as ElementNode);
const asks = (asked: FilmAsk[], what: FilmAsk['do']) => asked.filter((ask) => ask.do === what);
/** Whether anything drawn now says this (what has gone leaves the page a moment later than the screen). */
const says = (part: string) => nodes((node) => String((node as { text?: string }).text ?? '').includes(part)).length > 0;

describe('the player\'s interface on the WebGL screens', () => {
  it('draws nothing over the film until the picture moves; then the bars, which hide a while after the last key', async () => {
    const { say, press, asked, setEnabled, onClose } = mount({}, {});
    expect(overlay().alpha).toBe(0);
    say({ started: true, playing: true, duration: 600_000 });
    expect(overlay().alpha).toBe(0); // open, not moving yet
    press(DOWN); // nothing under the bar to go to before then
    say({ rolling: true, position: 65_000 });
    expect(overlay().alpha).toBe(1);
    for (const text of ['Dune', '1:05', '−', '8:55', 'Audio & Subtitles']) expect(screenText()).toContain(text);
    // The name starts at the top bar's padding; the times sit under the bar, the bar at its focused height.
    expect(textNode('Dune').y).toBe(lineY(TYPE.compactName, 64));
    expect(textNode('1:05').y).toBe(lineY(TYPE.playerTime, 901));
    const bar = coloured(COLOR.barTrack)[0] as ElementNode;
    expect([bar.x, bar.y, bar.w, bar.h]).toEqual([120, 873, 1680, 12]);
    const played = (bar.children as ElementNode[]).find((node) => node.color === COLOR.accent) as ElementNode;
    expect(played.w).toBe((65 / 600) * 1680);
    const ring = coloured(COLOR.knobRing)[0] as ElementNode;
    expect([ring.x, ring.y, ring.w]).toEqual([182 - 19, (12 - 38) / 2, 38]);
    expect(parent(textNode('Audio & Subtitles'), 2).y).toBe(956);
    await vi.advanceTimersByTimeAsync(4_500);
    expect(overlay().alpha).toBe(0);
    expect(asks(asked, 'watch').at(-1)).toEqual({ do: 'watch', on: false }); // the page stops saying where the film is
    press(65); // any key, even one that is no action of the app's
    expect(overlay().alpha).toBe(1);
    expect(asks(asked, 'watch').at(-1)).toEqual({ do: 'watch', on: true });
    setEnabled(false); // another screen is on top
    press(BACK);
    expect(onClose).not.toHaveBeenCalled();
    setEnabled(true);
    press(BACK, STOP);
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('pauses and plays, with the pause mark while paused and the bars kept up', async () => {
    const { press, asked } = mount();
    press(PLAY); // already playing
    expect(asks(asked, 'play')).toHaveLength(0);
    press(OK);
    expect(asked.at(-1)).toEqual({ do: 'pause' });
    const mark = coloured(COLOR.pauseGround)[0] as ElementNode;
    expect([mark.x, mark.y, mark.w]).toEqual([890, 427, 140]); // centred across, at 46% down: 496.8 - 70, on the nearest row
    expect((mark.children as ElementNode[])[0]).toMatchObject({ x: 38, y: 38, w: 64 });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(overlay().alpha).toBe(1);
    press(PAUSE); // already paused
    press(PLAY);
    expect(asks(asked, 'play')).toHaveLength(1);
    expect(coloured(COLOR.pauseGround)).toHaveLength(0);
    press(PAUSE, PLAY_PAUSE);
    expect([asks(asked, 'pause'), asks(asked, 'play')].map((list) => list.length)).toEqual([2, 2]);
  });

  it('adds up skips into one seek, with a mark and a bubble at the target until the film is there', async () => {
    const { press, asked, say, onSeekHint } = mount({ downloads: true });
    say({ cached: [[0, 0.5]] });
    press(RIGHT, FORWARD);
    expect(screenText()).toContain('1:25');
    expect(coloured(COLOR.knobRing)).toHaveLength(0); // the mark instead of the knob
    const ghost = (coloured(COLOR.barTrack)[0]?.children as ElementNode[]).find((node) => node.w === SIZE.ghostWidth) as ElementNode;
    expect([ghost.x, ghost.y, ghost.h]).toEqual([Math.round((85 / 600) * 1680) - 2, -6, 24]);
    // The bubble: 34 units over the bar's foot, as wide as its longer line, sliding with the target.
    const time = texts('1:25')[0] as ElementNode;
    const bubble = parent(time);
    expect(textNode('Downloaded · plays instantly').color).toBe(COLOR.good);
    sayLoaded(time, 80, 46);
    sayLoaded(textNode('Downloaded · plays instantly'), 240, 24);
    expect([bubble.y, bubble.h, bubble.w, bubble.x]).toEqual([757, 94, 276, Math.round(120 + (85 / 600) * (1680 - 276))]);
    expect(time.y).toBe(lineY(TYPE.scrubTime, 769) - 757);
    expect(asks(asked, 'seek')).toHaveLength(0);
    expect(onSeekHint).toHaveBeenCalledTimes(1); // the engine hears where it is heading at once
    await vi.advanceTimersByTimeAsync(800);
    expect(asks(asked, 'seek')).toEqual([{ do: 'seek', ms: 85_000 }]);
    expect(onSeekHint).toHaveBeenLastCalledWith(85 / 600);
    say({ seeks: 1, position: 85_000 });
    await vi.advanceTimersByTimeAsync(0);
    expect(coloured(COLOR.bubble)).toHaveLength(0);
    expect(screenText()).toContain('1:25');
    // Back past what is downloaded: the bubble says so. And all the way back: the bubble stays at 0:00.
    say({ position: 400_000 });
    press(LEFT);
    expect(textNode('Not downloaded yet · starts in a moment').color).toBe(COLOR.warn);
    say({ position: 5_000 });
    press(REWIND);
    await vi.advanceTimersByTimeAsync(800);
    say({ seeks: 2, position: 390_000 });
    await vi.advanceTimersByTimeAsync(0);
    say({ position: 5_000 });
    press(LEFT);
    expect(coloured(COLOR.bubble)).toHaveLength(1);
    expect(texts('0:00')).toHaveLength(2); // in the bubble and under the bar
  });

  it('leaves the bubble\'s note out for a film that does not download, and seeks in nothing before the film opens', () => {
    const { press, asked, say } = mount({}, { playing: true });
    press(RIGHT);
    expect(coloured(COLOR.bubble)).toHaveLength(0);
    say(ROLLING);
    press(RIGHT);
    const bubble = coloured(COLOR.bubble)[0] as ElementNode;
    expect([bubble.y, bubble.h]).toEqual([781, 70]);
    expect(says('Downloaded')).toBe(false);
    expect(asked.filter((ask) => ask.do === 'seek')).toHaveLength(0);
  });

  it('shows the engine\'s line and what is downloaded on the bar, while the engine has something to say', () => {
    const { say, press } = mount({ versionLabel: '1080p · BluRay' });
    expect(coloured(COLOR.barCached)).toHaveLength(0);
    expect(coloured(tintOf(COLOR.playerShade, 0.85))[0]?.y).toBe(873 - 220 + (1080 - 653) * 0.45); // the shade rises from above the bar
    say({ swarm, cached: [[0, 0.25], [0.5, 0.75]], ahead: 90_000 });
    for (const text of ['●', ' 1:30 downloaded ahead', '3.0 MB/s', '4 peers', '1080p · BluRay']) expect(texts(text)).toHaveLength(1);
    expect([textNode('●').color, textNode(' 1:30 downloaded ahead').color, textNode('4 peers').color]).toEqual([COLOR.good, COLOR.good, COLOR.playerSwarm]);
    expect(parent(textNode('4 peers')).y).toBe(lineY(TYPE.playerSwarm, 825));
    expect(coloured(tintOf(COLOR.playerShade, 0.85))[0]?.y).toBe(605 + (1080 - 605) * 0.45); // and now from above the engine's line
    expect(coloured(COLOR.barCached).map((part) => [part.x, part.w])).toEqual([[0, 420], [840, 420]]);
    say({ swarm: { ...swarm, peers: 1 }, cached: [[0, 0.5]], ahead: 30_000 });
    expect([textNode('●').color, textNode('1 peer').color]).toEqual([COLOR.playerSwarm, COLOR.playerSwarm]);
    expect(coloured(COLOR.barCached).map((part) => part.w)).toEqual([840]);
    say({ ahead: undefined });
    expect(texts('●')).toHaveLength(0);
    press(DOWN); // focus under the bar: it thins, and what is above it follows
    expect(coloured(COLOR.barTrack)[0]).toMatchObject({ y: 877, h: 8 });
    expect(parent(textNode('1 peer')).y).toBe(lineY(TYPE.playerSwarm, 829));
  });

  it('shows the title\'s logo, and the episode\'s line under it once the logo is laid out', () => {
    mount({ logo: 'l/1', subtitle: 'S1:E2 · Ep 2' });
    expect(texts('Dune')).toHaveLength(0);
    expect(texts('S1:E2 · Ep 2')).toHaveLength(0);
    const logo = nodes((node) => String(node.src ?? '').startsWith('l/1'))[0] as ElementNode;
    expect([logo.src, logo.x, logo.y]).toEqual(['l/1#{"fit":[360,70]}', 120, 64]);
    sayLoaded(logo, 300, 70); // held to its box's height: a hair short of it on the page
    expect(textNode('S1:E2 · Ep 2')).toMatchObject({ y: lineY(TYPE.playerEpisode, 64 + 70 - 1 / 64 + 12), color: COLOR.playerText });
  });

  it('puts the episode\'s line under the name when the title has no logo', () => {
    mount({ subtitle: 'S1:E2 · Ep 2' });
    expect(textNode('S1:E2 · Ep 2').y).toBe(lineY(TYPE.playerEpisode, 64 + 55 + 12));
  });

  it('stands the title\'s art in the film\'s place until the picture moves: the picture the title started on', () => {
    const prepare = vi.fn();
    const { say } = mount({ logo: 'l/1', subtitle: 'S1:E2 · Ep 2', backdrop: 'b/1', prepare }, {});
    const soft = 'b/1#{"size":[480,270],"blur":1.414}';
    const art = () => nodes((node) => node.src === soft);
    expect(prepare).toHaveBeenCalledWith([soft]);
    expect([art()[0]?.x, art()[0]?.y, art()[0]?.w, art()[0]?.color]).toEqual([-48, -27, 2016, COLOR.startDim]);
    // Under the logo (until it is there, the room it may take: 100, a hair less) and the episode's line.
    const top = 210 + 100 - 1 / 64 + 14 + 61 + 18;
    expect(textNode('Starting playback…')).toMatchObject({ x: 120, y: lineY(TYPE.startStatus, top), color: COLOR.text });
    expect(says('peers')).toBe(false); // the engine has said nothing yet
    say({ swarm });
    expect(textNode('4 peers · 3.0 MB/s')).toMatchObject({ y: lineY(TYPE.startStatus, top + 38 + 18), color: COLOR.muted });
    say({ started: true, playing: true, duration: 600_000 });
    expect(says('Starting playback…')).toBe(true); // open, not moving yet
    say({ rolling: true, position: 0 });
    expect([says('Starting playback…'), art().length]).toEqual([false, 0]);
  });

  it('says why a film cannot be played, in the middle of a dark ground, instead of the art', async () => {
    const { say, press, onClose } = mount({}, {});
    const why = 'The stream could not be opened';
    say({ error: why });
    expect(says('Starting playback…')).toBe(false);
    const ground = coloured(COLOR.errorGround)[0] as ElementNode;
    expect([ground.w, ground.h]).toEqual([1920, 1080]);
    // A column centred down the screen: a 77 unit title, 20 and 12, the reason's 44, 12, and 44 more.
    expect(textNode('This video can\'t be played')).toMatchObject({ x: 160, y: lineY(TYPE.errorTitle, 435.5), color: COLOR.text });
    expect(textNode(why)).toMatchObject({ x: 160, y: lineY(TYPE.message, 435.5 + 109), color: COLOR.muted });
    expect(textNode('Press Back to return.').y).toBe(lineY(TYPE.message, 435.5 + 109 + 56));
    await vi.advanceTimersByTimeAsync(600);
    sayLoaded(textNode(why), 1600, 88); // a reason of two lines: the column is a line taller
    expect(textNode('This video can\'t be played').y).toBe(lineY(TYPE.errorTitle, 413.5));
    expect(textNode('Press Back to return.').y).toBe(lineY(TYPE.message, 413.5 + 109 + 88 + 12));
    press(BACK);
    expect(onClose).toHaveBeenCalled();
  });

  it('says that the film waits for more of itself, with what the engine is doing once it has said', () => {
    const { say } = mount();
    expect(says('Buffering…')).toBe(false);
    say({ buffering: true });
    const card = coloured(COLOR.bufferingGround)[0] as ElementNode;
    expect([card.x, card.y, card.w, card.h]).toEqual([536, 415, 848, 251]);
    expect(textNode('Keeps playing as soon as enough is here').y).toBe(lineY(TYPE.playerSwarm, 599.5 - 414.5));
    expect((card.children as ElementNode[])[0]).toMatchObject({ x: (848 - 76) / 2, y: 36, w: 76 }); // the spinner
    say({ swarm });
    expect([card.y, card.h]).toEqual([394, 293]);
    expect(textNode('4 peers · 3.0 MB/s').y).toBe(lineY(TYPE.playerSwarm, 578.5 - 393.5));
    expect(textNode('Keeps playing as soon as enough is here').y).toBe(lineY(TYPE.playerSwarm, 620.5 - 393.5));
    say({ buffering: false });
    expect(says('Buffering…')).toBe(false);
  });

  it('draws a subtitle\'s lines on a ground as wide as the longest, clear of the bar while it shows', async () => {
    const { say } = mount();
    say({ subtitles: ['English'], subtitle: 0, cue: 'Line one\nLine two' });
    const [one, two] = [textNode('Line one'), textNode('Line two')];
    const ground = parent(one);
    expect(ground.color).toBe(COLOR.cueGround);
    expect([ground.y, ground.h]).toEqual([1080 - 330 - 122, 122]);
    expect([one.y, two.y]).toEqual([lineY(TYPE.cueMedium, 6), lineY(TYPE.cueMedium, 6 + 55)]);
    sayLoaded(one, 300, 55);
    sayLoaded(two, 401, 55);
    expect([ground.w, ground.x]).toEqual([433, Math.round((1920 - 433) / 2)]);
    await vi.advanceTimersByTimeAsync(4_500); // the bars go: it drops to its usual place
    expect(ground.y).toBe(1080 - 120 - 122);
    say({ cue: undefined });
    expect(coloured(COLOR.cueGround)).toHaveLength(0);
    say({ cue: 'Hello' });
    expect(parent(textNode('Hello')).h).toBe(55 + 12);
  });

  it('turns subtitles off and on with Up, and says so at the top', async () => {
    const { say, press, asked } = mount();
    press(UP);
    const none = textNode('No subtitles found');
    expect([parent(none, 2).y, none.y, none.x]).toEqual([80, lineY(TYPE.toast, 18), 30]);
    sayLoaded(none, 220, 33);
    expect([parent(none, 2).x, (parent(none).children as ElementNode[])[0]?.w, (parent(none).children as ElementNode[])[0]?.h]).toEqual([(1920 - 280) / 2, 280, 69]);
    await vi.advanceTimersByTimeAsync(2_100);
    expect(says('No subtitles found')).toBe(false);
    say({ subtitles: ['English · BluRay', 'French'], subtitle: 1 });
    press(UP);
    expect(asked.at(-1)).toEqual({ do: 'subtitle', choice: 'off' });
    expect(screenText()).toContain('Subtitles off');
    say({ subtitle: 'off' });
    press(UP); // the one last shown
    expect(asked.at(-1)).toEqual({ do: 'subtitle', choice: 1 });
    expect(screenText()).toContain('Subtitles: French');
    say({ subtitleFailures: 1 });
    expect(screenText()).toContain('These subtitles could not be loaded');
  });
});

/** A colour at another opacity, as the shades are made. */
const tintOf = (rgba: number, alpha: number) => ((rgba & 0xffffff00) | Math.round(alpha * 255)) >>> 0;

describe('the player\'s buttons, episodes, next episode and versions on the WebGL screens', () => {
  const series = { episodes: () => episodes, currentEpisode: 'tt2:1:2', backdrop: 'b/1' };
  const options: VersionOption[] = [
    { value: { kind: 'auto' }, label: 'Best automatically', sub: 'Tries the top versions' },
    { value: { kind: 'torrent', stream: { infoHash: 'a', quality: '720p', height: 720, seeds: 9, release: 'R' } }, label: '720p', detail: '9 sharing' },
    { value: { kind: 'torrent', stream: { infoHash: 'b', quality: '1080p', height: 1080, seeds: 9, release: 'R', audio: 'dts' } }, label: '1080p', off: 'DTS sound: this TV plays it silently' },
  ];
  const button = (label: string) => parent(textNode(label));

  it('offers what a series has under the bar, and moves along it', () => {
    const { press, onEpisode, asked } = mount({ ...series, versions: () => Promise.resolve([]), versionLabel: '1080p · BluRay' });
    for (const text of ['Audio & Subtitles', 'Episodes', 'Next episode', 'Version', '· 1080p']) expect(texts(text)).toHaveLength(1);
    expect([button('Audio & Subtitles').color, button('Audio & Subtitles').h]).toEqual([COLOR.control, 60]);
    press(DOWN);
    expect([button('Audio & Subtitles').color, button('Audio & Subtitles').scale, textNode('Audio & Subtitles').color]).toEqual([COLOR.text, 1.05, COLOR.onLight]);
    press(LEFT, RIGHT, RIGHT, RIGHT, RIGHT); // stops at the end
    expect([button('Version').color, textNode('· 1080p').color, button('Audio & Subtitles').scale]).toEqual([COLOR.text, COLOR.onLight, 1]);
    press(PLAY, DOWN); // no use here
    press(LEFT, OK); // Next episode
    expect(onEpisode).toHaveBeenCalledWith(episodes[2]);
    press(UP, OK); // the bar again: pause
    expect(asked.at(-1)).toEqual({ do: 'pause' });
  });

  it('shows only Audio & Subtitles for a film', () => {
    mount({ onEpisode: undefined, onVersion: () => {} });
    expect(texts('Episodes').length + texts('Next episode').length + texts('Version').length).toBe(0);
  });

  it('opens the season\'s episodes in a sheet from the foot, as tall as its tallest episode', () => {
    const { press, onEpisode, onClose } = mount(series);
    press(DOWN, RIGHT, OK);
    expect(overlay().alpha).toBe(0); // the sheet only
    // Two lines of text under the first still: 502.1875 tall, so its parts start between rows.
    expect(textNode('Season 1').y).toBe(lineY(TYPE.rowTitle, 617.8125));
    for (const text of ['Ep 1', 'Ep 2', 'Ep 3', 'PLAYING']) expect(texts(text)).toHaveLength(1);
    expect(texts('✓ WATCHED')).toHaveLength(0);
    expect(textNode('PLAYING').color).toBe(COLOR.accent);
    const strip = parent(textNode('Ep 1'), 2);
    expect([strip.y, strip.x]).toEqual([679, SIZE.gutter]); // on the nearest row; the one playing is second, so not slid yet
    expect(textNode('Ep 1').y).toBe(lineY(TYPE.episodeName, 678.8125 + 239) - 679);
    expect(nodes((node) => String(node.src ?? '').includes('"fit":[800,450]')).map((still) => String(still.src).split('#')[0])).toEqual(['still/1', 'b/1', 'b/1']);
    // Its shade: clear to 0.96 over the first 22% of its height, then even.
    expect(nodes((node) => node.colorBottom === tintOf(COLOR.sheetShade, 0.96)).map((shade) => [shade.y, shade.h, shade.colorTop])).toEqual([
      [577.8125, 502.1875 * 0.22, tintOf(COLOR.sheetShade, 0)],
      [577.8125 + 502.1875 * 0.22, 502.1875 * (1 - 0.22), tintOf(COLOR.sheetShade, 0.96)],
    ]);
    press(RIGHT, RIGHT, UP); // to the third, and no further; Up does nothing here
    expect(strip.x).toBe(SIZE.gutter - 422);
    press(LEFT, LEFT, LEFT, RIGHT);
    press(OK);
    expect(onEpisode).toHaveBeenCalledWith(episodes[1]);
    expect(says('Season 1')).toBe(false);
    press(OK, BACK); // opened again, and closed: not the player
    expect(says('Season 1')).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('makes the sheet shorter for episodes with nothing written about them', () => {
    const { press } = mount({ episodes: () => [ep(3, 1), ep(3, 2)], currentEpisode: 'tt2:3:9' });
    expect(texts('Episodes')).toHaveLength(0); // the one playing is not among them: no button
    dispose();
    const second = mount({ episodes: () => [ep(3, 1), ep(3, 2)], currentEpisode: 'tt2:3:2' });
    second.press(DOWN, RIGHT, OK);
    expect(textNode('Season 3').y).toBe(lineY(TYPE.rowTitle, 671));
    expect(nodes((node) => String(node.src ?? '').includes('"fit":[800,450]'))).toHaveLength(0); // no still, no backdrop
    press(); // (the first is gone)
  });

  it('counts down to the next episode near the end: OK plays it now, Back stays, and at nothing left it plays', async () => {
    const { say, press, onEpisode, onClose } = mount({ ...series, currentEpisode: 'tt2:1:1' });
    say({ ending: true });
    for (const text of ['Next episode in 10 s', 'S1:E2 · Ep 2', 'OK', ' play now · ', 'Back', ' stay']) expect(texts(text)).toHaveLength(1);
    const card = parent(textNode('S1:E2 · Ep 2'), 2);
    expect([card.x, card.y]).toEqual([1280, 504]);
    expect(nodes((node) => String(node.src ?? '').startsWith('b/1'))[0]).toMatchObject({ w: 520, h: 240 }); // no still of its own: the backdrop
    expect(textNode('Next episode in 10 s').y).toBe(lineY(TYPE.nextLabel, 258));
    expect(parent(textNode(' stay'))).toMatchObject({ x: 44, y: 384, h: 28 }); // the card's padding a second time
    sayLoaded(textNode('S1:E2 · Ep 2'), 470, 76); // a long name wraps: the card grows upwards
    expect(card.y).toBe(466);
    await vi.advanceTimersByTimeAsync(4_000);
    expect(screenText()).toContain('Next episode in 6 s');
    const fill = coloured(COLOR.accent).find((node) => node.h === SIZE.progressBarHeight) as ElementNode;
    expect(fill.w).toBe(476 * 0.4);
    press(RIGHT); // other keys still seek while the card shows
    expect(coloured(COLOR.bubble)).toHaveLength(1);
    press(OK);
    expect(onEpisode).toHaveBeenCalledWith(episodes[1]);
    press(BACK); // stays, without the card
    expect(says('Next episode in')).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    say({ ended: true }); // and plays on into it at the end
    expect(onEpisode).toHaveBeenCalledTimes(2);
  });

  it('plays the next episode when the countdown ends, with its own still on the card; a film just closes at its end', async () => {
    const first = mount({ ...series, currentEpisode: 'tt2:0:1', episodes: () => [ep(1, 1), ep(1, 2, { thumbnail: 'still/2' })] }, { ...ROLLING, ending: true });
    expect(says('Next episode in')).toBe(false); // a special: nothing follows it
    dispose();
    const { onEpisode, say } = mount({ currentEpisode: 'tt2:1:1', episodes: () => [ep(1, 1), ep(1, 2, { thumbnail: 'still/2' })] }, { ...ROLLING, ending: true });
    expect(nodes((node) => String(node.src ?? '').startsWith('still/2'))).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(10_250);
    expect(onEpisode).toHaveBeenCalledTimes(1);
    say({ ending: false });
    dispose();
    const film = mount({ onEpisode: undefined, backdrop: undefined });
    film.say({ ended: true });
    expect(film.onClose).toHaveBeenCalled();
    expect(first.onClose).not.toHaveBeenCalled();
  });

  it('draws the next-episode card without a picture when there is none', () => {
    mount({ currentEpisode: 'tt2:1:1', episodes: () => [ep(1, 1), ep(1, 2)] }, { ...ROLLING, ending: true });
    expect(says('Next episode in 10 s')).toBe(true);
    expect(nodes((node) => node.w === SIZE.nextWidth && String(node.src ?? '') !== '')).toHaveLength(0);
  });

  it('finds the versions, offers them on the page over the film, and restarts on the one picked', async () => {
    let found: (options: VersionOption[]) => void = () => {};
    const { press, sheets, pick, onVersion, say } = mount({ versions: () => new Promise((resolve) => (found = resolve)) });
    press(DOWN, RIGHT, OK);
    expect(screenText()).toContain('Finding versions…');
    found(options);
    await vi.advanceTimersByTimeAsync(0);
    expect(says('Finding versions…')).toBe(false);
    expect(sheets).toEqual([
      {
        title: 'Versions',
        sub: 'Switching restarts on the one you pick, from here (a short pause).',
        overVideo: true,
        current: 0,
        options: [
          { value: 0, label: 'Best automatically', sub: 'Tries the top versions' },
          { value: 1, label: '720p', detail: '9 sharing' },
          { value: 2, label: '1080p', sub: 'DTS sound: this TV plays it silently', off: true },
        ],
      },
    ]);
    press(OK); // the sheet has the remote
    await pick(1);
    expect(onVersion).toHaveBeenCalledWith(options[1]?.value, undefined); // from where the film is: the page knows
    press(OK);
    found(options);
    await vi.advanceTimersByTimeAsync(0);
    await pick(undefined); // closed without a choice
    expect(onVersion).toHaveBeenCalledTimes(1);
    // While a skip settles, a version picked restarts from where the skip is heading.
    press(UP, RIGHT, DOWN, OK);
    found(options);
    await vi.advanceTimersByTimeAsync(0);
    await pick(0);
    expect(onVersion).toHaveBeenLastCalledWith({ kind: 'auto' }, 75_000);
    say({ position: 70_000 }); // the film itself plays on meanwhile
  });

  it('says when the versions cannot be looked up, and gives up waiting with Back', async () => {
    let fail: (error: Error) => void = () => {};
    const { press, sheets } = mount({ versions: () => new Promise((_resolve, reject) => (fail = reject)) });
    press(DOWN, RIGHT, OK);
    fail(new Error('offline'));
    await vi.advanceTimersByTimeAsync(0);
    expect(screenText()).toContain('Could not look up versions');
    press(OK, BACK);
    expect(says('Finding versions…')).toBe(false);
    expect(sheets).toHaveLength(0);
  });
});

describe('the Audio & Subtitles strip on the WebGL screens', () => {
  const audio = [
    { index: 1, label: 'English · Dolby Digital · 5.1', language: 'eng', selected: true },
    { index: 2, label: 'Polish', language: 'pol', selected: false },
  ];
  const option = (label: string) => parent(textNode(label));

  it('opens over the foot of the picture on the subtitles showing, with a sample line above it', () => {
    const { press, say, report, asked } = mount();
    say({ audio, subtitles: ['English · BluRay', 'French'], subtitle: 0 });
    press(DOWN, OK);
    expect(report).toHaveBeenLastCalledWith('player: panel: audio English · Dolby Digital · 5.1, Polish; subtitles 2');
    expect(overlay().alpha).toBe(0); // the strip only
    for (const text of ['AUDIO', 'SUBTITLES', 'STYLE · MEDIUM · +0.0 S', 'Off', 'French', 'Show 0.5 s earlier', 'Show 0.5 s later', 'Small text', 'Medium text', 'Large text']) expect(texts(text)).toHaveLength(1);
    expect(texts('Audio & Subtitles')).toHaveLength(2); // the button under the bar, and the strip's title
    expect(screenText()).toContain('English is picked for you when the file has it · the preview above shows your choice');
    // Its title under a line and its padding; headings centred in their 44 units; rows of 50 from 737.
    const title = texts('Audio & Subtitles')[1] as ElementNode;
    expect([title.x, title.y]).toEqual([120, lineY(TYPE.avTitle, 641)]);
    expect([textNode('AUDIO').x, textNode('AUDIO').y, textNode('SUBTITLES').x]).toEqual([138, lineY(TYPE.avHeading, 693, 44), 693 + 18]);
    const focused = option('English · BluRay');
    expect([focused.color, focused.y, focused.w, focused.h, textNode('English · BluRay').color]).toEqual([COLOR.text, 50, 534, 50, COLOR.onLight]);
    expect(parent(focused, 2)).toMatchObject({ x: 693, y: 737, h: 300 });
    expect([textNode('English · BluRay').x, textNode('English · BluRay').y]).toEqual([62, lineY(TYPE.avOption, 9)]);
    expect([option('Off').color, textNode('Off').color]).toEqual([0, COLOR.text]);
    // What is chosen now is ticked: the audio track, the subtitles, the size. Dark on the focused row.
    expect(texts('✓').map((tick) => [parent(tick), tick.color])).toEqual([[option('English · Dolby Digital · 5.1'), COLOR.accent], [focused, COLOR.onLight], [option('Medium text'), COLOR.accent]]);
    // Every line has its shadow under it, but the focused row's.
    const shadowOf = (text: ElementNode) => (parent(text).children as ElementNode[])[(parent(text).children as ElementNode[]).indexOf(text) - 1] as ElementNode;
    expect([shadowOf(textNode('Off')).alpha, shadowOf(textNode('English · BluRay')).alpha]).toEqual([1, 0]);
    expect(shadowOf(textNode('Off'))).toMatchObject({ x: 62 - 24, y: 9 - 24, h: 32 + 48 });
    // The sample line, above the strip.
    expect(parent(textNode('English · BluRay subtitles look like this')).y).toBe(1080 - 498 - 67);
    say({ cue: 'Hello' }); // a real line takes its place
    expect(says('subtitles look like this')).toBe(false);
    press(OK); // keys are the strip's: the same subtitles again
    expect(asked.at(-1)).toEqual({ do: 'subtitle', choice: 0 });
    expect(says('SUBTITLES')).toBe(false);
  });

  it('switches audio and subtitles, shifts their timing and changes their size', () => {
    const { press, say, asked, setEnabled } = mount();
    say({ audio, subtitles: ['English · BluRay', 'French'], subtitle: 0, cue: 'Hello' });
    press(DOWN, OK);
    press(DOWN, OK); // French
    expect(asked.at(-1)).toEqual({ do: 'subtitle', choice: 1 });
    press(OK, UP, UP, OK); // Off
    expect(asked.at(-1)).toEqual({ do: 'subtitle', choice: 'off' });
    say({ subtitle: 'off' });
    press(OK);
    expect(option('Off').color).toBe(COLOR.text); // opens on what is chosen now
    press(LEFT, DOWN, OK); // Polish
    expect(asked.at(-1)).toEqual({ do: 'audio', index: 2 });
    press(OK, RIGHT, OK); // 0.5 s earlier: the strip stays
    expect(asked.at(-1)).toEqual({ do: 'shift', ms: -500 });
    say({ offsetMs: -500 });
    expect(texts('STYLE · MEDIUM · −0.5 S')).toHaveLength(1);
    setEnabled(false);
    press(DOWN); // another screen is on top
    setEnabled(true);
    press(DOWN, OK);
    expect(asked.at(-1)).toEqual({ do: 'shift', ms: 500 });
    press(DOWN, DOWN, DOWN, OK); // Large
    expect(texts('STYLE · LARGE · −0.5 S')).toHaveLength(1);
    expect(parent(textNode('Hello')).h).toBe(71 + 12);
    press(BACK);
    expect(says('AUDIO')).toBe(false);
  });

  it('says when there is nothing to choose, and scrolls a long column by whole rows', () => {
    const { press, say } = mount();
    press(DOWN, OK);
    expect([textNode('Only the default track').x, textNode('Only the default track').y]).toEqual([18, lineY(TYPE.note, 8)]);
    expect(textNode('None found').y).toBe(lineY(TYPE.note, 50 + 8));
    press(BACK);
    say({ subtitles: Array.from({ length: 13 }, (_, k) => `Language ${k}`) });
    press(OK);
    const list = parent(option('Language 0'));
    expect([list.y, list.h]).toEqual([0, 14 * 50]);
    for (let k = 0; k < SIZE.avVisibleOptions; k++) press(DOWN); // one past the last row in view
    expect(list.y).toBe(-50);
    expect(option('Language 5').color).toBe(COLOR.text);
  });
});
