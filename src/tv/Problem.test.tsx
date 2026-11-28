/** @jsxImportSource @solidtv/solid */
import { createSignal } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COLOR, TYPE } from '../ui/design/tokens';
import { Keys, createKeyHub } from './keys';
import { Problem } from './Problem';
import { nodes, renderTv, sayLoaded, textNode } from './testing/render';
import { lineY } from './text';

let dispose = () => {};
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  dispose();
  vi.useRealTimers();
});

describe('a plain message that something went wrong, on the WebGL screens', () => {
  it('says what went wrong under its title, on the page\'s own colour, and goes back on OK or Back', async () => {
    const onBack = vi.fn();
    const [enabled, setEnabled] = createSignal(false);
    const keys = createKeyHub(() => 0);
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <Problem message="The engine could not find the torrent" enabled={enabled} onBack={onBack} />
      </Keys.Provider>
    ));
    expect(nodes((node) => node.color === COLOR.bg).map((node) => [node.w, node.h])).toEqual([[1920, 1080]]);
    // 96 units of padding, a title's line of 99 and 24 under it; the hint 16 under the words' 44.
    expect(textNode('Something went wrong')).toMatchObject({ x: 120, y: lineY(TYPE.problemTitle, 96), color: COLOR.text });
    const words = textNode('The engine could not find the torrent');
    expect(words).toMatchObject({ x: 120, y: lineY(TYPE.message, 219), color: COLOR.alert, maxWidth: 1680 });
    expect(textNode('Press OK or Back to return.')).toMatchObject({ y: lineY(TYPE.messageHint, 219 + 44 + 16), color: COLOR.muted });
    await vi.advanceTimersByTimeAsync(600);
    sayLoaded(words, 1680, 132); // three lines of words: the hint under them
    expect(textNode('Press OK or Back to return.').y).toBe(lineY(TYPE.messageHint, 219 + 132 + 16));
    keys.press(13, false); // the remote is not this screen's yet
    expect(onBack).not.toHaveBeenCalled();
    setEnabled(true);
    keys.press(39, false);
    keys.press(13, false);
    keys.press(10009, false);
    expect(onBack).toHaveBeenCalledTimes(2);
  });
});
