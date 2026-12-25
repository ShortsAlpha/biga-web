// Uydu ile bina izi arasındaki kayma, çatı rengi ve çatı türü.
import fs from 'node:fs'; import { BOUNDS, hash, area, bbox, centroid, Grid, polyDist, clamp } from '../lib/geo.mjs';
const G = 24, S = 2 * G + 1;
export function luminance(sat) { const n = sat.w * sat.h, L = new Uint8Array(n), d = sat.data; for (let i = 0, j = 0; i < n; i++, j += 3) L[i] = (d[j] * 5 + d[j + 1] * 4 + d[j + 2]) / 10; return L; }
const px = (p, sat) => { const q = []; for (let i = 0; i < p.length; i += 2) q.push(sat.px(p[i]), sat.py(p[i + 1])); return q; };

// Kenar uyumu haritası: iz (u,v) piksel kaydırılınca kenarlara düşen parlaklık farkı
function scoreMap(q, L, w, h) {
  const pts = []; for (let i = 0; i < q.length; i += 2) { const j = (i + 2) % q.length, dx = q[j] - q[i], dy = q[j + 1] - q[i + 1], l = Math.hypot(dx, dy); if (l < 4) continue; for (let s = 1; s < l - 1; s += 2) pts.push(q[i] + dx * s / l, q[i + 1] + dy * s / l, -dy / l * 1.6, dx / l * 1.6); }
  if (pts.length < 32) return null; const o = new Float32Array(S * S);
  const at = (x, y) => { x |= 0; y |= 0; return x < 0 || y < 0 || x >= w || y >= h ? 0 : L[y * w + x]; };
  for (let v = -G; v <= G; v++) for (let u = -G; u <= G; u++) { let s = 0; for (let k = 0; k < pts.length; k += 4) { const x = pts[k] + u + .5, y = pts[k + 1] + v + .5; s += Math.min(60, Math.abs(at(x + pts[k + 2], y + pts[k + 3]) - at(x - pts[k + 2], y - pts[k + 3]))); } o[(v + G) * S + u + G] = s / (pts.length / 4); }
  return o;
}
export function shifts(list, sat, L, file) {
  // önbellek: bölgesel kayma alanı bir kez ölçülür, her bina kendi izine göre saklanır; değişen ya da eklenen bina alanın değerini alır
  const key = b => b.id + hash(b.p.join()), old = file && fs.existsSync(file) && JSON.parse(fs.readFileSync(file, 'utf8')); if (old && old.w === sat.w && old.b2) { const field = new Map(old.f), at = (x, z) => field.get(Math.floor(x / 200) + ',' + Math.floor(z / 200)) || [4, -1, 0]; for (const b of list) { const c = old.b2[key(b)]; if (c) { b.sh = c.slice(0, 2); b.conf = c[2]; b.lean = c[3]; } else { const f = at(...centroid(b.p)); b.sh = [f[0], f[1]]; b.conf = 0; b.lean = 0; } } return { field, shiftAt: at }; }
  const C = 200, cells = new Map(), maps = new Map();
  for (const b of list) { const m = scoreMap(px(b.p, sat), L, sat.w, sat.h); if (!m) continue; let a = 0; for (const v of m) a += v; a /= m.length; for (let i = 0; i < m.length; i++) m[i] -= a; maps.set(b, m); const c = centroid(b.p), k = Math.floor(c[0] / C) + ',' + Math.floor(c[1] / C); let q = cells.get(k); if (!q) cells.set(k, q = { n: 0, s: new Float64Array(S * S) }); q.n++; for (let i = 0; i < m.length; i++) q.s[i] += m[i]; }
  const field = new Map();
  const shiftAt = (x, z) => {
    const ci = Math.floor(x / C), cj = Math.floor(z / C), key = ci + ',' + cj; if (field.has(key)) return field.get(key);
    const t = new Float64Array(S * S); let n = 0;
    for (let r = 1; r < 5 && n < 60; r++) { t.fill(0); n = 0; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const q = cells.get((ci + i) + ',' + (cj + j)); if (!q) continue; const w = Math.exp(-(i * i + j * j) / 2); n += q.n * w; for (let k = 0; k < t.length; k++) t[k] += q.s[k] * w; } }
    let best = G * S + G; if (n > 5) for (let v = -13; v <= 13; v++) for (let u = -10; u <= 16; u++) { const k = (v + G) * S + u + G; if (t[k] > t[best]) best = k; }
    const o = [best % S - G, Math.floor(best / S) - G, n]; field.set(key, o); return o;
  };
  for (const b of list) {
    const c = centroid(b.p), r = shiftAt(c[0], c[1]), m = maps.get(b); b.sh = [r[0], r[1]]; b.conf = 0; if (!m) continue;
    let best = -1e9, bu = r[0], bv = r[1];
    for (let v = -G; v <= G; v++) for (let u = -G; u <= G; u++) { const d = Math.hypot((u - r[0]) * (u > r[0] ? .8 : 1.1), (v - r[1]) * 1.6), s = m[(v + G) * S + u + G] - d * .9; if (s > best) { best = s; bu = u; bv = v; } }
    let sec = -1e9; for (let v = -G; v <= G; v++) for (let u = -G; u <= G; u++) if (Math.hypot(u - bu, v - bv) > 4) { const d = Math.hypot((u - r[0]) * (u > r[0] ? .8 : 1.1), (v - r[1]) * 1.6); sec = Math.max(sec, m[(v + G) * S + u + G] - d * .9); }
    b.sh = [bu, bv]; b.conf = clamp((best - sec) / 6, 0, 1) * clamp(best / 10, 0, 1);
  }
  // komşulara göre fazla kayma = daha yüksek bina (eğik çekim)
  const g = new Grid(100); for (const b of list) { const c = b.c = centroid(b.p); g.add([c[0], c[1], c[0], c[1]], b); }
  for (const b of list) { const u = []; for (const o of g.at(b.c[0], b.c[1], 150)) if (o.conf > .15) u.push(o.sh[0]); u.sort((a, b) => a - b); b.lean = u.length > 8 ? (b.sh[0] - u[u.length >> 1]) * .456 : 0; }
  if (file) { for (let x = BOUNDS.minX; x < BOUNDS.maxX + 200; x += 200) for (let z = BOUNDS.minZ; z < BOUNDS.maxZ + 200; z += 200) shiftAt(x, z); fs.writeFileSync(file, JSON.stringify({ w: sat.w, f: [...field], b2: Object.fromEntries(list.map(b => [key(b), [...b.sh, +b.conf.toFixed(3), +b.lean.toFixed(3)]])) })); }
  return { shiftAt, field };
}
const hex = c => '#' + c.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
export function roof(b, sat, L) {
  const q = px(b.p, sat), bb = bbox(q), A = Math.abs(area(b.p)), inset = A > 60 ? 2 : A > 25 ? 1 : 0; let P = [];
  const cells = []; for (let y = Math.floor(bb[1]); y <= bb[3]; y++) for (let x = Math.floor(bb[0]); x <= bb[2]; x++) if (polyDist(x, y, q) <= -inset) cells.push(x, y);
  const take = (u, v) => { const o = []; for (let k = 0; k < cells.length; k += 2) { const X = cells[k] + u, Y = cells[k + 1] + v; if (X < 0 || Y < 0 || X >= sat.w || Y >= sat.h) continue; const i = Y * sat.w + X; o.push([sat.data[i * 3], sat.data[i * 3 + 1], sat.data[i * 3 + 2], L[i]]); } return o; };
  const shade = a => a.filter(p => p[3] < 66 && !(p[0] > p[1] * 1.35)).length / (a.length || 1);
  P = take(...b.sh); if (shade(P) > .4) { // iz sokağın gölgesine düşmüş: yakındaki aydınlık çatıya kaydır
    let best = shade(P), at = P; for (const u of [-10, -7, -4, 0, 4, 7, 10, 14]) for (const v of [-9, -5, 0, 5, 9]) { const a = take(b.sh[0] + u, b.sh[1] + v), c = shade(a) + Math.hypot(u, v) * .022; if (a.length && c < best) { best = c; at = a; } } P = at;
  }
  if (P.length < 4) { b.rc = null; b.cls = 'yok'; return; }
  const med = a => { const o = [0, 1, 2].map(k => { const v = a.map(p => p[k]).sort((x, y) => x - y); return v[v.length >> 1]; }); return o; };
  const cls = { red: [], white: [], grey: [], blue: [], veg: [], dark: [] };
  for (const p of P) {
    const [r, g, c, l] = p;
    cls[l < 62 && !(r > g * 1.35) ? 'dark' : r > g * 1.15 && r - c > 24 ? 'red' : g > r * 1.02 && g > c * 1.08 ? 'veg' : c > r * 1.12 && c >= g ? 'blue' : l > 178 ? 'white' : 'grey'].push(p);
  }
  // uydu karesinden sonra yapılmış bina: çatısı görünmüyor, yerinde ot ya da toprak var
  const soil = P.filter(p => p[0] > p[1] && p[1] > p[2] && p[0] - p[2] > 22 && p[0] - p[2] < 70 && p[0] < p[1] * 1.15).length; if (b.src === 'osm' && A > 40 && (A < 1500 ? cls.veg.length > .2 * P.length : cls.veg.length > .55 * P.length) && (cls.veg.length > .45 * P.length || cls.veg.length + soil > .8 * P.length)) { b.cls = 'yeni'; b.rc = hash(b.id) % 5 < 3 ? '#4b5058' : '#b4623f'; b.sat = 0; return; }
  const lit = P.length - cls.dark.length - cls.veg.length || 1, sh = k => cls[k].length / lit; b.share = { red: sh('red'), white: sh('white'), blue: sh('blue') };
  const top = sh('red') > .38 ? 'red' : ['white', 'grey', 'blue'].sort((x, y) => cls[y].length - cls[x].length)[0]; let use = cls[top]; if (use.length < 4) use = P;
  let col = med(use); b.cls = top;
  if (top === 'red') { const v = Math.max(...col), t = clamp(v, 120, 205) / v; col = col.map(x => x * t); } // aşırı koyu/açık kiremit
  else { const v = Math.max(...col); if (v > 232) col = col.map(x => x * 232 / v); if (v < 125) col = col.map(x => x * 125 / v); }
  b.rc = hex(col); const mx = Math.max(...col), mn = Math.min(...col); b.sat = (mx - mn) / mx; b.lum = P.reduce((s, p) => s + p[3], 0) / P.length;
}
