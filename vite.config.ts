import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const port = Number(process.env.WEB_PORT ?? 5190);
const api = Number(process.env.API_PORT ?? 8795);

/** world.html is the renderer's own test page; the game builds without it. */
const input = Object.fromEntries(['index', 'world'].map((n) => [n, path(`client/${n}.html`)]).filter(([, f]) => existsSync(f!)));

/**
 * Pages and worker have to come from the same build: traffic, parked cars and people are computed in every browser, and a tab
 * left open since the last deploy would see another town. The room reads surum.json and turns such tabs away.
 */
const build = new Date().toISOString().replace(/[^\d]/g, '').slice(0, 14);
const version = (): Plugin => ({
  name: 'surum',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'surum.json', source: JSON.stringify({ build }) });
  },
});

export default defineConfig(({ command }) => ({
  root: path('client'),
  plugins: [preact(), version()],
  define: { __BUILD__: JSON.stringify(command === 'build' ? build : 'dev') },
  resolve: { alias: { '@shared': path('shared') }, dedupe: ['three', 'preact'] },
  worker: { format: 'es' },
  optimizeDeps: { include: ['three', 'three/examples/jsm/geometries/RoundedBoxGeometry.js', 'preact', 'preact/hooks', 'preact/jsx-runtime', 'preact/jsx-dev-runtime', '@preact/signals'] },
  build: { outDir: path('dist/client'), emptyOutDir: true, chunkSizeWarningLimit: 1500, rolldownOptions: { input } },
  server: {
    host: '127.0.0.1',
    port,
    strictPort: true,
    proxy: { '/api': { target: `http://127.0.0.1:${api}`, ws: true } },
  },
}));
