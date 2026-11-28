/** @jsxImportSource @solidtv/solid */
import { afterEach, describe, expect, it } from 'vitest';
import { nodes, renderTv, screenText } from '../testing/render';
import { Poster } from './Tile';

let dispose = () => {};
afterEach(() => dispose());

describe('a poster', () => {
  it('shows the title\'s name instead when its picture does not come', () => {
    dispose = renderTv(() => <Poster card={{ id: 'tt1', kind: 'movie', name: 'Dune', poster: 'p/1' }} x={0} w={200} h={300} cover image={(url) => url} />);
    expect(screenText()).not.toContain('Dune');
    const picture = nodes((node) => node.src === 'p/1')[0];
    (picture?.lng as unknown as { emit(name: string, data: unknown): void }).emit('failed', { type: 'texture', error: new Error('404') });
    expect(screenText()).toContain('Dune');
    expect(nodes((node) => node.src === 'p/1')).toHaveLength(0);
  });
});
