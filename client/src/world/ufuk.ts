/**
 * What a row of houses hides. Every wall that is closed from the ground up to some height (worked out beforehand from the real
 * models: buildings/duvar.ts) raises the horizon seen from the eye; whatever lies behind it and stays below it need not be drawn.
 * Walls with holes (arcades, the open car park, walk-in shops) are not in the list, so nothing is missing behind them.
 */
/**
 * The one switch for everything that is left out to save triangles: what houses hide, faces turned away, fine work far off, coarser cars and
 * trees. On since 28 December 2026, after comparing pictures in motion (docs/istekler/simge.md, bina G). After a change the production build
 * has to run again, because the walls are measured only when it is on.
 */
export const SAVING: boolean = true;
export const WALL = 5; // numbers per wall, in tenths of a metre: from, to, top; the outside lies on the right of from -> to seen from above, as in Frame
const BINS = 1024, TURN = Math.PI * 2, SHELLS = [6, 9, 13, 18, 25, 34, 46, 62, 84, 115, 155, 210], REACH = SHELLS.at(-1)!, CELL = 40, LOW = -1e9;
/** Angle in bins, good to a tenth of a bin; three times as fast as atan2, which this would spend most of its time in. */
const PER = BINS / TURN, bin = (z: number, x: number): number => { const a = Math.abs(x), b = Math.abs(z), t = a > b ? b / a : a / (b || 1e-9), s = t * t; let r = ((((0.0208351 * s - 0.085133) * s + 0.180141) * s - 0.3302995) * s + 0.999866) * t; if (b > a) r = Math.PI / 2 - r; if (x < 0) r = Math.PI - r; return (z < 0 ? -r : r) * PER; };

