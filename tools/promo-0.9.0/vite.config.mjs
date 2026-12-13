// Builds the promo scene as a static page. `record.mjs` serves and captures it.
import { defineConfig } from 'vite';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  root: here,
  base: './',
  build: { outDir: resolve(here, 'out/site'), emptyOutDir: true },
  optimizeDeps: { include: ['yoga-layout/load'] },
});
