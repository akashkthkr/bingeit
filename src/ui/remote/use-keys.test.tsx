import { cleanup, render } from '@solidjs/testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useKeys } from './use-keys';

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
});
