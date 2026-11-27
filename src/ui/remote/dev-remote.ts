// Development builds only: replays key presses sent from a laptop
// (scripts/remote.sh), so the app can be driven and tested on the TV
// without the physical remote.
import { ENGINE } from '../service-client';

const POLL_MS = 300;

export function startDevRemote(get: (url: string) => Promise<Response>, target: EventTarget): () => void {
  let stopped = false;
  async function poll(): Promise<void> {
    try {
      const codes = (await (await get(`${ENGINE}/api/remote`)).json()) as number[];
      for (const keyCode of codes) target.dispatchEvent(new KeyboardEvent('keydown', { keyCode, bubbles: true, cancelable: true }));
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
