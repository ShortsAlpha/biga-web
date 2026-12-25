import { Earcut } from 'three/src/extras/Earcut.js';
import { Frame, flatPoly, lathe, type Geo, type Out, type Surf, type V3 } from './geo';
import { MODE, SIZE } from './layers';
import type { Look } from './look';
import type { Prep } from './prep';
import { hex, mixc, Rng, scale, type RGB } from './rng';
import { offsetRing, ringArea, roofShape, simplifyRing, type RoofShape } from './skeleton';

const solid = (col: RGB): Surf => ({ layer: 'WHITE', col });
export function tris(p: number[], holes: number[][] = []): { pts: number[]; t: number[][] } {
  const pts = p.slice(), hi: number[] = []; for (const h of holes) { hi.push(pts.length / 2); pts.push(...h); }
  const q = Earcut.triangulate(pts, hi.length ? hi : undefined, 2), t: number[][] = [];
  for (let i = 0; i < q.length; i += 3) t.push([q[i]!, q[i + 1]!, q[i + 2]!]);
  return { pts, t };
}
export function insideRing(p: number[], x: number, z: number): boolean {
  let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1]! > z !== p[j + 1]! > z && x < ((p[j]! - p[i]!) * (z - p[i + 1]!)) / (p[j + 1]! - p[i + 1]!) + p[i]!) c = !c; return c;
}

