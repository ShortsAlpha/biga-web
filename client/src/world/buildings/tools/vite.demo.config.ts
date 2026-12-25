import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
const p = (s: string) => fileURLToPath(new URL(s, import.meta.url));
/** npx vite --config client/src/world/buildings/tools/vite.demo.config.ts → /src/world/buildings/demo.html */
export default defineConfig({ root: p('../../../../../client'), cacheDir: p('../../../../../node_modules/.vite-bina'), resolve: { alias: { '@shared': p('../../../../../shared') }, dedupe: ['three'] }, worker: { format: 'es' }, optimizeDeps: { include: ['three'] }, server: { host: '127.0.0.1', port: 5397, strictPort: true, hmr: false } });
