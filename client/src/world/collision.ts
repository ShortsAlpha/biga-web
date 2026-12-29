import { bbox, clamp } from './geo';
import type { Surface } from './surface';

/**
 * Solid things on a 10 m grid: footprints and other closed outlines, posts (circles) and thin walls, each with a height range.
 *
 * All of the town is known from the start, but only by the blocks of 40 m a thing touches. The two things that take long, dealing a
 * block out to its cells and asking the ground how high it stands there, are done when somebody asks about the place, whoever it is:
 * every question goes through `near`. So nobody can come to a wall that is not there yet, and nothing has to be caught up with later.
 */
export interface Hit { x: number; z: number; hit: boolean; nx: number; nz: number }
const CS = 10, SIDE = 4; // cells to a block, each way
/** The ground under the first corner decides; `y0` and `y1` are metres from there, or heights if `fixed` says so (1: `y0`, 2: `y1`); 4: it counts even if nothing is left between them. */
export interface Footing { at: (x: number, z: number) => number; fixed: number }
interface Poly { p: ArrayLike<number>; y0: number; y1: number; bb: [number, number, number, number]; on: Footing | null }
/** What touches it, in the order of filing; the first `n` are dealt out to the cells, which keep that order. */
interface Block { ids: number[]; n: number; cells: (number[] | undefined)[] }

export class Collision {
  private readonly polys: Poly[] = [];
  private readonly posts: number[] = [];  // x, z, r, y0, y1
  private readonly walls: number[] = [];  // ax, az, bx, bz, y0, y1
  private readonly blocks = new Map<number, Block>(); // ids: number * 3 + kind
  private readonly mark: Uint32Array[] = [new Uint32Array(0), new Uint32Array(0), new Uint32Array(0)];
  private stamp = 0;
  constructor(private readonly s: Surface) {}

