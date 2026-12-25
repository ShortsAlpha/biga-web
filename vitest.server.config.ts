import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/** Drives the real worker under `wrangler dev`. */
export default defineConfig({
  resolve: { alias: { '@shared': fileURLToPath(new URL('shared', import.meta.url)) } },
  test: { include: ['tests/server/**/*.test.ts'], testTimeout: 60_000, hookTimeout: 180_000, fileParallelism: false },
});
