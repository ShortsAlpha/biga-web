/** Small mesh builder for props: boxes, tubes and plates with vertex colours, faceted normals. */
export interface KitData { pos: Float32Array; nrm: Float32Array; col: Float32Array; mt: Float32Array }
/** What a colour is made of; the prop shader gives each its grain, shine and wear. */
export const MT = { paint: 0, iron: 1, steel: 2, wood: 3, glass: 4, plastic: 5, stone: 6, marble: 7, leaf: 8, brick: 9 } as const;
const MADE = new WeakMap<object, number>();
export type V3 = [number, number, number];
export type Rgb = [number, number, number];
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** #rrggbb to linear colour. */
export const rgb = (h: number): Rgb => [lin(((h >> 16) & 255) / 255), lin(((h >> 8) & 255) / 255), lin((h & 255) / 255)];

/** A colour made of something. */
export const made = (h: number, m: keyof typeof MT): Rgb => { const c = rgb(h); MADE.set(c, MT[m]); return c; };

export class Kit {
  pos: number[] = []; nrm: number[] = []; col: number[] = []; mt: number[] = [];
  tri(a: V3, b: V3, c: V3, k: Rgb, na?: V3, nb?: V3, nc?: V3) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    // Written out, without arrays in between: tens of thousands of these are made while the town loads
    const m = MADE.get(k) ?? 0, r = k[0], g = k[1], e = k[2]; this.pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); this.col.push(r, g, e, r, g, e, r, g, e); this.mt.push(m, m, m);
    this.nrm.push(na ? na[0] : nx, na ? na[1] : ny, na ? na[2] : nz, nb ? nb[0] : nx, nb ? nb[1] : ny, nb ? nb[2] : nz, nc ? nc[0] : nx, nc ? nc[1] : ny, nc ? nc[2] : nz);
  }
  quad(a: V3, b: V3, c: V3, d: V3, k: Rgb) { this.tri(a, b, c, k); this.tri(a, c, d, k); }
  /** Box with its centre at (x,y,z), turned by yaw. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, k: Rgb, yaw = 0, bottom = false) { this.prism(x, y - h / 2, z, w, d, w, d, h, k, yaw, bottom); }
  /** Box whose top may differ in size; (x,y,z) is the middle of the bottom. */
  prism(x: number, y: number, z: number, w0: number, d0: number, w1: number, d1: number, h: number, k: Rgb, yaw = 0, bottom = false) {
    const c = Math.cos(yaw), s = Math.sin(yaw), p = (u: number, v: number, q: number): V3 => [x + u * c + q * s, y + v, z - u * s + q * c];
    const a0 = p(-w0 / 2, 0, d0 / 2), b0 = p(w0 / 2, 0, d0 / 2), c0 = p(w0 / 2, 0, -d0 / 2), e0 = p(-w0 / 2, 0, -d0 / 2), a1 = p(-w1 / 2, h, d1 / 2), b1 = p(w1 / 2, h, d1 / 2), c1 = p(w1 / 2, h, -d1 / 2), e1 = p(-w1 / 2, h, -d1 / 2);
    this.quad(a0, b0, b1, a1, k); this.quad(b0, c0, c1, b1, k); this.quad(c0, e0, e1, c1, k); this.quad(e0, a0, a1, e1, k); this.quad(a1, b1, c1, e1, k); if (bottom) this.quad(e0, c0, b0, a0, k);
  }
  /** Tube from a to b with smooth sides. */
  tube(a: V3, b: V3, r0: number, r1: number, k: Rgb, n = 6, cap = false) {
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, t: V3 = [d[0] / l, d[1] / l, d[2] / l], h: V3 = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u: V3 = [t[1] * h[2] - t[2] * h[1], t[2] * h[0] - t[0] * h[2], t[0] * h[1] - t[1] * h[0]]; const m = Math.hypot(...u); u = [u[0] / m, u[1] / m, u[2] / m];
    const v: V3 = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    const dir = (i: number): V3 => { const q = (i / n) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q); return [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]; }, at = (o: V3, q: V3, r: number): V3 => [o[0] + q[0] * r, o[1] + q[1] * r, o[2] + q[2] * r];
    for (let i = 0; i < n; i++) { const p = dir(i), q = dir(i + 1), A = at(a, p, r0), B = at(a, q, r0), C = at(b, q, r1), D = at(b, p, r1); this.tri(A, B, C, k, p, q, q); this.tri(A, C, D, k, p, q, p); if (cap) this.tri(b, D, C, k, t, t, t); }
  }
  ball(x: number, y: number, z: number, r: number, k: Rgb, n = 6, sy = 1) {
    const p = (i: number, j: number): V3 => { const a = (i / n) * Math.PI * 2, b = (j / (n - 1) - 0.5) * Math.PI; return [Math.cos(a) * Math.cos(b), Math.sin(b), -Math.sin(a) * Math.cos(b)]; }, at = (q: V3): V3 => [x + q[0] * r, y + q[1] * r * sy, z + q[2] * r];
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n; i++) { const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1); this.tri(at(a), at(b), at(c), k, a, b, c); this.tri(at(a), at(c), at(d), k, a, c, d); }
  }
  /** Turned shape: [radius, height] pairs from the bottom up, smooth round the axis and softened along it. */
  lathe(x: number, z: number, p: [number, number][], k: Rgb, n = 12) {
    const slope = p.map((_, i) => { const a = p[Math.max(0, i - 1)]!, b = p[Math.min(p.length - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] as const; });
    for (let i = 0; i < p.length - 1; i++) for (let j = 0; j < n; j++) { const v = (q: number, a: number): V3 => { const t = (a / n) * Math.PI * 2; return [x + Math.sin(t) * p[q]![0], p[q]![1], z + Math.cos(t) * p[q]![0]]; }, m = (q: number, a: number): V3 => { const t = (a / n) * Math.PI * 2, s = slope[q]!; return [Math.sin(t) * s[0], s[1], Math.cos(t) * s[0]]; }; this.tri(v(i, j), v(i, j + 1), v(i + 1, j + 1), k, m(i, j), m(i, j + 1), m(i + 1, j + 1)); this.tri(v(i, j), v(i + 1, j + 1), v(i + 1, j), k, m(i, j), m(i + 1, j + 1), m(i + 1, j)); }
  }
  /** Board with rounded long edges, along x. */
  slat(x: number, y: number, z: number, w: number, h: number, d: number, k: Rgb, tilt = 0) {
    const r = Math.min(h, d) * 0.3, pr: [number, number][] = [[-d / 2 + r, -h / 2], [d / 2 - r, -h / 2], [d / 2, -h / 2 + r], [d / 2, h / 2 - r], [d / 2 - r, h / 2], [-d / 2 + r, h / 2], [-d / 2, h / 2 - r], [-d / 2, -h / 2 + r]], c = Math.cos(tilt), s = Math.sin(tilt), P = (e: number, q: [number, number]): V3 => [x + e * w / 2, y + q[1] * c - q[0] * s, z + q[0] * c + q[1] * s], Q = (q: [number, number]): V3 => { const a = q[0] / d, b = q[1] / h, l = Math.hypot(a, b) || 1; return [0, (b * c - a * s) / l, (a * c + b * s) / l]; };
    for (let i = 0; i < 8; i++) { const a = pr[i]!, b = pr[(i + 1) % 8]!; this.tri(P(-1, a), P(-1, b), P(1, b), k, Q(a), Q(b), Q(b)); this.tri(P(-1, a), P(1, b), P(1, a), k, Q(a), Q(b), Q(a)); if (i > 0 && i < 7) { this.tri(P(1, pr[0]!), P(1, a), P(1, b), k); this.tri(P(-1, pr[0]!), P(-1, b), P(-1, a), k); } }
  }
  done(): KitData { return { mt: new Float32Array(this.mt), pos: new Float32Array(this.pos), nrm: new Float32Array(this.nrm), col: new Float32Array(this.col) }; }
}
