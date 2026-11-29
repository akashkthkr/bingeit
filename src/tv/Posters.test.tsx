/** @jsxImportSource @solidtv/solid */
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it } from 'vitest';
import type { TitleCard } from '../shared/catalog/catalog';
import { Posters } from './Posters';
import { nodes, renderTv, screenText, textNode } from './testing/render';

let dispose = () => {};
afterEach(() => dispose());

const card = (n: number, kind: TitleCard['kind'] = 'movie'): TitleCard => ({ id: `tt${n}`, kind, name: `Title ${n}`, poster: `https://images.metahub.space/p${n}.jpg` });
const list = (from: number, count: number) => Array.from({ length: count }, (_, k) => card(from + k));

describe('a grid of posters', () => {
  it('keeps its cells, place by place, when a new list comes: each gives its place its title, poster and name', () => {
    const [items, setItems] = createSignal(list(1, 7));
    dispose = renderTv(() => <Posters items={items()} columns={5} at={0} focused top={0} w={200} h={300} step={220} lineStep={380} room={700} image={(url) => url} />);
    const first = textNode('Title 1');
    expect(screenText()).toContain('Title 7');
    setItems([card(21, 'series'), ...list(22, 6)]); // another search's answer
    expect(textNode('Title 21')).toBe(first); // the same cell, with its new name
    expect(nodes((node) => node.src === 'https://images.metahub.space/p21.jpg')).toHaveLength(1);
    const chips = () => nodes((node) => (node as { text?: string }).text === 'SERIES').length;
    expect(chips()).toBe(1); // its kind, where the old title had none
    setItems(list(31, 3)); // fewer: the places past them go
    const names = () => nodes((node) => /^Title \d+$/.test(String((node as { text?: string }).text))).map((node) => (node as { text?: string }).text);
    expect(names()).toEqual(['Title 31', 'Title 32', 'Title 33']);
    expect(chips()).toBe(0);
  });
});
