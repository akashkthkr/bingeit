import { describe, expect, it } from 'vitest';
import { route } from './routes';

const context = { version: '1.2.3', runtime: 'node v12.16.3', uptimeSeconds: () => 41.6 };

describe('route', () => {
  it('reports health', () => {
    expect(route('GET', '/api/health', context)).toEqual({
      status: 200,
      body: { app: 'bingeit', version: '1.2.3', runtime: 'node v12.16.3', uptimeSeconds: 42 },
    });
  });

  it('answers 404 for an unknown path', () => {
    expect(route('GET', '/nope', context)).toEqual({ status: 404, body: { error: 'not found' } });
  });

  it('answers 404 for the right path with the wrong method', () => {
    expect(route('POST', '/api/health', context).status).toBe(404);
  });
});
