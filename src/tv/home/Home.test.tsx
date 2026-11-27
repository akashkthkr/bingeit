/** @jsxImportSource @solidtv/solid */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TitleCard } from '../../shared/catalog/catalog';
import { REST_MS } from '../../ui/design/motion';
import { Keys, createKeyHub } from '../keys';
import { renderTv, screenText } from '../testing/render';
import { Home } from './Home';

const card = (id: string): TitleCard => ({ id, kind: 'movie', name: `Title ${id}`, poster: `p/${id}`, background: `b/${id}` });
let dispose = () => {};
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  dispose();
  vi.advanceTimersByTime(100); // the renderer removes nodes on a later frame
  vi.useRealTimers();
});

function mount(cards: TitleCard[]) {
  const keys = createKeyHub(() => 0);
  const catalog = { list: vi.fn(() => Promise.resolve(cards)) };
  dispose = renderTv(() => (
    <Keys.Provider value={keys}>
      <Home catalog={catalog} />
    </Keys.Provider>
  ));
  return { keys, catalog };
}

describe('Home on the WebGL screens', () => {
  it('shows the top films, the first title at the top, and follows focus once it rests', async () => {
    const { keys, catalog } = mount([card('1'), card('2'), card('3')]);
    await vi.advanceTimersByTimeAsync(0);
    expect(catalog.list).toHaveBeenCalledWith('movie', 'top');
    expect(screenText()).toContain('Title 1');
    expect(screenText()).toContain('Top films');
    keys.press(39, false);
    keys.press(39, false);
    keys.press(39, false); // the end of the row: stays
    expect(screenText()).toContain('Title 1'); // skimming: the top stays
    await vi.advanceTimersByTimeAsync(REST_MS);
    expect(screenText()).toContain('Title 3');
    keys.press(37, false);
    keys.press(38, false); // not for this row
    await vi.advanceTimersByTimeAsync(REST_MS);
    expect(screenText()).toContain('Title 2');
    keys.press(37, false);
    keys.press(37, false); // the start of the row: stays
    await vi.advanceTimersByTimeAsync(REST_MS);
    expect(screenText()).toContain('Title 1');
  });

  it('shows nothing at the top while the row loads', async () => {
    const keys = createKeyHub(() => 0);
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <Home catalog={{ list: () => new Promise(() => {}) }} />
      </Keys.Provider>
    ));
    keys.press(39, false); // nothing to move along yet
    await vi.advanceTimersByTimeAsync(REST_MS);
    expect(screenText()).toBe('Top films');
  });
});
