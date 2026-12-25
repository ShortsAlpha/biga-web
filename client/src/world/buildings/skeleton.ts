// Ağırlıklı düz iskelet (straight skeleton). Ağırlık 1 = eğimli çatı yüzü, 0 = dik kalkan duvar.
// Dalga cephesi olaydan olaya ilerler; her adımda her kenar bir yamuk bırakır.

export interface SkelQuad { edge: number; ax: number; az: number; bx: number; bz: number; cx: number; cz: number; dx: number; dz: number; t0: number; t1: number }
export interface Skeleton { quads: SkelQuad[]; caps: { ring: number[]; t: number }[]; ridges: number[][]; maxT: number; ok: boolean }

interface V { x: number; z: number; e: number }

export function ringArea(p: number[]): number {
  let a = 0;
  for (let i = 0, n = p.length; i < n; i += 2) {
    const j = (i + 2) % n;
    a += p[i]! * p[j + 1]! - p[j]! * p[i + 1]!;
  }
  return -a / 2; // üstten bakışta (z güney) saat yönünün tersi = pozitif
}

export function skeleton(ring: number[], weight: number[], tMax: number): Skeleton {
  const n = ring.length / 2;
  const out: Skeleton = { quads: [], caps: [], ridges: [], maxT: 0, ok: false };
  if (n < 3) return out;
  const dx: number[] = [], dz: number[] = [], nx: number[] = [], nz: number[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    let x = ring[j * 2]! - ring[i * 2]!, z = ring[j * 2 + 1]! - ring[i * 2 + 1]!;
    const l = Math.hypot(x, z);
    if (l < 1e-6) return out;
    x /= l; z /= l;
    dx.push(x); dz.push(z); nx.push(z); nz.push(-x);
  }
  const total = ringArea(ring);
  if (!(total > 0.01)) return out;
  const EPS = 2e-3;
  type Loop = { v: V[]; t: number };
  const stack: Loop[] = [{ v: Array.from({ length: n }, (_, i) => ({ x: ring[i * 2]!, z: ring[i * 2 + 1]!, e: i })), t: 0 }];
  let covered = 0, guard = 0;

  const clean = (v: V[], t: number): V[] => {
    let changed = true;
    while (changed && v.length >= 3) {
      changed = false;
      for (let i = 0; i < v.length; i++) {
        const a = v[i]!, b = v[(i + 1) % v.length]!;
        if (Math.hypot(a.x - b.x, a.z - b.z) < EPS) { // sıfırlanan kenar a.e düşer; b kalır
          v.splice(i, 1); changed = true; break;
        }
        const p = v[(i + v.length - 1) % v.length]!;
        if (nx[p.e]! * nx[a.e]! + nz[p.e]! * nz[a.e]! < -0.99999) { // katlanmış uç
          const dp = Math.hypot(p.x - a.x, p.z - a.z), db = Math.hypot(b.x - a.x, b.z - a.z), q = dp < db ? p : b;
          if (Math.min(dp, db) > 0.3) out.ridges.push([a.x, a.z, q.x, q.z, t]);
          if (dp < db) p.e = a.e;
          v.splice(i, 1); changed = true; break;
        }
      }
    }
    return v;
  };
  const areaOf = (v: V[]) => { const r: number[] = []; for (const q of v) r.push(q.x, q.z); return ringArea(r); };

  while (stack.length) {
    if (++guard > 40 + n * 12) return out;
    const loop = stack.pop()!;
    const v = clean(loop.v, loop.t);
    if (v.length < 3 || Math.abs(areaOf(v)) < 4e-3) {
      let far = 0, a: V | undefined, b: V | undefined;
      for (const p of v) for (const q of v) { const d = Math.hypot(p.x - q.x, p.z - q.z); if (d > far) { far = d; a = p; b = q; } }
      if (a && b && far > 0.3) out.ridges.push([a.x, a.z, b.x, b.z, loop.t]);
      continue;
    }
    if (areaOf(v) < 0) return out;
    const m = v.length;
    if (loop.t >= tMax - 1e-6) {
      const r: number[] = []; for (const q of v) r.push(q.x, q.z);
      out.caps.push({ ring: r, t: loop.t }); covered += ringArea(r);
      continue;
    }
    const vx: number[] = [], vz: number[] = [];
    for (let i = 0; i < m; i++) {
      const a = v[(i + m - 1) % m]!.e, b = v[i]!.e;
      const wa = weight[a]!, wb = weight[b]!;
      const det = nx[a]! * nz[b]! - nz[a]! * nx[b]!;
      if (Math.abs(det) < 1e-3) { // neredeyse aynı doğrultu
        const w = (wa + wb) / 2;
        let mx = nx[a]! + nx[b]!, mz = nz[a]! + nz[b]!;
        const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
        vx.push(mx * w); vz.push(mz * w);
      } else {
        vx.push((wa * nz[b]! - wb * nz[a]!) / det);
        vz.push((nx[a]! * wb - nx[b]! * wa) / det);
      }
    }
    let best = tMax - loop.t, si = -1, sj = -1;
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m, e = v[i]!.e;
      const len = (v[j]!.x - v[i]!.x) * dx[e]! + (v[j]!.z - v[i]!.z) * dz[e]!;
      const rate = (vx[j]! - vx[i]!) * dx[e]! + (vz[j]! - vz[i]!) * dz[e]!;
      if (rate < -1e-9) { const t = Math.max(0, -len / rate); if (t < best) { best = t; si = sj = -1; } }
    }
    for (let i = 0; i < m; i++) {
      const a = v[(i + m - 1) % m]!.e, b = v[i]!.e;
      if (dx[a]! * nx[b]! + dz[a]! * nz[b]! < 1e-4) continue; // yalnız içbükey köşe böler
      for (let j = 0; j < m; j++) {
        if (j === i || (j + 1) % m === i) continue;
        const e = v[j]!.e, k = (j + 1) % m;
        const s = (v[i]!.x - v[j]!.x) * nx[e]! + (v[i]!.z - v[j]!.z) * nz[e]!;
        const den = weight[e]! - (vx[i]! * nx[e]! + vz[i]! * nz[e]!);
        if (s < -EPS || den < 1e-9) continue;
        const t = Math.max(0, s / den);
        if (t >= best - 1e-9) continue;
        const px = v[i]!.x + vx[i]! * t, pz = v[i]!.z + vz[i]! * t;
        const ja = (px - v[j]!.x - vx[j]! * t) * dx[e]! + (pz - v[j]!.z - vz[j]! * t) * dz[e]!;
        const jb = (v[k]!.x + vx[k]! * t - px) * dx[e]! + (v[k]!.z + vz[k]! * t - pz) * dz[e]!;
        if (ja < -EPS || jb < -EPS) continue;
        best = t; si = i; sj = j;
      }
    }
    const t1 = loop.t + best;
    const nv: V[] = v.map((q, i) => ({ x: q.x + vx[i]! * best, z: q.z + vz[i]! * best, e: q.e }));
    if (nv.some((q) => !Number.isFinite(q.x + q.z))) return out;
    if (best > 1e-7) {
      for (let i = 0; i < m; i++) {
        const j = (i + 1) % m, a = v[i]!, b = v[j]!, c = nv[j]!, d = nv[i]!;
        const ar = ringArea([a.x, a.z, b.x, b.z, c.x, c.z, d.x, d.z]);
        if (ar < -0.02) return out;
        covered += ar;
        if (weight[a.e]! > 0 || best > 1e-3) out.quads.push({ edge: a.e, ax: a.x, az: a.z, bx: b.x, bz: b.z, cx: c.x, cz: c.z, dx: d.x, dz: d.z, t0: loop.t, t1 });
      }
    }
    out.maxT = Math.max(out.maxT, t1);
    if (si >= 0) {
      // i köşesi j kenarına değdi: halka ikiye ayrılır
      const p = nv[si]!, A: V[] = [], B: V[] = [];
      A.push({ x: p.x, z: p.z, e: p.e });
      for (let k = (si + 1) % m; ; k = (k + 1) % m) { A.push({ ...nv[k]! }); if (k === sj) break; }
      B.push({ x: p.x, z: p.z, e: nv[sj]!.e });
      for (let k = (sj + 1) % m; k !== si; k = (k + 1) % m) B.push({ ...nv[k]! });
      stack.push({ v: A, t: t1 }, { v: B, t: t1 });
    } else stack.push({ v: nv, t: t1 });
  }
  out.ok = Math.abs(covered - total) < Math.max(0.15, total * 0.01);
  return out;
}

