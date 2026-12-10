import { join } from 'node:path';
const policy =
  "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
export async function dashboardAsset(path: string, root: string): Promise<Response> {
  const headers = {
    'cache-control': 'no-store',
    'content-security-policy': policy,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  };
  const name =
    path === '/'
      ? 'index.html'
      : /^\/assets\/[A-Za-z0-9_.-]+\.(?:js|css|svg|png|woff2)$/.test(path)
        ? path.slice(1)
        : null;
  if (!name) return new Response('Not found', { status: 404, headers });
  const file = Bun.file(join(root, name));
  if (!(await file.exists()))
    return new Response('Phaedra dashboard is not built. Run bun run build:ui.', {
      status: 503,
      headers,
    });
  return new Response(file, {
    headers: { ...headers, 'content-type': file.type || 'application/octet-stream' },
  });
}
