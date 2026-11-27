// The page's entry (docs/tv-rendering.md): start the engine, hand the screens to the worker, stay idle.
import bricolage from '../ui/fonts/BricolageGrotesque.woff2?url';
import fraunces from '../ui/fonts/Fraunces.woff2?url';
import manrope from '../ui/fonts/Manrope.woff2?url';
import { FONT } from '../ui/design/tokens';
import { DEV_MUTE, muteTv, startDevRemote, type TvAudio } from '../ui/remote/dev-remote';
import { registerMediaKeys, type TizenInput } from '../ui/remote/keys';
import { engineClient, launchService, type TizenApi } from '../ui/service-client';
import { fontUrls, type Xhr } from './fonts';
import { startHost } from './host';
import { AppWorker } from './worker';

export async function main(win: Window & typeof globalThis, dev: boolean): Promise<void> {
  const tv = win as unknown as { tizen?: TizenApi & TizenInput & { tvaudiocontrol?: TvAudio } };
  registerMediaKeys(tv.tizen);
  launchService(tv.tizen);
  const canvas = win.document.getElementById('screen') as HTMLCanvasElement & { transferControlToOffscreen(): OffscreenCanvas };
  const fonts = await fontUrls({ [FONT.body]: manrope, [FONT.display]: bricolage, [FONT.logo]: fraunces }, () => new win.XMLHttpRequest() as unknown as Xhr, (blob) => win.URL.createObjectURL(blob));
  startHost({ canvas, worker: new AppWorker(), keys: win.document, storage: win.localStorage, screen: { width: win.innerWidth, height: win.innerHeight }, fonts, imagesThroughEngine: tv.tizen === undefined, dev });
  if (dev) {
    const engine = engineClient({ fetch: (url, init) => win.fetch(url, init) });
    // Keys from the laptop (scripts/remote.sh) reach the page as if from the remote; `mute` keeps the TV quiet.
    startDevRemote((url) => win.fetch(url), win.document, { mute: () => muteTv(tv.tizen?.tvaudiocontrol, engine.log) });
  }
}

void main(window, import.meta.env.BINGEIT_DEV === true);
export { DEV_MUTE };
