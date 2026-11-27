import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KeysActive, useKeys } from './use-keys';

afterEach(cleanup);

describe('useKeys', () => {
  it('delivers remote actions while mounted, ignores other keys, and stops when gone', () => {
    const handler = vi.fn();
    render(() => {
      useKeys(handler);
      return <div />;
    });
    const enter = new KeyboardEvent('keydown', { keyCode: 13, cancelable: true });
    document.dispatchEvent(enter);
    document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 65 }));
    expect(handler.mock.calls).toEqual([['select']]);
    expect(enter.defaultPrevented).toBe(true);
    cleanup();
    document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 13 }));
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('leaves a key that another part of the screen already handled', () => {
    const first = vi.fn();
    const second = vi.fn();
    render(() => {
      useKeys(first);
      useKeys(second);
      return <div />;
    });
    document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 38, cancelable: true }));
    expect(first).toHaveBeenCalledWith('up');
    expect(second).not.toHaveBeenCalled();
  });

  it('stays quiet while switched off, leaving the key to whatever is open on top', () => {
    const below = vi.fn();
    const sheet = vi.fn();
    let open = true;
    render(() => {
      useKeys(below, () => !open);
      useKeys(sheet);
      return <div />;
    });
    document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 40, cancelable: true }));
    expect(below).not.toHaveBeenCalled();
    expect(sheet).toHaveBeenCalledWith('down');
    open = false;
    document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 40, cancelable: true }));
    expect(below).toHaveBeenCalledWith('down');
  });

  it('stays quiet in a screen that is not on top', () => {
    const handler = vi.fn();
    function Quiet() {
      useKeys(handler);
      return <div />;
    }
    render(() => (
      <KeysActive.Provider value={() => false}>
        <Quiet />
      </KeysActive.Provider>
    ));
    document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 13 }));
    expect(handler).not.toHaveBeenCalled();
  });
});
