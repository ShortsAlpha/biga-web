import type { Road } from '@shared/world';
import { ENTRANCES } from './entrances';
import { clamp, Grid, lineAt, lineLen } from './geo';
import { JUNCTIONS, measure } from './kavsak';
import { OPEN_SPACE } from './carsi';
import { HB_CROSSING } from './hamdibey';
import { STONE_CROSSINGS } from './isiklar';
import { CROSSINGS, inHead } from './kibris';
import { CORE_STREETS, ROUNDABOUTS, YELLOW_KERBS } from './places';
import { TEKEL_NO_ZEBRA } from './tekel';
import type { Surface } from './surface';
/** No painted stripes here: open junctions without any, and places that have their crossing of pale stone. x, z, metres. */
const UNPAINTED: [number, number, number][] = [...OPEN_SPACE.map((q): [number, number, number] => [q.at[0], q.at[1], 17]), ...STONE_CROSSINGS.map((p): [number, number, number] => [(p[0]! + p[4]!) / 2, (p[1]! + p[5]!) / 2, 12]), [-478, -650, 26]]; // the last: round the island of Hamdibey there is only the one before the land registry

/** How high kerbs stand: by street, lowered where one crosses or drives in; and how high the strips and islands in the middle of the road are. Metres. */
export const KERB = 0.16;          // ordinary street
export const KERB_MAIN = 0.19;     // avenues and the shopping streets
export const KERB_LOW = 0.025;     // crossings, gates, squares
export const PLAZA_RUN = 2.5;      // a sidewalk comes down to a square over this length
const FLUSH = 0.05;                // industrial estate: hardly a step (docs/gezi/sanayi.md)
/** Green strips of dual carriageways, stone strips in town, and the junction's islands by the paint on their kerb (data/ref/kavsak). */
export const CAST = 0.3; // edges higher than this are one wall of concrete, not kerb stones
export const MEDIAN = 0.22, MEDIAN_TOWN = 0.2, ISLE = { mavi: 0.25, sari: 0.22, gri: 0.45 } as const, ROUND = 0.25;

export function kerbOf(r: Road, core: boolean, flush: boolean): number {
  if (r.cls === 'living_street') return KERB_LOW; if (flush) return FLUSH;
  if (core || /^(trunk|primary|secondary)/.test(r.cls) || YELLOW_KERBS.includes(r.name ?? '') || CORE_STREETS.includes(r.name ?? '')) return KERB_MAIN;
  return /^tertiary/.test(r.cls) && r.name ? 0.18 : KERB;
}

interface Node { x: number; z: number; r: number; main: boolean }
interface Zebra { x: number; z: number; dx: number; dz: number; w: number }
const CHUNK = 250;

/** Where streets meet and where zebras lie. */
export class Crossings {
  private readonly junctions: Node[] = []; private readonly jgrid = new Grid(40);
  readonly zebras: Zebra[] = []; readonly zgrid = new Grid(CHUNK);

  constructor(private readonly s: Surface) {
    const at = new Map<string, { x: number; z: number; arms: { r: Road; end: boolean; dir: 1 | -1; k: number }[] }>();
    for (const r of this.s.data.roads) if (r.car) for (let k = 0; k < r.p.length; k += 2) {
      const key = r.p[k]!.toFixed(1) + ',' + r.p[k + 1]!.toFixed(1); let q = at.get(key); if (!q) at.set(key, (q = { x: r.p[k]!, z: r.p[k + 1]!, arms: [] }));
      if (k > 0) q.arms.push({ r, end: k === r.p.length - 2, dir: -1, k }); if (k < r.p.length - 2) q.arms.push({ r, end: k === 0, dir: 1, k });
    }
    const big = (r: Road) => /^(primary|secondary|tertiary)$/.test(r.cls);
    for (const q of at.values()) {
      if (q.arms.length < 3) continue;
      const rad = Math.max(...q.arms.map((a) => a.r.w / 2)), main = q.arms.filter((a) => big(a.r)).length >= 2;
      this.jgrid.add(q.x - rad - 8, q.z - rad - 8, q.x + rad + 8, q.z + rad + 8, this.junctions.push({ x: q.x, z: q.z, r: rad, main }) - 1);
    }
    for (const q of at.values()) {
      if (q.arms.length < 3 || JUNCTIONS.some((j) => Math.hypot(q.x - j.x, q.z - j.z) < j.reach && measure(j, q.x, q.z).out < 4)) continue; const town = this.s.density(q.x, q.z) > 0.2, bigs = q.arms.filter((a) => big(a.r)).length;
      for (const a of q.arms) {
        const r = a.r; if (r.bridge || r.surface === 'dirt' || r.w < 5 || !(big(r) ? town || bigs > 2 : town && r.sidewalk > 1 && bigs > 0 && r.w > 5.5)) continue;
        const others = Math.max(...q.arms.filter((o) => o.r !== r).map((o) => o.r.w / 2), 2.5), s = others + 2.8; // clear of the crossing street
        const line = a.dir === 1 ? r.p.slice(a.k) : rev(r.p.slice(0, a.k + 2)); if (lineLen(line) < s + 9) continue;
        const [x, z, dx, dz] = lineAt(line, s);
        if (inHead(x, z, r.name) || ROUNDABOUTS.some((o) => Math.hypot(o.x - x, o.z - z) < o.R + 12)) continue; // no stripes there
        if (TEKEL_NO_ZEBRA(x, z) || this.zebras.some((o) => Math.hypot(o.x - x, o.z - z) < 14)) continue;
        if (UNPAINTED.some((o) => Math.hypot(o[0] - x, o[1] - z) < o[2])) continue;
        if (this.junctionNear(x, z, 1.5) || this.s.roadAt(x + dz * (r.w / 2 + 0.5), z - dx * (r.w / 2 + 0.5)).c < 0 || this.s.roadAt(x - dz * (r.w / 2 + 0.5), z + dx * (r.w / 2 + 0.5)).c < 0) continue;
        this.zgrid.add(x, z, x, z, this.zebras.push({ x, z, dx, dz, w: r.w }) - 1);
      }
    } this.known();
  }
  /** One crossing of the square of Hamdibey is known from the pictures. */
  private known() { const [x, z, ex, ez, w] = HB_CROSSING; this.zgrid.add(x, z, x, z, this.zebras.push({ x, z, dx: -ez, dz: ex, w }) - 1); }
  junctionNear(x: number, z: number, m: number) { for (const k of this.jgrid.at(x, z)) { const j = this.junctions[k]!; if (Math.hypot(x - j.x, z - j.z) < j.r + m) return true; } return false; }
  /** Is this zebra painted? Not on squares and roundabouts. */
  drawn(c: Zebra) { return this.s.near(c.x, c.z).pl >= 0 && !ROUNDABOUTS.some((q) => Math.hypot(q.x - c.x, q.z - c.z) < q.R - 1); }
}
const rev = (p: number[]) => { const o: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i]!, p[i + 1]!); return o; };

