import { Hono } from 'hono';
import { resolve } from 'node:path';
import { fail, validateConfig, type FetchLike } from '../contracts.ts';
import { setting } from '../environment.ts';
import { Scheduler, UsageStore, registry } from '../runtime.ts';
import type { GatewayContext } from './context.ts';
import { hostGuard, requestId, tokenAuth } from './middleware.ts';
import { dialectOf, errorResponse } from './respond.ts';
import { adminRoutes } from './routes/admin.ts';
import { inferenceRoutes } from './routes/inference.ts';
import { consoleRoutes, docsRoutes } from './routes/pages.ts';

export interface GatewayOptions {
  fetcher?: FetchLike;
  clock?: () => number;
  /** Directory holding the built console and vendored docs assets (`dist/dashboard`). */
  dashboardRoot?: string;
}

/**
 * Builds the gateway's Hono application. Request flow:
 *
 *   requestId → hostGuard → tokenAuth → route → onError/notFound
 *
 * Route modules are mounted by prefix; each owns one surface of the API.
 */
export function createGateway(
  input: unknown,
  {
    fetcher = fetch,
    clock = Date.now,
    dashboardRoot = resolve(setting('DASHBOARD') || 'dist/dashboard'),
  }: GatewayOptions = {},
) {
  const config = validateConfig(input);
  const store = new UsageStore(
    config.providers.map((p) => p.id),
    { path: config.stateFile, legacyPath: config.legacyStateFile, clock },
  );
  const gw: GatewayContext = {
    config,
    ...registry(config),
    store,
    scheduler: new Scheduler(config),
    fetcher,
    clock,
    dashboardRoot,
  };

  const app = new Hono()
    .use(requestId)
    .use(hostGuard)
    .use(tokenAuth(config.token))
    .get('/health', (ctx) => ctx.json({ status: 'ok' }, 200, { 'cache-control': 'no-store' }))
    .route('/', consoleRoutes(dashboardRoot))
    .route('/', docsRoutes(dashboardRoot))
    .route('/v1', inferenceRoutes(gw))
    .route('/gateway', adminRoutes(gw));

  app.onError((e, ctx) => errorResponse(e, dialectOf(ctx.req.path)));
  app.notFound((ctx) => errorResponse(fail(404, 'Not found'), dialectOf(ctx.req.path)));

  return { app, close: () => store.close() };
}
