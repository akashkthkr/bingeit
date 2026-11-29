import { describe, expect, it, vi } from 'vitest';
import { HOLD_WINDOW_MS, MEDIA_KEYS, actionFor, heldKeys, registerMediaKeys } from './keys';

describe('actionFor', () => {
  it('maps the Samsung remote and a desktop keyboard to actions', () => {
    expect(actionFor({ keyCode: 37 })).toBe('left');
    expect(actionFor({ keyCode: 38 })).toBe('up');
    expect(actionFor({ keyCode: 39 })).toBe('right');
    expect(actionFor({ keyCode: 40 })).toBe('down');
    expect(actionFor({ keyCode: 13 })).toBe('select');
    expect(actionFor({ keyCode: 10009 })).toBe('back');
    expect(actionFor({ keyCode: 27 })).toBe('back');
    expect(actionFor({ keyCode: 10252 })).toBe('playPause');
    expect(actionFor({ keyCode: 32 })).toBe('playPause');
    expect(actionFor({ keyCode: 415 })).toBe('play');
    expect(actionFor({ keyCode: 19 })).toBe('pause');
    expect(actionFor({ keyCode: 413 })).toBe('stop');
    expect(actionFor({ keyCode: 417 })).toBe('forward');
    expect(actionFor({ keyCode: 412 })).toBe('rewind');
    expect(actionFor({ keyCode: 65 })).toBeUndefined();
  });
});

describe('registerMediaKeys', () => {
  it('asks Tizen to deliver the media keys to the app', () => {
    const registerKey = vi.fn();
    registerMediaKeys({ tvinputdevice: { registerKey } });
    expect(registerKey.mock.calls.map((c) => c[0])).toEqual(MEDIA_KEYS);
  });

  it('skips keys this TV does not have, and does nothing outside a TV', () => {
    const registerKey = vi.fn(() => {
      throw new Error('not supported');
    });
    expect(() => registerMediaKeys({ tvinputdevice: { registerKey } })).not.toThrow();
    expect(() => registerMediaKeys(undefined)).not.toThrow();
  });
});

describe('heldKeys', () => {
  it('takes a keydown for a key held when the web engine says so, or when the key has not been released since its last, a moment ago', () => {
    const held = heldKeys();
    expect(held({ keyCode: 39, timeStamp: 0 }, false)).toBe(false);
    expect(held({ keyCode: 39, timeStamp: 500 }, false)).toBe(true); // not released: the remote repeating it
    expect(held({ keyCode: 40, timeStamp: 510 }, false)).toBe(false); // another key
    expect(held({ keyCode: 39, timeStamp: 600 }, true)).toBe(false); // released
    expect(held({ keyCode: 39, timeStamp: 650 }, false)).toBe(false); // pressed again: a press of its own
    expect(held({ keyCode: 39, timeStamp: 650 + HOLD_WINDOW_MS }, false)).toBe(false); // its release was never heard: too long ago to be a repeat
    expect(held({ keyCode: 37, timeStamp: 5000, repeat: true }, false)).toBe(true); // the web engine's word
  });
});
