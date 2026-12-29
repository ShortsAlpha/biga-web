import { mouths } from '../../world/agiz';
import { POCKETS } from '../../world/carsi';
import { bbox, polyDist } from '../../world/geo';
import type { WorldData } from '@shared/world';
import { WIDE_STREETS } from '../../world/places';
import { inMemorial } from '../../world/sehitlik';
import { inside } from '../math';

const boxed = (p: number[]) => ({ p, b: bbox(p) });
const BAYS = POCKETS.map((q) => boxed(q.p));

const CELL = 16;
const key = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
/** Distance to a piece of line. */
export function reach(x: number, z: number, ax: number, az: number, bx: number, bz: number): number {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}

/** What the map says about a place: carriageway, the line on which passers-by walk (people.ts), walls, water. */
export class Plan {
  private readonly roads = new Map<number, number[]>(); // ax, az, bx, bz, half width, distance of the walking line, its half width
  private readonly walls = new Map<number, number[][]>();
  private readonly rivers = new Map<number, number[]>(); // ax, az, bx, bz, half width
  private readonly mine = new Map<number, number[]>(); // x, z, r
  private readonly doors = new Map<number, number[]>(); // the same: nobody stands there, but one may walk by
  constructor(private readonly data: WorldData, private readonly collide?: (x: number, z: number, r: number, y: number) => { hit: boolean; x?: number; z?: number }, private readonly groundAt?: (x: number, z: number) => number, later = false) {
    if (!later) for (const _ of this.fill()) void _;
  }
  /** Files the streets, houses and waters, in small steps; before that nothing may be asked. */
  *fill(): Generator<void> {
    const { data } = this;
    let n = 0;
    for (const r of data.roads) {
      if (++n % 20 === 0) yield;
      const wide = r.car && !r.bridge && !r.oneway ? WIDE_STREETS.find((w) => r.name === w.name) : undefined;
      const half = Math.max(r.w, wide?.w ?? 0) / 2;
      const walk = r.sidewalk > 0 ? Math.max(r.sidewalk, wide ? 1.8 : 0) : 0;
      const quiet = /motorway|trunk|track|service/.test(r.cls);
      const line = !r.car ? 0 : quiet ? -1 : walk > 0 ? half + walk * 0.5 : half - 0.35;
      // Half of the walking band with room for shoulders.
      const band = !r.car ? r.w * 0.42 + 0.2 : 0.55;
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const s = [r.p[i]!, r.p[i + 1]!, r.p[i + 2]!, r.p[i + 3]!, r.car ? half : -1, line, band];
        this.spread(this.roads, s, half + walk + 6, s);
      }
    }
    for (const b of data.buildings) {
      if (++n % 60 === 0) yield;
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      for (let i = 0; i < b.p.length; i += 2) (box[0] = Math.min(box[0]!, b.p[i]!)), (box[1] = Math.min(box[1]!, b.p[i + 1]!)), (box[2] = Math.max(box[2]!, b.p[i]!)), (box[3] = Math.max(box[3]!, b.p[i + 1]!));
      for (let x = Math.floor((box[0]! - 3) / CELL); x <= Math.floor((box[2]! + 3) / CELL); x++)
        for (let z = Math.floor((box[1]! - 3) / CELL); z <= Math.floor((box[3]! + 3) / CELL); z++) (this.walls.get(x * 65536 + z) ?? this.walls.set(x * 65536 + z, []).get(x * 65536 + z)!).push(b.p);
    }
    for (const w of data.water) for (let i = 0; i + 3 < w.p.length; i += 2) {
      const s = [w.p[i]!, w.p[i + 1]!, w.p[i + 2]!, w.p[i + 3]!, w.w / 2 + 3];
      this.spread(this.rivers, s, s[4]!, s);
    }
  }
  /** Files a line's numbers into every square it may matter for. */
  private spread(m: Map<number, number[]>, [ax, az, bx, bz]: number[], pad: number, what: number[]): void {
    for (let x = Math.floor((Math.min(ax!, bx!) - pad) / CELL); x <= Math.floor((Math.max(ax!, bx!) + pad) / CELL); x++)
      for (let z = Math.floor((Math.min(az!, bz!) - pad) / CELL); z <= Math.floor((Math.max(az!, bz!) + pad) / CELL); z++) {
        const k = x * 65536 + z;
        const a = m.get(k);
        if (a) a.push(...what);
        else m.set(k, [...what]);
      }
  }
  private street?: { p: number[]; b: [number, number, number, number] }[];
  /** Metres to the kerb, negative on the carriageway; at most about 6. */
  kerb(x: number, z: number): number {
    let m = 6;
    const a = this.roads.get(key(x, z)) ?? [];
    for (let i = 0; i < a.length; i += 7) if (a[i + 4]! >= 0) m = Math.min(m, reach(x, z, a[i]!, a[i + 1]!, a[i + 2]!, a[i + 3]!) - a[i + 4]!);
    for (const q of (this.street ??= [...BAYS, ...mouths(this.data).fills.map((f) => boxed(f.p))])) if (x > q.b[0] - 1 && x < q.b[2] + 1 && z > q.b[1] - 1 && z < q.b[3] + 1) m = Math.min(m, polyDist(x, z, q.p)); // parking bays and the rounded corners of the junctions are street as well
    return m;
  }
  /** Metres to the band in which passers-by walk, negative inside it. */
  lane(x: number, z: number): number {
    let m = 6;
    const a = this.roads.get(key(x, z)) ?? [];
    for (let i = 0; i < a.length; i += 7) if (a[i + 5]! >= 0) m = Math.min(m, Math.abs(reach(x, z, a[i]!, a[i + 1]!, a[i + 2]!, a[i + 3]!) - a[i + 5]!) - a[i + 6]!);
    return m;
  }
  /** Metres to the nearest wall, up to 3; negative indoors. */
  wall(x: number, z: number): number {
    let m = 3;
    for (const p of this.walls.get(key(x, z)) ?? []) {
      if (inside(p, x, z)) return -1;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) m = Math.min(m, reach(x, z, p[j]!, p[j + 1]!, p[i]!, p[i + 1]!));
    }
    return m;
  }
  wet(x: number, z: number): boolean {
    const a = this.rivers.get(key(x, z));
    if (a) for (let i = 0; i < a.length; i += 5) if (reach(x, z, a[i]!, a[i + 1]!, a[i + 2]!, a[i + 3]!) < a[i + 4]!) return true;
    return false;
  }
  /** Room for a thing of radius `r`: off the street, off the walking band, away from walls, furniture and what already stands here. */
  open(x: number, z: number, r: number, o: { lane?: number; wall?: number } = {}): boolean {
    if (this.kerb(x, z) < r + 0.2 || this.lane(x, z) < (o.lane ?? r) || this.wall(x, z) < (o.wall ?? r)) return false;
    return !this.taken(x, z, r) && this.bare(x, z, r);
  }
  /** Nothing of the world stands here, the ground is level and inside the play area. */
  bare(x: number, z: number, r: number): boolean {
    if (this.data.meta.play?.length && !inside(this.data.meta.play, x, z)) return false;
    if (this.wet(x, z) || inMemorial(x, z)) return false; // nobody has a place in the memorial cemetery
    if (!this.groundAt) return true;
    const y = this.groundAt(x, z);
    for (const [a, b] of [[r, 0], [-r, 0], [0, r], [0, -r]] as const) if (Math.abs(this.groundAt(x + a, z + b) - y) > 0.16) return false;
    return !this.collide?.(x, z, r, y).hit;
  }
  height(x: number, z: number): number {
    return this.groundAt?.(x, z) ?? 0;
  }
  /** Whether something of the world stands in the way of somebody whose feet are at height `y`. */
  blocked(x: number, z: number, r: number, y: number): boolean {
    return !!this.collide?.(x, z, r, y).hit;
  }
  /** The same place, moved out of what it touches. */
  beside(x: number, z: number, r: number, y: number): { x: number; z: number } {
    const q = this.collide?.(x, z, r, y);
    return q?.hit && q.x !== undefined && q.z !== undefined ? { x: q.x, z: q.z } : { x, z };
  }
  inPlay(x: number, z: number): boolean {
    return !this.data.meta.play?.length || inside(this.data.meta.play, x, z);
  }
  /** `walking`: for somebody who only passes by, so a doorway is no obstacle. */
  taken(x: number, z: number, r: number, walking = false): boolean {
    for (const m of walking ? [this.mine] : [this.mine, this.doors])
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++) {
          const a = m.get(key(x + i * CELL, z + j * CELL));
          if (a) for (let k = 0; k < a.length; k += 3) if (Math.hypot(a[k]! - x, a[k + 1]! - z) < r + a[k + 2]!) return true;
        }
    return false;
  }
  take(x: number, z: number, r: number, door = false): void {
    const k = key(x, z);
    const m = door ? this.doors : this.mine;
    (m.get(k) ?? m.set(k, []).get(k)!).push(x, z, r);
  }
  /** The nearest open place around a point, tried in widening rings. */
  search(x: number, z: number, r: number, far: number, ok: (x: number, z: number) => boolean = () => true): { x: number; z: number } | null {
    for (let i = 0; i < 400; i++) {
      const d = Math.sqrt(i) * 0.9;
      if (d > far) return null;
      const [px, pz] = [x + Math.cos(i * 2.4) * d, z + Math.sin(i * 2.4) * d];
      if (ok(px, pz) && this.open(px, pz, r)) return { x: px, z: pz };
    }
    return null;
  }
}
