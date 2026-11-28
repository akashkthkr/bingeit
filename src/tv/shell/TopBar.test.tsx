/** @jsxImportSource @solidtv/solid */
import { Config, type ElementNode } from '@solidtv/solid';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CANVAS, COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import { CLOCK_TICK_MS } from '../../ui/shell/clock-state';
import type { TabId } from '../../ui/shell/shell-state';
import { nodes, renderTv, sayLoaded, screenText, textNode } from '../testing/render';
import { baselineRow, lineY } from '../text';
import { logoImage } from './drawn';
import { TopBar, tabBoxes } from './TopBar';

const parent = (node: ElementNode): ElementNode => node.parent as ElementNode;
/** A tab's box by its name, the line under each tab, and the Search tab's icon. */
const tab = (name: string) => parent(textNode(name));
const lines = () => nodes((node) => node.h === SIZE.tabLine && node.color === COLOR.accent);
const icon = () => nodes((node) => node.w === SIZE.tabIcon && node.h === SIZE.tabIcon)[0] as ElementNode;
const clock = () => nodes((node) => /^\d\d:\d\d$/.test(String((node as { text?: string }).text)))[0] as ElementNode;

/** The time as a TV set to 24 hours writes it, whatever this machine's own way. */
class TwentyFourHours {
  format(date?: Date | number) {
    const d = new Date(date ?? 0);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
}

let dispose = () => {};
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('Intl', Object.create(Intl, { DateTimeFormat: { value: TwentyFourHours } }));
  // What changes is set at once: the tests read where things end up.
  Config.animationsEnabled = false;
});
afterEach(() => {
  Config.animationsEnabled = true;
  dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function mount(first: TabId = 'home') {
  const [active, setActive] = createSignal<TabId>(first);
  const [focused, setFocused] = createSignal(false);
  let time = new Date(2026, 10, 27, 14, 5);
  dispose = renderTv(() => <TopBar active={active()} focused={focused()} now={() => time} />);
  return { setActive, setFocused, setTime: (to: Date) => (time = to) };
}

describe('the tabs\' boxes', () => {
  it('follow the logo, each as wide as what it holds and its padding, painted on whole pixels while the layout runs on between them', () => {
    expect(tabBoxes(136.375, [30, 70.5])).toEqual([
      // From 312.375: the box is painted from 312 to 390; what it holds starts 24 further, at 336.375.
      { x: 312, w: 78, name: 24.375, line: 24, lineWidth: 30 },
      // Eight after the first ends, at 398.375, to 516.875.
      { x: 398, w: 119, name: 24.375, line: 24, lineWidth: 71 },
    ]);
    expect(tabBoxes(100.75, [10])).toEqual([{ x: 277, w: 58, name: 23.75, line: 24, lineWidth: 10 }]); // 276.75: painted from the next pixel
  });
});

describe('the top bar on the WebGL screens', () => {
  it('draws the logo, every tab and the time where the page\'s layout puts them, over a shade that thins out', () => {
    mount();
    for (const name of ['Home', 'Movies', 'TV', 'Anime', 'My List']) expect(screenText()).toContain(name);
    expect(screenText()).not.toContain('Search'); // an icon
    // The bar: as wide as the screen, shaded from its top to nothing at its foot.
    const bar = parent(tab('Home'));
    expect([bar.w, bar.h, bar.colorTop, bar.colorBottom]).toEqual([CANVAS.width, SIZE.navHeight, COLOR.navShade, 0x0a0a1000]);
    // The logo: one picture, kept; the tabs start a gap after it.
    const logo = logoImage();
    const picture = nodes((node) => node.w === logo.w && node.h === logo.h)[0] as ElementNode;
    expect([picture.x, picture.y]).toEqual([logo.x, logo.y]);
    expect(picture.texture).toBeDefined();
    const start = SIZE.gutter + logo.width + SIZE.navGap;
    expect([icon().texture, parent(icon()).x, parent(icon()).y, parent(icon()).w, parent(icon()).h]).toEqual([expect.anything(), Math.round(start), 28, Math.round(start + 78) - Math.round(start), 56]);
    expect([icon().y, parent(icon()).borderRadius]).toEqual([13, 28]);
    // A name is centred in its tab: a line of 38 in a box of 56 from 28, its baseline on row 67.
    expect(textNode('Home').y).toBe(lineY(TYPE.tab, 9));
    expect(baselineRow(TYPE.tab, 28 + 9)).toBe(67);
    // Each tab is as wide as its name, once that is laid out, and the tabs after it move along.
    sayLoaded(textNode('Home'), 70.5, 38);
    sayLoaded(textNode('Movies'), 99.24, 38); // up to the next 64th, as the page's layout takes a run of text
    sayLoaded(textNode('Movies'), 99.24, 38); // laid out again at the same width: nothing changes
    const boxes = tabBoxes(logo.width, [SIZE.tabIcon, 70.5, 99.25, 0, 0, 0]);
    expect(['Home', 'Movies', 'TV'].map((name) => [tab(name).x, tab(name).w, textNode(name).x])).toEqual([1, 2, 3].map((k) => [boxes[k]?.x, boxes[k]?.w, boxes[k]?.name]));
    expect((boxes[2]?.x as number) - (boxes[1]?.x as number)).toBeGreaterThan(70.5 + 2 * SIZE.tabPad);
    // The time: against the gutter on the right, centred in the bar (a line of 36 from 38: baseline on row 66).
    expect(clock().text).toBe('14:05');
    expect([clock().x, clock().mountX, clock().y, clock().color]).toEqual([CANVAS.width - SIZE.gutter, 1, lineY(TYPE.clock, 38), COLOR.muted]);
    expect(baselineRow(TYPE.clock, 38)).toBe(66);
    expect(clock().fontFamily).toBe('Manrope 400 tnum'); // figures all one width
  });

  it('underlines the selected tab, and makes it a white pill while focus is on it', () => {
    const { setActive, setFocused } = mount();
    sayLoaded(textNode('Home'), 70.5, 38);
    const looks = (name: string) => [tab(name).color, textNode(name).color];
    const underlined = () => lines().map((line) => line.alpha);
    // Home is selected, focus is in its content: its name in the text's colour over a line of the accent.
    expect(looks('Home')).toEqual([0xf2f1f700, COLOR.text]);
    expect(looks('Movies')).toEqual([0xf2f1f700, COLOR.muted]);
    expect(underlined()).toEqual([0, 1, 0, 0, 0, 0]);
    const line = lines()[1] as ElementNode;
    const box = tabBoxes(logoImage().width, [SIZE.tabIcon, 70.5, 0, 0, 0, 0])[1];
    expect([line.x, line.y, line.w, line.borderRadius]).toEqual([box?.line, 56 - 2 - 4, box?.lineWidth, 2]);
    // Focus in the bar: a white pill, dark words, no line.
    setFocused(true);
    expect(looks('Home')).toEqual([COLOR.text, COLOR.onLight]);
    expect(underlined()).toEqual([0, 0, 0, 0, 0, 0]);
    setActive('movies');
    expect(looks('Home')).toEqual([0xf2f1f700, COLOR.muted]);
    expect(looks('Movies')).toEqual([COLOR.text, COLOR.onLight]);
    // The Search tab's icon takes the colours a name would, and its line is as wide as it.
    expect(icon().color).toBe(COLOR.muted);
    setActive('search');
    expect([parent(icon()).color, icon().color]).toEqual([COLOR.text, COLOR.onLight]);
    setFocused(false);
    expect([parent(icon()).color, icon().color]).toEqual([0xf2f1f700, COLOR.text]);
    expect(underlined()).toEqual([1, 0, 0, 0, 0, 0]);
    expect([(lines()[0] as ElementNode).x, (lines()[0] as ElementNode).w]).toEqual([icon().x, SIZE.tabIcon]);
  });

  it('keeps time: read every few seconds, and nothing but the time\'s own text changes when it does', () => {
    const { setTime } = mount();
    const node = clock();
    const before = nodes(() => true);
    setTime(new Date(2026, 10, 27, 14, 5, 40));
    vi.advanceTimersByTime(CLOCK_TICK_MS);
    expect(node.text).toBe('14:05'); // the same minute
    setTime(new Date(2026, 10, 27, 14, 6, 1));
    vi.advanceTimersByTime(CLOCK_TICK_MS);
    expect(node.text).toBe('14:06');
    const after = nodes(() => true);
    expect([after.length, after.every((made, k) => made === before[k])]).toEqual([before.length, true]); // the same nodes: none made or dropped
    dispose();
    dispose = () => {};
    setTime(new Date(2026, 10, 27, 14, 7));
    vi.advanceTimersByTime(CLOCK_TICK_MS);
    expect(node.text).toBe('14:06'); // gone with the bar
  });

  it('reads the worker\'s own clock when not given one', () => {
    dispose = renderTv(() => <TopBar active="home" focused={false} />);
    expect(clock().text).toMatch(/^\d\d:\d\d$/);
  });
});
