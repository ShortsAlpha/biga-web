import type { WorldData } from '@shared/world';
import { clamp, inside, smooth } from '../math';
import type { Ground, Point } from './nodes';

type Near = Point & { d: number };
/** What there is to hear around a point; shares 0..1, distances in metres. */
export interface Place {
  /** Built-up, shops, trees, green ground, open land without houses, workshops. */
  town: number;
  shops: number;
  trees: number;
  green: number;
  open: number;
  works: number;
  /** Nearest running water, main road, school, tea house and stand of the village buses. */
  water: Near;
  road: Near;
  school: Near;
  tea: Near;
  buses: Near;
}
const nowhere = (): Near => ({ x: 0, z: 0, d: 1e9 });
export const NOWHERE: Place = { town: 0.4, shops: 0, trees: 0.2, green: 0, open: 0, works: 0, water: nowhere(), road: nowhere(), school: nowhere(), tea: nowhere(), buses: nowhere() };

const CELL = 24;
const REACH = 3;
const SOFT = new Set(['park', 'grass', 'forest', 'farmland', 'pitch', 'cemetery']);
/** People sit here with a glass of tea. */
const TEA = new Set(['cayevi', 'kafe', 'lokanta', 'pastane']);

function nearest(p: number[], x: number, z: number, out: Near): void {
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i]!;
    const az = p[i + 1]!;
    const dx = p[i + 2]! - ax;
    const dz = p[i + 3]! - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (d < out.d) (out.d = d), (out.x = ax + dx * t), (out.z = az + dz * t);
  }
}
function closest(p: ArrayLike<number>, x: number, z: number): Near {
  const o = nowhere();
  for (let i = 0; i < p.length; i += 2) {
    const d = Math.hypot(p[i]! - x, p[i + 1]! - z);
    if (d < o.d) (o.d = d), (o.x = p[i]!), (o.z = p[i + 1]!);
  }
  return o;
}
const middle = (p: number[]): Point => {
  let [x, z] = [0, 0];
  for (let i = 0; i < p.length; i += 2) (x += p[i]!), (z += p[i + 1]!);
  return { x: (x * 2) / p.length, z: (z * 2) / p.length };
};

/** The town as the ear knows it, looked up from the world data through a coarse grid. */
export class Places {
  private readonly minX: number;
  private readonly minZ: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly houses: Uint16Array;
  private readonly shops: Uint16Array;
  private readonly works: Uint16Array;
  private readonly trees = new Map<number, number[]>();
  private readonly seats = new Map<number, number[]>();
  private readonly schools: number[] = [];
  private readonly houseOfTea: number[] = [];
  private readonly buses: number[] = [];
  /** Road index and segment, by cell. */
  private readonly roads = new Map<number, number[]>();
  private readonly areas: { kind: string; p: number[]; box: [number, number, number, number] }[];

