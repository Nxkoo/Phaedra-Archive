import { defineConfig, type Plugin } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/** Vendors Swagger UI into dist/dashboard/docs so /docs works offline, without a CDN. */
function swaggerUI(): Plugin {
  const root = dirname(createRequire(import.meta.url).resolve('swagger-ui-dist/package.json'));
  return {
    name: 'phaedra-swagger-ui',
    apply: 'build',
    generateBundle() {
      for (const file of ['swagger-ui.css', 'swagger-ui-bundle.js'])
        this.emitFile({ type: 'asset', fileName: 'docs/' + file, source: readFileSync(join(root, file)) });
    },
  };
}

const gateway = { target: 'http://127.0.0.1:8787', changeOrigin: true };

export default defineConfig({
  plugins: [tailwindcss(), swaggerUI()],
  root: 'ui',
  base: '/',
  build: { outDir: '../dist/dashboard', emptyOutDir: true },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/gateway': gateway,
      '/v1': gateway,
      '/health': gateway,
      '/docs': gateway,
      '/openapi.json': gateway,
    },
  },
});
