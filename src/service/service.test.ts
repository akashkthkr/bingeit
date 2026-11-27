import http from 'http';
import { afterEach, describe, expect, it } from 'vitest';
import { createService, type Service } from './service';

const options = { port: 0, host: '127.0.0.1', version: '1.0.0', runtime: 'test', uptimeSeconds: () => 1 };

function request(port: number, method: string, path: string): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

let service: Service | undefined;
afterEach(async () => {
  await service?.stop();
  service = undefined;
});

describe('createService', () => {
  it('serves health as JSON with an open CORS header, ignoring the query string', async () => {
    service = createService(options);
    const port = await service.start();
    const res = await request(port, 'GET', '/api/health?x=1');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/json');
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(JSON.parse(res.body)).toMatchObject({ app: 'bingeit', version: '1.0.0' });
  });

  it('serves the trailer page as HTML, for the screens to embed', async () => {
    service = createService(options);
    const port = await service.start();
    const res = await request(port, 'GET', '/trailer.html?v=abc&mode=preview');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(res.body).toContain('iframe_api');
  });

  it('passes images through for the screens, only from the catalogue\'s image hosts', async () => {
    service = createService(options);
    const port = await service.start();
    expect((await request(port, 'GET', `/img?u=${encodeURIComponent('https://evil.example/x.jpg')}`)).status).toBe(403);
    expect((await request(port, 'GET', '/img')).status).toBe(403);
  });

  it('answers a CORS preflight with 204', async () => {
    service = createService(options);
    const port = await service.start();
    const res = await request(port, 'OPTIONS', '/api/health');
    expect(res.status).toBe(204);
    expect(res.body).toBe('');
  });

  it('rejects start when the port is taken', async () => {
    service = createService(options);
    const port = await service.start();
    const second = createService({ ...options, port });
    await expect(second.start()).rejects.toThrow(/EADDRINUSE/);
  });

  it('stops cleanly, and stopping twice or before starting is harmless', async () => {
    const idle = createService(options);
    await idle.stop();
    service = createService(options);
    const port = await service.start();
    await service.stop();
    await service.stop();
    await expect(request(port, 'GET', '/api/health')).rejects.toThrow(/ECONNREFUSED/);
  });
});
