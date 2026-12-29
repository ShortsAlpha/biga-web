// Komşuluk çözümlemesi: hangi kenar bitişik (sağır), önünde ne kadar açıklık var.
import type { Building } from '@shared/world';
import { cellHash, strHash } from './rng';
import { edgeRoom } from './roadGap';
import { ringArea } from './skeleton';

/** atolye: sanayi dükkânı, villa: bahçe içinde ayrık, site: benzer blok kümesi, merdivenli: dış merdivenli iki katlı eski ev */
export type OuterType = 'normal' | 'atolye' | 'villa' | 'site' | 'merdivenli';
export interface Prep {
  b: Building; i: number; p: number[]; n: number;
  blocked: boolean[];
  street: boolean[];    // kenar, arada bina olmadan bir sokağa bakıyor
  room: number[];       // kenar dışında taşıt yoluna kadar kalan yer, en çok 9 m
  clear: number[];      // kenar dışında en yakın binaya uzaklık, en çok 9 m
  busy: boolean;        // yanında adlı dükkân olan işlek yer
  type: OuterType; site: number; block: number; // dış mahalle türü; site: küme tohumu, block: kümedeki sıra
  y0: number;           // zemin kat döşemesi
  ground: number[];     // köşe başına arazi yüksekliği
  cx: number; cz: number;
}
function inside(p: number[], x: number, z: number): boolean {
  let c = false;
  for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) {
    const zi = p[i + 1]!, zj = p[j + 1]!;
    if (zi > z !== zj > z && x < ((p[j]! - p[i]!) * (z - zi)) / (zj - zi) + p[i]!) c = !c;
  }
  return c;
}
export function prepare(list: Building[], ground: Float32Array, onRoad: (x: number, z: number) => boolean = () => false, inIndustry: (x: number, z: number) => boolean = () => false, gap: (x: number, z: number) => number = () => 9): Prep[] {
  const S = 24, grid = new Map<number, number[]>(), key = (x: number, z: number) => (Math.floor(x / S) + 5000) * 20000 + Math.floor(z / S) + 5000;
  const bb = list.map((b) => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < b.p.length; i += 2) { x0 = Math.min(x0, b.p[i]!); x1 = Math.max(x1, b.p[i]!); z0 = Math.min(z0, b.p[i + 1]!); z1 = Math.max(z1, b.p[i + 1]!); } return [x0, x1, z0, z1] as const; });
  bb.forEach(([x0, x1, z0, z1], i) => { for (let x = Math.floor(x0 / S); x <= Math.floor(x1 / S); x++) for (let z = Math.floor(z0 / S); z <= Math.floor(z1 / S); z++) { const k = (x + 5000) * 20000 + z + 5000; const a = grid.get(k); if (a) a.push(i); else grid.set(k, [i]); } });
  const hit = (x: number, z: number, me: number): number => { for (const j of grid.get(key(x, z)) ?? []) { if (j === me) continue; const q = bb[j]!; if (x >= q[0] && x <= q[1] && z >= q[2] && z <= q[3] && inside(list[j]!.p, x, z)) return j; } return -1; };
  let gi = 0;
  const all = list.map((src, i): Prep => {
    let b = src; const n = b.p.length / 2;
    const ground0 = Array.from(ground.subarray(gi, gi + n)); gi += n;
    let g = ground0;
    if (ringArea(b.p) < 0) { // sözleşme dışı yön: çevir, kenar numaralarını eşle
      const p: number[] = []; for (let k = n - 1; k >= 0; k--) p.push(b.p[k * 2]!, b.p[k * 2 + 1]!);
      const m = (e: number) => (n - 2 - e + n) % n;
      b = { ...b, p, front: b.front.map(m), shops: b.shops?.map((s) => ({ ...s, edge: m(s.edge), t0: 1 - s.t1, t1: 1 - s.t0 })), homes: b.homes?.map(m) }; g = ground0.slice().reverse();
    }
    const blocked: boolean[] = [], clear: number[] = [], street: boolean[] = [];
    for (let e = 0; e < n; e++) {
      const ax = b.p[e * 2]!, az = b.p[e * 2 + 1]!, bx = b.p[((e + 1) % n) * 2]!, bz = b.p[((e + 1) % n) * 2 + 1]!, l = Math.hypot(bx - ax, bz - az) || 1e-6, nx = -(bz - az) / l, nz = (bx - ax) / l;
      const N = Math.max(3, Math.min(9, Math.round(l / 1.5))); let c = 0; let near = 9;
      for (let k = 0; k < N; k++) {
        const t = (k + 0.5) / N, x = ax + (bx - ax) * t, z = az + (bz - az) * t; let q = 9;
        for (const d of [0.25, 0.7, 1.2, 1.8, 2.6, 3.6, 5, 7]) { const j = hit(x + nx * d, z + nz * d, i); if (j >= 0) { if (d < 1.3 && list[j]!.h > b.h * 0.45) c++; q = d; break; } }
        near = Math.min(near, q);
      }
      blocked.push(c / N >= 0.6); clear.push(near);
      let seen = 0; for (const t of [0.2, 0.5, 0.8]) for (let d = 0.6; d < 11; d += 0.8) { const x = ax + (bx - ax) * t + nx * d, z = az + (bz - az) * t + nz * d; if (hit(x, z, i) >= 0) break; if (onRoad(x, z)) { seen++; break; } }
      street.push(seen >= 2);
    }
    if (b.shops) for (const s of b.shops) blocked[s.edge] = false;
    let y0: number;
    const f = b.front[0];
    if (f !== undefined && f < n) y0 = (g[f]! + g[(f + 1) % n]!) / 2; else y0 = g.reduce((a, v) => a + v, 0) / n;
    const lo = Math.min(...g), hi = Math.max(...g); y0 = Math.max(lo, Math.min(hi, y0)); if (hi - y0 > b.h * 0.45) y0 = hi - b.h * 0.45;
    let busy = b.shops?.some((s) => s.place >= 0) ?? false; for (let e = 0; e < n && !busy; e++) { const ax = b.p[e * 2]!, az = b.p[e * 2 + 1]!, bx = b.p[((e + 1) % n) * 2]!, bz = b.p[((e + 1) % n) * 2 + 1]!, l = Math.hypot(bx - ax, bz - az) || 1, q = hit((ax + bx) / 2 + (-(bz - az) / l) * 3, (az + bz) / 2 + ((bx - ax) / l) * 3, i); if (q >= 0 && list[q]!.shops?.some((s) => s.place >= 0)) busy = true; }
    let cx = 0, cz = 0; for (let k = 0; k < n; k++) { cx += b.p[k * 2]! / n; cz += b.p[k * 2 + 1]! / n; }
    return { b, i, p: b.p, n, type: 'normal', site: 0, block: 0, blocked, clear, room: Array.from({ length: n }, (_, e) => edgeRoom(gap, b.p, e)), street, busy, y0, ground: g, cx, cz };
  });
  classify(all, inIndustry);
  return all;
}
/** Dış mahalle türleri yalnız geometriden çıkar: ayrıklık, taban alanı, kat ve benzer komşular. */
function classify(all: Prep[], inIndustry: (x: number, z: number) => boolean): void {
  const area = all.map((P) => Math.abs(ringArea(P.p))), S = 90, grid = new Map<string, number[]>(), key = (x: number, z: number) => `${Math.floor(x / S)},${Math.floor(z / S)}`;
  const detached = all.map((P) => !P.blocked.includes(true) && P.clear.every((c) => c >= 1.8));
  all.forEach((P, i) => {
    const b = P.b; if (b.kind === 'industrial' || (b.kind === 'shed' && area[i]! > 45) || (b.f <= 2 && b.kind !== 'mosque' && b.kind !== 'public' && b.kind !== 'school' && inIndustry(P.cx, P.cz))) { P.type = 'atolye'; return; }
    if (detached[i] && b.kind === 'apt' && b.f >= 3 && area[i]! > 130 && area[i]! < 900 && !b.shops?.length) { const k = key(P.cx, P.cz), a = grid.get(k); if (a) a.push(i); else grid.set(k, [i]); }
  });
  const seen = new Set<number>(), like = (i: number): number[] => { const P = all[i]!, out: number[] = []; for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) for (const j of grid.get(key(P.cx + x * S, P.cz + z * S)) ?? []) if (j !== i && Math.hypot(all[j]!.cx - P.cx, all[j]!.cz - P.cz) < 85 && Math.abs(area[j]! / area[i]! - 1) < 0.09 && all[j]!.b.f === P.b.f) out.push(j); return out; };
  for (const cell of grid.values()) for (const i of cell) {
    if (seen.has(i)) continue; const group = [i]; for (let q = 0; q < group.length && group.length < 24; q++) for (const j of like(group[q]!)) if (!group.includes(j) && !seen.has(j) && Math.hypot(all[j]!.cx - all[i]!.cx, all[j]!.cz - all[i]!.cz) < 190) group.push(j);
    if (group.length < 3) continue; const seed = strHash(all[i]!.b.id); group.sort((a, b) => all[a]!.cx + all[a]!.cz * 2 - all[b]!.cx - all[b]!.cz * 2).forEach((j, n) => { seen.add(j); all[j]!.type = 'site'; all[j]!.site = seed; all[j]!.block = n; });
  }
  all.forEach((P, i) => {
    if (P.type !== 'normal' || P.b.zone === 'carsi' || P.b.shops?.length || !detached[i]) return; const b = P.b, a = area[i]!, h = cellHash(Math.floor(P.cx / 160), Math.floor(P.cz / 160), 31), mine = cellHash(i, 5, 77);
    if (b.f <= 3 && a > 75 && a < 260 && (b.kind === 'house' || b.f <= 2)) { if (P.clear.every((c) => c >= 3.2) && mine < 0.25 + h * 0.65) P.type = 'villa'; else if (b.f === 2 && a < 150 && mine > 0.45) P.type = 'merdivenli'; }
  });
}
