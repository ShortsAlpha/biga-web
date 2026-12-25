import type { Building, WorldData } from '@shared/world';

export interface Point { x: number; y: number; z: number }
/** What a line of sight meets first: a building with the side and the place on it, or a spot on the ground. */
export interface Hit extends Point { b: Building | null; /** Side of the outline, -1 for roof or ground. */ e: number; t: number; far: number }
interface Land { data: WorldData; groundAt(x: number, z: number, y?: number): number }

const CELL = 40;
const grids = new WeakMap<WorldData, Map<number, Building[]>>();
const key = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
function gridOf(data: WorldData): Map<number, Building[]> {
  let g = grids.get(data);
  if (g) return g;
  grids.set(data, (g = new Map()));
  for (const b of data.buildings) {
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < b.p.length; i += 2) (x0 = Math.min(x0, b.p[i]!)), (x1 = Math.max(x1, b.p[i]!)), (z0 = Math.min(z0, b.p[i + 1]!)), (z1 = Math.max(z1, b.p[i + 1]!));
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) (g.get(i * 65536 + j) ?? g.set(i * 65536 + j, []).get(i * 65536 + j)!).push(b);
  }
  return g;
}
export const inside = (p: number[], x: number, z: number): boolean => {
  let on = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
    if (p[i + 1]! > z !== p[j + 1]! > z && x < ((p[j]! - p[i]!) * (z - p[i + 1]!)) / (p[j + 1]! - p[i + 1]!) + p[i]!) on = !on;
  return on;
};
/** Lowest and highest point of what is drawn of a building; its height counts from the ground at its first corner. */
export function heightsOf(b: Building, land: Land): { low: number; eaves: number; top: number } {
  const y = land.groundAt(b.p[0]!, b.p[1]!);
  let low = y;
  for (let i = 2; i < b.p.length; i += 2) low = Math.min(low, land.groundAt(b.p[i]!, b.p[i + 1]!));
  return { low, eaves: y + b.h, top: y + b.h + (b.roof === 'hip' ? 2.4 : 0.7) };
}

/** `dir` has length 1. */
export function pick(land: Land, from: Point, dir: Point, reach = 170): Hit | null {
  const grid = gridOf(land.data);
  let far = ground(land, from, dir, reach);
  let hit: Hit | null = far < reach ? { ...on(from, dir, far), b: null, e: -1, t: 0, far } : null;
  const seen = new Set<Building>();
  const flat = Math.hypot(dir.x, dir.z);
  for (let s = 0; s * flat <= reach * flat + CELL && s <= far + CELL; s += CELL / 4) {
    for (const b of grid.get(key(from.x + dir.x * s, from.z + dir.z * s)) ?? []) {
      if (seen.has(b)) continue;
      seen.add(b);
      const { low, top } = heightsOf(b, land);
      const n = b.p.length / 2;
      const take = (d: number, e: number, t: number) => {
        if (d <= 0.05 || d >= far) return;
        far = d;
        hit = { ...on(from, dir, d), b, e, t, far: d };
      };
      for (let e = 0; e < n; e++) {
        const [ax, az] = [b.p[e * 2]!, b.p[e * 2 + 1]!];
        const j = ((e + 1) % n) * 2;
        const [ex, ez] = [b.p[j]! - ax, b.p[j + 1]! - az];
        const cross = dir.x * ez - dir.z * ex;
        if (Math.abs(cross) < 1e-9) continue;
        const d = ((ax - from.x) * ez - (az - from.z) * ex) / cross;
        const t = ((ax - from.x) * dir.z - (az - from.z) * dir.x) / cross;
        const y = from.y + dir.y * d;
        if (t >= 0 && t <= 1 && y > low - 0.5 && y < top) take(d, e, t);
      }
      if (dir.y < -1e-6 && from.y > top) {
        const d = (top - from.y) / dir.y;
        if (inside(b.p, from.x + dir.x * d, from.z + dir.z * d)) take(d, -1, 0);
      }
    }
  }
  return hit;
}
const on = (a: Point, d: Point, s: number): Point => ({ x: a.x + d.x * s, y: a.y + d.y * s, z: a.z + d.z * s });

/** How far along the line the ground is. */
function ground(land: Land, a: Point, d: Point, reach: number): number {
  const over = (s: number) => a.y + d.y * s - land.groundAt(a.x + d.x * s, a.z + d.z * s, a.y + d.y * s + 0.6);
  let s = 0.2;
  let before = 0;
  while (s < reach) {
    if (over(s) < 0) {
      let [lo, hi] = [before, s];
      for (let i = 0; i < 12; i++) {
        const m = (lo + hi) / 2;
        if (over(m) < 0) hi = m;
        else lo = m;
      }
      return hi;
    }
    before = s;
    s += 0.4 + s * 0.03;
  }
  return reach;
}

export interface Shop { name: string; cat: string; /** Floor of the sign, 0 the shops. */ floor: number }
/** The shops of a building, the one looked at first. */
export function shopsOf(b: Building, data: WorldData, at?: Pick<Hit, 'e' | 't'>): { list: Shop[]; looked: Shop | null } {
  const list: (Shop & { gap: number })[] = [];
  const add = (s: Shop, gap: number) => {
    const old = list.find((o) => o.name === s.name && o.floor === s.floor);
    if (old) old.gap = Math.min(old.gap, gap);
    else list.push({ ...s, gap });
  };
  for (const s of b.shops ?? []) if (s.place >= 0) add({ name: data.places[s.place]!.name, cat: data.places[s.place]!.cat, floor: 0 }, at?.e === s.edge ? Math.max(0, s.t0 - at.t, at.t - s.t1) : 9);
  for (const u of b.upper ?? []) add({ name: u.name, cat: '', floor: u.floor }, at?.e === u.edge ? 5 : 10);
  list.sort((p, q) => p.gap - q.gap);
  const plain = list.map(({ name, cat, floor }) => ({ name, cat, floor }));
  return { list: plain, looked: list[0] && list[0].gap < 0.02 ? plain[0]! : null };
}

const WINDS = ['kuzey', 'kuzeydoğu', 'doğu', 'güneydoğu', 'güney', 'güneybatı', 'batı', 'kuzeybatı'];
/** Name of a direction; x is east, z is south. */
export const windOf = (dx: number, dz: number) => WINDS[Math.round((((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360) / 45) % 8]!;
