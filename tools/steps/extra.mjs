// Ağaçlar (OSM + uydu), başlangıç noktaları, uydu görüntüsü parçaları.
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';
import { CONFIG, BOUNDS, Grid, bbox, polyDist, segDist, inBox, r1, rnd, inPoly, inPlay, zoneAt, zoneBox } from '../lib/geo.mjs';
export function blockers(blds, roads, water, areas) {
  const bg = new Grid(), rg = new Grid(), wg = new Grid(); for (const b of blds) bg.add(b.bb, b); for (const r of roads) if (!r.bridge) for (let k = 2; k < r.p.length; k += 2) rg.add(bbox(r.p.slice(k - 2, k + 2), 8), [r, ...r.p.slice(k - 2, k + 2)]);
  for (const w of water) for (let k = 2; k < w.p.length; k += 2) wg.add(bbox(w.p.slice(k - 2, k + 2), 15), [w, ...w.p.slice(k - 2, k + 2)]);
  return { bld: (x, z, m) => { for (const b of bg.at(x, z, m)) if (polyDist(x, z, b.p) < m) return true; return false; }, road: (x, z, m, foot = true) => { for (const [r, ...s] of rg.at(x, z, 1)) if ((foot || r.car) && segDist(x, z, ...s)[0] < r.w / 2 + m) return true; return false; }, water: (x, z, m) => { for (const [w, ...s] of wg.at(x, z, 1)) if (segDist(x, z, ...s)[0] < w.w / 2 + m) return true; return false; }, area: (x, z, re) => areas.some(a => re.test(a.kind) && x > a.bb[0] && x < a.bb[2] && z > a.bb[1] && z < a.bb[3] && inPoly(x, z, a.p)) };
}
export function trees(raw, B, sat, L) {
  const out = [], g = new Grid(10), put = (x, z) => { x = r1(x); z = r1(z); out.push(x, z); g.add([x, z, x, z], [x, z]); }; let osm = 0;
  for (const n of raw.nodes.values()) if (n.t?.natural === 'tree' && inBox(n.x, n.z, BOUNDS, -2) && !B.bld(n.x, n.z, .4) && !B.road(n.x, n.z, 0) && !B.water(n.x, n.z, .5)) { put(n.x, n.z); osm++; }
  const d = sat.data, green = (x, y) => { if (x < 0 || y < 0 || x >= sat.w || y >= sat.h) return false; const i = y * sat.w + x, j = i * 3, R = d[j], G = d[j + 1], b = d[j + 2]; return G >= R * 1.02 && G - b > .17 * G && L[i] < 92; };
  // düz çim ve tarla da koyu yeşil olabilir: ağaç tacında parlaklık dalgalanır
  const rough = (x, y) => { let s = 0, q = 0, c = 0; for (let v = -5; v <= 5; v++) for (let u = -5; u <= 5; u++) { const i = (y + v) * sat.w + x + u; if (i < 0 || i >= L.length) continue; s += L[i]; q += L[i] * L[i]; c++; } return Math.sqrt(Math.max(0, q / c - (s / c) ** 2)); };
  const cand = []; for (let x = BOUNDS.minX + 5; x < BOUNDS.maxX; x += 5.5) for (let z = BOUNDS.minZ + 5; z < BOUNDS.maxZ; z += 5.5) {
    const k = x.toFixed(0) + ',' + z.toFixed(0), X = x + (rnd(k) - .5) * 3, Z = z + (rnd(k + 'z') - .5) * 3; if (!inBox(X, Z, BOUNDS, -3)) continue; const px = Math.round(sat.px(X)), py = Math.round(sat.py(Z)); if (!green(px, py)) continue; const zone = zoneAt(x, z), rk = zone === 'carsi' ? -2 : zone === 'merkez' ? -1 : inPlay(x, z) ? -.35 : 0; if (zone === 'dis' && rnd(k + 's') > .45) continue;
    let n = 0, c = 0; for (let v = -5; v <= 5; v++) for (let u = -5; u <= 5; u++) if (u * u + v * v <= 25) { c++; if (green(px + u, py + v)) n++; }
    if (n / c > .82 && rough(px, py) >= 6) cand.push([X, Z, rnd(k + 'o') + rk]);
  }
  cand.sort((a, b) => a[2] - b[2]); let add = 0;
  for (const [x, z] of cand) { if (add >= CONFIG.trees.maxFromSatellite) break; if (B.bld(x, z, 1.8) || B.road(x, z, .9) || B.water(x, z, 1.5) || B.area(x, z, /pitch|plaza|farmland/)) continue; let close = false; for (const [a, b] of g.at(x, z, 5)) if (Math.hypot(a - x, b - z) < 5) { close = true; break; } if (close) continue; put(x, z); add++; }
  return { list: out, osm, add, aday: cand.length };
}
export function spawns(B, defs) {
  return defs.filter(d => inPlay(d.x, d.z) || console.log('UYARI başlangıç noktası oyun alanı dışında, atlandı: ' + d.label)).map(({ label, x, z, lx, lz }) => {
    for (let r = 0; r < 80; r += 1) for (let k = 0; k < 24; k++) { const a = k / 24 * 2 * Math.PI, X = r1(x + Math.cos(a) * r), Z = r1(z + Math.sin(a) * r); if (B.bld(X, Z, 1.6) || B.road(X, Z, .8, false) || B.water(X, Z, 5) || !inPlay(X, Z)) continue; return { x: X, z: Z, yaw: Math.round(Math.atan2(-(lx - X), -(lz - Z)) * 1000) / 1000, label }; }
    throw new Error('başlangıç noktası bulunamadı: ' + label);
  });
}
// Parça, bölgeye margin metreden yakın mı
const touches = (zone, m, x, z, w, d) => { for (let a = x - m; a <= x + w + m; a += 30) for (let b = z - m; b <= z + d + m; b += 30) if (zoneAt(a, b) === zone) return true; return false; };
export async function satOut(sat, dir) {
  fs.mkdirSync(dir, { recursive: true }); const jobs = [];
  const piece = (b, res, file, width, q) => { const l = Math.max(0, Math.round(sat.px(b.minX))), t = Math.max(0, Math.round(sat.py(b.minZ))), r = Math.min(sat.w, Math.round(sat.px(b.maxX))), m = Math.min(sat.h, Math.round(sat.py(b.maxZ))); if (r <= l || m <= t) return; jobs.push({ e: { file: 'sat/' + file, minX: +sat.wx(l).toFixed(2), minZ: +sat.wz(t).toFixed(2), maxX: +sat.wx(r).toFixed(2), maxZ: +sat.wz(m).toFixed(2), res }, f: async () => { let i = sharp(sat.data, { raw: { width: sat.w, height: sat.h, channels: 3 }, limitInputPixels: false }).extract({ left: l, top: t, width: r - l, height: m - t }); if (width) i = i.resize({ width }); await i.webp({ quality: q, effort: 5 }).toFile(path.join(dir, file)); } }); };
  const { low, high } = CONFIG.sat; piece(BOUNDS, 'low', 'dunya.webp', low.width, low.quality);
  high.forEach((h, n) => { const b = zoneBox(h.around, h.margin);  const nx = Math.ceil((b.maxX - b.minX) / h.pieceMeters), nz = Math.ceil((b.maxZ - b.minZ) / h.pieceMeters), w = (b.maxX - b.minX) / nx, d = (b.maxZ - b.minZ) / nz; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (touches(h.around, h.margin, b.minX + i * w, b.minZ + j * d, w, d)) piece({ minX: b.minX + i * w, maxX: b.minX + (i + 1) * w, minZ: b.minZ + j * d, maxZ: b.minZ + (j + 1) * d }, 'high', `${h.around}${n}-${i}-${j}.webp`, 0, h.quality); });
  const kf = path.join(dir, 'imza.json'), key = JSON.stringify([CONFIG.sat, sat.w, sat.h, jobs.map(j => j.e)]), same = fs.existsSync(kf) && fs.readFileSync(kf, 'utf8') === key && jobs.every(j => fs.existsSync(path.join(dir, path.basename(j.e.file)))); // değişmediyse yeniden sıkıştırma
  if (!same) { for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f)); await Promise.all(jobs.map(j => j.f())); fs.writeFileSync(kf, key); } return jobs.map(j => j.e);
}
