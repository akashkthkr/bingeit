/** @jsxImportSource @solidtv/solid */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TvApp } from './App';
import { Keys, createKeyHub } from './keys';
import { renderTv, screenText } from './testing/render';

let dispose = () => {};
afterEach(() => dispose());

describe('TvApp', () => {
  it('reads the catalogue and shows Home', async () => {
    const log = vi.fn();
    const fetch = vi.fn((url: string) =>
      url.includes('/catalog/movie/top')
        ? Promise.resolve(new Response(JSON.stringify({ metas: [{ id: 'tt1', name: 'Dune' }] })))
        : Promise.reject(new Error('offline')),
    );
    const storage = localStorage;
    dispose = renderTv(() => (
      <Keys.Provider value={createKeyHub(() => 0)}>
        <TvApp storage={storage} fetch={fetch} image={(url) => url} engine={{ log } as never} />
      </Keys.Provider>
    ));
    await vi.waitFor(() => expect(screenText()).toContain('Dune'));
  });
});
