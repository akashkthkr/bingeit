/** @jsxImportSource @solidtv/solid */
import { createRoot, createSignal } from 'solid-js';
import { describe, expect, it } from 'vitest';
import { GLIDE_IDLE_MS, GLIDE_MS, GLIDE_ROW_MS } from '../ui/design/motion';
import { Keys, createKeyHub, useAllKeys, useGliding, useKeys } from './keys';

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

  /** A hub on a clock the test moves, its timers run by `run`. */
  function paced() {
    let clock = 0;
    const timers: Array<{ at: number; run(): void }> = [];
    const timed: Array<[number, number, number | undefined]> = [];
    const hub = createKeyHub(
      () => clock,
      (at, ms, pressed) => timed.push([at, ms, pressed]),
      (run, ms) => {
        const timer = { at: clock + ms, run };
        timers.push(timer);
        return timer;
      },
      (timer) => void (timers.includes(timer as never) && timers.splice(timers.indexOf(timer as never), 1)),
    );
    /** Moves the clock on, running the timers that fall due, in order. */
    const pass = (ms: number) => {
      const until = clock + ms;
      for (let next = timers.filter((t) => t.at <= until).sort((a, b) => a.at - b.at)[0]; next; next = timers.filter((t) => t.at <= until).sort((a, b) => a.at - b.at)[0]) {
        timers.splice(timers.indexOf(next), 1);
        clock = next.at;
        next.run();
      }
      clock = until;
    };
    return { hub, pass, timed, now: () => clock };
  }

  it('paces a held direction key for the screens that ask: a step every GLIDE_MS, whatever the remote\'s repeats', () => {
    const { hub, pass, timed, now } = paced();
    const steps: Array<[string, number]> = [];
    const every: string[] = [];
    hub.listen((action) => steps.push([action, now()]), undefined, true);
    hub.listen((action) => every.push(action)); // one that takes every repeat (the player's scrubbing)
    hub.press(39, false, 1); // the press itself: at once
    expect(hub.gliding()).toBeUndefined();
    pass(500);
    hub.press(39, false, 2, 3, true); // the remote's first repeat, long after: a step at once
    expect(hub.gliding()).toBe('right');
    for (let k = 0; k < 9; k++) {
      pass(100);
      hub.press(39, false, undefined, undefined, true);
    }
    pass(50);
    expect(steps).toEqual([
      ['right', 0],
      ['right', 500],
      ['right', 500 + GLIDE_MS],
      ['right', 500 + 2 * GLIDE_MS],
      ['right', 500 + 3 * GLIDE_MS],
      ['right', 500 + 4 * GLIDE_MS],
    ]);
    expect(every).toHaveLength(11);
    // Each key is timed as it comes, and each step taken later as it is taken.
    expect(timed.filter(([at]) => at === 500 + GLIDE_MS)).toEqual([[500 + GLIDE_MS, 0, undefined]]);
    expect(timed).toHaveLength(11 + 4);
  });

  it('ends the glide where it is seen when the key is released: a step still waiting is not taken', () => {
    const { hub, pass } = paced();
    const steps: string[] = [];
    hub.listen((action) => steps.push(action), undefined, true);
    hub.press(40, false);
    pass(500);
    hub.press(40, false, undefined, undefined, true);
    pass(100);
    hub.press(40, false, undefined, undefined, true); // its step waits for its time
    expect(steps).toEqual(['down', 'down']);
    hub.press(40, true);
    expect(hub.gliding()).toBeUndefined();
    pass(GLIDE_ROW_MS);
    expect(steps).toEqual(['down', 'down']);
    // A row every GLIDE_ROW_MS while it is held.
    hub.press(38, false);
    hub.press(38, false, undefined, undefined, true);
    pass(GLIDE_ROW_MS - 1);
    expect(steps).toEqual(['down', 'down', 'up']);
    pass(1);
    expect(steps).toEqual(['down', 'down', 'up', 'up']);
  });

  it('ends the glide by itself should the release not be heard, and never paces a press of its own or another key', () => {
    const { hub, pass } = paced();
    const steps: string[] = [];
    hub.listen((action) => steps.push(action), undefined, true);
    hub.press(39, false);
    hub.press(39, false, undefined, undefined, true); // waits
    expect(hub.gliding()).toBe('right');
    pass(GLIDE_IDLE_MS - 1);
    expect(hub.gliding()).toBe('right'); // (its step was taken meanwhile)
    pass(1);
    expect(hub.gliding()).toBeUndefined();
    expect(steps).toEqual(['right', 'right']);
    // Pressed again and again, never held: every press at once.
    hub.press(39, false);
    hub.press(39, false);
    // Held, then another key pressed: the glide is over, the key heard at once.
    hub.press(39, false, undefined, undefined, true);
    hub.press(37, false);
    pass(GLIDE_MS);
    expect(steps).toEqual(['right', 'right', 'right', 'right', 'left']);
    // A held key that is no direction is not paced.
    hub.press(13, false, undefined, undefined, true);
    hub.press(13, false, undefined, undefined, true);
    expect(steps.slice(-2)).toEqual(['select', 'select']);
    expect(hub.gliding()).toBeUndefined();
  });

  it('gives a screen its keys in steps when it asks, and says which way a held key glides', () => {
    const { hub, pass } = paced();
    const heard: string[] = [];
    let gliding: () => string | undefined = () => 'not asked';
    createRoot(() =>
      Keys.Provider({
        value: hub,
        get children() {
          useKeys((action) => heard.push(action), undefined, true);
          gliding = useGliding();
          return undefined;
        },
      }),
    );
    hub.press(37, false);
    hub.press(37, false, undefined, undefined, true);
    hub.press(37, false, undefined, undefined, true);
    expect([heard, gliding()]).toEqual([['left'], 'left']);
    pass(GLIDE_MS);
    expect(heard).toEqual(['left', 'left']);
  });
});
