// Mahalle verisi için ortak: uydu kayması, piksel maskeleri, bağlı bileşenler, en küçük dikdörtgen.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { tmpdir } from 'node:os'; import { spawnSync } from 'node:child_process'; import { gunzipSync } from 'node:zlib';
import { ROOT, PLAY, BOUNDS, Grid, bbox, centroid, inPoly } from '../lib/geo.mjs'; import { mosaic } from '../steps/sat.mjs';
export const HERE = path.dirname(fileURLToPath(import.meta.url)), GSD = .456; // m/piksel
export const world = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'client/public/world/world.json'), 'utf8'));
// Bina izini görüntüdeki yerine taşıyan piksel farkı: yakındaki güvenilir binaların ortancası. Ölçüm tools/steps/roofs.mjs'ten (data/cache/kayma.json); uydu değişmediği için
// kendi kopyamız kayma.json'da durur ([x, z, u, v], güveni 0,2'den yüksek binalar), yeniden almak için o dosyayı sil.
export function shiftField() {
  const f = path.join(HERE, 'kayma.json'); if (!fs.existsSync(f)) { const K = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/cache/kayma.json'), 'utf8')), ids = new Map(world().buildings.map(b => [b.id, centroid(b.p)])), o = []; for (const [k, v] of Object.entries(K.b2)) { if (!(v[2] > .2)) continue; for (let n = k.length - 1; n > 4; n--) { const c = ids.get(k.slice(0, n)); if (c) { o.push([Math.round(c[0]), Math.round(c[1]), v[0], v[1]]); break; } } } fs.writeFileSync(f, JSON.stringify(o)); console.log('kayma kopyalandı', o.length); }
  const g = new Grid(50), own = new Map(); for (const [x, z, u, v] of JSON.parse(fs.readFileSync(f, 'utf8'))) { const b = { c: [x, z], sh: [u, v], conf: 1 }; own.set(x + ',' + z, b); g.add([x, z, x, z], b); }
  const memo = new Map(), med = a => a.sort((x, y) => x - y)[a.length >> 1];
  const at = (x, z) => { const i = Math.round(x / 25), j = Math.round(z / 25), k = i + ',' + j; let o = memo.get(k); if (o) return o; x = i * 25; z = j * 25;
    for (const r of [70, 110, 180, 300, 600]) { const n = [...g.at(x, z, r)].filter(b => Math.hypot(b.c[0] - x, b.c[1] - z) < r); if (n.length >= 9) { o = [med(n.map(b => b.sh[0])), med(n.map(b => b.sh[1]))]; break; } } memo.set(k, o ??= [4, -1]); return o; };
  at.own = p => { const c = centroid(p), b = own.get(c.map(v => Math.round(v)).join()); return b && b.conf > .2 ? b.sh : at(c[0], c[1]); }; return at;
}
// Oyun alanını kapsayan görüntü penceresi: rgb erişimi ve dünya <-> piksel dönüşümü
export async function view() {
  const sat = await mosaic(path.join(ROOT, 'data/cache')), sh = shiftField(), b = bbox(PLAY, 20), l = Math.max(0, Math.floor(sat.px(Math.max(b[0], BOUNDS.minX)))), t = Math.max(0, Math.floor(sat.py(Math.max(b[1], BOUNDS.minZ)))), r = Math.min(sat.w, Math.ceil(sat.px(b[2])) + 20), m = Math.min(sat.h, Math.ceil(sat.py(b[3])) + 20), w = r - l, h = m - t;
  const toPx = (x, z, s = sh(x, z)) => [sat.px(x) + s[0] - l, sat.py(z) + s[1] - t], toW = (u, v) => { let x = sat.wx(u + l + .5), z = sat.wz(v + t + .5); const s = sh(x, z); return [sat.wx(u + l + .5 - s[0]), sat.wz(v + t + .5 - s[1])]; };
  return { sat, sh, l, t, w, h, toPx, toW, at: (u, v) => ((v + t) * sat.w + u + l) * 3, d: sat.data };
}
export function fillPoly(mask, w, h, q, val = 1) { // q piksel koordinatı
  const b = bbox(q); for (let y = Math.max(0, Math.floor(b[1])); y <= Math.min(h - 1, Math.ceil(b[3])); y++) { const c = []; for (let i = 0, n = q.length, j = n - 2; i < n; j = i, i += 2) { const a = q[i + 1], e = q[j + 1], Y = y + .5; if ((a > Y) !== (e > Y)) c.push(q[i] + (q[j] - q[i]) * (Y - a) / (e - a)); } c.sort((a, b) => a - b); for (let k = 0; k + 1 < c.length; k += 2) for (let x = Math.max(0, Math.ceil(c[k] - .5)); x <= Math.min(w - 1, Math.floor(c[k + 1] - .5)); x++) mask[y * w + x] = val; }
}
export function dilate(m, w, h, r, val = 1) { const o = new Uint8Array(m), k = Math.ceil(r); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x] === val) { if (x && m[y * w + x - 1] === val && x < w - 1 && m[y * w + x + 1] === val && y && m[(y - 1) * w + x] === val && y < h - 1 && m[(y + 1) * w + x] === val) continue; for (let v = -k; v <= k; v++) for (let u = -k; u <= k; u++) if (u * u + v * v <= r * r && x + u >= 0 && x + u < w && y + v >= 0 && y + v < h) o[(y + v) * w + x + u] = val; } return o; }
export function erode(m, w, h, r) { const inv = new Uint8Array(m.length); for (let i = 0; i < m.length; i++) inv[i] = m[i] ? 0 : 1; const d = dilate(inv, w, h, r); for (let i = 0; i < d.length; i++) d[i] = d[i] ? 0 : 1; return d; }
export function components(m, w, h, min, max = Infinity) { // 8 komşu
  const seen = new Uint8Array(m.length), out = [], st = []; for (let i = 0; i < m.length; i++) { if (!m[i] || seen[i]) continue; const px = []; st.push(i); seen[i] = 1; while (st.length) { const k = st.pop(); px.push(k); const x = k % w, y = (k / w) | 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (m[q] && !seen[q]) { seen[q] = 1; st.push(q); } } } if (px.length >= min && px.length <= max) out.push(px); } return out;
}
export function minRect(pts) { // dışbükey örtü üzerinden en küçük dikdörtgen: { x, z, a (u ekseni açısı), l, w } l >= w
  const p = pts.map(q => [q[0], q[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), H = []; for (const s of [p, [...p].reverse()]) { const n = H.length; for (const q of s) { while (H.length >= n + 2 && cr(H.at(-2), H.at(-1), q) <= 0) H.pop(); H.push(q); } H.pop(); }
  let best = null; for (let i = 0; i < H.length; i++) { const a = Math.atan2(H[(i + 1) % H.length][1] - H[i][1], H[(i + 1) % H.length][0] - H[i][0]), c = Math.cos(a), s = Math.sin(a); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, z] of H) { const u = x * c + z * s, v = -x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; best = { A, x: u * c - v * s, z: u * s + v * c, a, l: u1 - u0, w: v1 - v0 }; } }
  if (!best) return null; if (best.w > best.l) { [best.l, best.w] = [best.w, best.l]; best.a += Math.PI / 2; } return best;
}
export function hsv(R, G, B) { const M = Math.max(R, G, B), m = Math.min(R, G, B), d = M - m; let h = 0; if (d) h = M === R ? ((G - B) / d + 6) % 6 : M === G ? (B - R) / d + 2 : (R - G) / d + 4; return [h * 60, M ? d / M : 0, M]; }

