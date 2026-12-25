import { fileURLToPath } from 'node:url';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

/** Page for the picture tests: built once per run, so that the browser has little to load on a busy computer. */
const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  root: path('../../'), plugins: [preact()], cacheDir: process.env.VITE_CACHE ?? path('../../../node_modules/.vite-render'),
  resolve: { alias: { '@shared': path('../../../shared') }, dedupe: ['three', 'preact'] }, worker: { format: 'es' }, define: { __BUILD__: '"dev"' },
  optimizeDeps: { include: ['three', 'three/addons/lights/SunLight.js', 'three/examples/jsm/geometries/RoundedBoxGeometry.js'], entries: [] },
  publicDir: false, build: { outDir: process.env.OUT ?? path('../../../node_modules/.goruntu'), emptyOutDir: true, copyPublicDir: false, minify: false, target: 'esnext', chunkSizeWarningLimit: 9000, rolldownOptions: { input: [path('./demo.html'), path('../../index.html')] } },
  server: { host: '127.0.0.1', port: Number(process.env.WEB_PORT ?? 5197), strictPort: true, hmr: false, watch: null },
});
