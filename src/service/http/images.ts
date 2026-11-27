// Images for the screens, through the engine (docs/loading.md): one path on the TV and on a laptop
// (where the posters' host sends no CORS header, so a worker may not read them), and the place where
// images will be cached and resized for the TV. Only the catalogue's image hosts: never an open proxy.
import type http from 'http';
import https from 'https';

/** The catalogue's image hosts, by domain. */
export const IMAGE_DOMAINS = ['metahub.space', 'fanart.tv', 'kitsu.app', 'kitsu.io', 'tmdb.org'];
const MAX_REDIRECTS = 3;

export function allowedImage(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && IMAGE_DOMAINS.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

export type Get = (url: string, callback: (response: http.IncomingMessage) => void) => { on(event: 'error', listener: () => void): unknown };

/** Answers GET /img?u=<url>: the image's bytes, with its type, cacheable for a day. */
export function serveImage(res: http.ServerResponse, url: string, get: Get = https.get, redirects = 0): void {
  const fail = (status: number) => {
    res.statusCode = status;
    res.end();
  };
  if (!allowedImage(url)) return fail(403);
  get(url, (upstream) => {
    const status = upstream.statusCode as number;
    const location = upstream.headers.location;
    if (status >= 300 && status < 400 && location !== undefined && redirects < MAX_REDIRECTS) {
      upstream.resume();
      return serveImage(res, new URL(location, url).href, get, redirects + 1);
    }
    if (status !== 200) {
      upstream.resume();
      return fail(502);
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', upstream.headers['content-type'] ?? 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    upstream.pipe(res);
  }).on('error', () => fail(502));
}
