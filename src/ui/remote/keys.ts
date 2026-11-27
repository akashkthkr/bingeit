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