/**
 * Lowered pieces of sidewalk, seven numbers each: x, z on the kerb, direction into the sidewalk, half width of the low part, length of
 * the sloping sides along the kerb, depth of the slope into the sidewalk. Every piece is made of three planes, so that the drawn ground and the one walked on are the same.
 */
export const RAMP = 7, FRONT = 0.7; // drawn on a little over the edge, whatever its bend
export function findRamps(s: Surface): Float32Array {
  const o: number[] = [];
  const put = (x: number, z: number, w: number, fl: number) => {
    // straight away from the street, onto its edge
    let nx = 0, nz = 0; for (let k = 0; k < 4; k++) { const e = 0.3, gx = s.near(x + e, z).c - s.near(x - e, z).c, gz = s.near(x, z + e).c - s.near(x, z - e).c, l = Math.hypot(gx, gz); if (l < 0.2) return; nx = gx / l; nz = gz / l; const c = s.near(x, z).c; if (Math.abs(c) > 3) return; x -= nx * c; z -= nz * c; if (Math.abs(c) < 0.01) break; }
    const n = s.near(x + nx * 0.2, z + nz * 0.2); if (n.s > -0.25 || n.c < 0.05 || s.medianH(x + nx * 0.2, z + nz * 0.2)) return;
    let d = 0.3; while (d < 1.5 && s.near(x + nx * d, z + nz * d).s < -0.12) d += 0.05; if (d < 0.45) return; const hw = w / 2;
    for (const g of [-1, 1]) { const q = s.near(x - nz * g * hw + nx * 0.3, z + nx * g * hw + nz * 0.3); if (q.c < 0.05 || q.c > 0.75 || q.s > 0) return; } // round a corner or past the sidewalk's end
    for (let i = 0; i < o.length; i += RAMP) if (Math.hypot(o[i]! - x, o[i + 1]! - z) < hw + fl + o[i + 4]! + o[i + 5]! + 0.1) return;
    o.push(x, z, nx, nz, hw, fl, Math.min(1.3, d));
  };
  for (const p of CROSSINGS) for (const e of [0, 4]) { const mx = (p[e]! + p[e + 2]!) / 2, mz = (p[e + 1]! + p[e + 3]!) / 2; const narrow = Math.hypot(p[0]! - p[2]!, p[1]! - p[3]!) < 4; put(mx, mz, narrow ? 2 : 4, narrow ? 0.5 : 0.8); }
  const c = s.crossings; for (const z of c.zebras) if (c.drawn(z)) for (const g of [-1, 1]) put(z.x - z.dz * (z.w / 2) * g, z.z + z.dx * (z.w / 2) * g, 2.8, 0.7);
  for (let i = 0; i < ENTRANCES.length; i += 3) put(ENTRANCES[i]! / 10, ENTRANCES[i + 1]! / 10, ENTRANCES[i + 2]! / 10, 0.5);
  return Float32Array.from(o);
}
/** 0 where the kerb is lowered, 1 where it has its full height. */
export function rampAt(f: Float32Array, k: number, x: number, z: number): number {
  const o = k * RAMP, dx = x - f[o]!, dz = z - f[o + 1]!, d = dx * f[o + 2]! + dz * f[o + 3]!, a = Math.abs(dz * f[o + 2]! - dx * f[o + 3]!), hw = f[o + 4]!, fl = f[o + 5]!;
  return d < -FRONT || a > hw + fl ? 1 : clamp(Math.max(0, a - hw) / fl + Math.max(0, d) / f[o + 6]!, 0, 1);
}
/** Outlines of its planes: the low part, then the two sides. */
export function rampShapes(f: Float32Array, k: number): [number[], number[], number[]] {
  const o = k * RAMP, [x, z, nx, nz, hw, fl, d] = f.subarray(o, o + RAMP) as unknown as [number, number, number, number, number, number, number], p = (a: number, q: number) => [x - nz * a + nx * q, z + nx * a + nz * q];
  return [[...p(-hw, -FRONT), ...p(hw, -FRONT), ...p(hw, d), ...p(-hw, d)], [...p(hw, -FRONT), ...p(hw + fl, -FRONT), ...p(hw + fl, 0), ...p(hw, d)], [...p(-hw, d), ...p(-hw - fl, 0), ...p(-hw - fl, -FRONT), ...p(-hw, -FRONT)]];
}
