import { defineConfig } from 'vite';
export default defineConfig({
  root: 'ui',
  base: '/',
  build: { outDir: '../dist/dashboard', emptyOutDir: true },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/gateway': 'http://127.0.0.1:8787',
      '/v1': 'http://127.0.0.1:8787',
      '/health': 'http://127.0.0.1:8787',
    },
  },
});
