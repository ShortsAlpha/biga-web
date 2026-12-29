// Taşıt yolunun kenarına kesin uzaklık. Basamak, saçak, tente, masa gibi eklentiler buna göre kısalır: hiçbiri yola girmez.
import type { Road } from '@shared/world';

const S = 24, FAR = 9;
/** Noktanın en yakın taşıt yolu kenarına uzaklığı (m); yolun içindeyse eksi, 9 m'den uzaksa 9. */
export function roadGap(roads: readonly Road[]): (x: number, z: number) => number {
  const is = roadGapAdim(roads); for (;;) { const r = is.next(); if (r.done) return r.value; }
}
/** Aynısı küçük adımlarla: oyun sürerken kurulurken kare takılmasın. */
export function* roadGapAdim(roads: readonly Road[]): Generator<void, (x: number, z: number) => number> {
  const grid = new Map<number, number[]>(), seg: number[] = [], key = (i: number, j: number) => (i + 5000) * 20000 + j + 5000;
  let say = 0; for (const r of roads) if (r.car) { if (++say % 40 === 0) yield; for (let i = 0; i + 3 < r.p.length; i += 2) {
    const ax = r.p[i]!, az = r.p[i + 1]!, bx = r.p[i + 2]!, bz = r.p[i + 3]!, w = r.w / 2, m = w + FAR, id = seg.length; seg.push(ax, az, bx, bz, w);
    for (let u = Math.floor((Math.min(ax, bx) - m) / S); u <= Math.floor((Math.max(ax, bx) + m) / S); u++) for (let v = Math.floor((Math.min(az, bz) - m) / S); v <= Math.floor((Math.max(az, bz) + m) / S); v++) { const k = key(u, v), a = grid.get(k); if (a) a.push(id); else grid.set(k, [id]); }
  } }
  return (x, z) => {
    let best = FAR; for (const s of grid.get(key(Math.floor(x / S), Math.floor(z / S))) ?? []) { const ax = seg[s]!, az = seg[s + 1]!, dx = seg[s + 2]! - ax, dz = seg[s + 3]! - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(ax + dx * t - x, az + dz * t - z) - seg[s + 4]!; if (d < best) best = d; }
    return best;
  };
}
/** Bina kenarının önünde yola kadar kalan yer (m), kenar boyunca en dar nokta. */
export function edgeRoom(gap: (x: number, z: number) => number, p: readonly number[], e: number): number {
  const a = e * 2, b = (a + 2) % p.length, dx = p[b]! - p[a]!, dz = p[b + 1]! - p[a + 1]!, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 1.5)); let m = FAR;
  for (let i = 0; i <= n; i++) m = Math.min(m, gap(p[a]! + (dx * i) / n, p[a + 1]! + (dz * i) / n)); return Math.max(0, m);
}
