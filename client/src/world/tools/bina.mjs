// Prepares what the buildings' worker would have to work out on every visit: <out>/zemin/bina.bin. The production build runs it by itself (vite.config.ts);
// it reads zemin.bin, so tools/bake.mjs comes first.
//   node client/src/world/tools/bina.mjs <output file>
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { gunzipSync, gzipSync } from 'node:zlib';
const { build } = await import('vite'), at = (p) => fileURLToPath(new URL(p, import.meta.url)), tmp = join(tmpdir(), 'biga-bina-' + process.pid), out = process.argv[2], t0 = Date.now();
if (!out) throw new Error('kullanım: bina.mjs <çıktı dosyası>');
try {
  await build({ configFile: false, logLevel: 'error', root: at('..'), ssr: { noExternal: true }, resolve: { alias: { '@shared': at('../../../../shared') } }, build: { ssr: at('../buildings/hazir.ts'), outDir: tmp, emptyOutDir: true, minify: false, rolldownOptions: { output: { entryFileNames: 'hazir.mjs' } } } });
  const B = await import(pathToFileURL(join(tmp, 'hazir.mjs')).href), json = readFileSync(at('../../../public/world/world.json'), 'utf8'), z = gunzipSync(readFileSync(at('../../../public/zemin/zemin.bin')));
  const file = gzipSync(B.bakeBuildings(json, String(json.length), z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength)), { level: 9 }); mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, file);
  console.log(`bina.bin ${(file.length / 1e6).toFixed(2)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} sn`);
} finally { rmSync(tmp, { recursive: true, force: true }); }
