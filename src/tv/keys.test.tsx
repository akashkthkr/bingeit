/** @jsxImportSource @solidtv/solid */
import { createRoot, createSignal } from 'solid-js';
import { describe, expect, it } from 'vitest';
import { Keys, createKeyHub, useAllKeys, useKeys } from './keys';

describe('the key hub', () => {
  it('turns key presses into actions for whoever listens, ignores releases, and times each one', () => {
    let clock = 0;
    const timed: Array<[number, number]> = [];
    const hub = createKeyHub(() => clock, (at, ms) => timed.push([at, ms]));
    const heard: string[] = [];
    const stop = hub.listen((action) => {
      heard.push(action);
      clock += 4; // the screens' work
    });
    hub.press(39, false);
    hub.press(39, true);
    hub.press(999, false); // not a key the app uses: nobody hears it, still timed
    stop();
    hub.press(37, false);
    expect(heard).toEqual(['right']);
    expect(timed).toEqual([[0, 4], [4, 0], [4, 0]]);
  });

  it('gives a screen the keys while it is mounted and enabled', () => {
    const hub = createKeyHub(() => 0);
    const heard: string[] = [];
    const [enabled, setEnabled] = createSignal(true);
    const dispose = createRoot((dispose) => {
      Keys.Provider({
        value: hub,
        get children() {
          useKeys((action) => heard.push(action), enabled);
          return undefined;
        },
      });
      return dispose;
    });
    hub.press(40, false);
    setEnabled(false);
    hub.press(38, false);
    dispose();
    setEnabled(true);
    hub.press(37, false);
    expect(heard).toEqual(['down']);
  });

  it('settles who hears a key when it arrives: one given the remote by that very key does not hear it too', () => {
    const hub = createKeyHub(() => 0);
    let focus: 'tab' | 'bar' = 'tab';
    const heard: string[] = [];
    // Up in the tab gives focus to the bar; Down in the bar gives it back. Whichever was made first.
    hub.listen((action) => (heard.push(`bar:${action}`), (focus = 'tab')), () => focus === 'bar');
    hub.listen((action) => (heard.push(`tab:${action}`), (focus = 'bar')), () => focus === 'tab');
    hub.press(38, false);
    expect(heard).toEqual(['tab:up']);
    hub.press(40, false);
    expect(heard).toEqual(['tab:up', 'bar:down']);
  });

  it('is enabled unless told otherwise', () => {
    const hub = createKeyHub(() => 0);
    const heard: string[] = [];
    createRoot(() =>
      Keys.Provider({
        value: hub,
        get children() {
          useKeys((action) => heard.push(action));
          return undefined;
        },
      }),
    );
    hub.press(13, false);
    expect(heard).toEqual(['select']);
  });

  it('lets a screen hear every key, also those that are no action of the app\'s', () => {
    const hub = createKeyHub(() => 0);
    const heard: Array<string | undefined> = [];
    const actions: string[] = [];
    const [enabled, setEnabled] = createSignal(true);
    const dispose = createRoot((dispose) => {
      Keys.Provider({
        value: hub,
        get children() {
          useAllKeys((action) => heard.push(action), enabled);
          useAllKeys((action) => heard.push(`also ${action}`)); // enabled unless told otherwise
          useKeys((action) => actions.push(action));
          return undefined;
        },
      });
      return dispose;
    });
    hub.press(65, false);
    hub.press(13, false);
    setEnabled(false);
    hub.press(65, false);
    dispose();
    hub.press(13, false);
    expect(heard).toEqual([undefined, 'also undefined', 'select', 'also select', 'also undefined']);
    expect(actions).toEqual(['select']);
  });
});