  private put(b: readonly [number, number, number, number], id: number) {
    for (let i = Math.floor(b[0] / CS) >> 2, e = Math.floor(b[2] / CS) >> 2; i <= e; i++) for (let j = Math.floor(b[1] / CS) >> 2, f = Math.floor(b[3] / CS) >> 2; j <= f; j++) { const k = i * 65537 + j, a = this.blocks.get(k); if (a) a.ids.push(id); else this.blocks.set(k, { ids: [id], n: 0, cells: [] }); }
  }
  /** The box a thing was filed with. */
  private box4(id: number): readonly [number, number, number, number] {
    const kind = id % 3, i = (id - kind) / 3; if (!kind) return this.polys[i]!.bb;
    if (kind === 1) { const q = this.posts, o = i * 5, x = q[o]!, z = q[o + 1]!, r = q[o + 2]!; return [x - r, z - r, x + r, z + r]; }
    const q = this.walls, o = i * 6, ax = q[o]!, az = q[o + 1]!, bx = q[o + 2]!, bz = q[o + 3]!; return [Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)];
  }
  private deal(B: Block, bi: number, bj: number) {
    for (; B.n < B.ids.length; B.n++) {
      const id = B.ids[B.n]!, b = this.box4(id);
      for (let i = Math.max(Math.floor(b[0] / CS), bi * SIDE), e = Math.min(Math.floor(b[2] / CS), bi * SIDE + SIDE - 1); i <= e; i++) for (let j = Math.max(Math.floor(b[1] / CS), bj * SIDE), f = Math.min(Math.floor(b[3] / CS), bj * SIDE + SIDE - 1); j <= f; j++) (B.cells[(i & 3) * SIDE + (j & 3)] ??= []).push(id);
    }
  }
  private stand(g: Poly) {
    const { at, fixed } = g.on!, y = at(g.p[0]!, g.p[1]!); g.on = null; if (!(fixed & 1)) g.y0 += y; if (!(fixed & 2)) g.y1 += y;
    if (!(fixed & 4) && !(g.y1 > g.y0)) (g.y0 = Infinity), (g.y1 = -Infinity); // nothing of it is left
  }
  poly(p: ArrayLike<number>, y0: number, y1: number, on: Footing | null = null) { if (p.length < 6) return; const bb = bbox(p); this.put(bb, (this.polys.push({ p, y0, y1, bb, on }) - 1) * 3); }
  post(x: number, z: number, r: number, y0: number, y1: number) { this.put([x - r, z - r, x + r, z + r], (this.posts.push(x, z, r, y0, y1) / 5 - 1) * 3 + 1); }
  wall(ax: number, az: number, bx: number, bz: number, y0: number, y1: number) { this.put([Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz)], (this.walls.push(ax, az, bx, bz, y0, y1) / 6 - 1) * 3 + 2); }
  /** Oriented box: half width across, half length along the heading. */
  box(x: number, z: number, yaw: number, hw: number, hl: number, y0: number, y1: number) { const fx = -Math.sin(yaw) * hl, fz = -Math.cos(yaw) * hl, rx = Math.cos(yaw) * hw, rz = -Math.sin(yaw) * hw; this.poly([x + fx + rx, z + fz + rz, x + fx - rx, z + fz - rz, x - fx - rx, z - fz - rz, x - fx + rx, z - fz + rz], y0, y1); }

  /** Everything in the squares a box touches, once each. */
  private near(x0: number, z0: number, x1: number, z1: number, out: number[]) {
    out.length = 0; const n = [this.polys.length, this.posts.length / 5, this.walls.length / 6]; for (let k = 0; k < 3; k++) if (this.mark[k]!.length < n[k]!) this.mark[k] = new Uint32Array(n[k]! + 256);
    this.stamp++;
    for (let i = Math.floor(x0 / CS), e = Math.floor(x1 / CS); i <= e; i++) for (let j = Math.floor(z0 / CS), f = Math.floor(z1 / CS); j <= f; j++) { const bi = i >> 2, bj = j >> 2, B = this.blocks.get(bi * 65537 + bj); if (!B) continue; if (B.n < B.ids.length) this.deal(B, bi, bj); const a = B.cells[(i & 3) * SIDE + (j & 3)]; if (a) for (const id of a) { const k = id % 3, q = (id - k) / 3; if (this.mark[k]![q] !== this.stamp) { this.mark[k]![q] = this.stamp; out.push(id); } } }
    return out;
  }
  private readonly list: number[] = [];

  /** Moves a circle standing at height y out of everything solid. The normal points away from the deepest contact. */
  collide(x: number, z: number, r: number, y: number): Hit {
    let hit = false, nx = 0, nz = 0, deep = 0; const push = (ax: number, az: number, d: number) => { x += ax * d; z += az * d; hit = true; if (d > deep) { deep = d; nx = ax; nz = az; } };
    const head = y + 1.6, feet = y + 0.35; // steps and kerbs are no obstacle
    for (let it = 0; it < 5; it++) {
      let moved = false;
      for (const id of this.near(x - r, z - r, x + r, z + r, this.list)) {
        const kind = id % 3, i = (id - kind) / 3;
        if (kind === 1) {
          const o = i * 5, q = this.posts; if (head < q[o + 3]! || feet > q[o + 4]!) continue; const dx = x - q[o]!, dz = z - q[o + 1]!, d = Math.hypot(dx, dz), m = r + q[o + 2]! - d;
          if (m > 1e-4) { if (d > 1e-6) push(dx / d, dz / d, m); else push(1, 0, m); moved = true; }
        } else if (kind === 2) {
          const o = i * 6, q = this.walls; if (head < q[o + 4]! || feet > q[o + 5]!) continue; const ex = q[o + 2]! - q[o]!, ez = q[o + 3]! - q[o + 1]!, t = clamp(((x - q[o]!) * ex + (z - q[o + 1]!) * ez) / (ex * ex + ez * ez || 1), 0, 1), dx = x - q[o]! - ex * t, dz = z - q[o + 1]! - ez * t, d = Math.hypot(dx, dz), m = r + 0.12 - d;
          if (m > 1e-4) { if (d > 1e-6) push(dx / d, dz / d, m); else { const l = Math.hypot(ex, ez) || 1; push(-ez / l, ex / l, m); } moved = true; }
        } else {
          const g = this.polys[i]!; if (x < g.bb[0] - r || x > g.bb[2] + r || z < g.bb[1] - r || z > g.bb[3] + r) continue; if (g.on) this.stand(g); if (head < g.y0 || feet > g.y1) continue;
          const p = g.p; let best = Infinity, qx = 0, qz = 0, ex = 0, ez = 0, inside = false;
          for (let a = 0, n = p.length, b = n - 2; a < n; b = a, a += 2) {
            const ax = p[b]!, az = p[b + 1]!, bx = p[a]!, bz = p[a + 1]!; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
            const vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1), 0, 1), cx = ax + vx * t, cz = az + vz * t, d = (x - cx) ** 2 + (z - cz) ** 2; if (d < best) { best = d; qx = cx; qz = cz; ex = vx; ez = vz; }
          }
          const d = Math.sqrt(best); if (!inside && d >= r - 1e-4) continue; let ax: number, az: number;
          if (d > 1e-5) { ax = (x - qx) / d; az = (z - qz) / d; if (inside) { ax = -ax; az = -az; } } else { const l = Math.hypot(ex, ez) || 1; let area = 0; for (let a = 0, n = p.length, b = n - 2; a < n; b = a, a += 2) area += p[b]! * p[a + 1]! - p[a]! * p[b + 1]!; const w = area > 0 ? 1 : -1; ax = (ez / l) * w; az = (-ex / l) * w; }
          push(ax, az, inside ? d + r : r - d); moved = true;
        }
      }
      if (!moved) break;
    }
    return { x, z, hit, nx, nz };
  }

  /** Share of the way a camera can go from `a` towards `b` before a wall, a bridge deck or the ground is in between. */
  clearance(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz); if (L < 1e-4) return 1; let t = 1;
    for (const id of this.near(Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z), this.list)) {
      if (id % 3) continue; const g = this.polys[id / 3]!, p = g.p; if (g.on) this.stand(g); if (g.y1 - g.y0 < 2.2) continue; // cars and benches do not stop the camera
      for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) {
        const ex = p[i]! - p[j]!, ez = p[i + 1]! - p[j + 1]!, d = dx * ez - dz * ex; if (Math.abs(d) < 1e-9) continue;
        const wx = p[j]! - a.x, wz = p[j + 1]! - a.z, u = (wx * ez - wz * ex) / d, v = (wx * dz - wz * dx) / d; if (u < 0 || u >= t || v < 0 || v > 1) continue; const y = a.y + dy * u; if (y > g.y0 && y < g.y1) t = u;
      }
      if (dy < 0 && a.y > g.y1 && b.y < g.y1) { const u = (g.y1 - a.y) / dy, x = a.x + dx * u, z = a.z + dz * u; if (u < t && inside(x, z, p)) t = u; } // down onto a roof
      if (dy > 0 && a.y < g.y0 && b.y > g.y0) { const u = (g.y0 - a.y) / dy, x = a.x + dx * u, z = a.z + dz * u; if (u < t && inside(x, z, p)) t = u; } // up into what hangs over a passage
    }
    const near = [...new Set([...this.s.decksAt(a.x, a.z), ...this.s.decksAt(b.x, b.z)])], n = Math.max(2, Math.ceil(L / 0.6)); let under: boolean[] | null = null;
    for (let i = 0; i <= n; i++) {
      const u = i / n; if (u > t) break; const x = a.x + dx * u, y = a.y + dy * u, z = a.z + dz * u, now: boolean[] = [];
      for (const d of near) { const q = this.s.onDeck(d, x, z); now.push(!!q && y < q.y); }
      if (i && under && near.some((d, k) => { const q = this.s.onDeck(d, x, z); return q && (now[k] !== under![k] && this.s.onDeck(d, a.x + dx * ((i - 1) / n), a.z + dz * ((i - 1) / n)) !== null || (y < q.y + 0.1 && y > q.y - d.thick - 0.1)); })) { t = Math.min(t, (i - 1) / n); break; }
      under = now;
      if (y < this.s.groundAt(x, z, y - 0.2) + 0.12 && i) { t = Math.min(t, (i - 1) / n); break; }
    }
    return t >= 1 ? 1 : clamp(t - 0.2 / L, 0, 1);
  }
}
function inside(x: number, z: number, p: ArrayLike<number>) { let c = false; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) if (p[i + 1]! > z !== p[j + 1]! > z && x < ((p[j]! - p[i]!) * (z - p[i + 1]!)) / (p[j + 1]! - p[i + 1]!) + p[i]!) c = !c; return c; }