// Oyundaki gerçek zemin (client/src/world/surface.ts): genişletilen caddeler, dönel kavşak ve refüjler world.json'da yoktur. Hazır zemin eskiyse önce yenilenir.
export async function ground() {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'client/src/world/tools/bake.mjs')], { cwd: ROOT, encoding: 'utf8' }); if (r.status) throw new Error('zemin hazırlanamadı: ' + r.stderr); console.log(r.stdout.trim().split('\n').at(-1));
  const { build } = await import('vite'), W = path.join(ROOT, 'client/src/world'), tmp = path.join(tmpdir(), 'biga-mahalle-' + process.pid); await build({ configFile: false, logLevel: 'error', root: W, resolve: { alias: { '@shared': path.join(ROOT, 'shared') } }, build: { ssr: path.join(W, 'bake.ts'), outDir: tmp, emptyOutDir: true, minify: false, rolldownOptions: { output: { entryFileNames: 'bake.mjs' } } }, ssr: { noExternal: true } });
  const B = await import(pathToFileURL(path.join(tmp, 'bake.mjs')).href), b = gunzipSync(fs.readFileSync(path.join(ROOT, 'client/public/zemin/zemin.bin'))), s = B.surfaceOf(fs.readFileSync(path.join(ROOT, 'client/public/world/world.json'), 'utf8'), B.unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); fs.rmSync(tmp, { recursive: true, force: true }); return s;
}