/** Eğimli çatı yüzleri. Dönüş: verilen noktada çatı yüksekliği. */
export function slopedRoof(o: Out, sh: RoofShape, y: number, slope: number, tile: Surf, gable: Surf, lod: number, ridge: RGB | null): (x: number, z: number) => number {
  const g = o.solid, k = 1 / (SIZE[tile.layer] ?? 1), kl = Math.hypot(1, slope) * k, R = sh.ring, n = sh.src.length;
  const dir = Array.from({ length: n }, (_, i) => { const j = (i + 1) % n, x = R[j * 2]! - R[i * 2]!, z = R[j * 2 + 1]! - R[i * 2 + 1]!, l = Math.hypot(x, z) || 1; return [x / l, z / l] as const; });
  const kg = 1 / (SIZE[gable.layer] ?? 1);
  for (const q of sh.sk.quads) {
    const [dx, dz] = dir[q.edge]!, y0 = y + q.t0 * slope, y1 = y + q.t1 * slope, u = (x: number, z: number, m: number) => (x * dx + z * dz) * m;
    const a: V3 = [q.ax, y0, q.az], b: V3 = [q.bx, y0, q.bz], c: V3 = [q.cx, y1, q.cz], d: V3 = [q.dx, y1, q.dz];
    if (sh.weight[q.edge]! > 0) g.quad(a, b, c, d, tile, [u(a[0], a[2], k), q.t0 * kl, u(b[0], b[2], k), q.t0 * kl, u(c[0], c[2], k), q.t1 * kl, u(d[0], d[2], k), q.t1 * kl]);
    else g.quad(a, b, c, d, gable, [u(a[0], a[2], kg), y0 * kg, u(b[0], b[2], kg), y0 * kg, u(c[0], c[2], kg), y1 * kg, u(d[0], d[2], kg), y1 * kg]);
  }
  for (const c of sh.sk.caps) { const t = tris(c.ring); flatPoly(g, t.pts, t.t, y + c.t * slope, c.t > 0 ? { ...tile, ao: 0.95 } : { layer: 'FLAT', col: tile.col }); }
  if (ridge && lod === 0) {
    const s: Surf = { layer: 'WHITE', col: ridge };
    const cap = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz); if (l < 0.25) return; const nx = (-dz / l) * 0.13, nz = (dx / l) * 0.13, up = 0.075, dn = 0.035;
      g.quad([ax + nx, ay - dn, az + nz], [bx + nx, by - dn, bz + nz], [bx, by + up, bz], [ax, ay + up, az], s); g.quad([bx - nx, by - dn, bz - nz], [ax - nx, ay - dn, az - nz], [ax, ay + up, az], [bx, by + up, bz], s);
    };
    for (const r of sh.sk.ridges) cap(r[0]!, y + r[4]! * slope, r[1]!, r[2]!, y + r[4]! * slope, r[3]!);
    const key = (x: number, z: number, t: number) => `${Math.round(x * 50)},${Math.round(z * 50)},${Math.round(t * 50)}`;
    const left = new Map<string, number>(); for (const q of sh.sk.quads) left.set(key(q.bx, q.bz, q.t0) + key(q.cx, q.cz, q.t1), q.edge);
    for (const q of sh.sk.quads) { const e = left.get(key(q.ax, q.az, q.t0) + key(q.dx, q.dz, q.t1)); if (e === undefined || sh.weight[e] === 0 || sh.weight[q.edge] === 0) continue; const A = dir[e]!, B = dir[q.edge]!; if (A[0] * B[1] - A[1] * B[0] > -0.2) continue; cap(q.ax, y + q.t0 * slope, q.az, q.dx, y + q.t1 * slope, q.dz); }
  }
  return (x, z) => {
    for (const q of sh.sk.quads) if (sh.weight[q.edge]! > 0 && insideRing([q.ax, q.az, q.bx, q.bz, q.cx, q.cz, q.dx, q.dz], x, z)) { const [dx, dz] = dir[q.edge]!; return y + ((x - R[q.edge * 2]!) * dz - (z - R[q.edge * 2 + 1]!) * dx) * slope; }
    return y + sh.sk.maxT * slope;
  };
}
/** Sırt sırta iki sıra atölyenin ortasında yükselen gövde: iki yanında pencere şeridi, basık beşik çatı. */
function nave(o: Out, P: Prep, y: number, sh: RoofShape, slope: number, lod: number): void {
  let L = 0, e = 0; for (let i = 0; i < P.n; i++) { const j = (i + 1) % P.n, l = Math.hypot(P.p[j * 2]! - P.p[i * 2]!, P.p[j * 2 + 1]! - P.p[i * 2 + 1]!); if (l > L) { L = l; e = i; } }
  const j = (e + 1) % P.n, tx = (P.p[j * 2]! - P.p[e * 2]!) / L, tz = (P.p[j * 2 + 1]! - P.p[e * 2 + 1]!) / L; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let i = 0; i < P.n; i++) { const x = P.p[i * 2]! - P.cx, z = P.p[i * 2 + 1]! - P.cz, u = x * tx + z * tz, v = -x * tz + z * tx; a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
  if (b1 - b0 < 24 || a1 - a0 < 24) return; const g = o.solid, m = (a0 + a1) / 2, c = (b0 + b1) / 2, H = (a1 - a0) / 2 - 0.6, w = 3.8, f = Frame.at(P.cx + tx * m - tz * c, P.cz + tz * m + tx * c, tx, tz), base = y + 0.3, top = y + Math.min(sh.sk.maxT, 12) * slope + 1.5; for (let k = -4; k <= 4; k++) for (const v of [-w - 0.8, 0, w + 0.8]) { const q = f.p((k * (H + 0.4)) / 4, 0, v); if (!insideRing(P.p, q[0], q[2])) return; } // girintili tabanda gövde havada kalır
  const s: Surf = { layer: 'PLASTER_OLD', col: [196, 190, 178] }, mt: Surf = { layer: 'METAL', col: [170, 172, 170] }; f.box(g, -H, H, base, top, -w, w, s, 'Btu'); g.quad(f.p(-H - 0.3, top, w + 0.3), f.p(H + 0.3, top, w + 0.3), f.p(H + 0.3, top + 0.9, 0), f.p(-H - 0.3, top + 0.9, 0), mt, [0, 0, H, 0, H, 2, 0, 2]); g.quad(f.p(H + 0.3, top, -w - 0.3), f.p(-H - 0.3, top, -w - 0.3), f.p(-H - 0.3, top + 0.9, 0), f.p(H + 0.3, top + 0.9, 0), mt, [0, 0, H, 0, H, 2, 0, 2]);
  for (const k of [-1, 1]) { const q = f.p(k * H, 0, 0), d = Frame.at(q[0], q[2], -tz * -k, tx * -k); g.quad(d.p(-w, top, 0), d.p(w, top, 0), d.p(0, top + 0.9, 0), d.p(0, top + 0.9, 0), s); } if (lod === 2) return;
  for (const k of [0, 1]) { const d = k ? Frame.at(f.ox, f.oz, -tx, -tz) : f; for (let u = -H + 1; u < H - 2; u += 2.4) d.pic(g, u, u + 2.1, top - 0.95, top - 0.2, w + 0.02, { layer: 'WIN_ANTH', mode: MODE.SUB, variant: Math.abs(Math.round(u * 7)) % 4 }); }
}
/** Saçak ucundaki kiremit ağızları: aşağıdan bakınca çatı düz bir levha gibi durmasın. */
function tileEnds(g: Geo, sh: RoofShape, y: number, slope: number, c: RGB): void {
  const s: Surf = { layer: 'WHITE', col: c }, dk: Surf = { layer: 'WHITE', col: scale(c, 0.45) }, R = 0.085, PITCH = 0.244;
  for (const q of sh.sk.quads) {
    if (q.t0 > 1e-6 || sh.weight[q.edge] === 0) continue; const f = Frame.edge(q.ax, q.az, q.bx, q.bz), n = Math.floor(f.len / PITCH), up = (d: number) => y + d * slope + 0.01;
    for (let i = 0; i < n; i++) { const u = (i + 0.5) * (f.len / n), a = f.p(u - R, up(0), 0.04), b = f.p(u + R, up(0), 0.04), t = f.p(u, up(0) + R * 0.95, 0.04), a2 = f.p(u - R, up(0.42), -0.42), b2 = f.p(u + R, up(0.42), -0.42), t2 = f.p(u, up(0.42) + R * 0.7, -0.42); g.quad(a, b, t, t, dk); g.quad(a, t, t2, a2, s); g.quad(t, b, b2, t2, s); }
  }
}
/** Saçak alnı ve altı. */
export function eaves(o: Out, ring: number[], y: number, th: number, face: RGB, under: RGB): void {
  const n = ring.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; Frame.edge(ring[i * 2]!, ring[i * 2 + 1]!, ring[j * 2]!, ring[j * 2 + 1]!).rect(o.solid, 0, Math.hypot(ring[j * 2]! - ring[i * 2]!, ring[j * 2 + 1]! - ring[i * 2 + 1]!), y - th, y + 0.02, 0, solid(face)); }
  const t = tris(ring); flatPoly(o.solid, t.pts, t.t, y - th, { layer: 'WHITE', col: under, ao: 0.55 }, false);
}
export function chimney(g: Geo, x: number, z: number, y: number, top: number, w: number, r: Rng): void {
  const f = Frame.at(x, z, 1, 0), c = r.pick<RGB>([[176, 96, 72], [204, 196, 184], [150, 140, 132]]);
  f.box(g, -w / 2, w / 2, y, top, -w / 2, w / 2, { layer: c[0] === 176 ? 'BRICK' : 'PLASTER_OLD', col: c }, 'Bu');
  f.box(g, -w / 2 - 0.06, w / 2 + 0.06, top, top + 0.09, -w / 2 - 0.06, w / 2 + 0.06, solid([150, 146, 140]), 'B');
  f.box(g, -w / 4, w / 4, top + 0.09, top + 0.32, -w / 4, w / 4, solid([92, 74, 66]), 'Bu');
}
export function dish(g: Geo, x: number, y: number, z: number, r: Rng): void {
  const f = Frame.at(x, z, 1, 0); f.box(g, -0.025, 0.025, y - 0.3, y + 0.8, -0.025, 0.025, solid([120, 122, 124]), 'Btu');
  // Türksat: güney-güneydoğu, ~40° yukarı
  const R = r.range(0.38, 0.5), a = 0.35, ax: V3 = [Math.sin(a) * 0.77, 0.64, Math.cos(a) * 0.77], ux: V3 = [Math.cos(a), 0, -Math.sin(a)], vx: V3 = [ax[1] * ux[2] - ax[2] * ux[1], ax[2] * ux[0] - ax[0] * ux[2], ax[0] * ux[1] - ax[1] * ux[0]];
  const c: V3 = [x + ax[0] * 0.1, y + 0.75, z + ax[2] * 0.1], P = (q: number, w: number, h: number): V3 => [0, 1, 2].map((i) => c[i]! + ux[i]! * Math.cos(q) * w + vx[i]! * Math.sin(q) * w + ax[i]! * h) as V3;
  const s = solid([214, 214, 210]), N = 10;
  for (let i = 0; i < N; i++) { const q0 = (i / N) * 6.2832, q1 = ((i + 1) / N) * 6.2832; g.quad(P(q0, 0, 0), P(q0, R, 0.13), P(q1, R, 0.13), P(q1, 0, 0), s); g.quad(P(q1, 0, -0.01), P(q1, R, 0.12), P(q0, R, 0.12), P(q0, 0, -0.01), { ...s, ao: 0.7 }); }
  const e = P(0, 0, 0.5); Frame.at(e[0], e[2], 1, 0).box(g, -0.04, 0.04, e[1] - 0.05, e[1] + 0.05, -0.04, 0.04, solid([90, 90, 92]), 'B');
}
/** Güneş enerjili su ısıtıcı: eğik iki panel ve arkada yatık depo; güneye bakar. */
export function solarHeater(g: Geo, x: number, y: number, z: number, lod: number, r: Rng): void {
  const n = r.chance(0.6) ? 2 : 1, w = 0.95 * n, f = Frame.at(x, z, 1, 0), P = f.p.bind(f), y0 = y + 0.15, y1 = y + 1.25;
  const pv: Surf = { layer: 'PROPS', mode: MODE.SUB, variant: 1, col: [255, 255, 255] };
  for (let i = 0; i < n; i++) { const a = -w / 2 + i * 0.95, b = a + 0.9; g.quad(P(a, y0, 0.75), P(b, y0, 0.75), P(b, y1, -0.55), P(a, y1, -0.55), pv); }
  g.quad(P(w / 2, y0 - 0.05, 0.75), P(-w / 2, y0 - 0.05, 0.75), P(-w / 2, y1 - 0.05, -0.55), P(w / 2, y1 - 0.05, -0.55), solid([120, 122, 124]));
  const m = r.chance(0.7) ? ([222, 224, 224] as RGB) : ([110, 140, 170] as RGB), N = lod ? 5 : 10, R = 0.27, L = Math.max(1.3, w * 0.8), cy = y1 + 0.18;
  for (let i = 0; i < N; i++) { const q0 = (i / N) * 6.2832, q1 = ((i + 1) / N) * 6.2832, p = (u: number, q: number): V3 => P(u, cy + Math.cos(q) * R, -0.75 + Math.sin(q) * R); g.quad(p(-L / 2, q1), p(L / 2, q1), p(L / 2, q0), p(-L / 2, q0), solid(m)); if (!lod) { g.quad(p(L / 2, q1), P(L / 2, cy, -0.75), P(L / 2, cy, -0.75), p(L / 2, q0), solid(scale(m, 0.8))); g.quad(p(-L / 2, q0), P(-L / 2, cy, -0.75), P(-L / 2, cy, -0.75), p(-L / 2, q1), solid(scale(m, 0.8))); } }
  if (!lod) for (const u of [-w / 2 + 0.05, w / 2 - 0.09]) f.box(g, u, u + 0.04, y - 0.4, cy, -0.78, -0.74, solid([130, 132, 134]), 'Btu');
}
export function waterTank(g: Geo, x: number, y: number, z: number, r: Rng): void { lathe(g, x, z, [[0.5, y], [0.52, y + 0.95], [0.3, y + 1.12], [0.12, y + 1.16]], 10, solid(r.pick<RGB>([[60, 98, 150], [212, 214, 214], [70, 72, 74]])), {}); }

