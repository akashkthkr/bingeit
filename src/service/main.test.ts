import { promises as fs } from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SERVICE_PORT } from '../shared/protocol';

function get(route: string): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    http
      .get({ host: '127.0.0.1', port: SERVICE_PORT, path: route }, (res) => {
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
  it('starts the engine and the API on the fixed port, cleans the cache, and stops everything', async () => {
    const data = await fs.mkdtemp(path.join(os.tmpdir(), 'bingeit-main-'));
    await fs.mkdir(path.join(data, 'cache'));
    await fs.writeFile(path.join(data, 'cache', 'leftover.tmp'), 'x');
    vi.stubEnv('BINGEIT_DATA', data);
    vi.stubEnv('BINGEIT_VERSION', '9.9.9');
    vi.stubEnv('BINGEIT_LISTEN', '127.0.0.1');
    const main = await import('./main');
    expect(await main.onStart()).toBe(SERVICE_PORT);
    main.onRequest();
    const health = await get('/api/health');
    expect(health).toMatchObject({ app: 'bingeit', version: '9.9.9', runtime: `node ${process.version}` });
    expect(health.uptimeSeconds).toBeLessThan(5); // since this service started, not the process
    expect(await get('/api/status')).toEqual({ phase: 'idle' });
    expect(await get('/api/blackbox')).toEqual({}); // no previous run recorded yet
    process.emit('uncaughtException', new Error('boom'));
    process.emit('unhandledRejection' as 'uncaughtException', new Error('late') as never);
    expect(await fs.readdir(path.join(data, 'cache'))).toEqual([]);
    await main.onStop();
    await main.onExit(); // already stopped: harmless
    const box = JSON.parse(await fs.readFile(path.join(data, 'blackbox.json'), 'utf8')) as { events: Array<{ message: string }> };
    expect(box.events.map((e) => e.message.split('\n')[0])).toEqual(['uncaught: Error: boom', 'unhandled rejection: Error: late', 'stopping']);
    vi.resetModules();
    const again = await import('./main');
    await again.onStart();
    expect(await get('/api/blackbox')).toMatchObject({ previous: { events: [{}, {}, { message: 'stopping' }] } });
    await again.onStop();
    await fs.rm(data, { recursive: true, force: true });
  });

  it('keeps serving when the cache folder cannot be cleaned', async () => {
    const data = await fs.mkdtemp(path.join(os.tmpdir(), 'bingeit-main-'));
    await fs.writeFile(path.join(data, 'cache'), 'not a folder');
    vi.stubEnv('BINGEIT_DATA', data);
    const main = await import('./main');
    await main.onStart();
    expect(await get('/api/health')).toMatchObject({ app: 'bingeit' });
    await main.onStop();
    await fs.rm(data, { recursive: true, force: true });
  });

  it('defaults to loopback, a development version and the Tizen data folder', async () => {
    delete process.env.BINGEIT_VERSION;
    delete process.env.BINGEIT_LISTEN;
    delete process.env.BINGEIT_DATA;
    const { CONFIG } = await import('./config');
    CONFIG.dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bingeit-tizen-'));
    const main = await import('./main');
    await main.onStart();
    expect(await get('/api/health')).toMatchObject({ version: '0.0.0-dev' });
    expect(await fs.readdir(CONFIG.dataDir)).toEqual(['cache']);
    await main.onExit();
    await fs.rm(CONFIG.dataDir, { recursive: true, force: true });
  });
});
