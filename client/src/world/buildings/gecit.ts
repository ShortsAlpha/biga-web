// D555 üstündeki kemerli çelik yaya köprüsü (Street View Ağustos 2024, docs/gezi/sokak-kontrol.md): iki yanda yerden çıkan çift boru kemer, düşey askılar,
// güneye iki uzun rampa, kuzeye batı ucundan merdiven. Döşeme, korkuluk ve üstünde yürüme ../places.ts ARCH_BRIDGE'den gelir; burada taşıyıcısı çizilir.
import { ARCH_BRIDGE, archParts } from '../places';
import { building } from './facade';
import { Frame, type V3 } from './geo';
import { col } from './kit';
import { ring as circle, xz, type Ctx } from './landmarks';
import { bar } from './landmarks2';

export function kemerliGecit(c: Ctx): void {
  building(c.o, c.P, c.lod, c.places); // yol kenarındaki ev; köprüyü o taşır
  const { lod } = c, g = c.o.solid, A = archParts(), T = ARCH_BRIDGE.top, L = A.len, boru = col([86, 100, 112]), koyu = col([72, 84, 94]), kiris = col([146, 154, 158]);
  // --- kemerler: yerden yere yarım elips, tepesi döşemeden 7 m yukarıda; alt ve üst boru arasında çapraz
  const yer = Math.min(c.hAt(...A.at(-2.2, 0)), c.hAt(...A.at(L + 2.2, 0))) - 0.2, B = T + 7 - yer, R = L / 2 + 2.2, n = lod === 2 ? 10 : lod ? 18 : 28;
  for (const d of [-1.64, 1.64]) {
    const p = (i: number, k: number): V3 => { const w = Math.PI - (Math.PI * i) / n, [x, z] = A.at(L / 2 + Math.cos(w) * (R - k), d); return [x, yer + Math.sin(w) * (B - k), z]; };
    for (let i = 0; i < n; i++) { bar(c, p(i, 0), p(i + 1, 0), 0.13, boru); if (lod === 2) continue; bar(c, p(i, 0.62), p(i + 1, 0.62), 0.11, boru); bar(c, p(i, i % 2 ? 0 : 0.62), p(i + 1, i % 2 ? 0.62 : 0), 0.045, koyu); }
    for (const u of [-2.2, L + 2.2]) { const [x, z] = A.at(u + (u < 0 ? 0.3 : -0.3), d), y = c.hAt(x, z), f = Frame.at(x, z, 1, 0); f.box(g, -0.55, 0.55, y - 0.5, y + 0.35, -0.55, 0.55, { layer: 'PLASTER', col: [184, 182, 176] }, 'u'); c.solidRing(circle(x, z, 0.5, 8), y - 1, y + 3); }
    if (lod < 2) for (let k = 1; k < 12; k++) { const u = (L * k) / 12, h = yer + (B - 0.62) * Math.sqrt(1 - ((u - L / 2) / (R - 0.62)) ** 2), [x, z] = A.at(u, d); bar(c, [x, T - 0.1, z], [x, h, z], 0.03, kiris); }
  }
  if (lod < 2) for (const w of [0.3, 0.42, 0.5, 0.58, 0.7]) { const a = Math.PI * w, u = L / 2 + Math.cos(a) * R, y = yer + Math.sin(a) * B, [x0, z0] = A.at(u, -1.64), [x1, z1] = A.at(u, 1.64); bar(c, [x0, y, z0], [x1, y, z1], 0.08, boru); }
  // --- döşemenin yanlarında çelik kiriş
  const kenar = (p: number[], half: number, y0: number, y1: number) => { let at = 0, full = 0; const S = [0]; for (let i = 2; i < p.length; i += 2) S.push((full += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!))); void at;
    for (let i = 2; i < p.length; i += 2) { const a = y0 + ((y1 - y0) * S[i / 2 - 1]!) / full, b = y0 + ((y1 - y0) * S[i / 2]!) / full, dx = p[i]! - p[i - 2]!, dz = p[i + 1]! - p[i - 1]!, l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l; for (const s of [-1, 1]) { const o = s * (half + 0.03), P = (k: number, y: number): V3 => [p[k]! + nx * o, y, p[k + 1]! + nz * o], q: V3[] = [P(i - 2, a - 0.42), P(i, b - 0.42), P(i, b + 0.06), P(i - 2, a + 0.06)]; g.quad(q[0]!, q[1]!, q[2]!, q[3]!, kiris); g.quad(q[1]!, q[0]!, q[3]!, q[2]!, kiris); } } };
  kenar(A.span, ARCH_BRIDGE.half, T, T);
  // --- alçak uçta kiriş baş hizasındadır: yandan ona çarpılır, alttan gelen de uçtaki saca (görünen ne ise katı olan o)
  const alcak = (p: number[], half: number, y1: number) => {
    const S = [0]; for (let i = 2; i < p.length; i += 2) S.push(S[S.length - 1]! + Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!)); const full = S[S.length - 1]!, adim = full > 20 ? 0.75 : 0.4;
    const at = (t: number, o: number): V3 => { let k = 1; while (k < S.length - 1 && S[k]! < t) k++; const l = S[k]! - S[k - 1]!, ax = p[k * 2 - 2]!, az = p[k * 2 - 1]!, dx = (p[k * 2]! - ax) / l, dz = (p[k * 2 + 1]! - az) / l, u = t - S[k - 1]!; return [ax + dx * u - dz * o, T + ((y1 - T) * t) / full, az + dz * u + dx * o]; };
    let kapali = false;
    for (let t = 0; t < full - 0.01; t += adim) {
      const e = Math.min(full, t + adim), m = at((t + e) / 2, 0), yer = c.hAt(m[0], m[2]), alt = at(e, 0)[1] - 0.42; if (alt > yer + 1.6) continue;
      if (!kapali) { kapali = true; const a = at(t, -half), b = at(t, half), f = Frame.edge(a[0], a[2], b[0], b[2]); f.box(g, 0, f.len, yer - 0.2, a[1] - 0.05, -0.03, 0.03, kiris, 'B'); c.solidRing(xz(f.p(0, 0, -0.04), f.p(f.len, 0, -0.04), f.p(f.len, 0, 0.04), f.p(0, 0, 0.04)), yer - 1, a[1] - 0.4); }
      if (at(t, 0)[1] + 0.06 < yer + 0.4) break; // buradan sonrası adım boyundan alçak, yanında korkuluk durur
      for (const s of [-1, 1]) c.solidRing(xz(at(t, s * (half - 0.02)), at(e, s * (half - 0.02)), at(e, s * (half + 0.06)), at(t, s * (half + 0.06))), alt, at(e, 0)[1] + 0.06);
    }
  };
  for (const r of A.ramps) alcak(r, ARCH_BRIDGE.half, c.hAt(r[r.length - 2]!, r[r.length - 1]!));
  alcak(A.stairs, ARCH_BRIDGE.stairs.half, c.hAt(A.stairs[2]!, A.stairs[3]!));
  // --- rampa ayakları: iki dikme, arada çarpı
  for (const r of A.ramps) {
    const e = c.hAt(r[r.length - 2]!, r[r.length - 1]!), S = [0]; for (let i = 2; i < r.length; i += 2) S.push(S[S.length - 1]! + Math.hypot(r[i]! - r[i - 2]!, r[i + 1]! - r[i - 1]!)); const full = S[S.length - 1]!; kenar(r, ARCH_BRIDGE.half, T, e);
    for (let t = 2; t < full - 10; t += 7.6) {
      let k = 1; while (S[k]! < t) k++; const u = (t - S[k - 1]!) / (S[k]! - S[k - 1]!), ax = r[k * 2 - 2]!, az = r[k * 2 - 1]!, x = ax + (r[k * 2]! - ax) * u, z = az + (r[k * 2 + 1]! - az) * u, top = T + ((e - T) * t) / full - 0.38, l = Math.hypot(r[k * 2]! - ax, r[k * 2 + 1]! - az), nx = -(r[k * 2 + 1]! - az) / l, nz = (r[k * 2]! - ax) / l;
      const A2 = [-1.15, 1.15].map((o) => [x + nx * o, z + nz * o] as const); if (A2.some(([a, b]) => c.onRoad(a, b))) continue; const Y = A2.map(([a, b]) => c.hAt(a, b));
      A2.forEach(([a, b], i) => { const f = Frame.at(a, b, nx, nz); f.box(g, -0.13, 0.13, Y[i]! - 0.4, top, -0.13, 0.13, kiris, 'tuB'); f.box(g, -0.3, 0.3, Y[i]! - 0.4, Y[i]! + 0.12, -0.3, 0.3, { layer: 'PLASTER', col: [184, 182, 176] }, 'uB'); c.solidRing(circle(a, b, 0.2, 6), Y[i]! - 1, top); });
      if (lod < 2 && top - Y[0]! > 1.6) for (const s of [0, 1]) bar(c, [A2[s]![0], Y[s]! + 0.3, A2[s]![1]], [A2[1 - s]![0], Math.min(top, Y[0]! + 2.6), A2[1 - s]![1]], 0.05, koyu);
    }
  }
  // --- merdiven basamakları, düz eğimin üstüne oturur
  const m = A.stairs, e = c.hAt(m[2]!, m[3]!), f = Frame.edge(m[0]!, m[1]!, m[2]!, m[3]!), N = lod === 2 ? 6 : lod ? 18 : 38, h = ARCH_BRIDGE.stairs.half; kenar(m, h, T, e);
  for (let i = 0; i < N; i++) { const a = (f.len * i) / N, b = (f.len * (i + 1)) / N, y = T + ((e - T) * i) / N; f.box(g, a, b, y - (T - e) / N, y + 0.03, -h + 0.08, h - 0.08, i % 2 ? kiris : koyu, 'lu'); }
  for (const t of [3.2, 6]) { const p = f.p(t, 0, 0), y = c.hAt(p[0], p[2]); if (c.onRoad(p[0], p[2])) continue; for (const o of [-0.8, 0.8]) { const q = f.p(t, 0, o); bar(c, [q[0], y - 0.3, q[2]], [q[0], T + ((e - T) * t) / f.len - 0.3, q[2]], 0.09, kiris); } c.solidRing(xz(f.p(t - 0.1, 0, -0.9), f.p(t + 0.1, 0, -0.9), f.p(t + 0.1, 0, 0.9), f.p(t - 0.1, 0, 0.9)), y - 1, T + ((e - T) * t) / f.len - 0.4); }
}