export function roof(o: Out, P: Prep, L: Look, lod: number): void {
  const { b } = P, r = new Rng(L.seed ^ 0x5bd1e995), y = P.y0 + L.h, g = o.solid, rc = hex(b.rc), area = Math.abs(ringArea(P.p)), kind = b.holes?.length ? 'flat' : b.roof;
  if (kind === 'flat' || kind === 'dome') { flatRoof(o, P, L, lod, y, rc, area, r); return; }
  const metal = kind === 'metal', s0 = simplifyRing(P.p);
  let gab = P.blocked;
  if (metal && s0.src.length === 4) { // sanayi: kısa kenarlar kalkan
    const len = (i: number) => Math.hypot(s0.ring[((i + 1) % 4) * 2]! - s0.ring[i * 2]!, s0.ring[((i + 1) % 4) * 2 + 1]! - s0.ring[i * 2 + 1]!);
    const e = len(0) < len(1) ? 0 : 1; gab = P.blocked.slice(); gab[s0.src[e]!] = true; gab[s0.src[(e + 2) % 4]!] = true;
  }
  const slope = metal ? 0.18 : area > 420 ? 0.32 : L.timber ? 0.48 : r.range(0.36, 0.46), maxH = metal ? 4 : area > 420 ? 5 : 3.6;
  const sh = roofShape(P.p, gab, lod === 2 ? 0.35 : metal ? 0.25 : L.timber ? 0.75 : r.range(0.45, 0.7), maxH / slope, true, lod === 2 ? 0.5 : 0.12);
  const c = L.roofCol && !metal ? mixc(L.roofCol, rc, 0.15) : mixc(rc, metal ? rc : [172, 82, 54], metal ? 0 : 0.42);
  const wallS: Surf = { layer: L.type === 'atolye' && L.wallLayer === 'BRICK' ? 'PLASTER_OLD' : L.wallLayer, col: scale(L.wall, 0.94) };
  const at = slopedRoof(o, sh, y, slope, { layer: metal ? 'METAL' : 'TILE', col: scale(c, metal ? 1.1 : 1.04) }, wallS, lod, metal ? null : scale(c, 0.8));
  if (L.type === 'atolye' && area > 700) nave(o, P, y, sh, slope, lod);
  if (lod === 2) return;
  eaves(o, sh.ring, y, metal ? 0.1 : 0.16, metal ? [170, 172, 172] : L.timber ? [84, 58, 42] : mixc(L.trim, [236, 232, 224], 0.6), L.timber ? [92, 64, 46] : [226, 222, 212]);
  if (metal) return;
  if (lod === 0) tileEnds(g, sh, y, slope, scale(c, 0.9));
  // Bacalar, güneş enerjisi, çanak
  const n = area > 220 ? 2 : r.chance(0.8) ? 1 : 0;
  for (let i = 0; i < n; i++) { const p = pickInside(P.p, r, 1.1); if (p) { const yy = at(p[0], p[1]); chimney(g, p[0], p[1], yy - 0.4, Math.max(yy + 0.8, y + sh.sk.maxT * slope * 0.75 + 0.7), r.range(0.42, 0.7), r); } }
  if (r.chance(b.kind === 'apt' ? 0.5 : 0.36)) { // güneye en dönük yüz
    let best = -1, bs = 0.4; sh.sk.quads.forEach((q, i) => { if (sh.weight[q.edge] === 0) return; const l = Math.hypot(q.bx - q.ax, q.bz - q.az), nz = (q.bx - q.ax) / (l || 1), a = Math.abs(ringArea([q.ax, q.az, q.bx, q.bz, q.cx, q.cz, q.dx, q.dz])); const v = nz * Math.min(1, a / 14); if (v > bs) { bs = v; best = i; } });
    if (best >= 0) { const q = sh.sk.quads[best]!, k = r.range(0.42, 0.6), x = (q.ax + q.bx) / 2 * (1 - k) + (q.cx + q.dx) / 2 * k, z = (q.az + q.bz) / 2 * (1 - k) + (q.cz + q.dz) / 2 * k; solarHeater(g, x, at(x, z) + 0.12, z, lod, r); if (L.f >= 4 && r.chance(0.5) && Math.hypot(q.bx - q.ax, q.bz - q.az) > 8) { const X = x + 3, Z = z; if (insideRing(P.p, X, Z)) solarHeater(g, X, at(X, Z) + 0.12, Z, lod, r); } }
  }
  if (lod === 0) for (let i = 0; i < 1 + (L.f >> 1); i++) if (r.chance(0.42)) { const p = pickInside(P.p, r, 0.7); if (p) dish(g, p[0], at(p[0], p[1]) + 0.2, p[1], r); }
}
function pickInside(p: number[], r: Rng, m: number): [number, number] | null {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]!); x1 = Math.max(x1, p[i]!); z0 = Math.min(z0, p[i + 1]!); z1 = Math.max(z1, p[i + 1]!); }
  for (let k = 0; k < 14; k++) { const x = r.range(x0, x1), z = r.range(z0, z1); if ([[-m, -m], [m, -m], [m, m], [-m, m]].every(([a, b]) => insideRing(p, x + a!, z + b!))) return [x, z]; }
  return null;
}
function flatRoof(o: Out, P: Prep, L: Look, lod: number, y: number, rc: RGB, area: number, r: Rng): void {
  const g = o.solid, white = rc[0] * 0.4 + rc[1] * 0.4 + rc[2] * 0.2 > 205;
  const t = tris(P.p, P.b.holes); flatPoly(g, t.pts, t.t, y, { layer: white ? 'MEMBRANE' : 'FLAT', col: scale(rc, 1.12) });
  const rings = [P.p, ...(P.b.holes ?? [])];
  for (const h of P.b.holes ?? []) { const w = ringArea(h) > 0 ? h : h; const n = w.length / 2, flip = ringArea(w) > 0; for (let i = 0; i < n; i++) { const a = flip ? (i + 1) % n : i, c = flip ? i : (i + 1) % n; Frame.edge(w[a * 2]!, w[a * 2 + 1]!, w[c * 2]!, w[c * 2 + 1]!).rect(g, 0, Math.hypot(w[c * 2]! - w[a * 2]!, w[c * 2 + 1]! - w[a * 2 + 1]!), P.y0 - 1, y, 0, { layer: L.wallLayer, col: L.wall, ao: 0.8 }); } }
  const ph = P.b.kind === 'shed' ? 0.15 : area < 40 ? 0.3 : 0.75, wall: Surf = { layer: L.wallLayer, col: L.wall }, inner = offsetRing(P.p, new Array<number>(P.n).fill(-0.18));
  for (const p of rings.slice(0, 1)) for (let i = 0; i < P.n; i++) {
    const j = (i + 1) % P.n, f = Frame.edge(p[i * 2]!, p[i * 2 + 1]!, p[j * 2]!, p[j * 2 + 1]!); f.rect(g, 0, f.len, y, y + ph, 0, wall);
    if (lod === 2) continue;
    const q = inner ?? p, A: V3 = [q[i * 2]!, y, q[i * 2 + 1]!], B: V3 = [q[j * 2]!, y, q[j * 2 + 1]!];
    g.quad(B, A, [A[0], y + ph, A[2]], [B[0], y + ph, B[2]], { ...wall, ao: 0.85 });
    if (inner) g.quad(f.p(0, y + ph, 0), f.p(f.len, y + ph, 0), [B[0], y + ph, B[2]], [A[0], y + ph, A[2]], { layer: 'WHITE', col: mixc(L.trim, [200, 198, 192], 0.6) });
  }
  if (lod === 2 || P.b.kind === 'shed') return;
  if (L.f >= 3 && area > 90) { // merdiven kulesi
    const p = pickInside(P.p, r, 2.2); if (p) { let e = 0, m = 0; for (let i = 0; i < P.n; i++) { const j = (i + 1) % P.n, l = Math.hypot(P.p[j * 2]! - P.p[i * 2]!, P.p[j * 2 + 1]! - P.p[i * 2 + 1]!); if (l > m) { m = l; e = i; } } const j = (e + 1) % P.n, f = Frame.at(p[0], p[1], (P.p[j * 2]! - P.p[e * 2]!) / m, (P.p[j * 2 + 1]! - P.p[e * 2 + 1]!) / m);
      f.box(g, -1.5, 1.5, y, y + 2.4, -1.5, 1.5, wall, 'Btu'); f.box(g, -1.75, 1.75, y + 2.4, y + 2.55, -1.75, 1.75, solid([188, 184, 176]), 'B'); f.pic(g, -0.45, 0.45, y + 0.05, y + 2, 1.505, { layer: 'DOOR', mode: MODE.SUB, variant: 2 }); }
  }
  const n = Math.min(6, Math.round(area / 90) + (L.f >= 3 ? 1 : 0)); if (P.b.kind === 'industrial') return;
  for (let i = 0; i < n; i++) { const p = pickInside(P.p, r, 1.3); if (!p) continue; const k = r.next(); if (k < 0.5) solarHeater(g, p[0], y, p[1], lod, r); else if (k < 0.65) waterTank(g, p[0], y, p[1], r); else if (k < 0.8) chimney(g, p[0], p[1], y, y + 1.4, 0.5, r); else if (lod === 0) dish(g, p[0], y + 0.3, p[1], r); }
}
