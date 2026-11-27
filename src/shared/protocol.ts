/** What the screens and the background service say to each other over loopback HTTP. */

/** The service listens here; the screens reach it at http://127.0.0.1:SERVICE_PORT. */
export const SERVICE_PORT = 8642;

export interface Health {
  app: 'bingeit';
  version: string;
  /** The service's JavaScript runtime, e.g. "node v12.16.3" on the TV. */
  runtime: string;
  uptimeSeconds: number;
}

/** Tizen IDs (tizen/config.xml): the screens app and its background service. */
export const PACKAGE_ID = 'BingeItApp';
export const SERVICE_APP_ID = `${PACKAGE_ID}.Engine`;
