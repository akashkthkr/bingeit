/** @jsxImportSource @solidtv/solid */
import { Config, type ElementNode } from '@solidtv/solid';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SheetAsk } from '../../shared/host-protocol';
import { COLOR, SIZE, TYPE } from '../../ui/design/tokens';
import { Keys, createKeyHub } from '../keys';
import { nodes, renderTv, sayLoaded, screenText, textNode } from '../testing/render';
import { lineY } from '../text';
import { Sheet, optionColors } from './Sheet';
import { sheetLayout } from './layout';

const UP = 38, DOWN = 40, LEFT = 37, OK = 13, BACK = 10009;

let dispose = () => {};
beforeEach(() => {
  // What moves is set at once: the tests read where things end up.
  Config.animationsEnabled = false;
});
afterEach(() => {
  Config.animationsEnabled = true;
  dispose();
});

function mount(sheet: SheetAsk) {
  const heard = { onPick: vi.fn(), onBlocked: vi.fn(), onClose: vi.fn() };
  const [enabled, setEnabled] = createSignal(true);
  const keys = createKeyHub(() => 0);
  dispose = renderTv(() => (
    <Keys.Provider value={keys}>
      <Sheet sheet={sheet} enabled={enabled} {...heard} />
    </Keys.Provider>
  ));
  const press = (...codes: number[]) => codes.forEach((code) => keys.press(code, false));
  return { ...heard, press, setEnabled };
}

const parent = (node: ElementNode, up = 1): ElementNode => (up === 0 ? node : parent(node.parent as ElementNode, up - 1));
const texts = (text: string) => nodes((node) => (node as { text?: string }).text === text);
/** The sheet itself, the window its list shows through, the list that slides in it, and the focused option's white ground. */
const panel = (title: string) => parent(textNode(title));
const list = (label: string) => parent(textNode(label), 2);
const ground = (label: string) => (list(label).children as ElementNode[])[0] as ElementNode;
/** How far the list's own layout lies from the pixel row it is drawn from, after `lines` of text under the title. */
const between = (lines: number) => sheetLayout(lines).list - Math.round(sheetLayout(lines).list);

const genres: SheetAsk = {
  title: 'Genre',
  sub: 'Pick one. Back closes without changing anything.',
  options: [{ value: null, label: 'All genres' }, ...Array.from({ length: 13 }, (_, n) => ({ value: `G${n}`, label: `Genre ${n}` }))],
  current: 'G2',
};
const versions: SheetAsk = {
  title: 'Versions',
  sub: 'Green dots show how well each version is shared right now.',
  width: SIZE.versionsSheetWidth,
  current: 0,
  options: [
    { value: 0, label: 'Best automatically', sub: 'Tries the top versions at once' },
    { value: 1, label: '2160p', detail: '15 GB · 119 sharing', dots: 3 },
    { value: 2, label: '1080p · Dolby Vision', sub: 'Dolby Vision only: wrong colours on this TV', off: true, detail: '2 GB · 9 sharing', dots: 1 },
    { value: 3, label: 'Free 1080p · Archive', sub: 'Public domain', detail: 'Plays at once' },
    { value: 4, label: 'Unknown quality', off: true },
  ],
};