export class Horizon {
  /** Off: nothing is hidden (for comparing pictures). */
  on = SAVING;
  /** Houses without their finest work far off: the only part that changes the picture, by less than two pixels at a time. */
  fine = SAVING;
  /** Grows whenever the answers may have changed. */
  turn = 0;
  private readonly h = new Float32Array(SHELLS.length * BINS); private readonly from: Uint32Array; private readonly w: Float32Array; private readonly gx: number = 0; private readonly gz: number = 0; private readonly cols: number = 1; private readonly rows: number = 0; private x = 1e9; private y = 0; private z = 0;
  private static readonly dir = (() => { const d = new Float32Array(BINS * 2); for (let i = 0; i < BINS; i++) { const a = ((i + 0.5) / BINS) * TURN; d[i * 2] = Math.cos(a); d[i * 2 + 1] = Math.sin(a); } return d; })();
  constructor(q: Int16Array) {
    const n = q.length / WALL, cell = new Uint32Array(n); this.w = new Float32Array(n * 7); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < q.length; i += WALL) { x0 = Math.min(x0, q[i]!); x1 = Math.max(x1, q[i]!); z0 = Math.min(z0, q[i + 1]!); z1 = Math.max(z1, q[i + 1]!); }
    if (n) { this.gx = x0 / 10; this.gz = z0 / 10; this.cols = Math.floor((x1 - x0) / 10 / CELL) + 1; this.rows = Math.floor((z1 - z0) / 10 / CELL) + 1; } this.from = new Uint32Array(this.cols * this.rows + 1);
    for (let i = 0; i < n; i++) { const c = Math.floor((q[i * WALL + 1]! / 10 - this.gz) / CELL) * this.cols + Math.floor((q[i * WALL]! / 10 - this.gx) / CELL); cell[i] = c; this.from[c + 1]!++; } for (let c = 1; c < this.from.length; c++) this.from[c]! += this.from[c - 1]!;
    const at = this.from.slice(); for (let i = 0; i < n; i++) { const k = at[cell[i]!]!++ * 7, a = i * WALL, ax = q[a]! / 10, az = q[a + 1]! / 10, bx = q[a + 2]! / 10, bz = q[a + 3]! / 10, l = Math.hypot(bx - ax, bz - az) || 1; this.w.set([ax, az, bx, bz, q[a + 4]! / 10, -(bz - az) / l, (bx - ax) / l], k); }
  }

  /** The eye is here now. */
  look(x: number, y: number, z: number): void {
    if (!this.on) return;
    if (Math.abs(x - this.x) + Math.abs(z - this.z) + Math.abs(y - this.y) < 0.25) return; this.x = x; this.y = y; this.z = z; this.turn++;
    const { h, w, from, cols } = this, dir = Horizon.dir; h.fill(LOW); const i0 = Math.max(0, Math.floor((x - REACH - this.gx) / CELL)), i1 = Math.min(cols - 1, Math.floor((x + REACH - this.gx) / CELL)), j0 = Math.max(0, Math.floor((z - REACH - this.gz) / CELL)), j1 = Math.min(this.rows - 1, Math.floor((z + REACH - this.gz) / CELL)); if (i1 < i0) return;
    for (let j = j0; j <= j1; j++) for (let q = from[j * cols + i0]! * 7, e1 = from[j * cols + i1 + 1]! * 7; q < e1; q += 7) {
      const ax = w[q]! - x, az = w[q + 1]! - z, nx = w[q + 5]!, nz = w[q + 6]!, near = -(ax * nx + az * nz); if (near < 0.4 || near > REACH) continue; // seen from behind, or the eye all but touches it
      const bx = w[q + 2]! - x, bz = w[q + 3]! - z, far = Math.sqrt(Math.max(ax * ax + az * az, bx * bx + bz * bz)); if (far > REACH) continue; let s = 0; while (SHELLS[s]! < far) s++;
      const up = (w[q + 4]! - y) / near; let a0 = bin(az, ax), d = bin(bz, bx) - a0; if (d > BINS / 2) d -= BINS; else if (d < -BINS / 2) d += BINS; if (d < 0) { a0 += d; d = -d; }
      for (let n = Math.ceil(a0 - 0.55), n1 = Math.floor(a0 + d - 0.45), row = s * BINS; n <= n1; n++) { const k = n & (BINS - 1), e = -up * (dir[k * 2]! * nx + dir[k * 2 + 1]! * nz); if (e > h[row + k]!) h[row + k] = e; }
    }
    for (let i = BINS; i < h.length; i++) if (h[i - BINS]! > h[i]!) h[i] = h[i - BINS]!;
  }

  /** Is this upright box, up to `top`, completely out of sight? */
  hides(x0: number, z0: number, x1: number, z1: number, top: number): boolean {
    if (!this.on) return false; const ax = x0 - this.x, bx = x1 - this.x, az = z0 - this.z, bz = z1 - this.z, dx = Math.max(ax, 0, -bx), dz = Math.max(az, 0, -bz), near = Math.hypot(dx, dz); if (near < SHELLS[0]!) return false;
    let s = SHELLS.length - 1; while (SHELLS[s]! > near) s--; const up = top - this.y, e = up / (up > 0 ? near : Math.hypot(Math.max(-ax, bx), Math.max(-az, bz))) + 1e-3;
    const mid = bin((az + bz) / 2, (ax + bx) / 2); let lo = 0, hi = 0; for (let k = 0; k < 4; k++) { let a = bin(k & 1 ? az : bz, k & 2 ? ax : bx) - mid; if (a > BINS / 2) a -= BINS; else if (a < -BINS / 2) a += BINS; if (a < lo) lo = a; if (a > hi) hi = a; }
    for (let row = s * BINS, n = Math.floor(mid + lo - 0.6), n1 = Math.ceil(mid + hi - 0.4); n <= n1; n++) if (this.h[row + (n & (BINS - 1))]! < e) return false;
    return true;
  }
  /** The same for something round. */
  hidesAt(x: number, z: number, r: number, top: number): boolean { return this.hides(x - r, z - r, x + r, z + r, top); }
}
