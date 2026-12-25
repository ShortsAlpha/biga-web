// Ağaç taçları: yeşil ve koyu lekeler, birkaç ölçekte leke (DoG) araması. Çıktı [x, z, yarıçap, güç]. Sonuç ara/agac.json'da saklanır; yeniden aramak için dosyayı sil.
import fs from 'node:fs'; import path from 'node:path'; import { view, world, fillPoly, HERE, GSD } from './lib.mjs'; import { inPlay, Grid } from '../lib/geo.mjs';
const SIG = [1.6, 2.2, 3, 4.1, 5.6, 7.6];
const blur = (a, w, h, s) => { const r = Math.ceil(s * 2.6), k = []; let t = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / 2 / s / s); k.push(v); t += v; } const b = new Float32Array(w * h), c = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -r; i <= r; i++) v += a[y * w + Math.min(w - 1, Math.max(0, x + i))] * k[i + r]; b[y * w + x] = v / t; } for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) { const Y = Math.min(h - 1, Math.max(0, y + i)) * w, q = k[i + r] / t; for (let x = 0; x < w; x++) c[y * w + x] += b[Y + x] * q; } return c; };
export function crowns(V, W) {
  const f = path.join(HERE, 'ara/agac.json'); if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const { w, h, d } = V, bm = new Uint8Array(w * h); for (const b of W.buildings) { const s = V.sh.own(b.p), q = []; for (let i = 0; i < b.p.length; i += 2) q.push(...V.toPx(b.p[i], b.p[i + 1], s)); fillPoly(bm, w, h, q); }
  const T = 768, M = 28, out = []; for (let ty = 0; ty < h; ty += T) for (let tx = 0; tx < w; tx += T) {
    const [cx, cz] = V.toW(tx + T / 2, ty + T / 2); if (![[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [1, 0], [0, -1], [-1, 0]].some(([a, b]) => inPlay(cx + a * 175, cz + b * 175))) continue;
    const x0 = Math.max(0, tx - M), y0 = Math.max(0, ty - M), x1 = Math.min(w, tx + T + M), y1 = Math.min(h, ty + T + M), n = x1 - x0, m = y1 - y0, a = new Float32Array(n * m); let any = 0;
    for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) { if (bm[(y + y0) * w + x + x0]) continue; const i = V.at(x + x0, y + y0), R = d[i], G = d[i + 1], B = d[i + 2], l = (R + G + B) / 3, g = Math.min(1, Math.max(0, (G - R * .97) / (.05 * G + 1))) * Math.min(1, Math.max(0, (G - B * .98) / (.07 * G + 1))); if (g > 0) { a[y * n + x] = g * Math.max(0, 112 - l); any++; } }
    if (any < 200) continue; const g = SIG.map(s => blur(a, n, m, s)), dog = []; for (let k = 0; k + 1 < g.length; k++) { const o = new Float32Array(n * m); for (let i = 0; i < o.length; i++) o[i] = g[k][i] - g[k + 1][i]; dog.push(o); }
    for (let k = 0; k < dog.length; k++) for (let y = Math.max(1, ty - y0); y < Math.min(m - 1, ty - y0 + T); y++) for (let x = Math.max(1, tx - x0); x < Math.min(n - 1, tx - x0 + T); x++) {
      const v = dog[k][y * n + x]; if (v < 5.2) continue; let top = true; for (let q = Math.max(0, k - 1); top && q <= Math.min(dog.length - 1, k + 1); q++) for (let e = -1; top && e <= 1; e++) for (let u = -1; u <= 1; u++) if ((q !== k || e || u) && dog[q][(y + e) * n + x + u] >= v) { top = false; break; }
      if (top) { const [X, Z] = V.toW(x + x0, y + y0); out.push([+X.toFixed(1), +Z.toFixed(1), +(SIG[k] * 1.17 * 1.41 * GSD).toFixed(1), +v.toFixed(1)]); } }
  }
  out.sort((a, b) => b[3] * b[2] - a[3] * a[2]); const gr = new Grid(8), keep = []; for (const t of out) { let ok = true; for (const o of gr.at(t[0], t[1], 6)) if (Math.hypot(o[0] - t[0], o[1] - t[1]) < Math.max(1.6, (o[2] + t[2]) * .72)) { ok = false; break; } if (ok) { keep.push(t); gr.add([t[0], t[1], t[0], t[1]], t); } }
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(keep)); return keep;
}
if (process.argv[1]?.endsWith('agac.mjs')) { const V = await view(), W = world(), t = crowns(V, W), h = {}; for (const q of t) h[q[2]] = (h[q[2]] || 0) + 1; console.log(t.length, h); }
