import http from 'http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SERVICE_PORT } from '../shared/protocol';

function health(): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    http
      .get({ host: '127.0.0.1', port: SERVICE_PORT, path: '/api/health' }, (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve(JSON.parse(body) as Record<string, unknown>));
      })
      .on('error', reject);
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('service entry point', () => {
  it('runs the Tizen lifecycle on the fixed port with build-time settings', async () => {
    vi.stubEnv('BINGEIT_VERSION', '9.9.9');
    vi.stubEnv('BINGEIT_LISTEN', '127.0.0.1');
    const main = await import('./main');
    expect(await main.onStart()).toBe(SERVICE_PORT);
    main.onRequest();
    expect(await health()).toMatchObject({ app: 'bingeit', version: '9.9.9', runtime: `node ${process.version}` });
    await main.onStop();
    await main.onExit();
  });

  it('defaults to loopback and a development version', async () => {
    delete process.env.BINGEIT_VERSION;
    delete process.env.BINGEIT_LISTEN;
    const main = await import('./main');
    await main.onStart();
    expect(await health()).toMatchObject({ version: '0.0.0-dev' });
    await main.onExit();
  });
});