describe('a sheet of choices on the WebGL screens', () => {
  it('opens from the right on the choice ticked now, the screen dimmed behind it, each part where the page puts it', () => {
    mount(genres);
    const sheet = panel('Genre');
    // 640 wide against the right edge, in place and opaque once it has slid in; its shadow in fifteen pieces left of it.
    expect([sheet.x, sheet.w, sheet.h, sheet.alpha, sheet.color]).toEqual([1920 - 640, 640, 1080, 1, COLOR.sheet]);
    expect((sheet.children as ElementNode[]).filter((child) => child.x < 0)).toHaveLength(15);
    const scrim = nodes((node) => node.color === COLOR.scrim)[0] as ElementNode;
    expect([scrim.w, scrim.h, scrim.alpha]).toEqual([1920, 1080, 1]);
    // The title's baseline 41 under the padding of 72; the text under it; the list from the row nearest 191.8.
    expect([textNode('Genre').x, textNode('Genre').y]).toEqual([56, lineY(TYPE.sheetTitle, 72)]);
    expect(screenText()).toContain('Pick one. Back closes without changing anything.');
    const window = parent(list('Genre 2'));
    expect([window.x, window.y, window.w, window.h]).toEqual([56, 192, 528, 1008 - 192]);
    expect([list('Genre 2').y, list('Genre 2').h]).toEqual([0, 14 * 68]);
    // Focus on the fourth option, the one ticked: white behind it, its words dark; the others as they are.
    expect([ground('Genre 2').y, ground('Genre 2').w, ground('Genre 2').h, ground('Genre 2').color]).toEqual([3 * 68, 528, 68, COLOR.text]);
    expect(texts('✓')).toHaveLength(1);
    const tick = textNode('✓');
    expect(parent(tick)).toBe(parent(textNode('Genre 2')));
    expect([parent(tick).y, parent(tick).h, tick.x, tick.color, textNode('Genre 2').color, textNode('Genre 1').color]).toEqual([3 * 68, 68, 24, COLOR.onLight, COLOR.onLight, COLOR.text]);
    // A label: after the tick's column, its line box centred in the option (16 down), from where the list's own layout starts.
    expect([textNode('Genre 2').x, textNode('Genre 2').y, tick.y]).toEqual([68, lineY(TYPE.sheetOption, between(1) + 16), lineY(TYPE.sheetTick, between(1) + 16)]);
    expect(textNode('Genre 2').maxWidth).toBe(528 - 68 - 24);
  });

  it('slides in from the right as it fades in, the dimming with it', () => {
    Config.animationsEnabled = true;
    mount(genres);
    const scrim = nodes((node) => node.color === COLOR.scrim)[0] as ElementNode;
    // Where it starts from: the motion itself is the renderer's.
    expect([panel('Genre').x, panel('Genre').alpha, scrim.alpha]).toEqual([1920 - 640 + SIZE.slideIn, 0, 0]);
  });

  it('moves with Up and Down, stops at both ends, slides once focus passes the ninth option; OK picks, Back closes', () => {
    const { press, onPick, onClose, onBlocked, setEnabled } = mount(genres);
    const focused = () => (ground('Genre 2').y as number) / 68;
    /** How far up the list has slid. */
    const slid = () => Math.abs(list('Genre 2').y as number);
    setEnabled(false);
    press(DOWN, OK, BACK); // the page has the remote, or another screen is on top
    expect([focused(), onPick.mock.calls, onClose.mock.calls]).toEqual([3, [], []]);
    setEnabled(true);
    press(DOWN, DOWN, DOWN, DOWN, DOWN);
    expect([focused(), slid()]).toEqual([8, 0]); // the ninth: nothing has moved yet
    press(DOWN, DOWN, DOWN, DOWN);
    expect([focused(), slid()]).toEqual([12, 4 * 68]); // the thirteenth: four options up
    expect(textNode('Genre 11').color).toBe(COLOR.onLight);
    press(DOWN, DOWN, DOWN);
    expect([focused(), slid()]).toEqual([13, 5 * 68]); // the last
    press(LEFT); // no use for it
    press(UP, OK);
    expect(onPick.mock.calls).toEqual([['G11']]);
    for (let n = 0; n < 20; n++) press(UP);
    expect([focused(), slid()]).toEqual([0, 0]);
    press(OK);
    expect(onPick).toHaveBeenLastCalledWith(null); // "All genres" is a choice too
    press(BACK);
    expect([onClose.mock.calls, onBlocked.mock.calls]).toEqual([[[]], []]);
  });

  it('starts the list after the text under its title, however many lines that takes', () => {
    mount(genres);
    const note = texts('Pick one. Back closes without changing anything.')[0] as ElementNode;
    expect(parent(note, 2).x).toBe(56);
    sayLoaded(note, 520, 62); // two lines
    const window = parent(list('Genre 2'));
    expect([window.y, window.h]).toEqual([223, 1008 - 223]); // the row nearest 222.6
    expect(textNode('Genre 1').y).toBe(lineY(TYPE.sheetOption, between(2) + 16));
    dispose();
    mount({ ...genres, title: 'Year', sub: '', current: 'none of them' });
    expect(parent(list('Genre 2')).y).toBe(161); // no text: the list follows the title
    expect(ground('Genre 2').y).toBe(0); // and focus starts on the first option when the current one is not listed
    expect(texts('✓')).toHaveLength(0);
  });

  it('draws only the options in view or about to slide into it', () => {
    const { press } = mount({ ...genres, options: Array.from({ length: 40 }, (_, n) => ({ value: n, label: `Person ${n}`, right: n % 2 ? 'Actor' : 'Director' })), current: 0 });
    const drawn = () => nodes((node) => String((node as { text?: string }).text ?? '').startsWith('Person ')).map((node) => Number((node as unknown as { text: string }).text.slice(7)));
    // The window shows 816 units: twelve options, and three more (204 units) each side for the slide.
    expect(drawn()).toEqual(Array.from({ length: 15 }, (_, n) => n));
    for (let n = 0; n < 30; n++) press(DOWN);
    expect(list('Person 30').y).toBe(-22 * 68);
    expect([drawn()[0], drawn()[drawn().length - 1], drawn().length]).toEqual([19, 36, 18]);
    expect(list('Person 30').h).toBe(40 * 68); // the list is as long as all of them
    // What is on an option's right: against the right edge, centred in the option by its own line of 27.
    const role = nodes((node) => (node as { text?: string }).text === 'Director' && node.parent === parent(textNode('Person 30')))[0] as ElementNode;
    expect([role.x, role.mountX, role.y, role.color]).toEqual([528 - 24, 1, lineY(TYPE.sheetRight, between(1) + 20.5), COLOR.onLight]);
    sayLoaded(role, 84, 27);
    expect(textNode('Person 30').maxWidth).toBe(528 - 24 - 68 - 16 - 84); // the name has the rest
  });

  it('shows a version\'s second line, its size and sharing with its dots, and one that cannot be picked dimmed; OK on that one says why', () => {
    const { press, onPick, onBlocked } = mount(versions);
    const sheet = panel('Versions');
    expect([sheet.x, sheet.w]).toEqual([1920 - 820, 820]);
    const row = (label: string) => parent(textNode(label));
    // Taller where there is more: a second line (86), the dots under the size (74).
    expect(['Best automatically', '2160p', '1080p · Dolby Vision', 'Free 1080p · Archive', 'Unknown quality'].map((label) => [row(label).y, row(label).h])).toEqual([[0, 86], [86, 74], [160, 86], [246, 86], [332, 68]]);
    expect([ground('2160p').y, ground('2160p').h]).toEqual([0, 86]);
    // The first option's second line wraps: it grows, and the others move down. Their texts fit: nothing changes.
    sayLoaded(textNode('Tries the top versions at once'), 600, 52);
    sayLoaded(textNode('2160p'), 80, 36);
    sayLoaded(textNode('Dolby Vision only: wrong colours on this TV'), 380, 26);
    expect([row('Best automatically').h, ground('2160p').h, row('2160p').y, row('Unknown quality').y, list('2160p').h]).toEqual([112, 112, 112, 358, 426]);
    // Label and second line under one another, centred together; the second line muted.
    const [label, second] = [textNode('Best automatically'), textNode('Tries the top versions at once')];
    expect([label.y, second.x, second.y, second.color]).toEqual([lineY(TYPE.sheetOption, between(1) + 10), 68, lineY(TYPE.sheetOptionSub, between(1) + 50), COLOR.onLightMuted]);
    expect(textNode('Public domain').color).toBe(COLOR.muted);
    // A version's size and sharing against the right edge, the four dots under them: three lit.
    const detail = textNode('15 GB · 119 sharing');
    const dots = (label: string) => (row(label).children as ElementNode[]).filter((node) => node.w === SIZE.sheetDot);
    expect([detail.x, detail.mountX, detail.y, detail.color]).toEqual([708 - 24, 1, lineY(TYPE.sheetRight, between(1) + 10), COLOR.muted]);
    expect(dots('2160p').map((dot) => [dot.x, dot.y, dot.h, dot.color])).toEqual([
      [629, 48, 10, COLOR.good],
      [644, 48, 10, COLOR.good],
      [659, 48, 10, COLOR.good],
      [674, 48, 10, COLOR.dot],
    ]);
    expect(dots('Free 1080p · Archive')).toHaveLength(0); // a free copy has none
    // Its words keep clear of what is on the right: of the dots, until the text there is laid out, then of the wider.
    expect(textNode('2160p').maxWidth).toBe(708 - 24 - 68 - 16 - 55);
    sayLoaded(detail, 170, 27);
    expect(textNode('2160p').maxWidth).toBe(708 - 24 - 68 - 16 - 170);
    // Focused: dark on white, the dots too.
    press(DOWN);
    expect([ground('2160p').y, ground('2160p').h, textNode('2160p').color, detail.color]).toEqual([112, 74, COLOR.onLight, COLOR.onLight]);
    expect(dots('2160p').map((dot) => dot.color)).toEqual([COLOR.goodOnLight, COLOR.goodOnLight, COLOR.goodOnLight, COLOR.dotOnLight]);
    // One that cannot be picked: dim, focused or not. OK says why and picks nothing.
    expect(textNode('1080p · Dolby Vision').color).toBe(COLOR.dim);
    press(DOWN, OK);
    expect([textNode('1080p · Dolby Vision').color, onBlocked.mock.calls, onPick.mock.calls]).toEqual([COLOR.dim, [['Dolby Vision only: wrong colours on this TV']], []]);
    press(DOWN, DOWN, OK); // nor does one with no reason to give
    expect([onBlocked.mock.calls.length, onPick.mock.calls]).toEqual([1, []]);
    press(UP, OK);
    expect(onPick.mock.calls).toEqual([[3]]);
  });

  it('over the video: no dimming, no shadow, a see-through sheet', () => {
    mount({ ...genres, overVideo: true });
    const sheet = panel('Genre');
    expect(sheet.color).toBe(COLOR.sheetOverVideo);
    expect(nodes((node) => node.color === COLOR.scrim)).toHaveLength(0);
    expect((sheet.children as ElementNode[]).filter((child) => child.x < 0)).toHaveLength(0);
  });

  it('with nothing to offer, has nothing to pick', () => {
    const { press, onPick, onBlocked } = mount({ title: 'Cast & crew', sub: '', options: [], current: null });
    press(DOWN, UP, OK);
    expect([onPick.mock.calls, onBlocked.mock.calls]).toEqual([[], []]);
    expect(screenText()).toBe('Cast & crew');
  });

  it('colours an option by its state: plain, focused, one that cannot be picked', () => {
    expect(optionColors(false, false)).toEqual({ label: COLOR.text, tick: COLOR.accent, sub: COLOR.muted, right: COLOR.muted, dot: COLOR.dot, dotLit: COLOR.good });
    expect(optionColors(true, false)).toEqual({ label: COLOR.onLight, tick: COLOR.onLight, sub: COLOR.onLightMuted, right: COLOR.onLight, dot: COLOR.dotOnLight, dotLit: COLOR.goodOnLight });
    expect([optionColors(false, true).label, optionColors(true, true).label, optionColors(true, true).tick]).toEqual([COLOR.dim, COLOR.dim, COLOR.onLight]);
  });
});
