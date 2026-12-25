import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
// @ts-expect-error plain module
import { yama } from './yama.mjs';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  root: path('../../../../'), plugins: [yama()], resolve: { alias: { '@shared': path('../../../../../shared') }, dedupe: ['three'] }, worker: { format: 'es' }, define: { __BUILD__: '"dev"' }, publicDir: false,
  build: { outDir: process.env.OUT!, emptyOutDir: true, copyPublicDir: false, minify: false, target: 'esnext', chunkSizeWarningLimit: 9000, rolldownOptions: { input: path('./demo.html') } },
});
