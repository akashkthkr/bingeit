import { afterEach, describe, expect, it, vi } from 'vitest';
import apps from './apps.json';
import { identityOf } from './identity';

describe('identityOf', () => {
  it('is the TV app unless a build names another', () => {
    expect(identityOf(undefined)).toEqual(apps.tv);
    expect(identityOf('tv-gl')).toEqual(apps['tv-gl']);
  });

  it('refuses a name it does not know', () => {
    expect(() => identityOf('nope')).toThrow('unknown app "nope"');
  });

  it('gives every app its own of everything two installed apps would fight over', () => {
    const all = Object.values(apps);
    for (const field of ['package', 'name', 'widget', 'servicePort', 'peerPort'] as const) {
      expect(new Set(all.map((app) => app[field])).size).toBe(all.length);
    }
  });

  it('draws with WebGL in the one app made for it', () => {
    expect(Object.entries(apps).filter(([, app]) => app.gl).map(([name]) => name)).toEqual(['tv-gl']);
  });

  it('keeps to what Tizen accepts as a package id: ten letters or digits', () => {
    for (const app of Object.values(apps)) expect(app.package).toMatch(/^[A-Za-z0-9]{10}$/);
  });
});

describe('the build’s own identity', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('is the TV app in an ordinary build', async () => {
    const protocol = await import('./protocol');
    expect(protocol.APP).toEqual(apps.tv);
    expect(protocol.SERVICE_PORT).toBe(8642);
    expect(protocol.SERVICE_APP_ID).toBe('BingeItApp.Engine');
  });

  it('is the app a build names (scripts/build.mjs --app)', async () => {
    vi.stubEnv('BINGEIT_APP', 'tv-gl');
    vi.resetModules();
    const protocol = await import('./protocol');
    expect(protocol.SERVICE_PORT).toBe(8643);
    expect(protocol.SERVICE_APP_ID).toBe('BingeItWGL.Engine');
    const { CONFIG } = await import('../service/config');
    expect(CONFIG.dataDir).toBe('/opt/usr/home/owner/apps_rw/BingeItWGL/data');
    expect(CONFIG.peerPort).toBe(6882);
  });
});
