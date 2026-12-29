// Prepares the ground: client/public/zemin/zemin.bin (shape, bridges, river, placement) and one file per 250 m tile in zemin/k/<mark>/.
// Run after any change to the data or to the files named in pack.ts SOURCES; does nothing when all is up to date:
//   node client/src/world/tools/bake.mjs [--yeniden] [--karosuz]
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'; import { availableParallelism, tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'; import { gunzipSync, gzipSync } from 'node:zlib';
if (!isMainThread) {
  const { code, json, grid, decks, flats, ramps, dir } = workerData, B = await import(code), make = B.tileMaker(B.surfaceOf(json, { grid, decks, flats, ramps }));
  parentPort.on('message', (q) => { if (!q) process.exit(0); writeFileSync(join(dir, `${q[0]}_${q[1]}.bin`), gzipSync(make(q[0], q[1]), { level: 8 })); parentPort.postMessage(1); }); parentPort.postMessage(0);
} else {
  const { build } = await import('vite'), at = (p) => fileURLToPath(new URL(p, import.meta.url)), tmp = join(tmpdir(), 'biga-zemin-' + process.pid), t0 = Date.now(), out = at('../../../public/zemin/'), world = at('../../../public/world/');
  await build({ configFile: false, logLevel: 'error', root: at('..'), resolve: { alias: { '@shared': at('../../../../shared') } }, build: { ssr: at('../bake.ts'), outDir: tmp, emptyOutDir: true, minify: false, rolldownOptions: { output: { entryFileNames: 'bake.mjs' } } }, ssr: { noExternal: true } });
  const code = pathToFileURL(join(tmp, 'bake.mjs')).href, B = await import(code), print = (s, h) => { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  let src = 2166136261; for (const f of ['adapark', 'agiz', 'carsi', 'chunk', 'dikim', 'dogankent', 'entrances', 'geo', 'hamdibey', 'sakarya', 'rampa', 'sehitlikmah', 'isiklar', 'kavsak', 'kerbs', 'kibris', 'kit', 'layers', 'layout', 'places', 'polygons', 'sehitlik', 'stadyum', 'structures', 'surface', 'tekel', 'yollar']) src = print(readFileSync(at(`../${f}.ts`), 'utf8').replace(/\r\n/g, '\n'), src);
  const json = readFileSync(world + 'world.json', 'utf8'), h = readFileSync(world + JSON.parse(json).terrain.file), raw = new Int16Array(h.buffer.slice(h.byteOffset, h.byteOffset + h.byteLength)), mark = (print(json + h.toString('latin1').slice(0, 200000), src) >>> 0).toString(36);
  const file = out + 'zemin.bin', old = existsSync(file) && !process.argv.includes('--yeniden') ? (() => { try { const b = gunzipSync(readFileSync(file)); return B.unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); } catch { return null; } })() : null;
  if (old?.tiles === mark && existsSync(out + 'k/' + mark)) { if (old.form === B.FORM) console.log('zemin güncel'); else { const gz = gzipSync(B.write(old), { level: 9 }); writeFileSync(file, gz); console.log(`zemin.bin yeni biçimde ${(gz.length / 1e6).toFixed(1)} MB`); } }
  else {
    mkdirSync(out, { recursive: true }); const packed = B.bake(json, raw, src, process.argv.includes('--karosuz') ? '' : mark), gz = gzipSync(packed, { level: 9 }), first = B.unpack(packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength));
    if (!process.argv.includes('--karosuz')) {
      const dir = out + 'k/' + mark, half = `${dir}-yarim-${process.pid}`; mkdirSync(half, { recursive: true }); const todo = B.tileList(json, B.surfaceOf(json, first)), n = Math.max(1, Math.min(3, availableParallelism() - 1)), all = todo.length;
      await Promise.all(Array.from({ length: n }, () => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { code, json, grid: first.grid, decks: first.decks, flats: first.flats, ramps: first.ramps, dir: half } }); w.on('message', () => w.postMessage(todo.shift() ?? null)); w.on('error', no); w.on('exit', ok); })));
      const files = readdirSync(half); if (files.length !== all) throw new Error(`${all} karodan ${files.length} tanesi yazıldı`); // two runs at once must not trip over each other: only finished old sets and work folders left behind for ten minutes are removed
      if (existsSync(dir)) rmSync(half, { recursive: true, force: true }); else try { for (let n = 0; ; n++) try { renameSync(half, dir); break; } catch (e) { if (n > 40 || existsSync(dir)) throw e; await new Promise((r) => setTimeout(r, 500)); } } catch (e) { if (!existsSync(dir)) throw e; // Windows refuses while a scanner or server still reads the folder
        rmSync(half, { recursive: true, force: true }); }
      for (const d of readdirSync(out + 'k')) if (d !== mark) try { if (!d.includes('-yarim') || Date.now() - statSync(out + 'k/' + d).mtimeMs > 6e5) rmSync(out + 'k/' + d, { recursive: true, force: true }); } catch { /* in use: next time */ }
      console.log(`${all} karo, ${(files.reduce((s, f) => s + statSync(join(dir, f)).size, 0) / 1e6).toFixed(1)} MB`);
    }
    writeFileSync(file, gz); console.log(`zemin.bin ${(gz.length / 1e6).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} sn`);
  }
  rmSync(tmp, { recursive: true, force: true });
}
