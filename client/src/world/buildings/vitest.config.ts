import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@shared': fileURLToPath(new URL('../../../../shared', import.meta.url)) } },
  cacheDir: fileURLToPath(new URL('../../../../node_modules/.vite-bina-test', import.meta.url)),
  test: { root: fileURLToPath(new URL('.', import.meta.url)), include: ['*.test.ts'], testTimeout: 30_000 },
});
