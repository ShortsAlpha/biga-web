// Lowered kerbs in front of car gates, garages and lit crossings: writes entrances.ts. Run after new yards, buildings or signals:
//   node client/src/world/tools/girisler.mjs      (world.test.ts says when the list no longer fits; then bake.mjs)
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { build } from 'vite';
const at = (p) => fileURLToPath(new URL(p, import.meta.url)), tmp = join(tmpdir(), 'biga-girisler-' + process.pid), W = at('../../../public/world/');
const entry = `import { Surface } from '${at('../surface.ts').replace(/\\/g, '/')}'; import { Builder } from '${at('../buildings/builder.ts').replace(/\\/g, '/')}'; import { newOut } from '${at('../buildings/geo.ts').replace(/\\/g, '/')}'; import { signalsOf } from '${at('../../game/signals.ts').replace(/\\/g, '/')}'; export { Surface, Builder, newOut, signalsOf };`; mkdirSync(tmp, { recursive: true }); writeFileSync(join(tmp, 'giris.ts'), entry);
await build({ configFile: false, logLevel: 'error', root: at('..'), resolve: { alias: { '@shared': at('../../../../shared') } }, plugins: [{ name: 'giris', enforce: 'pre',
  transform: (c, id) => (/buildings[\\/]outer\.ts$/.test(id) ? c.replace('export function garage(', 'export function garage(...a: any[]): void { (globalThis as any).__garaj.push(a); (garage0 as any)(...a); }\nfunction garage0(') : null) }],
  ssr: { noExternal: true }, build: { ssr: join(tmp, 'giris.ts'), outDir: join(tmp, 'out'), minify: false, rolldownOptions: { output: { entryFileNames: 'giris.mjs' } } } });
const { Surface, Builder, newOut, signalsOf } = await import(pathToFileURL(join(tmp, 'out', 'giris.mjs')).href), json = readFileSync(W + 'world.json', 'utf8'), data = JSON.parse(json), h = readFileSync(W + data.terrain.file);
const s = new Surface(data, new Int16Array(h.buffer.slice(h.byteOffset, h.byteOffset + h.byteLength))), Y = JSON.parse(readFileSync(W + 'yards.json', 'utf8')), from = []; // x, z, direction to the street, width
for (let i = 0; i < Y.kapi.length; i += 7) { const [x, z, a, w] = Y.kapi.slice(i, i + 4); if (w >= 24) from.push([x / 10, z / 10, Math.cos(a / 100), Math.sin(a / 100), Math.min(w / 10, 3.4), 5.5]); }
globalThis.__garaj = []; const B = data.meta.bounds, step = 5, cols = Math.ceil((B.maxX - B.minX) / step) + 2, rows = Math.ceil((B.maxZ - B.minZ) / step) + 2;
const b = new Builder({ buildings: data.buildings, places: data.places, roads: data.roads, areas: data.areas, ground: new Float32Array(data.buildings.reduce((n, q) => n + q.p.length / 2, 0)), hm: { minX: B.minX, minZ: B.minZ, step, cols, rows, h: new Float32Array(cols * rows) }, photos: {}, cell: 120 });
b.prep.forEach((_, k) => b.near(newOut(), [k], 0)); for (const [, fr, m] of globalThis.__garaj) { const p = fr.p(m, 0, 0), q = fr.p(m, 0, 1); from.push([p[0], p[2], q[0] - p[0], q[2] - p[2], 2.7, 7]); }
const o = [], gates = from.length; for (const j of signalsOf(data)) for (const w of j.walks) for (const g of [-1, 1]) from.push([w.x, w.z, w.dx * g, w.dz * g, 3, -w.len]);
for (const [x, z, nx, nz, w, far] of from) { // to the edge of the carriageway: gates look for it over the sidewalk, crossings from the middle of the street outwards
  let px = 0, pz = 0, ok = false, walk = false; const D = far < 0 ? -far / 2 + 5 : far;
  for (let t = far < 0 ? -far / 2 - 1.5 : 0; t < D && !ok; t += 0.05) { const X = x + nx * t, Z = z + nz * t, n = s.near(X, Z); if (n.s < 0 && n.c > 0) walk = true; if (far < 0 ? n.c > 0 : n.c <= 0) { px = X; pz = Z; ok = true; if (far < 0) walk = n.s < 0 && !s.medianH(X + nx * 0.1, Z + nz * 0.1); } }
  if (ok && walk && s.near(px, pz).pl > 2 && !o.some((q) => Math.hypot(q[0] - px, q[1] - pz) < 3.6)) o.push([px, pz, w]);
}
writeFileSync(at('../entrances.ts'), `/** Kerbs lowered for car gates, garages and lit crossings: x, z on the kerb and width, in decimetres. Written by tools/girisler.mjs. */\nexport const ENTRANCES: readonly number[] = [${o.flat().map((v) => Math.round(v * 10)).join(',')}];\n`);
console.log(`${gates} kapı ve garajdan, ${o.length} alçak bordür`); rmSync(tmp, { recursive: true, force: true });
