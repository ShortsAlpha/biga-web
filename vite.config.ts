import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import preact from '@preact/preset-vite';
import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const port = Number(process.env.WEB_PORT ?? 5190);
const api = Number(process.env.API_PORT ?? 8795);

/** world.html is the renderer's own test page; the game builds without it. admin.html is the owner's page. */
const input = Object.fromEntries(['index', 'world', 'admin'].map((n) => [n, path(`client/${n}.html`)]).filter(([, f]) => existsSync(f!)));

/**
 * Pages and worker have to come from the same build: traffic, parked cars and people are computed in every browser, and a tab
 * left open since the last deploy would see another town. The room reads surum.json and turns such tabs away.
 */
const build = new Date().toISOString().replace(/[^\d]/g, '').slice(0, 14);
const version = (): Plugin => ({
  name: 'surum',
  apply: 'build',
  // kapi.js runs before the game and has to know its build too: what a phone wrote down under another build does not count any more.
  transformIndexHtml: { order: 'pre', handler: (html) => html.replace('<script src="/kapi.js">', `<script src="/kapi.js" data-surum="${build}">`) },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'surum.json', source: JSON.stringify({ build }) });
  },
});

/**
 * Folders of client/public and what is worked out beforehand (world/tools/hazirla.mjs) are published under h/<print of the
 * contents>/. Browsers keep them for good (client/public/_headers); after a change the address is another one, so nobody
 * ever plays with old data. client/src/files.ts knows the addresses.
 */
const FOLDERS = ['world', 'zemin', 'tex', 'ses', 'facades'] as const;
const listed = (dir: string): string[] => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name)).replaceAll('\\', '/')).sort();
const print = (dir: string): string => {
  const h = createHash('sha256');
  for (const f of listed(dir)) h.update(f).update('\0').update(readFileSync(join(dir, f)));
  return h.digest('hex').slice(0, 12);
};
interface Published { from: string; to: string; print: string }
const published = (): { folders: Record<string, Published>; plugin: Plugin; done(): void } => {
  // A copy, because the map may be worked on during the build: everything that is published belongs to the same moment.
  const open = join(tmpdir(), `biga-${process.pid}`, 'public');
  const done = () => rmSync(dirname(open), { recursive: true, force: true });
  process.once('exit', done); // also when the build fails
  // Tiles somebody is preparing at this moment (tools/bake.mjs) lie in a folder of their own until they are complete.
  cpSync(path('client/public'), open, { recursive: true, filter: (from) => !/-yarim-\d+/.test(from) });
  // The satellite pictures for phones are not in git. Without them every phone sees blurred ground, and nothing else would tell.
  for (const n of ['low', 'high']) if (existsSync(join(open, 'world')) && !existsSync(join(open, `world/sat/telefon-${n}.webp`))) throw new Error(`client/public/world/sat/telefon-${n}.webp eksik: önce cd tools && node telefon.mjs uydu`);
  const ready = join(dirname(open), 'hazir');
  const folders: Record<string, Published> = {};
  const add = (name: string, from: string) => {
    const p = print(from);
    folders[name] = { from, to: `h/${p}/${name}/`, print: p };
  };
  for (const n of FOLDERS) if (existsSync(join(open, n))) add(n, join(open, n));
  // Without these files the browser does the work itself, as while developing.
  // For test builds only: HAZIR=<folder of an earlier build's hazir> saves the minutes the houses take. Never for a release.
  if (process.env.HAZIR) cpSync(process.env.HAZIR, ready, { recursive: true });
  else try {
    execFileSync(process.execPath, [path('client/src/world/tools/hazirla.mjs'), ready, open], { stdio: ['ignore', 'inherit', 'inherit'] });
  } catch (e) {
    if ((e as { status?: number }).status === 3) throw new Error('zemin.bin haritadan eski: önce node client/src/world/tools/bake.mjs (npm run build bunu kendisi yapar)');
    console.warn('Hazır dosyaların en az biri eksik:', String(e));
  }
  if (existsSync(ready)) add('hazir', ready);
  return {
    folders,
    done,
    plugin: {
      name: 'yayin',
      apply: 'build',
      transformIndexHtml: { order: 'post', handler: (_html, ctx) => (ctx.filename.endsWith('index.html') ? hints(folders, ctx.bundle ?? {}) : []) },
      writeBundle({ dir }) {
        for (const f of readdirSync(open, { withFileTypes: true })) if (f.isFile()) cpSync(join(open, f.name), join(dir!, f.name));
        for (const [name, f] of Object.entries(folders)) {
          cpSync(f.from, join(dir!, f.to), { recursive: true });
          if (print(join(dir!, f.to)) !== f.print) this.error(`${name} eksik kopyalandı; yeniden derle`);
        }
      },
      closeBundle: done,
    },
  };
};
/** The page asks for the town's code and data at once, not only when the code that needs them runs. */
const hints = (folders: Record<string, Published>, bundle: Record<string, { type: string; facadeModuleId?: string | null }>): HtmlTagDescriptor[] => {
  const link = (attrs: Record<string, string | boolean>): HtmlTagDescriptor => ({ tag: 'link', attrs, injectTo: 'head' });
  // Phones have a small ground of their own (client/src/world/yer.ts), and the lightest of them no garden walls.
  const small = !!folders.hazir && existsSync(join(folders.hazir.from, 'yer/bas.bin'));
  const data = ([['world', 'world.json', ''], ['world', 'yards.json', 'fine'], ['zemin', 'zemin.bin', small ? 'fine' : ''], ...(small ? [['hazir', 'yer/bas.bin', 'coarse']] : [])] as [string, string, string][]).flatMap(([folder, file, pointer]) =>
    folders[folder] ? [link({ rel: 'preload', as: 'fetch', crossorigin: true, href: `/${folders[folder].to}${file}`, ...(pointer ? { media: `(pointer: ${pointer})` } : {}) })] : []);
  const code = Object.entries(bundle).filter(([, c]) => c.type === 'chunk' && /client\/src\/world\/(\w+\/)?index\.ts$|vehicles\/parked\.ts$/.test((c.facadeModuleId ?? '').replaceAll('\\', '/'))).map(([href]) => link({ rel: 'modulepreload', crossorigin: true, href: `/${href}` }));
  return [...data, ...code];
};

export default defineConfig(({ command }) => {
  const files = command === 'build' ? published() : null;
  return {
    root: path('client'),
    plugins: [preact(), version(), ...(files ? [files.plugin] : [])],
    // The build puts them where they belong itself.
    publicDir: files ? false : path('client/public'),
    define: {
      __BUILD__: JSON.stringify(command === 'build' ? build : 'dev'),
      __FILES__: JSON.stringify(Object.fromEntries(Object.entries(files?.folders ?? {}).map(([n, f]) => [n, f.to]))),
    },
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
    };
});
