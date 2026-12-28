// Hangi duvar yerden nereye kadar kapalı? Yalnız yayın derlemesinde, gerçek modellerin üç düzeyinden ölçülür (hazir.ts); oyunda ufuk.ts arkasında kalanı çizdirmez.
import type { Builder } from './builder';
import { newOut } from './geo';
import { WALL } from '../ufuk';

const CEP = 0.25, EN_AZ = 2.5, YARICAP = 950; // m: tarama gözü, sayılmaya değer en az yükseklik, merkezden uzaklık (kenar mahallede evler ayrık, bir şey saklamaz; derleme uzamasın)
/** Kenar başına, önü açık her parçanın [ax, az, bx, bz, üst] değeri (dm). Kenarın dışı `Frame`deki gibidir. */
export function duvarlar(b: Builder, yaricap = YARICAP): Int16Array<ArrayBuffer> {
  const out: number[] = [], o = newOut();
  b.prep.forEach((P, k) => {
    if (Math.hypot(P.cx, P.cz) > yaricap) return;
    const E: { e: number; L: number; ax: number; az: number; tx: number; tz: number; y: number; nu: number; h: Float32Array }[] = [];
    for (let e = 0; e < P.n; e++) {
      const f = (e + 1) % P.n, ax = P.p[e * 2]!, az = P.p[e * 2 + 1]!, dx = P.p[f * 2]! - ax, dz = P.p[f * 2 + 1]! - az, L = Math.hypot(dx, dz); if (L < 1.5 || P.clear[e]! <= 0.25) continue;
      const nu = Math.max(1, Math.floor(L / CEP)); E.push({ e, L, ax, az, tx: dx / L, tz: dz / L, y: Math.max(P.ground[e]!, P.ground[f]!) + 0.4, nu, h: new Float32Array(nu).fill(1e3) });
    }
    if (!E.length) return;
    for (const lod of [0, 1, 2]) {
      o.solid.clear(); o.cut.clear(); o.text.clear(); try { b.one(o, k, lod); } catch { return; } const g = o.solid.view(), p = g.position, nn = g.normal, ix = g.index; let top = -1e9; for (let i = 1; i < g.n * 3; i += 3) top = Math.max(top, p[i]!);
      for (const q of E) {
        const ny = Math.max(0, Math.ceil((top - q.y) / CEP)), dolu = new Uint8Array(q.nu * ny), px = -q.tz, pz = q.tx;
        for (let i = 0; i < g.ni; i += 3) {
          const a = ix[i]!, n = a * 4; if (nn[n]! * px + nn[n + 2]! * pz < 76) continue; // yüzü dışarı bakmıyorsa dışarıdan görünmez
          const b1 = ix[i + 1]!, c1 = ix[i + 2]!, ox = p[a * 3]! - q.ax, oz = p[a * 3 + 2]! - q.az, d0 = ox * px + oz * pz; if (d0 < -0.9 || d0 > 1.7) continue;
          const bx = p[b1 * 3]! - q.ax, bz = p[b1 * 3 + 2]! - q.az, d1 = bx * px + bz * pz, cx = p[c1 * 3]! - q.ax, cz = p[c1 * 3 + 2]! - q.az, d2 = cx * px + cz * pz; if (d1 < -0.9 || d1 > 1.7 || d2 < -0.9 || d2 > 1.7) continue;
          const u0 = (ox * q.tx + oz * q.tz) / CEP, u1 = (bx * q.tx + bz * q.tz) / CEP, u2 = (cx * q.tx + cz * q.tz) / CEP, v0 = (p[a * 3 + 1]! - q.y) / CEP, v1 = (p[b1 * 3 + 1]! - q.y) / CEP, v2 = (p[c1 * 3 + 1]! - q.y) / CEP, A = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0); if (Math.abs(A) < 1e-4) continue;
          const l = Math.max(0, Math.ceil(Math.min(u0, u1, u2) - 0.5)), r = Math.min(q.nu - 1, Math.floor(Math.max(u0, u1, u2) - 0.5)), t = Math.max(0, Math.ceil(Math.min(v0, v1, v2) - 0.5)), w = Math.min(ny - 1, Math.floor(Math.max(v0, v1, v2) - 0.5));
          for (let u = l; u <= r; u++) for (let y = t; y <= w; y++) { const g = u + 0.5, h = y + 0.5; if (((u1 - u0) * (h - v0) - (v1 - v0) * (g - u0)) / A >= -1e-6 && ((u2 - u1) * (h - v1) - (v2 - v1) * (g - u1)) / A >= -1e-6 && ((u0 - u2) * (h - v2) - (v0 - v2) * (g - u2)) / A >= -1e-6) dolu[u * ny + y] = 1; }
        }
        for (let u = 0; u < q.nu; u++) { let y = 0; while (y < ny && dolu[u * ny + y]) y++; q.h[u] = Math.min(q.h[u]!, y * CEP); }
      }
    }
    for (const q of E) for (let u = 0; u < q.nu;) { // yüksekliği yakın gözler bir parça olur
      if (q.h[u]! < EN_AZ) { u++; continue; } let v = u, lo = q.h[u]!, hi = lo; while (v + 1 < q.nu && q.h[v + 1]! >= EN_AZ) { const a = Math.min(lo, q.h[v + 1]!), c = Math.max(hi, q.h[v + 1]!); if (c - a > 0.8) break; lo = a; hi = c; v++; }
      const a = u === 0 ? 0 : u * CEP, c = v === q.nu - 1 ? q.L : (v + 1) * CEP; if (c - a >= 1) out.push(q.ax + q.tx * a, q.az + q.tz * a, q.ax + q.tx * c, q.az + q.tz * c, q.y + lo - 0.05); u = v + 1;
    }
  });
  const w = new Int16Array(out.length); for (let i = 0; i < w.length; i++) w[i] = i % WALL === 4 ? Math.floor(out[i]! * 10) : Math.round(out[i]! * 10); return w;
}
