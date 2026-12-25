import { fileURLToPath } from 'node:url';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

/** For shots.mjs: the usual pages without live reload, so that somebody saving a file elsewhere does not restart a page that is still loading. */
const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  root: path('../../../'), plugins: [preact()], cacheDir: path('../../../../node_modules/.vite-npc'), define: { __BUILD__: '"dev"' },
  resolve: { alias: { '@shared': path('../../../../shared') }, dedupe: ['three', 'preact'] }, worker: { format: 'es' },
  optimizeDeps: { include: ['three', 'three/examples/jsm/geometries/RoundedBoxGeometry.js'], entries: [] },
  server: { host: '127.0.0.1', port: Number(process.env.WEB_PORT ?? 5198), strictPort: true, hmr: false, watch: null },
});
