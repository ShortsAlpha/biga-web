// Arazi: yükseklik karolarından ızgara, yumuşatma, dere yatağı, köprü başları, üst geçit rampaları.
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
import { ROOT, CONFIG, BOUNDS, toLon, toLat, bbox, segDist, clamp, lineLen, lineAt, segHit } from '../lib/geo.mjs';
import { pull } from '../lib/hedef.mjs';
/** Yumuşatılmış ham ızgara. Karolar yüzey modelidir (çatılar dahil); çarşıdaki fazlalık arazi-duzeltme.json ile düşülür. */
export async function rawGrid(rawDir) {
  const cell = CONFIG.terrain.cell, cols = Math.ceil((BOUNDS.maxX - BOUNDS.minX) / cell) + 1, rows = Math.ceil((BOUNDS.maxZ - BOUNDS.minZ) / cell) + 1, { minX, minZ } = BOUNDS;
  const { zoom, tiles } = CONFIG.dem, x0 = Math.min(...tiles.map(t => t[0])), x1 = Math.max(...tiles.map(t => t[0])), y0 = Math.min(...tiles.map(t => t[1])), y1 = Math.max(...tiles.map(t => t[1])), W = 256 * 2 ** zoom, T = new Map();
  await Promise.all(tiles.map(async ([x, y]) => T.set(x + ',' + y, await sharp(path.join(rawDir, 'dem', `${zoom}_${x}_${y}.png`)).removeAlpha().raw().toBuffer())));
  const px = (X, Y) => { X = clamp(X, x0 * 256, x1 * 256 + 255); Y = clamp(Y, y0 * 256, y1 * 256 + 255); const d = T.get((X >> 8) + ',' + (Y >> 8)); if (!d) throw new Error('config.json dem.tiles eksik'); const i = ((Y & 255) * 256 + (X & 255)) * 3; return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768; };
  const MY = z => { const s = Math.sin(toLat(z) * Math.PI / 180); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
  const dem = (x, z) => { const a = (toLon(x) + 180) / 360 * W - .5, b = MY(z) * W - .5, i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j; return (px(i, j) * (1 - u) + px(i + 1, j) * u) * (1 - v) + (px(i, j + 1) * (1 - u) + px(i + 1, j + 1) * u) * v; };
  for (const x of [BOUNDS.minX, BOUNDS.maxX]) for (const z of [BOUNDS.minZ, BOUNDS.maxZ]) { const X = Math.floor((toLon(x) + 180) / 360 * 2 ** zoom), Y = Math.floor(MY(z) * 2 ** zoom); if (!T.has(X + ',' + Y)) throw new Error(`yükseklik karosu eksik: ${zoom}_${X}_${Y}`); }
  // kenar etkisi olmasın diye geniş ızgarada yumuşat
  const pad = 12, C = cols + 2 * pad, R = rows + 2 * pad, H = new Float64Array(C * R); for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) H[j * C + i] = dem(minX + (i - pad) * cell, minZ + (j - pad) * cell);
  const blur = (src, m) => { const sig = m / cell, r = Math.ceil(sig * 3), k = []; let s = 0; for (let i = -r; i <= r; i++) { k.push(Math.exp(-i * i / 2 / sig / sig)); s += k.at(-1); } const pass = (a, di, dj) => { const o = new Float64Array(a.length); for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { let v = 0; for (let q = -r; q <= r; q++) v += k[q + r] * a[clamp(j + q * dj, 0, R - 1) * C + clamp(i + q * di, 0, C - 1)]; o[j * C + i] = v / s; } return o; }; return pass(pass(src, 1, 0), 0, 1); };
  const A = blur(H, 32), B = blur(H, 60), g = new Float64Array(cols * rows); // düz yerde daha çok yumuşat (yüzey modeli binaları da içeriyor)
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const k = (j + pad) * C + i + pad, sl = Math.hypot(B[k + 1] - B[k - 1], B[k + C] - B[k - C]) / (2 * cell), t = clamp((sl - .04) / .08, 0, 1); g[j * cols + i] = A[k] * t + B[k] * (1 - t); }
  return { g, cols, rows };
}
/** Başı caddeyle aynı düzlükte görülen köprüler: alttaki yolun kazısı oraya uzanmaz (Atatürk Köprüsü, docs/gezi/not-resimleri.md). Ana köprünün başını istemcideki raf (places.ts SHELF) tutar. */
const LEVEL_HEADS = new Set(['w175022754']);
export async function terrain(rawDir, water, roads) {
  const cell = CONFIG.terrain.cell, { minX, minZ } = BOUNDS, { g, cols, rows } = await rawGrid(rawDir);
  { const q = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/arazi-duzeltme.json'), 'utf8')); for (let j = 0; j < q.m; j++) for (let i = 0; i < q.n; i++) g[(q.j0 + j) * cols + q.i0 + i] += q.d[j * q.n + i] / 100; } // çarşı ovası (tools/arazi-duzelt.mjs)
  const pulled = pull(g, { cols, minX, minZ, cell }, JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/arazi-hedef.json'), 'utf8')).yerler, water); // ölçülen yokuşlar
  const base = Float64Array.from(g);
  const at = (a, x, z) => { const u = clamp((x - minX) / cell, 0, cols - 1.001), v = clamp((z - minZ) / cell, 0, rows - 1.001), i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, k = j * cols + i; return (a[k] * (1 - p) + a[k + 1] * p) * (1 - q) + (a[k + cols] * (1 - p) + a[k + cols + 1] * p) * q; };
  const near = (p, r, fn) => { const b = bbox(p, r); for (let j = Math.max(0, Math.ceil((b[1] - minZ) / cell)); j <= Math.min(rows - 1, (b[3] - minZ) / cell); j++) for (let i = Math.max(0, Math.ceil((b[0] - minX) / cell)); i <= Math.min(cols - 1, (b[2] - minX) / cell); i++) fn(j * cols + i, minX + i * cell, minZ + j * cell); };
  // üst geçitler: köprü başlarını kaldır, 5,6 m, %5 rampa
  const st = { hedef: pulled, overpass: [], underpass: [] }, bridges = roads.filter(r => r.bridge), lift = Float64Array.from(g), cuts = [];
  for (const b of bridges) {
    let need = 0; if (lineLen(b.p) > 300 || !b.car) continue;
    for (const r of roads) { if (r === b || r.bridge || !r.car) continue; for (let i = 2; i < b.p.length; i += 2) for (let k = 2; k < r.p.length; k += 2) { const h = segHit(b.p[i - 2], b.p[i - 1], b.p[i], b.p[i + 1], r.p[k - 2], r.p[k - 1], r.p[k], r.p[k + 1]); if (h) { const x = b.p[i - 2] + (b.p[i] - b.p[i - 2]) * h[0], z = b.p[i - 1] + (b.p[i + 1] - b.p[i - 1]) * h[0], D = Math.min(Math.hypot(x - b.p[0], z - b.p[1]), Math.hypot(x - b.p.at(-2), z - b.p.at(-1))); if (D < 6) continue; if (/^trunk/.test(b.cls)) need = Math.max(need, at(g, x, z) + 5.6); else cuts.push([x, z, b, r]); } } }
    if (!need) continue; st.overpass.push(b.id);
    for (const [ex, ez] of [[b.p[0], b.p[1]], [b.p.at(-2), b.p.at(-1)]]) {
      let x = ex, z = ez, s = 0; const used = new Set([b]), chain = [[ex, ez, 0]]; // rampa: aynı sınıf yolu izle
      while (s < 170) { const r = roads.find(q => !used.has(q) && !q.bridge && q.cls === b.cls && (Math.hypot(q.p[0] - x, q.p[1] - z) < .3 || Math.hypot(q.p.at(-2) - x, q.p.at(-1) - z) < .3)); if (!r) break; used.add(r); const p = Math.hypot(r.p[0] - x, r.p[1] - z) < .3 ? r.p : [...Array(r.p.length / 2).keys()].reverse().flatMap(i => [r.p[i * 2], r.p[i * 2 + 1]]), l = lineLen(p); for (let q = 0; q < l && s + q < 170; q += 4) { const [X, Z] = lineAt(p, q); chain.push([X, Z, s + q]); } s += l; x = p.at(-2); z = p.at(-1); }
      for (const [X, Z, d] of chain) near([X, Z], 26, (k, gx, gz) => { const q = Math.hypot(gx - X, gz - Z), h = need - d * .05 - Math.max(0, q - 13) * .5; if (h > lift[k]) lift[k] = h; });
    }
  }
  // şehir köprülerinin altından geçen dere kıyısı yolları: cadde yükselmez, alttaki yol 3,4 m iner
  for (const [X, Z, b, r] of cuts) {
    st.underpass.push(b.id + ' altında ' + r.id); const near2 = roads.filter(q => q.car && !q.bridge && !/^(residential)$/.test(q.cls)), done = new Map(); const upper = !LEVEL_HEADS.has(b.id) ? [] : roads.filter(q => q.car && !q.bridge && q !== r && !/^(service|track)$/.test(q.cls) && bbox(q.p, 80).every((v, i) => (i < 2 ? v < [X, Z][i] : v > [X, Z][i - 2])));
    near([X, Z], 62, (k, gx, gz) => { const s = Math.hypot(gx - X, gz - Z); let q = Infinity; for (const o of near2) { if (o.cls !== r.cls && o.id !== r.id) continue; for (let i = 2; i < o.p.length; i += 2) q = Math.min(q, segDist(gx, gz, o.p[i - 2], o.p[i - 1], o.p[i], o.p[i + 1])[0]); } const d = clamp(3.4 - Math.max(0, s - 10) * .075, 0, 3.4) * clamp((16 - q) / 9, 0, 1); if (d > 0) { let u = Infinity; for (const o of upper) for (let i = 2; i < o.p.length; i += 2) u = Math.min(u, segDist(gx, gz, o.p[i - 2], o.p[i - 1], o.p[i], o.p[i + 1])[0] - o.w / 2); done.set(k, d * clamp((u - 1) / 9, 0, 1)); } }); // yukarıdaki cadde ve köprü başı kazıya kaymaz
    for (const [k, d] of done) lift[k] -= d;
  }
  g.set(lift);
  // dere yatağı: akış yönünde inen taban, iki yanda kısa şev
  const bed = new Map(), chains = []; // uç uca gelen bölümler tek akış olarak düzeylenir
  for (const w of water) { const c = chains.at(-1), l = c?.at(-1); if (l && l.name && l.name === w.name && Math.hypot(l.p.at(-2) - w.p[0], l.p.at(-1) - w.p[1]) < 1) c.push(w); else chains.push([w]); }
  for (const ch of chains) {
    let P = []; for (const w of ch) { const L = lineLen(w.p), n = Math.max(1, Math.ceil(L / 10)), pr = CONFIG.river.profiles[w.profile] || { depth: 1.1, flat: 1, bank: 7 }; for (let i = P.length ? 1 : 0; i <= n; i++) { const [x, z] = lineAt(w.p, L * i / n); P.push([x, z, at(base, x, z), w.w / 2 + pr.flat, pr.bank, pr.depth]); } }
    if (P[0][2] < P.at(-1)[2] - .5) P.reverse(); let lv = P.map(p => p[2]);
    lv = lv.map((_, i) => { let s = 0, c = 0; for (let k = -8; k <= 8; k++) if (lv[i + k] != null) { s += lv[i + k]; c++; } return s / c; }); for (let i = 1; i < lv.length; i++) lv[i] = Math.min(lv[i], lv[i - 1]);
    const dep = P.map((_, i) => { let s = 0, c = 0; for (let k = -4; k <= 4; k++) if (P[i + k]) { s += P[i + k][5]; c++; } return s / c; });
    for (let i = 1; i < P.length; i++) { const [, , , hw, bank] = P[i]; near([P[i - 1][0], P[i - 1][1], P[i][0], P[i][1]], hw + bank, (k, x, z) => { const [d, t] = segDist(x, z, P[i - 1][0], P[i - 1][1], P[i][0], P[i][1]), q = bed.get(k), a = clamp((d - Math.max(hw, 7.2)) / bank, 0, 1); if (!q || a < q[0]) bed.set(k, [a, lv[i - 1] - dep[i - 1] + (lv[i] - dep[i] - lv[i - 1] + dep[i - 1]) * t]); }); }
  }
  for (const [k, [a, h]] of bed) if (a < 1) g[k] = Math.min(g[k], h * (1 - a) + g[k] * a);
  // çayın yanındaki yollar düz bir set üstünde gider: `raf` çizgisine `r` metreden yakın yer kazılmaz, çizginin düzeyinde kalır (suyun içi hariç)
  for (const y of JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/arazi-hedef.json'), 'utf8')).yerler) for (const L of y.raf || []) { const yer = new Map(); for (let i = 1; i < L.length; i++) { const [x0, z0, h0] = L[i - 1], [x1, z1, h1] = L[i]; near([x0, z0, x1, z1], y.r ?? 10, (k, x, z) => { const [d, t] = segDist(x, z, x0, z0, x1, z1), q = yer.get(k); if (d <= (y.r ?? 10) && (!q || d < q[0]) && (bed.get(k)?.[0] ?? 1) > .02) yer.set(k, [d, h0 + (h1 - h0) * t]); }); } for (const [k, [, h]] of yer) g[k] = h; }
  // köprü başları: uçtaki dört düğüm kazılmamış yükseklikte
  for (const b of bridges) for (const [x, z] of [[b.p[0], b.p[1]], [b.p.at(-2), b.p.at(-1)]]) { const i = clamp(Math.floor((x - minX) / cell), 0, cols - 2), j = clamp(Math.floor((z - minZ) / cell), 0, rows - 2); for (const k of [0, 1, cols, cols + 1]) g[j * cols + i + k] = lift[j * cols + i + k]; }
  const out = Buffer.alloc(cols * rows * 2); for (let i = 0; i < g.length; i++) out.writeInt16LE(clamp(Math.round(g[i] * 100), -32768, 32767), i * 2);
  let maxG = 0, over = 0, tot = 0; const bad = []; for (const r of roads) if (r.car && !r.bridge) { const L = lineLen(r.p); for (let s = 0; s + 10 < L; s += 10) { const a = lineAt(r.p, s), b = lineAt(r.p, s + 10), q = Math.abs(at(g, a[0], a[1]) - at(g, b[0], b[1])) / 10; if (q > maxG) maxG = q; tot++; if (q > .18) { over++; bad.push([r.id, r.cls, Math.round(a[0]), Math.round(a[1]), +q.toFixed(2)].join(' ')); } } }
  let lo = 1e9, hi = -1e9; for (const v of g) { lo = Math.min(lo, v); hi = Math.max(hi, v); } Object.assign(st, { maxGrade: +maxG.toFixed(2), steepPct: +(over / tot * 100).toFixed(2), bad: bad.slice(0, 12), min: +lo.toFixed(1), max: +hi.toFixed(1) });
  return { info: { file: 'terrain.bin', cols, rows, cell, minX: +minX.toFixed(3), minZ: +minZ.toFixed(3) }, buf: out, at: (x, z) => at(g, x, z), st };
}
