import { describe, expect, it, vi } from 'vitest';
import { SERVICE_APP_ID, SERVICE_PORT, type Health } from '../shared/protocol';
import { browserDeps, connect, launchService } from './service-client';

const health: Health = { app: 'bingeit', version: '1.0.0', runtime: 'node v12.16.3', uptimeSeconds: 3 };
const ok = (body: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) } as Response);

function deps(responses: Array<() => Promise<Response>>) {
  return {
    fetch: vi.fn((_url: string) => (responses.shift() ?? (() => Promise.reject(new Error('down'))))()),
    launch: vi.fn(),
    sleep: vi.fn(() => Promise.resolve()),
  };
}

describe('connect', () => {
  it('launches the service, then returns its health from the loopback port', async () => {
    const d = deps([() => ok(health)]);
    await expect(connect(d)).resolves.toEqual(health);
    expect(d.launch).toHaveBeenCalledTimes(1);
    expect(d.fetch).toHaveBeenCalledWith(`http://127.0.0.1:${SERVICE_PORT}/api/health`);
    expect(d.sleep).not.toHaveBeenCalled();
  });

  it('retries while the service is starting: refused, not ok, or not BingeIt', async () => {
    const d = deps([
      () => Promise.reject(new Error('refused')),
      () => Promise.resolve({ ok: false } as Response),
      () => ok({ app: 'something-else' }),
      () => ok(health),
    ]);
    await expect(connect(d, { attempts: 4, delayMs: 250 })).resolves.toEqual(health);
    expect(d.sleep).toHaveBeenCalledTimes(3);
    expect(d.sleep).toHaveBeenCalledWith(250);
  });

  it('gives up after the last attempt', async () => {
    const d = deps([]);
    await expect(connect(d, { attempts: 3, delayMs: 1 })).rejects.toThrow('The BingeIt engine did not start');
    expect(d.fetch).toHaveBeenCalledTimes(3);
    expect(d.sleep).toHaveBeenCalledTimes(2);
  });
});

describe('launchService', () => {
  it('asks Tizen to launch the background service', () => {
    const launch = vi.fn();
    launchService({ application: { launch } });
    expect(launch).toHaveBeenCalledWith(SERVICE_APP_ID, expect.any(Function), expect.any(Function));
    // Neither callback throws: a failed launch shows up as connect() giving up.
    const [, onLaunched, onFailed] = launch.mock.calls[0] as [string, () => void, (e: Error) => void];
    onLaunched();
    onFailed(new Error('no'));
  });

  it('does nothing outside a TV (a desktop browser during development)', () => {
    expect(() => launchService(undefined)).not.toThrow();
  });
});

describe('browserDeps', () => {
  it('wires fetch, the Tizen launch and a timer-based sleep', async () => {
    const launch = vi.fn();
    const fetchStub = vi.fn(() => Promise.resolve(new Response('{}')));
    vi.stubGlobal('fetch', fetchStub);
    const d = browserDeps({ application: { launch } });
    await d.fetch('http://x/');
    expect(fetchStub).toHaveBeenCalledWith('http://x/');
    d.launch();
    expect(launch).toHaveBeenCalledTimes(1);
    vi.useFakeTimers();
    const slept = d.sleep(100);
    vi.advanceTimersByTime(100);
    await expect(slept).resolves.toBeUndefined();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});