  constructor(private readonly data: WorldData, slots: readonly Point[] = []) {
    const b = data.meta.bounds;
    this.minX = b.minX;
    this.minZ = b.minZ;
    this.cols = Math.ceil((b.maxX - b.minX) / CELL) + 1;
    this.rows = Math.ceil((b.maxZ - b.minZ) / CELL) + 1;
    const size = this.cols * this.rows;
    this.houses = new Uint16Array(size);
    this.shops = new Uint16Array(size);
    this.works = new Uint16Array(size);
    const put = (m: Map<number, number[]>, c: number, ...v: number[]) => {
      if (c < 0) return;
      const list = m.get(c);
      if (list) list.push(...v);
      else m.set(c, v);
    };
    for (const h of data.buildings) {
      if (h.kind === 'school') {
        const m = middle(h.p);
        this.schools.push(m.x, m.z);
      }
      const c = h.kind === 'shed' ? -1 : this.cell(h.p[0]!, h.p[1]!);
      if (c < 0) continue;
      this.houses[c]!++;
      this.shops[c]! += h.shops?.reduce((n, s) => n + (s.place === -2 ? 0 : 1), 0) ?? 0;
      if (h.kind === 'industrial') this.works[c]!++;
    }
    for (let i = 0; i < data.trees.length; i += 2) put(this.trees, this.cell(data.trees[i]!, data.trees[i + 1]!), data.trees[i]!, data.trees[i + 1]!);
    for (const s of data.places) {
      if (TEA.has(s.cat)) put(this.seats, this.cell(s.x, s.z), s.x, s.z);
      if (s.cat === 'cayevi') this.houseOfTea.push(s.x, s.z);
    }
    for (const s of slots) this.buses.push(s.x, s.z);
    if (!slots.length) for (const a of data.areas) if (/otobüs|otogar|terminal/i.test(a.name ?? '')) this.buses.push(...Object.values(middle(a.p)));
    data.roads.forEach((r, n) => {
      const wide = r.w / 2 + r.sidewalk + CELL * 0.71;
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const [ax, az, bx, bz] = [r.p[i]!, r.p[i + 1]!, r.p[i + 2]!, r.p[i + 3]!];
        const seg = [ax, az, bx, bz];
        const c0 = Math.max(0, Math.floor((Math.min(ax, bx) - wide - this.minX) / CELL));
        const c1 = Math.min(this.cols - 1, Math.floor((Math.max(ax, bx) + wide - this.minX) / CELL));
        const r0 = Math.max(0, Math.floor((Math.min(az, bz) - wide - this.minZ) / CELL));
        const r1 = Math.min(this.rows - 1, Math.floor((Math.max(az, bz) + wide - this.minZ) / CELL));
        for (let row = r0; row <= r1; row++)
          for (let col = c0; col <= c1; col++) {
            const o = { x: 0, z: 0, d: wide };
            nearest(seg, this.minX + (col + 0.5) * CELL, this.minZ + (row + 0.5) * CELL, o);
            if (o.d < wide) put(this.roads, row * this.cols + col, n, i);
          }
      }
    });
    this.areas = data.areas.map((a) => {
      const box: [number, number, number, number] = [1e9, 1e9, -1e9, -1e9];
      for (let i = 0; i < a.p.length; i += 2) {
        const [x, z] = [a.p[i]!, a.p[i + 1]!];
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], z);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], z);
      }
      return { kind: a.kind, p: a.p, box };
    });
  }
  private cell(x: number, z: number): number {
    const c = Math.floor((x - this.minX) / CELL);
    const r = Math.floor((z - this.minZ) / CELL);
    return c < 0 || r < 0 || c >= this.cols || r >= this.rows ? -1 : r * this.cols + c;
  }
  private areaAt(x: number, z: number): string | null {
    let found: string | null = null;
    for (const a of this.areas) if (x > a.box[0] && z > a.box[1] && x < a.box[2] && z < a.box[3] && inside(a.p, x, z) && (!found || a.kind !== 'industrial')) found = a.kind;
    return found;
  }
  /** What a foot or a tyre touches. */
  ground(x: number, z: number): Ground {
    const list = this.roads.get(this.cell(x, z));
    let kerb = false;
    if (list) {
      for (let i = 0; i < list.length; i += 2) {
        const r = this.data.roads[list[i]!]!;
        const k = list[i + 1]!;
        const o = nowhere();
        nearest([r.p[k]!, r.p[k + 1]!, r.p[k + 2]!, r.p[k + 3]!], x, z, o);
        if (o.d < r.w / 2) return r.surface === 'asphalt' ? 'asfalt' : r.surface === 'paving' ? 'parke' : 'toprak';
        kerb ||= o.d < r.w / 2 + r.sidewalk;
      }
    }
    if (kerb) return 'parke';
    const a = this.areaAt(x, z);
    if (a === 'parking' || a === 'industrial') return 'asfalt';
    if (a === 'plaza') return 'parke';
    if (a) return 'cim';
    return this.count(this.houses, x, z, 1) > 1.5 ? 'parke' : 'cim';
  }
  /** Weighted number within `reach` cells, near ones counting more. */
  private count(grid: Uint16Array, x: number, z: number, reach: number): number {
    const c = Math.floor((x - this.minX) / CELL);
    const r = Math.floor((z - this.minZ) / CELL);
    let s = 0;
    for (let j = Math.max(0, r - reach); j <= Math.min(this.rows - 1, r + reach); j++)
      for (let i = Math.max(0, c - reach); i <= Math.min(this.cols - 1, c + reach); i++) s += grid[j * this.cols + i]! * (1 - Math.hypot(i - c, j - r) / (reach * 1.42 + 1));
    return s;
  }
  private some(map: Map<number, number[]>, x: number, z: number, reach: number): number[][] {
    const found: number[][] = [];
    for (let j = -reach; j <= reach; j++)
      for (let i = -reach; i <= reach; i++) {
        const l = map.get(this.cell(x + i * CELL, z + j * CELL));
        if (l) found.push(l);
      }
    return found;
  }
  at(x: number, z: number): Place {
    let trees = 0;
    for (const l of this.some(this.trees, x, z, 2)) trees += l.length / 2;
    let green = SOFT.has(this.areaAt(x, z) ?? '') ? 2 : 0;
    for (let k = 0; k < 8; k++) if (SOFT.has(this.areaAt(x + Math.cos(k * 0.785) * 32, z + Math.sin(k * 0.785) * 32) ?? '')) green++;
    const water = nowhere();
    for (const w of this.data.water) nearest(w.p, x, z, water);
    const road = nowhere();
    for (const r of this.data.roads) if (r.cls === 'trunk' || r.cls === 'motorway') nearest(r.p, x, z, road);
    const town = 1 - Math.exp(-this.count(this.houses, x, z, REACH) / 9);
    return {
      town, shops: 1 - Math.exp(-this.count(this.shops, x, z, 2) / 14), trees: 1 - Math.exp(-trees / 22), green: green / 10, open: 1 - smooth(0.05, 0.5, town),
      works: 1 - Math.exp(-this.count(this.works, x, z, REACH) / 5), water, road, school: closest(this.schools, x, z), tea: closest(this.houseOfTea, x, z), buses: closest(this.buses, x, z),
    };
  }
  private pickFrom(map: Map<number, number[]>, x: number, z: number, reach: number): Point | null {
    const lists = this.some(map, x, z, reach);
    if (!lists.length) return null;
    const l = lists[Math.floor(Math.random() * lists.length)]!;
    const i = Math.floor((Math.random() * l.length) / 2) * 2;
    return { x: l[i]!, z: l[i + 1]! };
  }
  /** A real tree, or a real place to sit, nearby. */
  tree(x: number, z: number): Point | null {
    return this.pickFrom(this.trees, x, z, 2);
  }
  table(x: number, z: number): Point | null {
    return this.pickFrom(this.seats, x, z, 1);
  }
}