/** Çatı için sadeleştirme: çok kısa kenarları ve doğrusal köşeleri atar; `src` özgün kenar numarasıdır. */
export function simplifyRing(p: number[], tol = 0.12): { ring: number[]; src: number[] } {
  const v = Array.from({ length: p.length / 2 }, (_, i) => ({ x: p[i * 2]!, z: p[i * 2 + 1]!, s: i }));
  let again = true;
  while (again && v.length > 3) {
    again = false;
    for (let i = 0; i < v.length; i++) {
      const a = v[(i + v.length - 1) % v.length]!, b = v[i]!, c = v[(i + 1) % v.length]!;
      const lx = c.x - a.x, lz = c.z - a.z, l = Math.hypot(lx, lz);
      const d = l < 1e-6 ? 0 : Math.abs((b.x - a.x) * lz - (b.z - a.z) * lx) / l;
      const ab = Math.hypot(b.x - a.x, b.z - a.z), bc = Math.hypot(c.x - b.x, c.z - b.z);
      if (d < tol || ab < 0.05 || bc < 0.05) {
        if (bc > ab) a.s = b.s; // uzun parçanın kimliği kalır
        v.splice(i, 1); again = true; break;
      }
    }
  }
  const ring: number[] = [], src: number[] = [];
  for (const q of v) { ring.push(q.x, q.z); src.push(q.s); }
  return { ring, src };
}

