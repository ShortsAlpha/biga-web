// Ortak geometri: izdüşüm, çokgen işlemleri, ızgara dizini. Düz diziler x,z,x,z,... biçimindedir.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const CONFIG = JSON.parse(fs.readFileSync(process.env.BIGA_CONFIG || path.join(ROOT, 'tools/config.json'), 'utf8'));
const { lat: LAT0, lon: LON0, metersPerLon: MX, metersPerLat: MZ } = CONFIG.origin;
export const toX = lon => (lon - LON0) * MX;
export const toZ = lat => -(lat - LAT0) * MZ;
export const toLon = x => x / MX + LON0;
export const toLat = z => LAT0 - z / MZ;
export const BOUNDS = { minX: toX(CONFIG.bounds.lon[0]), maxX: toX(CONFIG.bounds.lon[1]), minZ: toZ(CONFIG.bounds.lat[1]), maxZ: toZ(CONFIG.bounds.lat[0]) };

export const r1 = v => Math.round(v * 10) / 10 + 0;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const inBox = (x, z, b, m = 0) => x >= b.minX - m && x <= b.maxX + m && z >= b.minZ - m && z <= b.maxZ + m;

// Oynanabilir alan (config.play); yoksa bütün dünya
export const PLAY = (() => {
  const { minX, maxX, minZ, maxZ } = BOUNDS; if (!CONFIG.play) return [minX, minZ, minX, maxZ, maxX, maxZ, maxX, minZ].map(v => Math.round(v * 10) / 10);
  let q = CONFIG.play.polygon || JSON.parse(fs.readFileSync(path.join(ROOT, CONFIG.play.file), 'utf8')).polygon_lonlat; const a = q[0], z = q.at(-1); if (a[0] === z[0] && a[1] === z[1]) q = q.slice(0, -1);
  return ccw(q.flatMap(([lon, lat]) => [Math.round(toX(lon) * 10) / 10, Math.round(toZ(lat) * 10) / 10]));
})();
export const inPlay = (x, z) => inPoly(x, z, PLAY);
// Bölgeler config.json'dan: çokgen, çevresindeki tampon ya da bina yoğunluğu. Oyun alanının dışı hep 'dis'.
const POLY = CONFIG.zones.filter(z => z.polygon).map(z => ({ zone: z.zone, fill: z.fillShops !== false, p: z.polygon.flatMap(([lon, lat]) => [toX(lon), toZ(lat)]) }));
const RING = CONFIG.zones.filter(z => z.around).map(z => ({ zone: z.zone, m: z.meters, ps: POLY.filter(q => q.zone === z.around).map(q => q.p) }));
const DENSE = CONFIG.zones.filter(z => z.dense).map(z => ({ zone: z.zone, ...z.dense, memo: new Map() })); let DG = null;
export const setDensity = pts => { DG = new Grid(60); for (const [x, z] of pts) DG.add([x, z, x, z], [x, z]); };
// Caddeye bağlı bölgeler (config zones[].streets): caddenin iki yanında meters genişliğinde şerit
const STR = CONFIG.zones.filter(z => z.streets).map(z => ({ zone: z.zone, m: z.meters, fill: z.fillShops !== false, names: new Set(z.streets), segs: null, all: [] }));
export function setStreets(lines) { for (const s of STR) { s.segs = new Grid(60); s.all = []; for (const [name, p] of lines) if (s.names.has(name)) for (let i = 2; i < p.length; i += 2) if (inPlay(p[i], p[i + 1]) || inPlay(p[i - 2], p[i - 1])) { const g = [p[i - 2], p[i - 1], p[i], p[i + 1]]; s.segs.add(bbox(g, s.m), g); s.all.push(...g); } } }
const onStreet = (x, z) => STR.find(s => { if (!s.segs) return false; for (const g of s.segs.at(x, z, 1)) if (segDist(x, z, ...g)[0] <= s.m) return true; return false; });
export const zoneBox = (zone, pad = 0) => { const b = bbox([...POLY, ...STR.map(s => ({ zone: s.zone, p: s.all }))].filter(q => q.zone === zone).flatMap(q => q.p), pad); return { minX: b[0], minZ: b[1], maxX: b[2], maxZ: b[3] }; };
// Boş cepheler dükkân bölmesiyle doldurulsun mu (config: fillShops)
export const fillAt = (x, z) => (POLY.find(q => inPoly(x, z, q.p)) || onStreet(x, z))?.fill ?? false;
export function zoneAt(x, z) {
  if (!inPlay(x, z)) return 'dis';
  for (const q of POLY) if (inPoly(x, z, q.p)) return q.zone;
  const st = onStreet(x, z); if (st) return st.zone;
  for (const r of RING) for (const p of r.ps) if (polyDist(x, z, p) <= r.m) return r.zone;
  for (const d of DENSE) {
    const i = Math.round(x / 40), j = Math.round(z / 40), k = i + ',' + j; let v = d.memo.get(k);
    if (v == null) { v = 0; for (const [a, b] of DG.at(i * 40, j * 40, d.radius)) if (Math.hypot(a - i * 40, b - j * 40) < d.radius) v++; d.memo.set(k, v); }
    if (v >= d.minBuildings) return d.zone;
  }
  return 'dis';
}

