import { describe, expect, it, vi } from 'vitest';
import { MEDIA_KEYS, actionFor, registerMediaKeys } from './keys';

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
