import { Hono } from 'hono';
import { join } from 'node:path';
import { openApiDocument } from '../openapi.ts';
import { json } from '../respond.ts';

const CONSOLE_CSP =
  "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
// Swagger UI sets a few style attributes from markup, so styles need 'unsafe-inline'; scripts stay 'self'.
const DOCS_CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";

const pageHeaders = (csp: string) => ({
  'cache-control': 'no-store',
  'content-security-policy': csp,
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
});

async function serveFile(root: string, name: string | null, csp: string): Promise<Response> {
  const headers = pageHeaders(csp);
  if (!name) return new Response('Not found', { status: 404, headers });
  const file = Bun.file(join(root, name));
  if (!(await file.exists()))
    return new Response('Phaedra web assets are not built. Run bun run build:ui.', { status: 503, headers });
  return new Response(file, {
    headers: { ...headers, 'content-type': file.type || 'application/octet-stream' },
  });
}

/** The built console (`dist/dashboard`): its HTML shell and hashed assets. */
export function consoleRoutes(root: string) {
  const asset = (path: string) =>
    /^\/assets\/[A-Za-z0-9_.-]+\.(?:js|css|svg|png|woff2)$/.test(path) ? path.slice(1) : null;
  return new Hono()
    .get('/', () => serveFile(root, 'index.html', CONSOLE_CSP))
    .get('/assets/*', (ctx) => serveFile(root, asset(ctx.req.path), CONSOLE_CSP));
}

const DOCS_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Phaedra API reference</title>
    <link rel="stylesheet" href="/docs/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/docs/swagger-ui-bundle.js"></script>
    <script src="/docs/init.js"></script>
  </body>
</html>
`;

// validatorUrl: null keeps Swagger UI from posting the spec to swagger.io;
// the token is never persisted to localStorage.
const DOCS_INIT = `window.ui = SwaggerUIBundle({
  url: '/openapi.json',
  dom_id: '#swagger-ui',
  deepLinking: true,
  displayRequestDuration: true,
  persistAuthorization: false,
  validatorUrl: null,
});
`;

/** The OpenAPI document and a self-hosted Swagger UI (no CDN, works offline). */
export function docsRoutes(root: string) {
  const document = openApiDocument();
  const vendored = new Set(['swagger-ui.css', 'swagger-ui-bundle.js']);
  return new Hono()
    .get('/openapi.json', () => json(200, document))
    .get(
      '/docs',
      () => new Response(DOCS_HTML, { headers: { ...pageHeaders(DOCS_CSP), 'content-type': 'text/html' } }),
    )
    .get(
      '/docs/init.js',
      () =>
        new Response(DOCS_INIT, {
          headers: { ...pageHeaders(DOCS_CSP), 'content-type': 'text/javascript' },
        }),
    )
    .get('/docs/:file', (ctx) => {
      const file = ctx.req.param('file');
      return serveFile(root, vendored.has(file) ? 'docs/' + file : null, DOCS_CSP);
    });
}
