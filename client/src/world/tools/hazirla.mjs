// Works out once what every visitor's browser would have to work out on every visit: bina.bin (houses) and trafik.bin (traffic).
// The production build runs it by itself (vite.config.ts); it reads zemin.bin, so tools/bake.mjs comes first.
//   node client/src/world/tools/hazirla.mjs <output folder> [copy of client/public]      exit code 3: zemin.bin belongs to another map
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { gunzipSync, gzipSync } from 'node:zlib';
const { build } = await import('vite'), at = (p) => fileURLToPath(new URL(p, import.meta.url)), tmp = join(tmpdir(), 'biga-hazir-' + process.pid), out = process.argv[2], open = process.argv[3] ?? at('../../../public');
if (!out) throw new Error('kullanım: hazirla.mjs <çıktı klasörü>');
try {
  await build({ configFile: false, logLevel: 'error', root: at('..'), ssr: { noExternal: true }, resolve: { alias: { '@shared': at('../../../../shared') } }, build: { ssr: true, outDir: tmp, emptyOutDir: true, minify: false, rolldownOptions: { input: { bina: at('../buildings/hazir.ts'), trafik: at('../../game/prepared.ts') }, output: { entryFileNames: '[name].mjs' } } } });
  const load = (n) => import(pathToFileURL(join(tmp, n + '.mjs')).href), json = readFileSync(join(open, 'world/world.json'), 'utf8'), z = gunzipSync(readFileSync(join(open, 'zemin/zemin.bin'))), ground = z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength); mkdirSync(out, { recursive: true });
  if (!(await load('bina')).fits(json, ground)) { console.error('zemin.bin bu haritanın değil'); rmSync(tmp, { recursive: true, force: true }); process.exit(3); }
  const put = async (name, make) => { try { const t = Date.now(), f = gzipSync(await make(), { level: 9 }); writeFileSync(join(out, name), f); console.log(`${name} ${(f.length / 1e6).toFixed(2)} MB, ${((Date.now() - t) / 1000).toFixed(0)} sn`); } catch (e) { process.exitCode = 1; console.error(`${name} hazırlanamadı, tarayıcı kendisi hesaplayacak:`, e); } }; // one without the other is fine
  await put('bina.bin', async () => (await load('bina')).bakeBuildings(json, (await load('bina')).keyOf(json), ground)); await put('trafik.bin', async () => (await load('trafik')).bakeTraffic(json, ground, (await load('bina')).STRIDE));
} finally { rmSync(tmp, { recursive: true, force: true }); }
