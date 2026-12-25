// Bina izleri: OSM + yalnız uyduda doğrulanan Overture ML izleri; yinelenenler atılır.
import { inPlay, hash, segHit, area, bbox, centroid, ccw, clipPoly, inPoly, polyDist, tidy, simple, BOUNDS, Grid, zoneAt, inBox } from '../lib/geo.mjs';
import { inter, interArea, minus, areaOf } from '../lib/clip.mjs';
import { toX, toZ } from '../lib/geo.mjs';

// İzi çizen aracın kestiği köşeler: iki uzun duvar arasındaki kısa kenar, duvarların kesiştiği köşeyle değiştirilir
export function squareCorners(p) {
  let q = [...p]; const cross = (ax, az, bx, bz, cx, cz, dx, dz) => { const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(d) < 1e-9) return null; const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d; return [ax + (bx - ax) * t, az + (bz - az) * t]; };
  for (let i = 0; i < q.length && q.length > 8; i += 2) {
    const n = q.length, at = k => [q[(i + k * 2 + n) % n], q[(i + k * 2 + 1 + n) % n]], [a, b, c, d] = [at(-1), at(0), at(1), at(2)], l = Math.hypot(c[0] - b[0], c[1] - b[1]), l0 = Math.hypot(b[0] - a[0], b[1] - a[1]), l1 = Math.hypot(d[0] - c[0], d[1] - c[1]);
    if (l > 1.7 || l0 < l * 1.2 || l1 < l * 1.2) continue; const cs = ((b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1])) / l0 / l1; if (Math.abs(cs) > .7) continue;
    const x = cross(...a, ...b, ...d, ...c); if (!x || Math.hypot(x[0] - b[0], x[1] - b[1]) > 1.7 || Math.hypot(x[0] - c[0], x[1] - c[1]) > 1.7) continue;
    const j = (i + 2) % n; q[i] = x[0]; q[i + 1] = x[1]; q.splice(j, 2); if (j < i) i -= 2; i -= 2; if (i < -2) i = -2;
  }
  q = tidy(q); return q.length >= 6 && simple(q) && Math.abs(Math.abs(area(q)) / Math.abs(area(p)) - 1) < .2 ? q : p;
}
// Bitişik nizam: iki bina arasındaki dar çizim boşluğunu ortadan kapatır (kenar sırası değişmez)
export function closeGaps(list, want, max = 1.3) {
  const g = new Grid(); for (const b of list) g.add(b.bb, b); const next = []; let n = 0;
  for (const b of list) {
    if (!want(b)) continue; const p = b.p, N = p.length, off = []; let any = false;
    for (let i = 0; i < N; i += 2) {
      const j = (i + 2) % N, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l; const hits = []; let m = Infinity;
      if (l > 1.5) for (const t of [.06, .3, .5, .7, .94]) { const x = p[i] + dx * t + nx * .02, z = p[i + 1] + dz * t + nz * .02; let d = max; for (const o of g.at(x, z, max + .2)) if (o !== b) for (let k = 0, M = o.p.length, q = M - 2; k < M; q = k, k += 2) { const h = segHit(x, z, x + nx * max, z + nz * max, o.p[q], o.p[q + 1], o.p[k], o.p[k + 1]); if (h) d = Math.min(d, h[0] * max); } if (d < max) hits.push(d); m = Math.min(m, d); }
      const o = hits.length >= 3 ? m / 2 : 0; off.push([o, nx, nz]); if (o > .04) any = true;
    }
    if (!any) continue; const q = []; let bad = false;
    for (let i = 0; i < N; i += 2) { // köşe = komşu iki ötelenmiş kenarın kesişimi
      const e0 = off[(i / 2 - 1 + N / 2) % (N / 2)], e1 = off[i / 2], det = e0[1] * e1[2] - e0[2] * e1[1]; if (Math.abs(det) < .25) { const o = Math.max(e0[0], e1[0]) && (e0[0] + e1[0]) / 2; q.push(p[i] + e1[1] * o, p[i + 1] + e1[2] * o); continue; }
      const c0 = e0[1] * p[i] + e0[2] * p[i + 1] + e0[0], c1 = e1[1] * p[i] + e1[2] * p[i + 1] + e1[0]; q.push((c0 * e1[2] - c1 * e0[2]) / det, (e0[1] * c1 - e1[1] * c0) / det);
    }
    const r = q.map(v => Math.round(v * 10) / 10); for (let i = 0; i < N; i += 2) if (Math.hypot(r[i] - p[i], r[i + 1] - p[i + 1]) > 2) bad = true; if (bad || !simple(r) || area(r) >= 0) continue; next.push([b, r]);
  }
  for (const [b, r] of next) { b.p = r; b.bb = bbox(r); n++; } return n;
}
const largest = gs => gs.map(g => g[0]).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0];
export function loadOsm(raw, over = {}) {
  const out = []; let dup = 0; const extra = (over.addBuildings || []).map(e => ({ id: e.id, p: ccw(tidy(e.p)), t: { building: 'yes', ekle: e }, src: 'elle' })); for (const e of extra) if (e.p.length < 6 || !simple(e.p)) throw new Error('addBuildings geçersiz: ' + e.id);
  for (const w of raw.ways) {
    const t = w.tags || {}; if (over.buildings?.['w' + w.id]?.drop || !t.building || t.building === 'no' || w.nodes[0] !== w.nodes.at(-1)) continue;
    let p = over.buildings?.['w' + w.id]?.p || raw.ring(w); if (p.length < 6) continue;
    const c = centroid(p); if (!inBox(c[0], c[1], BOUNDS)) continue;
    p = tidy(clipPoly(p, BOUNDS)); if (p.length < 6 || Math.abs(area(p)) < 6 || !simple(p)) continue; p = squareCorners(p);
    const sp = over.splits?.['w' + w.id]; // tek çizilmiş bitişik evler: çizginin solu asıl kimlikte, sağı 'b' ekiyle
    if (sp) { const [ax, az] = sp.a, [bx, bz] = sp.b, l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / l, uz = (bz - az) / l, S = 300, half = k => [ax - ux * S, az - uz * S, bx + ux * S, bz + uz * S, bx + ux * S - uz * S * k, bz + uz * S + ux * S * k, ax - ux * S - uz * S * k, az - uz * S + ux * S * k]; [[1, 'b'], [-1, '']].forEach(([k, e]) => { const q = tidy(largest(inter(p, half(k))) || []); if (q.length >= 6 && simple(q)) out.push({ id: 'w' + w.id + e, p: ccw(q), t: e ? { building: 'yes' } : t, src: 'osm' }); }); continue; }
    out.push({ id: 'w' + w.id, p: ccw(p), t, src: 'osm' });
  }
  for (let i = out.length - 1; i >= 0; i--) if (extra.some(e => e.t.ekle.keep !== out[i].id && interArea(out[i].p, e.p) > .3 * Math.abs(area(out[i].p)))) out.splice(i, 1); // yeni iz eskisinin yerine geçer
  // üst üste binen OSM izleri: küçüğün %50'den fazlası örtülüyse atılır, azsa kesilir
  out.push(...extra); out.sort((a, b) => (b.t.ekle ? 1 : 0) - (a.t.ekle ? 1 : 0) || (b.t.name ? 1 : 0) - (a.t.name ? 1 : 0) || Math.abs(area(b.p)) - Math.abs(area(a.p)));
  const g = new Grid(), keep = [];
  for (const b of out) {
    const bb = bbox(b.p), A = Math.abs(area(b.p)); let bad = false;
    for (const o of g.near(bb)) {
      if (o.bb[0] >= bb[2] || o.bb[2] <= bb[0] || o.bb[1] >= bb[3] || o.bb[3] <= bb[1]) continue;
      const s = interArea(b.p, o.p); if (s < 0.4) continue;
      if (s > 0.5 * A) { bad = true; dup++; break; }
      const q = largest(minus(b.p, o.p)); const r = q && tidy(q); if (!r || r.length < 6 || !simple(r)) { bad = true; dup++; break; } b.p = ccw(r);
    }
    if (!bad) { b.bb = bbox(b.p); g.add(b.bb, b); keep.push(b); }
  }
  return { list: keep, grid: g, dup };
}