// Kararlı karma ve 0..1 rastgele (kimlikten)
export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return h >>> 0;
}
export const rnd = s => hash(s) / 4294967296;

// (x, z) düzleminde ayakkabı bağı alanı; z güneye baktığı için NEGATİF = üstten bakışta saat yönünün tersi
export function area(p) {
  let a = 0;
  for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) a += p[j] * p[i + 1] - p[i] * p[j + 1];
  return a / 2;
}
export function reverse(p) { const o = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; }
export function ccw(p) { return area(p) > 0 ? reverse(p) : p; }
export const cw = p => area(p) < 0 ? reverse(p) : p;
export function centroid(p) {
  let a = 0, x = 0, z = 0; const n = p.length;
  const ox = p[0], oz = p[1];
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = p[j] - ox, az = p[j + 1] - oz, bx = p[i] - ox, bz = p[i + 1] - oz, c = ax * bz - bx * az;
    a += c; x += (ax + bx) * c; z += (az + bz) * c;
  }
  if (Math.abs(a) < 1e-6) { let sx = 0, sz = 0; for (let i = 0; i < n; i += 2) { sx += p[i]; sz += p[i + 1]; } return [2 * sx / n, 2 * sz / n]; }
  return [ox + x / (3 * a), oz + z / (3 * a)];
}
export function bbox(p, pad = 0) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); }
  return [a - pad, b - pad, c + pad, d + pad];
}
export function inPoly(x, z, p) {
  let c = false;
  for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) {
    const az = p[i + 1], bz = p[j + 1];
    if ((az > z) !== (bz > z) && x < (p[j] - p[i]) * (z - az) / (bz - az) + p[i]) c = !c;
  }
  return c;
}
// Noktanın parçaya uzaklığı: [d, t, qx, qz]
export function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const t = l ? clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1) : 0;
  const qx = ax + dx * t, qz = az + dz * t;
  return [Math.hypot(x - qx, z - qz), t, qx, qz];
}
export function polyDist(x, z, p) { // çokgen kenarına uzaklık, içerideyse negatif
  let d = Infinity;
  for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) d = Math.min(d, segDist(x, z, p[j], p[j + 1], p[i], p[i + 1])[0]);
  return inPoly(x, z, p) ? -d : d;
}
export function lineLen(p) { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return l; }
export function lineAt(p, s) { // çizgide s metredeki nokta ve yön
  for (let i = 2; i < p.length; i += 2) {
    const dx = p[i] - p[i - 2], dz = p[i + 1] - p[i - 1], l = Math.hypot(dx, dz);
    if (s <= l || i === p.length - 2) { const t = l ? clamp(s / l, 0, 1) : 0; return [p[i - 2] + dx * t, p[i - 1] + dz * t, dx / (l || 1), dz / (l || 1)]; }
    s -= l;
  }
  return [p[0], p[1], 1, 0];
}
export function segHit(ax, az, bx, bz, cx, cz, dx, dz) {
  const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(d) < 1e-12) return null;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
}

export class Grid {
  constructor(cell = 25) { this.c = cell; this.m = new Map(); }
  add(b, v) { for (let i = Math.floor(b[0] / this.c); i <= Math.floor(b[2] / this.c); i++) for (let j = Math.floor(b[1] / this.c); j <= Math.floor(b[3] / this.c); j++) { const k = i * 100003 + j; const a = this.m.get(k); if (a) a.push(v); else this.m.set(k, [v]); } }
  near(b) { const s = new Set(); for (let i = Math.floor(b[0] / this.c); i <= Math.floor(b[2] / this.c); i++) for (let j = Math.floor(b[1] / this.c); j <= Math.floor(b[3] / this.c); j++) { const a = this.m.get(i * 100003 + j); if (a) for (const v of a) s.add(v); } return s; }
  at(x, z, r) { return this.near([x - r, z - r, x + r, z + r]); }
}

