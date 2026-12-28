// Cephe geri çekme: taban izleri uydudaki çatılardan çizildiği için çıkma, balkon ve saçağı da içerir; zemin kattaki gerçek cephe onun gerisindedir.
// tools/cephe-geri.json: { "bina kimliği": [[yön (pusula derecesi), metre], ...] }. O yöne bakan yüz düz bir çizgiye getirilip içeri alınır; üst katların taşmasını çizici ekler (balkon, `cikma`).
import fs from 'node:fs'; import path from 'node:path'; import { ROOT, area } from '../lib/geo.mjs';
const F = path.join(ROOT, 'tools/cephe-geri.json');
/** Yöne bakan, art arda gelen kenar dizisi; en dıştaki ve en uzun olan. */
export function yuz(p, nx, nz) {
  const n = p.length / 2, s = area(p) > 0 ? 1 : -1, P = i => [p[(i % n) * 2], p[(i % n) * 2 + 1]], E = Array.from({ length: n }, (_, i) => { const [ax, az] = P(i), [bx, bz] = P(i + 1), l = Math.hypot(bx - ax, bz - az) || 1e-6; return { i, l, nx: ((bz - az) / l) * s, nz: (-(bx - ax) / l) * s, u: ((ax + bx) / 2) * nx + ((az + bz) / 2) * nz }; }), ok = e => e.nx * nx + e.nz * nz > 0.78;
  const en = Math.max(...E.filter(e => ok(e) && e.l > 1).map(e => e.u)); if (!Number.isFinite(en)) return null; let bas = E.filter(e => ok(e) && e.u > en - 2.5).sort((a, b) => b.l - a.l)[0].i, son = bas; const yakin = i => { const e = E[(i + n * 4) % n]; return ok(e) || e.l < 2.6; };
  const uzat = (i, d) => { let k = i; for (let q = 1; q < n; q++) { const j = i + d * q; if (!yakin(j)) break; if (ok(E[(j + n * 4) % n]) && E[(j + n * 4) % n].u > en - 3.2) k = j; } return k; }; son = uzat(son, 1); bas = uzat(bas, -1);
  const a = P((bas + n * 4) % n), b = P(((son + n * 4) % n) + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = ((b[1] - a[1]) / l) * s, mz = (-(b[0] - a[0]) / l) * s; let hi = -Infinity; for (let i = bas; i <= son + 1; i++) { const q = P((i + n * 4) % n); hi = Math.max(hi, q[0] * mx + q[1] * mz); } return { mx, mz, hi };
}
const kes = (p, mx, mz, c) => { const n = p.length / 2, o = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1], a = ax * mx + az * mz - c, b = bx * mx + bz * mz - c; if (a <= 0) o.push(ax, az); if ((a < 0 && b > 0) || (a > 0 && b < 0)) { const t = a / (a - b); o.push(ax + (bx - ax) * t, az + (bz - az) * t); } } return o; };
const duz = p => { let o = [...p], d = true; while (d && o.length > 8) { d = false; const n = o.length / 2; for (let i = 0; i < n; i++) { const a = ((i + n - 1) % n) * 2, b = i * 2, c = ((i + 1) % n) * 2, l = Math.hypot(o[c] - o[a], o[c + 1] - o[a + 1]), k = Math.abs((o[c] - o[a]) * (o[b + 1] - o[a + 1]) - (o[c + 1] - o[a + 1]) * (o[b] - o[a])) / (l || 1); if (k < 0.03 || Math.hypot(o[b] - o[a], o[b + 1] - o[a + 1]) < 0.08) { o.splice(b, 2); d = true; break; } } } return o; };
export function geriAl(liste, log = () => {}) {
  if (!fs.existsSync(F)) return; const G = JSON.parse(fs.readFileSync(F, 'utf8')); let n = 0;
  for (const [id, L] of Object.entries(G)) { if (id[0] === '_') continue; const b = liste.find(b => b.id === id); if (!b) { log('UYARI geri çekilecek bina yok: ' + id); continue; } const A = Math.abs(area(b.p)); let p = b.p;
    for (const [deg, d] of L) { const r = (deg * Math.PI) / 180, y = yuz(p, Math.sin(r), -Math.cos(r)); if (!y) { log(`UYARI ${id}: ${deg} yönünde yüz yok`); continue; } p = kes(p, y.mx, y.mz, y.hi - d); }
    p = duz(p).map(v => Math.round(v * 100) / 100); if (p.length < 6 || Math.abs(area(p)) < A * 0.55) { log(`UYARI ${id}: geri çekme izi bozuyor, atlandı`); continue; } b.p = p; n++; }
  log(`cephesi geri alınan bina ${n}`);
}
