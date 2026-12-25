import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// npx vitest run --config client/src/world/vitest.config.ts
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  resolve: { alias: { '@shared': fileURLToPath(new URL('../../../shared', import.meta.url)) } },
  test: { include: ['*.test.ts'], testTimeout: 60_000 },
});