// ML izinin uydu kanıtı: çatı kenarı, çatı/zemin renk farkı, bitki oranı, batıdaki gölge
export function evidence(p, sat, sh) {
  const { data, w, h, px, py } = sat, q = []; for (let i = 0; i < p.length; i += 2) q.push(px(p[i]), py(p[i + 1]));
  const lum = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= w || y >= h) return 0; const i = (y * w + x) * 3; return data[i] * .5 + data[i + 1] * .4 + data[i + 2] * .1; };
  const pts = []; for (let i = 0; i < q.length; i += 2) { const j = (i + 2) % q.length, dx = q[j] - q[i], dy = q[j + 1] - q[i + 1], l = Math.hypot(dx, dy); for (let s = 1; s < l - .5; s += 1.5) pts.push([q[i] + dx * s / l, q[i + 1] + dy * s / l, -dy / l, dx / l]); }
  let best = [-1, 0, 0], sum = 0, n = 0;
  for (let v = -10; v <= 10; v++) for (let u = -10; u <= 14; u++) {
    let e = 0; for (const [x, y, a, b] of pts) e += Math.min(70, Math.abs(lum(x + u + a * 1.6, y + v + b * 1.6) - lum(x + u - a * 1.6, y + v - b * 1.6)));
    e = e / (pts.length || 1) - 0.25 * Math.hypot(u - sh[0], v - sh[1]); sum += e; n++; if (e > best[0]) best = [e, u, v];
  }
  const [edge, u, v] = best; const b = bbox(q); let c = 0, red = 0, veg = 0, r = 0, gg = 0, bb = 0, dark = 0, L = 0, L2 = 0, ring = 0, rl = 0, sha = 0, west = 0;
  for (let y = Math.floor(b[1]) - 9; y <= b[3] + 9; y++) for (let x = Math.floor(b[0]) - 9; x <= b[2] + 9; x++) {
    const X = x + Math.round(u), Y = y + Math.round(v); if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
    const i = (Y * w + X) * 3, R = data[i], G = data[i + 1], B = data[i + 2], l = lum(X, Y), d = polyDist(x, y, q);
    if (d < -1) { c++; r += R; gg += G; bb += B; L += l; L2 += l * l; if (R > G * 1.22 && R - B > 35 && R > 90) red++; if (G >= R * 0.99 && G - B > 0.2 * G) veg++; if (l < 60) dark++; }
    else if (d > 1.5 && d < 7) { ring++; rl += l; if (x < b[0] + 3 || y < b[1] + 3) { west++; if (l < 75) sha++; } }
  }
  c ||= 1; const m = L / c;
  return { edge, rel: edge / (sum / n || 1), u, v, red: red / c, veg: veg / c, dark: dark / c, col: [r / c, gg / c, bb / c], sd: Math.sqrt(Math.max(0, L2 / c - m * m)), con: m - rl / (ring || 1), shadow: sha / (west || 1), lum: m };
}
export function mlVerdict(e, A, strict, play) { // null = bina
  if (A > 170 && play && e.veg < .4 && e.dark < .7 && e.edge > (strict ? 18 : 9)) return null; // geniş ve net izler (sac çatılar zemine benziyor)
  if (e.veg > 0.45 && e.red < 0.2 && !(e.edge > 40 && e.con > 45)) return 'bitki';
  if (e.dark > 0.7) return 'golge';
  const [r, g, b] = e.col;
  if (e.red > 0.45 && e.edge > 14) return null;
  if (r > g && g > b && r - b > 24 && e.shadow < 0.22 && e.edge < (strict || A < 25 ? 30 : 22)) return 'zemin'; // bej/toprak zemin
  if (e.edge < 17 || (e.edge < 24 && e.shadow < 0.12 && Math.abs(e.con) < 25)) return 'kenarsiz';
  if (A < 18 && e.edge < 30) return 'kucuk';
  return null;
}
export function loadMl(raw, osm, sat, ban, shiftAt, memo = {}) {
  const drop = {}, keep = [], dropped = []; const g = osm.grid;
  const no = (k, f, p) => { drop[k] = (drop[k] || 0) + 1; dropped.push({ why: k, p, id: f.id }); };
  let n = 0;
  for (const f of raw.ovB) {
    if (f.properties.sources?.some(s => s.dataset === 'OpenStreetMap')) continue; n++;
    if (ban.ids?.has('m' + f.id.replace(/-/g, '').slice(0, 10))) { drop.elle = (drop.elle || 0) + 1; continue; }
    const ringRaw = (f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates[0] : f.geometry.coordinates)[0];
    let p = []; for (let i = 0; i < ringRaw.length - 1; i++) p.push(toX(ringRaw[i][0]), toZ(ringRaw[i][1]));
    const c = centroid(p); if (!inBox(c[0], c[1], BOUNDS)) { no('disarida', f, p); continue; }
    p = tidy(clipPoly(p, BOUNDS), 0.3); if (p.length < 6 || !simple(p)) { no('bozuk', f, p); continue; }
    p = ccw(p); const A = Math.abs(area(p)); if (A < 10) { no('kucuk', f, p); continue; }
    const bb = bbox(p); let ov = 0; const hits = [];
    for (const o of g.near(bb)) { if (o.bb[0] >= bb[2] || o.bb[2] <= bb[0] || o.bb[1] >= bb[3] || o.bb[3] <= bb[1]) continue; const s = interArea(p, o.p); if (s > 0.3) { ov += s; hits.push(o); } }
    if (ov > 0.12 * A) { no('osm-ortusme', f, p); continue; }
    const why = ban(p, A, c); if (why) { no(why, f, p); continue; }
    const sh = shiftAt(c[0], c[1]), mk = f.id + hash(p.join() + sh[0] + ',' + sh[1]), e = memo[mk] ||= evidence(p, sat, sh), v = mlVerdict(e, A, zoneAt(c[0], c[1]) === 'carsi', inPlay(c[0], c[1])); if (v) { no(v, f, p); dropped.at(-1).e = e; continue; }
    if (hits.length) { const q = largest(minus(p, ...hits.map(o => o.p))); p = q && tidy(q); if (!p || p.length < 6 || !simple(p)) { no('bozuk', f, bb); continue; } p = ccw(p); }
    const b = { id: 'm' + f.id.replace(/-/g, '').slice(0, 10), p, t: {}, src: 'ml', bb: bbox(p), e }; g.add(b.bb, b); keep.push(b);
  }
  return { list: keep, drop, dropped, total: n };
}
// Yol koridorlarını binadan çıkarır; çoğu yolda kalan ML izi atılır
export function carve(list, corridorsNear) {
  const st = { clipped: 0, dropped: 0 }, out = [];
  for (const b of list) {
    const bb = bbox(b.p), cs = corridorsNear(bb); let ok = true;
    if (cs.length) {
      const A = Math.abs(area(b.p)), gs = minus(b.p, ...cs), left = areaOf(gs);
      if (left < A - 0.3) {
        const q = largest(gs), r = q && tidy(q, 0.2);
        if (!r || r.length < 6 || !simple(r) || Math.abs(area(r)) < Math.max(8, A * (b.src === 'ml' ? 0.6 : 0.3))) { ok = false; st.dropped++; }
        else { b.p = ccw(r); b.bb = bbox(b.p); st.clipped++; }
      }
    }
    if (ok) out.push(b);
  }
  return { list: out, st };
}
