import { setting } from './environment.ts';
import { Hono } from 'hono';
import { timingSafeEqual } from 'node:crypto';
import { resolve } from 'node:path';
import {
  validateConfig,
  GatewayError,
  fail,
  loopback,
  record,
  type ChatRequest,
  type FetchLike,
} from './contracts.ts';
import { Scheduler, UsageStore, registry, eligible } from './runtime.ts';
import {
  validateChat,
  validateCompletion,
  readJSON,
  readRequest,
  readProviderError,
  relayOpenAI,
} from './protocol/openai.ts';
import { anthropicIn, anthropicOut, bridgeAnthropic, event } from './protocol/anthropic.ts';
import { supports, requestProvider } from './providers.ts';
import { configView, validateDraft } from './config-view.ts';
import { dashboardAsset } from './dashboard.ts';
export { validateConfig } from './contracts.ts';

const equal = (a: string, b: string) => {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
const upstream = (message: string) => fail(502, message, 'upstream_error');
interface Options {
  fetcher?: FetchLike;
  clock?: () => number;
  dashboardRoot?: string;
}
function errorResponse(e: unknown, anthropic: boolean) {
  const error = e instanceof GatewayError ? e : fail(500, 'Internal gateway error', 'server_error');
  if (anthropic)
    return json(error.status, {
      type: 'error',
      error: {
        type:
          error.status === 429
            ? 'rate_limit_error'
            : error.status === 401
              ? 'authentication_error'
              : error.status >= 500
                ? 'api_error'
                : 'invalid_request_error',
        message: error.message,
      },
    });
  return json(error.status, { error: { message: error.message, type: error.code, code: error.code } });
}
export function createGateway(
  input: unknown,
  {
    fetcher = fetch,
    clock = Date.now,
    dashboardRoot = resolve(setting('DASHBOARD') || 'dist/dashboard'),
  }: Options = {},
) {
  const c = validateConfig(input),
    { models, aliases, ids } = registry(c);
  const store = new UsageStore(
      c.providers.map((p) => p.id),
      { path: c.stateFile, legacyPath: c.legacyStateFile, clock },
    ),
    scheduler = new Scheduler(c);
  const timeout = c.timeoutMs ?? 40000,
    totalTimeout = c.totalTimeoutMs ?? timeout,
    maxAttempts = c.maxAttempts ?? 3;
  const app = new Hono();
  app.use('*', async (ctx, next) => {
    const req = ctx.req.raw,
      path = ctx.req.path;
    const host = req.headers.get('host') ?? new URL(req.url).host;
    if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host))
      return errorResponse(fail(403, 'Invalid Host'), path === '/v1/messages');
    const publicRoute =
      req.method === 'GET' && (path === '/' || path === '/health' || path.startsWith('/assets/'));
    if (
      !publicRoute &&
      !equal(req.headers.get('authorization') ?? '', 'Bearer ' + c.token) &&
      !equal(req.headers.get('x-api-key') ?? '', c.token)
    )
      return errorResponse(fail(401, 'Unauthorized', 'authentication_error'), path === '/v1/messages');
    await next();
  });
  app.onError((e, ctx) => errorResponse(e, ctx.req.path === '/v1/messages'));
  app.notFound(() => errorResponse(fail(404, 'Not found'), false));
  app.get('/', () => dashboardAsset('/', dashboardRoot));
  app.get('/assets/*', (ctx) => dashboardAsset(ctx.req.path, dashboardRoot));
  app.get('/health', () => json(200, { status: 'ok' }));
  app.get('/v1/models', () =>
    json(200, {
      object: 'list',
      data: ids.map((id) => ({ id, object: 'model', created: 0, owned_by: 'phaedra' })),
    }),
  );
  app.get('/gateway/config', () => json(200, configView(c)));
  app.post('/gateway/config/validate', async (ctx) =>
    json(200, validateDraft(await readRequest(ctx.req.raw), validateConfig, c.token)),
  );
  app.get('/gateway/catalog', () =>
    json(200, {
      models: models.map((x) => ({
        id: x.id,
        provider: x.p.id,
        free: x.p.free,
        localInference: x.p.localInference !== false && loopback(x.p.baseUrl),
        type: x.p.type,
        capabilities: x.p.capabilities ?? {},
      })),
      routes: [...aliases]
        .filter(([, v]) => v.length)
        .map(([id, v]) => ({ id, candidates: v.map((x) => x.id) })),
    }),
  );
  const metrics = () =>
    json(200, {
      active: scheduler.active,
      scheduler: scheduler.snapshot(),
      metricsWriteFailed: store.metricsWriteFailed,
      providers: store
        .snapshot()
        .map((s) => ({ ...s, free: c.providers.find((p) => p.id === s.id)?.free ?? false })),
    });
  for (const route of ['/gateway/providers', '/gateway/usage', '/gateway/metrics']) app.get(route, metrics);
  async function completion(req: Request, anthropic: boolean): Promise<Response> {
    let release: (() => void) | undefined,
      streaming = false;
    const cancel = new AbortController(),
      abort = () => cancel.abort(req.signal.reason);
    req.signal.addEventListener('abort', abort, { once: true });
    if (req.signal.aborted) abort();
    const clean = () => {
      req.signal.removeEventListener('abort', abort);
      release?.();
      release = undefined;
    };
    try {
      const body = await readRequest(req),
        chat: ChatRequest = anthropic ? anthropicIn(body) : validateChat(body);
      const candidates = aliases.get(chat.model) ?? models.filter((x) => x.id === chat.model);
      if (!candidates.length) throw fail(404, 'Model not found', 'model_not_found');
      const choices = eligible(chat, candidates).filter((x) => supports(x.p, chat));
      if (!choices.length)
        throw fail(
          422,
          chat.response_format
            ? 'response_format unsupported by the eligible models'
            : 'No model supports the requested capabilities',
          chat.response_format ? 'response_format_unsupported' : 'invalid_request_error',
        );
      const budget = AbortSignal.timeout(totalTimeout);
      try {
        release = await scheduler.acquire(AbortSignal.any([cancel.signal, budget]));
      } catch (e) {
        if (budget.aborted && !cancel.signal.aborted)
          throw fail(504, 'Gateway request deadline exceeded', 'upstream_error');
        throw e;
      }
      let last = fail(503, 'No eligible provider available', 'upstream_error'),
        attempts = 0,
        lastRetryAfter: string | null = null;
      for (const x of choices) {
        if (cancel.signal.aborted || budget.aborted || attempts >= maxAttempts) break;
        const p = x.p,
          secret = p.tokenEnv ? process.env[p.tokenEnv] : undefined;
        if (p.tokenEnv && !secret) {
          last = fail(503, 'Provider credential missing', 'upstream_error');
          continue;
        }
        if (!store.reserve(p)) {
          last = fail(429, 'Provider quota or cooldown reached', 'rate_limit_error');
          continue;
        }
        attempts++;
        const started = clock(),
          signal = AbortSignal.any([cancel.signal, budget, AbortSignal.timeout(timeout)]);
        let counted = false;
        try {
          const response = await requestProvider({ p, model: x.model, chat, secret, signal, fetcher });
          if (!response.ok) {
            const status = response.status,
              rejection = await readProviderError(response, chat),
              retryAfter = response.headers.get('retry-after');
            store.finish(p.id, status, clock() - started, undefined, retryAfter);
            counted = true;
            last = fail(
              status === 429 ? 429 : status >= 500 ? 502 : status,
              rejection?.message ??
                (status === 429 ? 'Provider rate limit reached' : 'Provider rejected request'),
              rejection?.code ?? (status === 429 ? 'rate_limit_error' : 'upstream_error'),
            );
            lastRetryAfter = retryAfter;
            if (p.free && (status === 429 || status >= 500)) continue;
            return jsonErrorWithRetry(last, anthropic, retryAfter);
          }
          const headers: Record<string, string> = { 'x-gateway-model': x.id };
          if (p.type === 'opencode') headers['x-gateway-compatibility'] = 'text-approximate';
          if (chat.stream) {
            if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
              await response.body?.cancel();
              throw upstream('Expected upstream SSE');
            }
            const upstreamBody = response.body;
            const stream = new TransformStream<Uint8Array, Uint8Array>(),
              writer = stream.writable.getWriter();
            const streamLease = release;
            release = undefined;
            streaming = true;
            const finish = () => {
              req.signal.removeEventListener('abort', abort);
              streamLease?.();
            };
            const stop = () => {
              cancel.abort();
              void writer.abort(signal.reason).catch(() => {});
            };
            signal.addEventListener('abort', stop, { once: true });
            if (signal.aborted) stop();
            void writer.closed.catch(() => cancel.abort());
            void (async () => {
              try {
                const usage = anthropic
                  ? await bridgeAnthropic(upstreamBody, chat.model, (s) =>
                      writer.write(new TextEncoder().encode(s)),
                    )
                  : await relayOpenAI(upstreamBody, (b) => writer.write(b));
                await writer.close();
                store.finish(p.id, 200, clock() - started, usage);
              } catch {
                store.finish(p.id, 502, clock() - started);
                if (anthropic && !signal.aborted) {
                  try {
                    await writer.write(
                      new TextEncoder().encode(
                        event('error', {
                          error: { type: 'api_error', message: 'Upstream stream interrupted' },
                        }),
                      ),
                    );
                    await writer.close();
                  } catch {}
                } else {
                  try {
                    await writer.abort();
                  } catch {}
                }
              } finally {
                signal.removeEventListener('abort', stop);
                finish();
              }
            })();
            return new Response(stream.readable, {
              headers: {
                ...headers,
                'content-type': 'text/event-stream',
                'cache-control': 'no-cache',
                'x-accel-buffering': 'no',
                ...(anthropic ? { 'x-gateway-usage': 'zero-if-unavailable' } : {}),
              },
            });
          }
          const data = validateCompletion(await readJSON(response));
          if (chat.response_format?.type === 'json_object' || chat.response_format?.type === 'json_schema') {
            try {
              const text = data.choices[0].message.content;
              if (typeof text !== 'string') throw Error('missing text');
              const value: unknown = JSON.parse(text);
              if (chat.response_format.type === 'json_object' && !record(value)) throw Error('not object');
            } catch {
              throw upstream('Provider returned invalid structured JSON');
            }
          }
          const output = anthropic ? anthropicOut(data, chat.model) : data;
          if (anthropic && !data.usage) headers['x-gateway-usage'] = 'unknown';
          store.finish(p.id, 200, clock() - started, data.usage);
          counted = true;
          return json(200, output, headers);
        } catch (e) {
          if (!counted) store.finish(p.id, e instanceof GatewayError ? e.status : 502, clock() - started);
          last = e instanceof GatewayError ? e : upstream('Provider connection failed');
          if (cancel.signal.aborted || budget.aborted) break;
          if (!p.free || [400, 401, 403, 404, 422].includes(last.status)) throw last;
        }
      }
      if (budget.aborted && !cancel.signal.aborted)
        throw fail(504, 'Gateway request deadline exceeded', 'upstream_error');
      return jsonErrorWithRetry(last, anthropic, lastRetryAfter);
    } finally {
      if (!streaming) clean();
    }
  }
  function jsonErrorWithRetry(e: GatewayError, anthropic: boolean, retryAfter: string | null) {
    const response = errorResponse(e, anthropic);
    if (retryAfter && e.status === 429) response.headers.set('retry-after', retryAfter);
    return response;
  }
  app.post('/v1/chat/completions', (ctx) => completion(ctx.req.raw, false));
  app.post('/v1/messages', (ctx) => completion(ctx.req.raw, true));
  return { app, close: () => store.close() };
}
