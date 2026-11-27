import { SERVICE_APP_ID, SERVICE_PORT, type Health } from '../shared/protocol';

export interface ClientDeps {
  fetch(url: string): Promise<Response>;
  /** Asks the TV to start the background service (a no-op if it is running). */
  launch(): void;
  sleep(ms: number): Promise<void>;
}

const HEALTH_URL = `http://127.0.0.1:${SERVICE_PORT}/api/health`;

async function probe(deps: ClientDeps): Promise<Health | undefined> {
  try {
    const res = await deps.fetch(HEALTH_URL);
    if (!res.ok) return undefined;
    const body = (await res.json()) as Partial<Health>;
    return body.app === 'bingeit' ? (body as Health) : undefined;
  } catch {
    return undefined; // not listening yet
  }
}

/** Starts the engine and waits until it answers. */
export async function connect(deps: ClientDeps, { attempts = 40, delayMs = 250 } = {}): Promise<Health> {
  deps.launch();
  for (let attempt = 1; ; attempt++) {
    const health = await probe(deps);
    if (health) return health;
    if (attempt >= attempts) throw new Error('The BingeIt engine did not start');
    await deps.sleep(delayMs);
  }
}

/** The slice of the Tizen web API this module needs. */
export interface TizenApi {
  application: { launch(id: string, ok: () => void, fail: (error: Error) => void): void };
}

export function launchService(tizen: TizenApi | undefined): void {
  // Failure needs no handling here: connect() times out and the screen says so.
  tizen?.application.launch(SERVICE_APP_ID, () => {}, () => {});
}

/** The real dependencies, in the TV's web engine (or a desktop browser). */
export function browserDeps(tizen: TizenApi | undefined): ClientDeps {
  return {
    fetch: (url) => fetch(url),
    launch: () => launchService(tizen),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}