// Çizgiyi kutuya kırpar; kutu içindeki parçaları döndürür
export function clipLine(p, b) {
  const out = []; let cur = null;
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], az = p[i - 1], dx = p[i] - ax, dz = p[i + 1] - az; let t0 = 0, t1 = 1, ok = true;
    for (const [q, r] of [[-dx, ax - b.minX], [dx, b.maxX - ax], [-dz, az - b.minZ], [dz, b.maxZ - az]]) {
      if (q === 0) { if (r < 0) ok = false; } else { const t = r / q; if (q < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); }
    }
    if (!ok || t0 >= t1) { if (cur) out.push(cur); cur = null; continue; }
    if (!cur) cur = [ax + dx * t0, az + dz * t0];
    cur.push(ax + dx * t1, az + dz * t1);
    if (t1 < 1) { out.push(cur); cur = null; }
  }
  if (cur) out.push(cur);
  return out.filter(l => lineLen(l) > 0.5);
}
export function clipPoly(p, b) { // Sutherland-Hodgman
  let q = p;
  for (const [ax, lim, s] of [[0, b.minX, 1], [0, b.maxX, -1], [1, b.minZ, 1], [1, b.maxZ, -1]]) {
    const o = [], n = q.length;
    for (let i = 0; i < n; i += 2) {
      const j = (i + 2) % n, a = s * (q[i + ax] - lim), c = s * (q[j + ax] - lim);
      if (a >= 0) o.push(q[i], q[i + 1]);
      if ((a >= 0) !== (c >= 0)) { const t = a / (a - c); o.push(q[i] + (q[j] - q[i]) * t, q[i + 1] + (q[j + 1] - q[i + 1]) * t); }
    }
    q = o; if (q.length < 6) return [];
  }
  return q;
}
// Çizgiyi çokgenle böler: [{ in, p, cut0, cut1 }] (cut: uç, sınır üstünde mi)
export function splitByPoly(p, poly) {
  const out = []; let cur = null; const n = poly.length;
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], az = p[i - 1], bx = p[i], bz = p[i + 1], ts = [0]; for (let k = 0, j = n - 2; k < n; j = k, k += 2) { const h = segHit(ax, az, bx, bz, poly[j], poly[j + 1], poly[k], poly[k + 1]); if (h && h[0] > 1e-6 && h[0] < 1 - 1e-6) ts.push(h[0]); } ts.push(1); ts.sort((a, b) => a - b);
    for (let k = 1; k < ts.length; k++) { const m = (ts[k] + ts[k - 1]) / 2, I = inPoly(ax + (bx - ax) * m, az + (bz - az) * m, poly), e = [ax + (bx - ax) * ts[k], az + (bz - az) * ts[k]]; if (!cur || cur.in !== I) { const c = !!cur; if (cur) { cur.cut1 = true; out.push(cur); } cur = { in: I, p: [ax + (bx - ax) * ts[k - 1], az + (bz - az) * ts[k - 1]], idx: [k === 1 ? i / 2 - 1 : null], cut0: c }; } cur.p.push(...e); cur.idx.push(k === ts.length - 1 ? i / 2 : null); }
  }
  if (cur) out.push(cur); return out;
}
// Yinelenen, çok kısa ve doğrusal noktaları atar, 0,1 m'ye yuvarlar
export function tidy(p, tol = 0.12) {
  let q = p.map(r1), ch = true;
  while (ch && q.length >= 6) {
    ch = false;
    for (let i = 0; i < q.length && q.length >= 6; i += 2) {
      const n = q.length, a = (i + n - 2) % n, c = (i + 2) % n;
      const l = Math.hypot(q[c] - q[a], q[c + 1] - q[a + 1]);
      const d = l < 0.05 ? 0 : Math.abs((q[c] - q[a]) * (q[i + 1] - q[a + 1]) - (q[c + 1] - q[a + 1]) * (q[i] - q[a])) / l;
      if (d < tol || Math.hypot(q[c] - q[i], q[c + 1] - q[i + 1]) < 0.25) { q.splice(i, 2); ch = true; i -= 2; }
    }
  }
  return q.length >= 6 ? q : [];
}
export function simple(p) { // kendini kesmiyor mu
  const n = p.length / 2;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = i * 2, b = ((i + 1) % n) * 2, c = j * 2, d = ((j + 1) % n) * 2;
    if (segHit(p[a], p[a + 1], p[b], p[b + 1], p[c], p[c + 1], p[d], p[d + 1])) return false;
  }
  return true;
}
