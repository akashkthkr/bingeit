/** @jsxImportSource @solidtv/solid */
import { Config, type ElementNode } from '@solidtv/solid';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COLOR, SIZE, TYPE } from '../ui/design/tokens';
import { createToasts } from '../ui/shell/toasts';
import { nodes, renderTv, sayLoaded, screenText, textNode } from './testing/render';
import { lineY } from './text';
import { Toast } from './Toast';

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

const box = () => nodes((node) => node.color === COLOR.toast)[0] as ElementNode;

describe('a message on the WebGL screens', () => {
  it('shows one at a time in the middle under the top edge, its box fitted to its words, and goes after a few seconds', async () => {
    const toasts = createToasts(1000);
    dispose = renderTv(() => <Toast toasts={toasts} />);
    expect(screenText()).toBe('');
    toasts.show('Added Dune to My List');
    const words = textNode('Added Dune to My List');
    const holder = words.parent as ElementNode;
    // Until its words are laid out there is no box to fit to them: nothing shows yet.
    expect([holder.y, box().alpha, words.alpha]).toEqual([80 + SIZE.rise, 0, 0]);
    sayLoaded(words, 300, 33);
    // 30 of padding each side, 18 above and below a line of 33; 80 under the top; centred.
    expect([holder.x, holder.y, box().w, box().h, box().alpha, words.alpha]).toEqual([(1920 - 360) / 2, 80, 360, 69, 1, 1]);
    expect([words.x, words.y, words.color, words.maxWidth]).toEqual([30, lineY(TYPE.toast, 18), COLOR.text, 900]);
    // Another takes its place, in place: the box follows its words, on a whole unit.
    toasts.show('Removed Dune from My List');
    expect(textNode('Removed Dune from My List')).toBe(words);
    sayLoaded(words, 341, 33);
    expect([holder.x, holder.y, box().w, box().alpha]).toEqual([760, 80, 401, 1]);
    // Words too long for one line wrap: the box is then as wide as it may be, half the screen.
    sayLoaded(words, 870, 66);
    expect([holder.x, box().w, box().h]).toEqual([480, 960, 2 * 33 + 36]);
    vi.advanceTimersByTime(999);
    expect(screenText()).toBe('Removed Dune from My List');
    await vi.advanceTimersByTimeAsync(1);
    expect(screenText()).toBe('');
  });

  it('rises into place as it fades in', () => {
    Config.animationsEnabled = true;
    const toasts = createToasts();
    dispose = renderTv(() => <Toast toasts={toasts} />);
    toasts.show('Liked');
    const words = textNode('Liked');
    sayLoaded(words, 70, 33);
    // Where it starts from: the motion itself is the renderer's.
    expect([(words.parent as ElementNode).y, box().alpha, words.alpha, box().w]).toEqual([80 + SIZE.rise, 0, 0, 130]);
  });
});
