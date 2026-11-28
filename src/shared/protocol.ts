/** What the screens and the background service say to each other over loopback HTTP. */
import { identityOf } from './identity';

/** The app this build is: the one scripts/build.mjs --app names, the current app otherwise. */
export const APP = identityOf(import.meta.env.BINGEIT_APP);

/** The service listens here; the screens reach it at http://127.0.0.1:SERVICE_PORT. */
export const SERVICE_PORT = APP.servicePort;

export interface Health {
  app: 'bingeit';
  version: string;
  /** The service's JavaScript runtime, e.g. "node v12.16.3" on the TV. */
  runtime: string;
  uptimeSeconds: number;
}

/** Tizen IDs (tizen/config.xml): the screens app and its background service. */
export const PACKAGE_ID = APP.package;
export const SERVICE_APP_ID = `${PACKAGE_ID}.Engine`;
