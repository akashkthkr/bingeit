/** @jsxImportSource @solidtv/solid */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TvApp } from './App';
import { Keys, createKeyHub } from './keys';
import { renderTv, screenText } from './testing/render';

let dispose = () => {};
afterEach(() => dispose());

describe('TvApp', () => {
  it('reads the catalogue and shows Home; OK says which title it would open', async () => {
    const log = vi.fn();
    const fetch = vi.fn((url: string) =>
      url.includes('/catalog/movie/top')
        ? Promise.resolve(new Response(JSON.stringify({ metas: [{ id: 'tt1', name: 'Dune', poster: 'https://images.metahub.space/poster/small/tt1/img' }] })))
        : Promise.reject(new Error('offline')),
    );
    const storage = localStorage;
    const keys = createKeyHub(() => 0);
    dispose = renderTv(() => (
      <Keys.Provider value={keys}>
        <TvApp storage={storage} fetch={fetch} image={(url) => url} prepare={() => {}} engine={{ log } as never} />
      </Keys.Provider>
    ));
    await vi.waitFor(() => expect(screenText()).toContain('Dune'));
    keys.press(13, false);
    expect(log).toHaveBeenCalledWith('open tt1');
  });
});
