// Development builds only: replays key presses sent from a laptop
// (scripts/remote.sh), so the app can be driven and tested on the TV
// without the physical remote.
import { ENGINE } from '../service-client';

const POLL_MS = 300;

/** Not a key: tells the screens to mute the TV (scripts/remote.sh mute). The TV's own mute key never reaches apps. */
export const DEV_MUTE = 900001;

export interface DevCommands {
  mute(): void;
}

/** The part of Tizen's TV Audio Control API that muting needs (privilege tv.audio). */
export interface TvAudio {
  setMute(on: boolean): void;
  isMute(): boolean;
  setVolume(volume: number): void;
  getVolume(): number;
}

/** Mutes the TV and says so in the log; if muting is refused or does not take, turns the volume to 0. */
export function muteTv(audio: TvAudio | undefined, log: (message: string) => void): void {
  if (!audio) return log('dev: no audio control here');
  let why: string;
  try {
    audio.setMute(true);
    if (audio.isMute()) return log(`dev: muted (volume ${audio.getVolume()})`);
    why = 'mute did not take';
  } catch (error) {
    why = `mute refused (${(error as Error).message})`;
  }
  audio.setVolume(0);
  log(`dev: ${why}; volume ${audio.getVolume()}`);
}

export function startDevRemote(get: (url: string) => Promise<Response>, target: EventTarget, commands: DevCommands): () => void {
  let stopped = false;
  async function poll(): Promise<void> {
    try {
      const codes = (await (await get(`${ENGINE}/api/remote`)).json()) as number[];
      for (const keyCode of codes) {
        if (keyCode === DEV_MUTE) commands.mute();
        else target.dispatchEvent(new KeyboardEvent('keydown', { keyCode, bubbles: true, cancelable: true }));
      }
    } catch {
      // the engine is restarting
    }
    if (!stopped) setTimeout(() => void poll(), POLL_MS);
  }
  void poll();
  return () => {
    stopped = true;
  };
}
