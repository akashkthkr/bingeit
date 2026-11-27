import { PassThrough, Readable } from 'stream';
import type http from 'http';
import { describe, expect, it } from 'vitest';
import { allowedImage, serveImage, type Get } from './images';

function upstream(status: number, headers: Record<string, string>, body = ''): http.IncomingMessage {
  const stream = Readable.from([Buffer.from(body)]) as unknown as http.IncomingMessage;
  Object.assign(stream, { statusCode: status, headers });
  return stream;
}

function reply() {
  const out = new PassThrough();
  const chunks: Buffer[] = [];
  out.on('data', (c: Buffer) => chunks.push(c));
  const headers: Record<string, string> = {};
  const res = Object.assign(out, {
    statusCode: 0,
    setHeader: (name: string, value: string) => void (headers[name] = value),
  }) as unknown as http.ServerResponse;
  const done = new Promise<void>((resolve) => out.on('finish', () => resolve()));
  return { res, headers, done, body: () => Buffer.concat(chunks).toString(), status: () => (res as unknown as { statusCode: number }).statusCode };
}

const answering = (answers: Record<string, http.IncomingMessage | 'error'>): Get & { asked: string[] } => {
  const asked: string[] = [];
  const get = ((url: string, callback: (response: http.IncomingMessage) => void) => {
    asked.push(url);
    const handlers: Array<() => void> = [];
    const answer = answers[url];
    setTimeout(() => (answer === 'error' || answer === undefined ? handlers.forEach((h) => h()) : callback(answer)));
    return { on: (_event: 'error', listener: () => void) => handlers.push(listener) };
  }) as Get & { asked: string[] };
  get.asked = asked;
  return get;
};

describe('image pass-through', () => {
  it('allows only the catalogue\'s image hosts, over https', () => {
    expect(allowedImage('https://images.metahub.space/poster/small/tt1/img')).toBe(true);
    expect(allowedImage('https://assets.fanart.tv/x.jpg')).toBe(true);
    expect(allowedImage('https://media.kitsu.app/a.jpg')).toBe(true);
    expect(allowedImage('https://metahub.space/x')).toBe(true);
    expect(allowedImage('http://images.metahub.space/x')).toBe(false);
    expect(allowedImage('https://evil.example/metahub.space')).toBe(false);
    expect(allowedImage('https://notmetahub.space/x')).toBe(false);
    expect(allowedImage('not a url')).toBe(false);
  });

  it('passes an image through with its type, cacheable, following redirects to allowed hosts', async () => {
    const get = answering({
      'https://images.metahub.space/a': upstream(302, { location: '/b' }),
      'https://images.metahub.space/b': upstream(200, { 'content-type': 'image/jpeg' }, 'JPEG'),
    });
    const r = reply();
    serveImage(r.res, 'https://images.metahub.space/a', get);
    await r.done;
    expect(r.status()).toBe(200);
    expect(r.body()).toBe('JPEG');
    expect(r.headers).toEqual({ 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' });
    expect(get.asked).toEqual(['https://images.metahub.space/a', 'https://images.metahub.space/b']);
  });

  it('refuses other hosts, also as a redirect target, and fails on errors, bad answers and too many redirects', async () => {
    const statusOf = async (url: string, get: Get) => {
      const r = reply();
      serveImage(r.res, url, get);
      await r.done;
      return r.status();
    };
    expect(await statusOf('https://evil.example/x', answering({}))).toBe(403);
    expect(await statusOf('https://images.metahub.space/r', answering({ 'https://images.metahub.space/r': upstream(301, { location: 'https://evil.example/x' }) }))).toBe(403);
    expect(await statusOf('https://images.metahub.space/missing', answering({ 'https://images.metahub.space/missing': upstream(404, {}) }))).toBe(502);
    expect(await statusOf('https://images.metahub.space/down', answering({ 'https://images.metahub.space/down': 'error' }))).toBe(502);
    expect(await statusOf('https://images.metahub.space/nolocation', answering({ 'https://images.metahub.space/nolocation': upstream(302, {}) }))).toBe(502);
    const loop = answering({ 'https://images.metahub.space/loop': upstream(302, { location: '/loop' }) });
    // the same answer object is reused: give each ask a fresh stream
    const looping: Get = (url, callback) => loop(url, () => callback(upstream(302, { location: '/loop' })));
    expect(await statusOf('https://images.metahub.space/loop', looping)).toBe(502);
    expect(await statusOf('https://images.metahub.space/notype', answering({ 'https://images.metahub.space/notype': upstream(200, {}, 'x') }))).toBe(200);
  });
});
