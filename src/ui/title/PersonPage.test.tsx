import { cleanup, render, screen } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TitleCard } from '../../shared/catalog/catalog';
import { LAYOUT, u } from '../design/tokens';
import { PersonPage, faceColour, initials } from './PersonPage';

const UP = 38, DOWN = 40, LEFT = 37, RIGHT = 39, OK = 13, BACK = 10009;
const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode, cancelable: true }));
const card = (id: string): TitleCard => ({ id, kind: id.startsWith('s') ? 'series' : 'movie', name: `T${id}` });
const focused = () => document.querySelector('[data-testid=title].focused .name')?.textContent;

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('PersonPage', () => {
  it('shows the person and their titles five across, moving around them', async () => {
    const titles = Array.from({ length: 12 }, (_, i) => card(i === 1 ? 's1' : String(i)));
    const onOpen = vi.fn();
    const onBack = vi.fn();
    render(() => <PersonPage catalog={{ person: vi.fn(() => Promise.resolve(titles)) }} person={{ name: 'Denis Villeneuve', role: 'Director' }} onOpen={onOpen} onBack={onBack} />);
    expect(screen.getByText('Finding titles…')).toBeTruthy();
    press(DOWN); press(OK); // nothing yet
    expect(onOpen).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(document.querySelector('.person-head')?.textContent).toBe('DVDirectorDenis Villeneuve12 titles');
    expect(document.querySelector('.kind-chip')?.textContent).toBe('SERIES');
    press(LEFT); press(UP); // already at the start
    for (let i = 0; i < 6; i++) press(RIGHT); // stops at the line's end
    expect(focused()).toBe('T4');
    press(DOWN); press(DOWN);
    expect(focused()).toBe('T9'); // nothing under column five on the third line: stays
    for (let i = 0; i < 4; i++) press(LEFT);
    press(DOWN);
    expect(focused()).toBe('T10');
    expect((document.querySelector('.grid') as HTMLElement).style.transform).toBe(`translateY(${u(-2 * LAYOUT.personGridStep)})`); // the focused line (the third) at the top
    press(UP);
    press(OK);
    expect(onOpen).toHaveBeenCalledWith(titles[5]);
    press(BACK);
    expect(onBack).toHaveBeenCalled();
  });

  it('says one title, or none found, and copes with a failed search', async () => {
    render(() => <PersonPage catalog={{ person: vi.fn(() => Promise.resolve([card('1')])) }} person={{ name: 'A', role: 'Actor' }} onOpen={() => {}} onBack={() => {}} />);
    await vi.advanceTimersByTimeAsync(0);
    expect(document.querySelector('.person-head p')?.textContent).toBe('1 title');
    cleanup();
    const onOpen = vi.fn();
    render(() => <PersonPage catalog={{ person: vi.fn(() => Promise.reject(new Error('offline'))) }} person={{ name: 'B', role: 'Actor' }} onOpen={onOpen} onBack={() => {}} />);
    await vi.advanceTimersByTimeAsync(0);
    expect(screen.getByText('No films or series found for B.')).toBeTruthy();
    press(OK);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('draws initials in a colour that is the same every time for a name', () => {
    expect([initials('Zendaya'), initials('Timothée  Chalamet Jr')]).toEqual(['Z', 'TC']);
    expect(faceColour('Zendaya')).toBe(faceColour('Zendaya'));
  });
});
