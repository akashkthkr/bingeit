// Entry point of the Tizen background service (bundled for the TV's Node 12).
// The platform calls these lifecycle functions; see tizen/config.xml.
import { SERVICE_PORT } from '../shared/protocol';
import { createService } from './service';

const service = createService({
  port: SERVICE_PORT,
  // Loopback only, so the engine is not reachable from the network. A
  // development build sets BINGEIT_LISTEN=0.0.0.0 to test from the laptop.
  host: process.env.BINGEIT_LISTEN ?? '127.0.0.1',
  version: process.env.BINGEIT_VERSION ?? '0.0.0-dev',
  runtime: `node ${process.version}`,
  uptimeSeconds: () => process.uptime(),
});

export function onStart(): Promise<number> {
  return service.start();
}

export function onRequest(): void {
  // Launch requests while running need no action: the server is already up.
}

export function onStop(): Promise<void> {
  return service.stop();
}

export function onExit(): Promise<void> {
  return service.stop();
}
