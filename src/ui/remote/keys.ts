// The Samsung remote's keys (Tizen key codes) and a desktop keyboard, as actions.

export type Action =
  | 'up' | 'down' | 'left' | 'right' | 'select' | 'back'
  | 'playPause' | 'play' | 'pause' | 'stop' | 'forward' | 'rewind';

const CODES: Record<number, Action> = {
  37: 'left',
  38: 'up',
  39: 'right',
  40: 'down',
  13: 'select',
  10009: 'back', // remote Back
  27: 'back', // Escape on a desktop
  10252: 'playPause',
  32: 'playPause', // Space on a desktop
  415: 'play',
  19: 'pause',
  413: 'stop',
  417: 'forward',
  412: 'rewind',
};

export function actionFor(event: { keyCode: number }): Action | undefined {
  return CODES[event.keyCode];
}

/** A key still down is taken as held when its next keydown comes within this long (the remote's first repeat
 * comes ~0.5 s after the press, the others ~0.1 s apart). */
export const HOLD_WINDOW_MS = 1000;

/**
 * Says of each keydown whether its key is being held: the web engine says so (`repeat`), or the key has not
 * been released since its last keydown, a moment ago. Told of each release too. A held key's repeats are
 * paced (tv/keys.ts); a key pressed again is never taken for one, as its release is heard in between.
 */
export function heldKeys(): (event: { keyCode: number; repeat?: boolean; timeStamp: number }, up: boolean) => boolean {
  const down = new Map<number, number>();
  return (event, up) => {
    if (up) {
      down.delete(event.keyCode);
      return false;
    }
    const last = down.get(event.keyCode);
    down.set(event.keyCode, event.timeStamp);
    return !!event.repeat || (last !== undefined && event.timeStamp - last < HOLD_WINDOW_MS);
  };
}

/** Keys Tizen sends to the app only once registered (the arrows, Enter and Back always arrive). */
export const MEDIA_KEYS = ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop', 'MediaFastForward', 'MediaRewind'];

export interface TizenInput {
  tvinputdevice: { registerKey(name: string): void };
}

export function registerMediaKeys(tizen: TizenInput | undefined): void {
  for (const key of MEDIA_KEYS) {
    try {
      tizen?.tvinputdevice.registerKey(key);
    } catch {
      // a remote without this key
    }
  }
}
