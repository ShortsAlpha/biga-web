import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig, type Plugin, type UserConfig } from 'vite';
import site from '../../../vite.config';

/** The game and the page for the picture tests, built once per run as the site is. */
const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));
/**
 * For comparisons, without touching anybody's file: ESKI=<folder> takes the files of this folder from there (an older state),
 * YAMA=<file.json> applies [{ file, from, to }] to other files, to try a change before asking their owner for it.
 */
const swap = (): Plugin => ({
  name: 'deneme', enforce: 'pre',
  load(id) {
    const f = id.split('?')[0]!.replace(/\\/g, '/'), old = process.env.ESKI, list = process.env.YAMA ? (JSON.parse(readFileSync(process.env.YAMA, 'utf8')) as { file: string; from: string; to: string }[]).filter((q) => f.endsWith(q.file)) : [];
    if (old && /client\/src\/render\/[\w-]+\.ts$/.test(f) && !/demo\.ts$/.test(f)) return readFileSync(`${old}/${f.split('/').pop()}`, 'utf8');
    if (!list.length) return null; let s = readFileSync(f, 'utf8'); for (const q of list) { if (!s.includes(q.from)) throw new Error(`Yama uymuyor: ${q.file}`); s = s.replace(q.from, q.to); } return s;
  },
});
export default defineConfig(async (env) => {
  const base = (await (site as (e: typeof env) => UserConfig | Promise<UserConfig>)(env)) as UserConfig, build = base.build!; delete build.rolldownOptions;
  return mergeConfig(base, { plugins: [swap()], publicDir: false, build: { outDir: process.env.OUT ?? path('../../../node_modules/.goruntu'), minify: false, target: 'esnext', chunkSizeWarningLimit: 9000, rolldownOptions: { input: [path('./demo.html'), path('../../index.html')] } } });
});
