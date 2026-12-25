import * as THREE from 'three';
import type { Cell } from './atlas';
import type { Block } from './bake';
import type { Shell } from './solids';

/** Materials of the pbr set used here come first (`LAYERS`), then what the shader makes up itself. */
export const LAYERS = ['ahsap', 'siva', 'mermer', 'tente', 'sac', 'kesme_tas'] as const;
export const L = { ahsap: 0, siva: 1, mermer: 2, kumas: 3, sac: 4, tas: 5, resim: 20, duz: 21, tane: 22, isik: 23, maden: 24, fayans: 25, mozaik: 26, cam: 27, naylon: 28 } as const;
export interface Mat { l: number; c: THREE.Color; r?: number; /** Glow, 0..1. */ e?: number }
const seen = new Map<string, THREE.Color>();
export const col = (hex: string) => { let c = seen.get(hex); if (!c) seen.set(hex, (c = new THREE.Color(hex))); return c; };
export const mat = (l: keyof typeof L, hex: string, r = 0.6, e = 0): Mat => ({ l: L[l], c: col(hex), r, e });

type V3 = [number, number, number];
export type { Block } from './bake';


/** Growing arrays for one mesh. */
export class Buf {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; lay: number[] = []; /** -1: light is worked out at the corner, else number of the item. */ item: number[] = []; idx: number[] = [];
  get tris() { return this.idx.length / 3; }
}
export class Kit {
  /** Seen from inside with the room's light: opaque, then see-through; `out` stands in daylight. */
  readonly solid = new Buf(); readonly clear = new Buf(); readonly out = new Buf(); readonly far = new Buf(); readonly glass = new Buf();
  readonly blocks: Block[] = []; readonly items: number[] = []; // x, y, z of every item
  private o: V3 = [0, 0, 0]; private c = 1; private s = 0; private item = -1;
  buf: Buf = this.solid;
  constructor(readonly shell: Shell, readonly cells: Readonly<Record<string, Cell>>, readonly outer: Readonly<Record<string, Cell>>, readonly rnd: () => number) {}
  r(a: number, b: number) { return a + (b - a) * this.rnd(); }
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.rnd() * a.length)]!; }

  /** Local coordinates: x right, y up, z towards the viewer of something that looks along +z when yaw is 0. `y` is over the floor there. */
  at(x: number, y: number, z: number, yaw: number, f: () => void, abs = false): void {
    const keep = [this.o, this.c, this.s] as const, wx = keep[0][0] + x * keep[1] + z * keep[2], wz = keep[0][2] - x * keep[2] + z * keep[1], turn = Math.atan2(keep[2], keep[1]) + yaw, root = keep[0][0] === 0 && keep[0][2] === 0;
    this.o = [wx, root ? (abs ? 0 : this.shell.near(wx, wz)) + y : keep[0][1] + y, wz]; this.c = Math.cos(turn); this.s = Math.sin(turn); f(); [this.o, this.c, this.s] = keep;
  }
  /** Small thing: gets one light for all its corners, taken `y` over its origin. */
  one(y: number, f: () => void): void { const k = this.item; if (k < 0) this.item = this.items.push(this.o[0], this.o[1] + y, this.o[2]) / 3 - 1; f(); this.item = k; }
  world(x: number, y: number, z: number): V3 { return [this.o[0] + x * this.c + z * this.s, this.o[1] + y, this.o[2] - x * this.s + z * this.c]; }
  /** Throws shade, and with `solid` also stands in the way. */
  block(x: number, z: number, sx: number, sz: number, y0: number, y1: number, solid = false): void {
    const w = this.world(x, 0, z); this.blocks.push({ x: w[0], z: w[2], hx: sx / 2, hz: sz / 2, c: this.c, s: this.s, y0: w[1] + y0, y1: w[1] + y1 });
    if (solid) this.shell.add([[-1, -1], [-1, 1], [1, 1], [1, -1]].flatMap(([a, b]) => { const q = this.world(x + (a! * sx) / 2, 0, z + (b! * sz) / 2); return [q[0], q[2]]; }), y1);
  }

  vert(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, m: Mat, k = 1): number {
    const b = this.buf, w = this.world(x, y, z), c = m.c; b.pos.push(w[0], w[1], w[2]); b.nor.push(nx * this.c + nz * this.s, ny, -nx * this.s + nz * this.c); b.uv.push(u, v);
    b.col.push(Math.min(1, c.r * k), Math.min(1, c.g * k), Math.min(1, c.b * k)); b.lay.push(m.l, m.r ?? 0.6, m.e ?? 0); b.item.push(this.item); return b.pos.length / 3 - 1;
  }
  tri(a: number, b: number, c: number) { this.buf.idx.push(a, b, c); }
  /** Four corners, counter-clockwise from the front; uv as given or in metres. */
  quad(a: V3, b: V3, c: V3, d: V3, m: Mat, uv?: readonly number[], shade: readonly number[] = [1, 1, 1, 1]): void {
    const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v: V3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], w: V3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], cross = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    let n = cross(u, v); if (Math.hypot(...n) < 1e-9) n = cross(u, w); if (Math.hypot(...n) < 1e-9) n = cross(w, v); const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l]; // corners may fall together: triangles
    const lu = Math.hypot(...u), lv = Math.hypot(...v), t = uv ?? [0, 0, lu, 0, lu, lv, 0, lv], i = [a, b, c, d].map((p, k) => this.vert(p[0], p[1], p[2], n[0], n[1], n[2], t[k * 2]!, t[k * 2 + 1]!, m, shade[k])); this.tri(i[0]!, i[1]!, i[2]!); this.tri(i[0]!, i[2]!, i[3]!);
  }
  /** Large flat piece cut into squares of at most `step`, for the light. */
  sheet(a: V3, b: V3, d: V3, m: Mat, step: number): void {
    const u: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v: V3 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], lu = Math.hypot(...u), lv = Math.hypot(...v), nu = Math.max(1, Math.ceil(lu / step)), nv = Math.max(1, Math.ceil(lv / step));
    let n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l]; const base = this.buf.pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = i / nu, q = j / nv; this.vert(a[0] + u[0] * p + v[0] * q, a[1] + u[1] * p + v[1] * q, a[2] + u[2] * p + v[2] * q, n[0], n[1], n[2], p * lu, q * lv, m); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * (nu + 1) + i; this.tri(k, k + 1, k + nu + 2); this.tri(k, k + nu + 2, k + nu + 1); }
  }
  /** Box by centre and size; `skip` names faces left out: l r b(ottom) t(op) f(ront, +z) k (back). */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, m: Mat, skip = ''): void {
    const a = x - sx / 2, b = x + sx / 2, c = y - sy / 2, d = y + sy / 2, e = z - sz / 2, f = z + sz / 2;
    if (!skip.includes('f')) this.quad([a, c, f], [b, c, f], [b, d, f], [a, d, f], m); if (!skip.includes('k')) this.quad([b, c, e], [a, c, e], [a, d, e], [b, d, e], m);
    if (!skip.includes('l')) this.quad([a, c, e], [a, c, f], [a, d, f], [a, d, e], m); if (!skip.includes('r')) this.quad([b, c, f], [b, c, e], [b, d, e], [b, d, f], m);
    if (!skip.includes('t')) this.quad([a, d, f], [b, d, f], [b, d, e], [a, d, e], m); if (!skip.includes('b')) this.quad([a, c, e], [b, c, e], [b, c, f], [a, c, f], m);
  }
  /** Picture from the atlas on a quad; `m.c` tints it. */
  pic(cell: string, a: V3, b: V3, c: V3, d: V3, tint = '#ffffff', r = 0.5, e = 0): void { const q = (this.buf === this.out || this.buf === this.far ? this.outer : this.cells)[cell]; if (!q) throw new Error(`Atlasta yok: ${cell}`); this.quad(a, b, c, d, { l: L.resim, c: col(tint), r, e }, [q[0], q[3], q[2], q[3], q[2], q[1], q[0], q[1]]); }
  /** Upright picture that looks along +z. */
  sign(cell: string, x: number, y: number, z: number, w: number, h: number, tint?: string, r?: number, e?: number): void { this.pic(cell, [x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], tint, r, e); }
  /** Box with a picture in front and the plain colour elsewhere: packets, cartons. */
  pack(cell: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, side: string, tint = '#ffffff', skip = 'bkf'): void { this.box(x, y, z, sx, sy, sz, mat('duz', side, 0.55), skip); this.sign(cell, x, y, z + sz / 2, sx, sy, tint, 0.45); }
  /** Turned piece: profile of radius and height from the bottom up. */
  lathe(x: number, y: number, z: number, prof: readonly (readonly [number, number])[], n: number, m: Mat, o: { sx?: number; from?: number; to?: number } = {}): void {
    const from = o.from ?? 0, to = o.to ?? Math.PI * 2, base = this.buf.pos.length / 3, w = n + 1; let v = 0;
    prof.forEach(([r, h], j) => {
      const p = prof[Math.max(0, j - 1)]!, q = prof[Math.min(prof.length - 1, j + 1)]!, dr = q[0] - p[0], dh = q[1] - p[1], l = Math.hypot(dr, dh) || 1; if (j) v += Math.hypot(r - prof[j - 1]![0], h - prof[j - 1]![1]);
      for (let i = 0; i <= n; i++) { const a = from + ((to - from) * i) / n, ca = Math.cos(a), sa = Math.sin(a); this.vert(x + ca * r * (o.sx ?? 1), y + h, z - sa * r, (ca * dh) / l, -dr / l, (-sa * dh) / l, (a * Math.max(r, 0.05)), v, m); }
    });
    for (let j = 0; j + 1 < prof.length; j++) for (let i = 0; i < n; i++) { const k = base + j * w + i; this.tri(k, k + 1, k + w + 1); this.tri(k, k + w + 1, k + w); }
  }
  /** Straight round bar. */
  rod(a: V3, b: V3, r: number, n: number, m: Mat, r2 = r): void {
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, t: V3 = [d[0] / l, d[1] / l, d[2] / l], h: V3 = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u: V3 = [t[1] * h[2] - t[2] * h[1], t[2] * h[0] - t[0] * h[2], t[0] * h[1] - t[1] * h[0]]; const q = Math.hypot(...u); u = [u[0] / q, u[1] / q, u[2] / q]; const v: V3 = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], base = this.buf.pos.length / 3;
    for (const [p, R, k] of [[a, r, 0], [b, r2, l]] as const) for (let i = 0; i <= n; i++) { const g = (i / n) * Math.PI * 2, c = Math.cos(g), s = Math.sin(g), x = u[0] * c + v[0] * s, y = u[1] * c + v[1] * s, z = u[2] * c + v[2] * s; this.vert(p[0] + x * R, p[1] + y * R, p[2] + z * R, x, y, z, g * R, k, m); }
    for (let i = 0; i < n; i++) { const k = base + i; this.tri(k, k + 1, k + n + 2); this.tri(k, k + n + 2, k + n + 1); }
  }
  /** Lumpy ball: bags, bundles, heaps. `f` scales the radius by direction. */
  blob(x: number, y: number, z: number, rx: number, ry: number, rz: number, n: number, m: Mat, f: (a: number, t: number) => number = () => 1, t0 = 0, t1 = Math.PI): void {
    const rows = Math.max(3, Math.round(n * 0.6)), base = this.buf.pos.length / 3;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) { const t = t0 + ((t1 - t0) * j) / rows, a = ((i % n) / n) * Math.PI * 2, k = f(a, t), s = Math.sin(t), c = Math.cos(t), nx = (Math.cos(a) * s) / rx, ny = c / ry, nz = (Math.sin(a) * s) / rz, l = Math.hypot(nx, ny, nz) || 1; this.vert(x + Math.cos(a) * s * rx * k, y + c * ry * k, z + Math.sin(a) * s * rz * k, nx / l, ny / l, nz / l, (i / n) * 3, (j / rows) * 2, m); }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const k = base + j * (n + 1) + i; this.tri(k, k + n + 2, k + n + 1); this.tri(k, k + 1, k + n + 2); }
  }
}
