import { defineConfig } from 'vite';
export default defineConfig({
  base: './',   // lets the site work under a GitHub Pages sub-path (the app uses #/ routes)
  optimizeDeps: { exclude: ['@electric-sql/pglite'] },
  worker: { format: 'es' },
  server: { port: 5173 },
});
