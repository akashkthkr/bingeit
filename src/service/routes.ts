import type { Health } from '../shared/protocol';

export interface Reply {
  status: number;
  body: unknown;
}

export interface RouteContext {
  version: string;
  runtime: string;
  uptimeSeconds(): number;
}

const notFound: Reply = { status: 404, body: { error: 'not found' } };

/** Answers one request. Pure, so every route is tested without a socket. */
export function route(method: string, path: string, context: RouteContext): Reply {
  if (method === 'GET' && path === '/api/health') {
    const health: Health = {
      app: 'bingeit',
      version: context.version,
      runtime: context.runtime,
      uptimeSeconds: Math.round(context.uptimeSeconds()),
    };
    return { status: 200, body: health };
  }
  return notFound;
}
