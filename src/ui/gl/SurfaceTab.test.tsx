import { cleanup, render } from '@solidjs/testing-library';
import { createSignal } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Surface } from '../../host/host';
import type { SurfaceEvent } from '../../shared/host-protocol';
import { KeysActive } from '../remote/use-keys';
import { OnScreen } from '../trailer/on-screen';
import { SurfaceTab } from './SurfaceTab';

afterEach(cleanup);

function surface() {
  let listener: (event: SurfaceEvent) => void = () => {};
  const calls: string[] = [];
  const it: Surface = {
    show: (tab, keys) => void calls.push(`show ${tab} ${keys}`),
    hide: (tab) => void calls.push(`hide ${tab}`),
    on: (l) => ((listener = l), () => void calls.push('stopped')),
    answer: (answer) => void calls.push(`answer ${JSON.stringify(answer)}`),
  };
  return { it, calls, say: (event: SurfaceEvent) => listener(event) };
}

describe('SurfaceTab', () => {
  it('tells the worker when its tab is on screen and whether focus is in it, and when it leaves', () => {
    const { it: s, calls } = surface();
    const [shown, setShown] = createSignal(false);
    const [focused, setFocused] = createSignal(false);
    const { unmount } = render(() => (
      <OnScreen.Provider value={shown}>
        <KeysActive.Provider value={focused}>
          <SurfaceTab id="home" surface={s} onUp={() => {}} onOpen={() => {}} onResume={() => {}} />
        </KeysActive.Provider>
      </OnScreen.Provider>
    ));
    expect(calls).toEqual([]); // not on screen yet
    setShown(true);
    setFocused(true);
    setFocused(false);
    setShown(false);
    expect(calls).toEqual(['show home false', 'show home true', 'show home false', 'hide home']);
    unmount();
    expect(calls.slice(4)).toEqual(['stopped', 'hide home']);
  });

  it('offers a chip\'s choices in a sheet, which has the remote until it is answered or closed', () => {
    const { it: s, calls, say } = surface();
    render(() => (
      <KeysActive.Provider value={() => true}>
        <SurfaceTab id="movies" surface={s} onUp={() => {}} onOpen={() => {}} onResume={() => {}} />
      </KeysActive.Provider>
    ));
    const sheet = { title: 'Genre', sub: 'Pick one.', options: [{ value: null, label: 'All genres' }, { value: 'Drama', label: 'Drama' }], current: null };
    const press = (keyCode: number) => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode, cancelable: true }));
    say({ type: 'sheet', sheet });
    expect(document.querySelector('[role=dialog]')?.getAttribute('aria-label')).toBe('Genre');
    expect(calls[calls.length - 1]).toBe('show movies false'); // the worker's tab waits
    press(40);
    press(13);
    expect(document.querySelector('[role=dialog]')).toBeNull();
    expect(calls.slice(-2)).toEqual(['answer {"picked":"Drama"}', 'show movies true']);
    say({ type: 'sheet', sheet });
    press(10009); // Back: closed without a choice
    expect(calls.slice(-2)).toEqual(['answer undefined', 'show movies true']);
  });

  it('acts on what happens in its tab, while it is the one on screen', () => {
    const { it: s, say } = surface();
    const [shown, setShown] = createSignal(true);
    const heard = { onUp: vi.fn(), onOpen: vi.fn(), onResume: vi.fn(), onReady: vi.fn() };
    const card = { id: '1', kind: 'movie' as const, name: 'One' };
    render(() => (
      <OnScreen.Provider value={shown}>
        <SurfaceTab id="home" surface={s} {...heard} />
        <SurfaceTab id="movies" surface={surface().it} onUp={() => {}} onOpen={() => {}} onResume={() => {}} />
      </OnScreen.Provider>
    ));
    say({ type: 'up' });
    say({ type: 'open', card });
    say({ type: 'resume', card });
    say({ type: 'ready' });
    expect([heard.onUp.mock.calls, heard.onOpen.mock.calls, heard.onResume.mock.calls, heard.onReady.mock.calls]).toEqual([[[]], [[card]], [[card]], [[]]]);
    setShown(false);
    say({ type: 'up' }); // another tab's: not this one's to act on
    expect(heard.onUp).toHaveBeenCalledTimes(1);
  });
});
