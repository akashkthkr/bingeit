/** @jsxImportSource @solidtv/solid */
import { Config, type ElementNode } from '@solidtv/solid';
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TitleCard } from '../../shared/catalog/catalog';
import { CANVAS, COLOR, LAYOUT, SIZE, TYPE } from '../../ui/design/tokens';
import type { Person } from '../../ui/title/model';
import { Keys, createKeyHub } from '../keys';
import { nodes, renderTv, screenText, textNode } from '../testing/render';
import { lineY } from '../text';
import { PersonPage } from './PersonPage';

const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
const card = (id: string): TitleCard => ({ id, kind: id.startsWith('s') ? 'series' : 'movie', name: `T${id}`, ...(id === '2' ? {} : { poster: `p/${id}` }) });
const parent = (node: ElementNode, up = 1): ElementNode => (up === 0 ? node : parent(node.parent as ElementNode, up - 1));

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

function mount(titles: TitleCard[] | Error, person: Person = { name: 'Denis Villeneuve', role: 'Director' }) {
  const heard = { onOpen: vi.fn(), onBack: vi.fn() };
  const [enabled, setEnabled] = createSignal(true);
  const keys = createKeyHub(() => 0);
  dispose = renderTv(() => (
    <Keys.Provider value={keys}>
      <PersonPage catalog={{ person: vi.fn(() => (titles instanceof Error ? Promise.reject(titles) : Promise.resolve(titles))) }} person={person} image={(url) => url} enabled={enabled} {...heard} />
    </Keys.Provider>
  ));
  const press = (...codes: number[]) => codes.forEach((code) => keys.press(code, false));
  return { ...heard, press, setEnabled };
}

/** A title's cell, the grid that slides, and the focus ring. */
const cell = (name: string) => parent(textNode(name));
const grid = (name: string) => parent(cell(name));
const ring = (name: string) => (grid(name).children as ElementNode[]).find((node) => node.w === SIZE.tileWidth + 2 * SIZE.ringOutset) as ElementNode;

describe('a person\'s titles on the WebGL screens', () => {
  it('shows the person, and their titles five across under a ring, moving around them', async () => {
    const titles = Array.from({ length: 12 }, (_, i) => card(i === 1 ? 's1' : String(i)));
    const { press, onOpen, onBack, setEnabled } = mount(titles);
    expect(screenText()).toContain('Finding titles…');
    press(DOWN, OK); // nothing yet
    expect(onOpen).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    // The head: initials on a circle of the person's colour; beside it the role, the name and the count.
    for (const text of ['DV', 'DIRECTOR', 'Denis Villeneuve', '12 titles']) expect(screenText()).toContain(text);
    const face = parent(textNode('DV'));
    expect([face.w, face.h, face.borderRadius, parent(face).x, parent(face).y]).toEqual([180, 180, 90, SIZE.gutter, 140]);
    expect([textNode('DV').x, textNode('DV').mountX, textNode('DV').color]).toEqual([90, 0.5, COLOR.onFace]);
    const words = parent(textNode('DIRECTOR'));
    expect([words.x, words.y, textNode('DIRECTOR').color, textNode('12 titles').color]).toEqual([180 + 36, 10, COLOR.accent, COLOR.muted]);
    expect(textNode('Denis Villeneuve').y).toBeCloseTo(lineY(TYPE.personHeadName, 30));
    expect(textNode('12 titles').y).toBeCloseTo(lineY(TYPE.personHeadCount, 30 + 86 + 8));
    // Big posters with names; one without a poster shows its name on a ground; a series says so.
    const posters = nodes((node) => String(node.src ?? '').startsWith('p/'));
    expect(posters).toHaveLength(11);
    expect([(posters[0] as ElementNode).w, (posters[0] as ElementNode).h]).toEqual([SIZE.tileWidth, SIZE.tileHeight]);
    expect(nodes((node) => (node as { text?: string }).text === 'T2')).toHaveLength(2);
    expect(nodes((node) => (node as { text?: string }).text === 'SERIES')).toHaveLength(1);
    expect([cell('T6').x, cell('T6').y]).toEqual([LAYOUT.tileStep, LAYOUT.personGridStep]);
    const window = parent(grid('T0'));
    expect([parent(window).x, parent(window).y, window.x, window.y, window.h, window.clipping]).toEqual([SIZE.gutter, 400, -SIZE.ringOutset, -SIZE.ringOutset, CANVAS.height - 400 + SIZE.ringOutset, true]);
    const at = () => [ring('T0').x + SIZE.ringOutset, ring('T0').y + SIZE.ringOutset];
    expect([at(), ring('T0').h, textNode('T0').color, textNode('T3').color]).toEqual([[0, 0], SIZE.tileHeight + 2 * SIZE.ringOutset, COLOR.text, COLOR.muted]);
    press(LEFT, UP); // already at the start
    for (let i = 0; i < 6; i++) press(RIGHT); // stops at the line's end
    expect(at()).toEqual([4 * LAYOUT.tileStep, 0]);
    press(DOWN, DOWN);
    expect(textNode('T9').color).toBe(COLOR.text); // nothing under column five on the third line: stays
    // The focused line is the one at the top of the window.
    expect(grid('T0').y).toBe(SIZE.ringOutset - LAYOUT.personGridStep);
    press(LEFT, LEFT, LEFT, LEFT, DOWN);
    expect(at()).toEqual([0, 2 * LAYOUT.personGridStep]);
    expect([grid('T0').y, grid('T0').h]).toEqual([SIZE.ringOutset - 2 * LAYOUT.personGridStep, 3 * LAYOUT.personGridStep]);
    press(UP);
    setEnabled(false);
    press(OK); // another screen is on top
    expect(onOpen).not.toHaveBeenCalled();
    setEnabled(true);
    press(OK);
    expect(onOpen).toHaveBeenCalledWith(titles[5]);
    press(BACK);
    expect(onBack).toHaveBeenCalled();
  });

  it('says one title, or none found, and copes with a failed search', async () => {
    mount([card('1')], { name: 'Zendaya', role: 'Actor' });
    await vi.advanceTimersByTimeAsync(0);
    for (const text of ['Z', 'ACTOR', '1 title']) expect(screenText()).toContain(text);
    expect(screenText()).not.toContain('1 titles');
    dispose();
    const { press, onOpen } = mount(new Error('offline'), { name: 'B', role: 'Actor' });
    await vi.advanceTimersByTimeAsync(0);
    const none = textNode('No films or series found for B.');
    expect([none.x, none.maxWidth, none.color]).toEqual([SIZE.gutter, SIZE.emptyWidth, COLOR.muted]);
    expect(none.y).toBeCloseTo(lineY(TYPE.empty, SIZE.emptyPad));
    expect(screenText()).toContain('0 titles');
    press(OK);
    expect(onOpen).not.toHaveBeenCalled();
  });
});
