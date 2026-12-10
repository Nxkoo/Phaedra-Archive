import { createMiddleware } from 'hono/factory';
import { fail } from '../contracts.ts';
import { dialectOf, errorResponse, safeEqual } from './respond.ts';

const REQUEST_ID = /^[\w.:-]{1,128}$/;

/**
 * Tags every response with `x-request-id`, reusing a well-formed incoming one.
 * Set after the handler runs, because most handlers return their own Response.
 */
export const requestId = createMiddleware(async (ctx, next) => {
  const incoming = ctx.req.header('x-request-id');
  const id = incoming && REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
  await next();
  ctx.res.headers.set('x-request-id', id);
});

const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

/**
 * Rejects any request whose Host header is not a loopback name. The gateway only
 * binds to 127.0.0.1, so a foreign Host means DNS rebinding from a browser.
 */
export const hostGuard = createMiddleware(async (ctx, next) => {
  const req = ctx.req.raw;
  const host = req.headers.get('host') ?? new URL(req.url).host;
  if (!LOOPBACK_HOST.test(host)) return errorResponse(fail(403, 'Invalid Host'), dialectOf(ctx.req.path));
  await next();
});

/** Routes readable without the gateway token: the console shell, docs and liveness. */
export function isPublic(method: string, path: string) {
  if (method !== 'GET' && method !== 'HEAD') return false;
  return (
    path === '/' ||
    path === '/health' ||
    path === '/openapi.json' ||
    path === '/docs' ||
    path.startsWith('/docs/') ||
    path.startsWith('/assets/')
  );
}

/** Accepts the token as `Authorization: Bearer <token>` (OpenAI) or `x-api-key` (Anthropic). */
export const tokenAuth = (token: string) =>
  createMiddleware(async (ctx, next) => {
    const headers = ctx.req.raw.headers;
    if (
      !isPublic(ctx.req.method, ctx.req.path) &&
      !safeEqual(headers.get('authorization') ?? '', 'Bearer ' + token) &&
      !safeEqual(headers.get('x-api-key') ?? '', token)
    )
      return errorResponse(fail(401, 'Unauthorized', 'authentication_error'), dialectOf(ctx.req.path));
    await next();
  });