/** Halkayı kenar başına `off` kadar dışarı (pozitif) kaydırır. Bozulursa null. */
export function offsetRing(ring: number[], off: number[]): number[] | null {
  const n = ring.length / 2, out: number[] = [];
  for (let i = 0; i < n; i++) {
    const h = (i + n - 1) % n, j = (i + 1) % n;
    const x = ring[i * 2]!, z = ring[i * 2 + 1]!;
    let ax = x - ring[h * 2]!, az = z - ring[h * 2 + 1]!, bx = ring[j * 2]! - x, bz = ring[j * 2 + 1]! - z;
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
    if (la < 1e-6 || lb < 1e-6) return null;
    ax /= la; az /= la; bx /= lb; bz /= lb;
    // dışa normal (-dz, dx)
    const n1x = -az, n1z = ax, n2x = -bz, n2z = bx, o1 = off[h]!, o2 = off[i]!;
    const det = n1x * n2z - n1z * n2x;
    let vx: number, vz: number;
    if (Math.abs(det) < 0.12) {
      const o = Math.min(o1, o2);
      let mx = n1x + n2x, mz = n1z + n2z; const l = Math.hypot(mx, mz);
      if (l < 0.1) return null;
      mx /= l; mz /= l; vx = mx * o; vz = mz * o;
    } else {
      vx = (o1 * n2z - o2 * n1z) / det; vz = (n1x * o2 - n2x * o1) / det;
      const l = Math.hypot(vx, vz), lim = 2.6 * Math.max(Math.abs(o1), Math.abs(o2), 1e-6);
      if (l > lim) { vx *= lim / l; vz *= lim / l; }
    }
    out.push(x + vx, z + vz);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const d = (out[j * 2]! - out[i * 2]!) * (ring[j * 2]! - ring[i * 2]!) + (out[j * 2 + 1]! - out[i * 2 + 1]!) * (ring[j * 2 + 1]! - ring[i * 2 + 1]!);
    if (d <= 0) return null;
  }
  return out;
}

export interface RoofShape { ring: number[]; src: number[]; weight: number[]; sk: Skeleton }

/** Dayanıklı çatı: kalkanlı → kırma → hafif titretilmiş → düz kapak sırasıyla dener; her zaman bir sonuç verir. */
export function roofShape(p: number[], blocked: boolean[], eave: number, tMax: number, gables = true, tol = 0.12): RoofShape {
  const s = simplifyRing(p, tol);
  const n = s.src.length;
  const isB = s.src.map((e) => blocked[e] ?? false);
  const free = isB.filter((b) => !b).length;
  const rings: number[][] = [];
  const e1 = offsetRing(s.ring, isB.map((b) => (b ? 0 : eave)));
  if (e1) rings.push(e1);
  const e2 = offsetRing(s.ring, isB.map(() => eave * 0.4));
  if (e2) rings.push(e2);
  rings.push(s.ring);
  for (const ring of rings) {
    if (gables && free >= 2 && free < n) {
      // en az iki serbest kenar karşılıklı bakmalı, yoksa eğim tek yana kaçar
      let opp = false;
      for (let i = 0; i < n && !opp; i++) for (let j = 0; j < n; j++) {
        if (isB[i] || isB[j]) continue;
        const a = (i + 1) % n, b = (j + 1) % n;
        const ux = ring[a * 2]! - ring[i * 2]!, uz = ring[a * 2 + 1]! - ring[i * 2 + 1]!, wx = ring[b * 2]! - ring[j * 2]!, wz = ring[b * 2 + 1]! - ring[j * 2 + 1]!;
        if (ux * wx + uz * wz < -0.7 * Math.hypot(ux, uz) * Math.hypot(wx, wz)) { opp = true; break; }
      }
      if (opp) {
        const w = isB.map((b) => (b ? 0 : 1));
        const sk = skeleton(ring, w, tMax);
        if (sk.ok) return { ring, src: s.src, weight: w, sk };
      }
    }
    const w = isB.map(() => 1);
    let sk = skeleton(ring, w, tMax);
    if (sk.ok) return { ring, src: s.src, weight: w, sk };
    for (let k = 1; k <= 4; k++) {
      const j = ring.map((c, i) => c + Math.sin((i + 1) * 12.9898 * k) * 0.012 * k);
      sk = skeleton(j, w, tMax);
      if (sk.ok) return { ring: j, src: s.src, weight: w, sk };
    }
  }
  return { ring: s.ring, src: s.src, weight: s.src.map(() => 1), sk: { quads: [], caps: [{ ring: s.ring, t: 0 }], ridges: [], maxT: 0, ok: true } };
}
