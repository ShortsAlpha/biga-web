import { existsSync, readFileSync } from 'node:fs';
import type { WorldData } from '@shared/world';
import { Builder } from '../client/src/world/buildings/builder';
import { newOut, type RawGeo } from '../client/src/world/buildings/geo';
import { CELL, frameOf } from '../client/src/world/buildings/hazir';
import type { Prep } from '../client/src/world/buildings/prep';
import { landmarkFor } from '../client/src/world/buildings/registry';
import { Collision } from '../client/src/world/collision';
import { bodies } from '../client/src/world/bodies';
import { DIKIM_AGAC, DIKIM_CALI } from '../client/src/world/dikim';
import { bbox, inPoly, polyDist } from '../client/src/world/geo';
import { OPEN } from '../client/src/world/interiors/open';
import { BARRIERS, OPEN_STANDS } from '../client/src/world/stadyum';
import { buildDeck } from '../client/src/world/structures';
import { Surface } from '../client/src/world/surface';

/** Radius of somebody on foot, as in game/walker.ts. */
export const R = 0.3;
const MAP = 'client/public/world/';
export const real = existsSync(MAP + 'world.json') && existsSync(MAP + 'terrain.bin');

/** A place where what stops people and what they see do not agree. `gap`: metres between the two at the worst point. */
export interface Find { id: string; name: string; x: number; z: number; len: number; gap: number; by: 'outline' | 'ring' }
type Tri = Float64Array; // 3 corners, the normal, then the box: x, y, z from, x, y, z to
const LO = 0.4, HI = 1.6, STEP = 0.2;

/** The whole town as the game puts it together, without the page: ground, houses and everything that stops people. */
export function town() {
  const data = JSON.parse(readFileSync(MAP + 'world.json', 'utf8')) as WorldData;
  const file = readFileSync(MAP + 'terrain.bin');
  const surface = new Surface(data, new Int16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
  const heightAt = (x: number, z: number) => surface.groundAt(x, z, surface.h(x, z) + 0.4);
  const floorAt = (x: number, z: number, y?: number) => surface.groundAt(x, z, y) + surface.lift(x, z);
  const frame = frameOf(data.meta.bounds);
  const h = new Float32Array(frame.cols * frame.rows);
  // Only models ask for these heights, and only around themselves; the whole map would take ten times as long.
  h.fill(NaN);
  for (const house of data.buildings) {
    if (!landmarkFor({ b: house } as Prep)) continue;
    const b = bbox(house.p), m = house.id === 'e230' || house.id === 'e232' ? 330 : 90; // the gate of the cemetery draws the wall all round it
    const [i0, j0, i1, j1] = [b[0] - frame.minX, b[1] - frame.minZ, b[2] - frame.minX, b[3] - frame.minZ].map((v, q) => Math.max(0, Math.min(q % 2 ? frame.rows - 1 : frame.cols - 1, Math.round((v + (q < 2 ? -m : m)) / frame.step)))) as [number, number, number, number];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Number.isNaN(h[j * frame.cols + i])) h[j * frame.cols + i] = heightAt(frame.minX + i * frame.step, frame.minZ + j * frame.step);
  }
  const ground = Float32Array.from(data.buildings.flatMap((b) => Array.from({ length: b.p.length / 2 }, (_, i) => heightAt(b.p[i * 2]!, b.p[i * 2 + 1]!))));
  const builder = new Builder({ buildings: data.buildings, places: data.places, roads: data.roads, areas: data.areas, ground, hm: { ...frame, h }, photos: {}, cell: CELL });
  const solid = new Collision(surface);
  for (const q of bodies(data.buildings, builder.colliders(), heightAt, (id) => id in OPEN || OPEN_STANDS.includes(id))) solid.poly(...q);
  for (const q of BARRIERS) {
    const [a, b] = [q.a, q.b].map((p) => surface.groundAt(p[0], p[1])) as [number, number];
    solid.wall(q.a[0], q.a[1], q.b[0], q.b[1], Math.min(a, b) + q.y0 - 0.5, Math.max(a, b) + q.y1);
  }
  // The railings of the bridges: nobody steps off a deck sideways.
  for (const d of surface.decks) for (const w of buildDeck(surface, d).walls) solid.wall(w.ax, w.az, w.bx, w.bz, w.y0, w.y1);
  return { data, surface, builder, solid, heightAt, floorAt };
}
export type Town = ReturnType<typeof town>;

/** Triangles as somebody sees them; those of the cut-out layer (railings, nets) show both sides. */
export function faces(g: RawGeo, twoSided: boolean, out: Tri[]): void {
  const p = g.position;
  for (let i = 0; i < g.index.length; i += 3) {
    const t = new Float64Array(18);
    for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) t[k * 3 + c] = p[g.index[i + k]! * 3 + c]!;
    const [ux, uy, uz, vx, vy, vz] = [t[3]! - t[0]!, t[4]! - t[1]!, t[5]! - t[2]!, t[6]! - t[0]!, t[7]! - t[1]!, t[8]! - t[2]!];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) continue;
    if (!twoSided) t.set([nx / l, ny / l, nz / l], 9);
    for (let c = 0; c < 3; c++) { t[12 + c] = Math.min(t[c]!, t[c + 3]!, t[c + 6]!); t[15 + c] = Math.max(t[c]!, t[c + 3]!, t[c + 6]!); }
    out.push(t);
  }
}
/** The part of a triangle between two heights, seen from above; empty when there is none. */
export function slice(t: Tri, lo: number, hi: number): { p: number[]; y0: number; y1: number } | null {
  let v: number[][] = [0, 3, 6].map((i) => [t[i]!, t[i + 1]!, t[i + 2]!]);
  for (const [y, s] of [[lo, 1], [hi, -1]] as const) {
    const n: number[][] = [];
    v.forEach((b, i) => {
      const a = v[(i + v.length - 1) % v.length]!;
      const [da, db] = [(a[1]! - y) * s, (b[1]! - y) * s];
      if (da < 0 !== db < 0) { const k = da / (da - db); n.push([a[0]! + (b[0]! - a[0]!) * k, y, a[2]! + (b[2]! - a[2]!) * k]); }
      if (db >= 0) n.push(b);
    });
    v = n;
    if (!v.length) return null;
  }
  return { p: v.flatMap((q) => [q[0]!, q[2]!]), y0: Math.min(...v.map((q) => q[1]!)), y1: Math.max(...v.map((q) => q[1]!)) };
}
/** Can this triangle come nearer than `d` at body height above y? */
const touches = (t: Tri, x: number, z: number, y: number, d: number) => t[13]! <= y + HI && t[16]! >= y + LO && t[12]! < x + d && t[15]! > x - d && t[14]! < z + d && t[17]! > z - d;
const away = (x: number, z: number, p: number[]) => (p.length >= 6 && inPoly(x, z, p) ? 0 : polyDist(x, z, p));

/** Joins neighbouring finds to one line each. */
function groups(list: { x: number; z: number; gap: number; by: Find['by'] }[]): Omit<Find, 'id' | 'name'>[] {
  const left = [...list];
  const out: Omit<Find, 'id' | 'name'>[] = [];
  while (left.length) {
    const g = [left.pop()!];
    for (let i = 0; i < g.length; i++) for (let k = left.length - 1; k >= 0; k--) if (left[k]!.by === g[0]!.by && Math.hypot(left[k]!.x - g[i]!.x, left[k]!.z - g[i]!.z) < 0.5) g.push(...left.splice(k, 1));
    const far = g.reduce((a, b) => (b.gap > a.gap ? b : a));
    const b = bbox(g.flatMap((q) => [q.x, q.z]));
    out.push({ x: +far.x.toFixed(1), z: +far.z.toFixed(1), len: +Math.hypot(b[2] - b[0], b[3] - b[1]).toFixed(1), gap: +far.gap.toFixed(2), by: far.by });
  }
  return out;
}

const seen = new Map<number, Tri[]>();
/**
 * Looks round one house on every square where somebody fits.
 * `air`: something stops people, but nothing is to be seen within half a metre of it at body height. `ghost`: a wall that people walk through.
 */
export function scan(T: Town, k: number): { air: Find[]; ghost: Find[] } {
  const { builder, solid, floorAt, surface } = T;
  const b = builder.prep[k]!.b;
  const faceList = (i: number) => {
    const lod = i === k ? 0 : 1; // the neighbours only have to be there
    let f = seen.get(i * 2 + lod);
    if (f) return f;
    const o = newOut();
    f = [];
    try { builder.one(o, i, lod); } catch { /* builder.test.ts tells about it */ }
    faces(o.solid.raw(), false, f);
    faces(o.cut.raw(), true, f);
    if (seen.size > 40) seen.clear();
    seen.set(i * 2 + lod, f);
    return f;
  };
  const rings: { p: number[] }[] = [];
  try { builder.one(newOut(), k, 1, rings); } catch { return { air: [], ghost: [] }; }
  const outline = b.p;
  const own = [outline, ...rings.map((r) => r.p).filter((p) => p.length >= 6)];
  const all = bbox(own.flat());
  const M = 1.8;
  const box = [all[0] - M, all[1] - M, all[2] + M, all[3] + M] as const;
  const nx = Math.ceil((box[2] - box[0]) / STEP) + 1;
  const nz = Math.ceil((box[3] - box[1]) / STEP) + 1;
  const at = (i: number, j: number) => [box[0] + i * STEP, box[1] + j * STEP] as const;
  // Only the places beside something solid or something drawn are looked at.
  const own3 = faceList(k);
  const want = new Uint8Array(nx * nz);
  const line = (ax: number, az: number, bx: number, bz: number, w: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / STEP));
    const m = Math.ceil(w / STEP);
    for (let q = 0; q <= n; q++) {
      const [i, j] = [Math.round((ax + ((bx - ax) * q) / n - box[0]) / STEP), Math.round((az + ((bz - az) * q) / n - box[1]) / STEP)];
      for (let c = Math.max(0, j - m); c <= Math.min(nz - 1, j + m); c++) for (let a = Math.max(0, i - m); a <= Math.min(nx - 1, i + m); a++) want[c * nx + a] = 1;
    }
  };
  for (const p of own) for (let i = 0; i < p.length; i += 2) line(p[i]!, p[i + 1]!, p[(i + 2) % p.length]!, p[(i + 3) % p.length]!, 0.6);
  const y0 = surface.h((all[0] + all[2]) / 2, (all[1] + all[3]) / 2);
  for (const t of own3) {
    if (Math.abs(t[10]!) > 0.4 || t[13]! > y0 + 25 || t[16]! < y0 - 25 || t[16]! - t[13]! < 0.3) continue;
    for (const [i, j] of [[0, 3], [3, 6], [6, 0]] as const) if (Math.hypot(t[i]! - t[j]!, t[i + 2]! - t[j + 2]!) > 0.15) line(t[i]!, t[i + 2]!, t[j]!, t[j + 2]!, 0.2);
  }
  const floor = new Float32Array(nx * nz);
  const free = new Uint8Array(nx * nz);
  let [low, high] = [Infinity, -Infinity];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i;
    if (!want[q]) { free[q] = 1; continue; }
    const [x, z] = at(i, j);
    const y = floorAt(x, z, surface.h(x, z) + 0.4);
    floor[q] = y;
    [low, high] = [Math.min(low, y), Math.max(high, y)];
    free[q] = solid.collide(x, z, R, y).hit ? 0 : 2;
  }
  // What is to be seen at body height, in squares of one metre
  const cells = new Map<number, Tri[]>();
  const mine = new Set(own3);
  const near = builder.prep.flatMap((P, i) => { const q = bbox(P.b.p); return i === k || (q[0] < box[2] && q[2] > box[0] && q[1] < box[3] && q[3] > box[1]) ? [i] : []; });
  for (const i of near) for (const t of faceList(i)) {
    if (t[13]! > high + HI || t[16]! < low + LO) continue;
    const q = [t[12]!, t[14]!, t[15]!, t[17]!] as const;
    if (q[0] > box[2] || q[2] < box[0] || q[1] > box[3] || q[3] < box[1]) continue;
    for (let x = Math.floor(Math.max(q[0], box[0])); x <= Math.min(q[2], box[2]); x++) for (let z = Math.floor(Math.max(q[1], box[1])); z <= Math.min(q[3], box[3]); z++) { const c = x * 65537 + z, l = cells.get(c); if (l) l.push(t); else cells.set(c, [t]); }
  }
  // Hedges and conifers with leaves down to the ground are drawn by the tree module, not by the model
  const plants = [...DIKIM_CALI.flatMap(([kind, x, z, r, h]) => (h > LO + 0.2 && kind !== 'cicek' ? [[x, z, r]] : [])), ...DIKIM_AGAC.flatMap(([kind, x, z, , r]) => (kind === 'servi' || kind === 'ladin' ? [[x, z, r]] : []))].filter(([x, z]) => x! > box[0] && x! < box[2] && z! > box[1] && z! < box[3]) as [number, number, number][];
  /** Distance to the nearest thing seen from the place of the eye, up to `max`. */
  const visible = (x: number, z: number, y: number, eye: readonly [number, number], max: number) => {
    let best = plants.reduce((m, [a, c, r]) => Math.min(m, Math.max(0, Math.hypot(a - x, c - z) - r)), max);
    for (let a = Math.floor(x - max); a <= x + max; a++) for (let c = Math.floor(z - max); c <= z + max; c++) for (const t of cells.get(a * 65537 + c) ?? []) {
      if (!touches(t, x, z, y, best)) continue;
      if ((eye[0] - t[0]!) * t[9]! + (y + 1.6 - t[1]!) * t[10]! + (eye[1] - t[2]!) * t[11]! < 0) continue;
      const s = slice(t, y + LO, y + HI);
      if (s) best = Math.min(best, away(x, z, s.p));
    }
    return best;
  };
  const air: { x: number; z: number; gap: number; by: Find['by'] }[] = [];
  const ghost: typeof air = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const q = j * nx + i;
    if (free[q] !== 2) continue;
    const [x, z] = at(i, j);
    const y = floor[q]!;
    // What is right in front of this place?
    const step = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, c]) => i + a! >= 0 && j + c! >= 0 && i + a! < nx && j + c! < nz && !free[q + a! + c! * nx]);
    for (const [a, c] of step) {
      const [px, pz] = [x + a! * STEP, z + c! * STEP];
      const py = floor[q + a! + c! * nx]!;
      const hit = solid.collide(px, pz, R, py);
      if (!hit.hit) continue;
      const [cx, cz] = [hit.x - hit.nx * R, hit.z - hit.nz * R]; // where the circle touches
      const part = own.findIndex((p) => polyDist(cx, cz, p) < 0.06);
      if (part < 0) continue;
      const gap = visible(cx, cz, y, [x, z], 0.51) <= 0.5 ? 0 : visible(cx, cz, y, [x, z], 3);
      if (gap) air.push({ x: cx, z: cz, gap, by: part ? 'ring' : 'outline' });
      break;
    }
    const spans: [number, number][] = [];
    for (let a = Math.floor(x - 0.12); a <= x + 0.12; a++) for (let c = Math.floor(z - 0.12); c <= z + 0.12; c++) for (const t of cells.get(a * 65537 + c) ?? []) {
      if (Math.abs(t[10]!) > 0.4 || !touches(t, x, z, y, 0.12) || !mine.has(t)) continue;
      const s = slice(t, y + LO, y + HI);
      if (s && away(x, z, s.p) < 0.12) spans.push([s.y0, s.y1]);
    }
    spans.sort((a, c) => a[0] - c[0]);
    let [sum, top] = [0, -Infinity];
    for (const [a, c] of spans) if (c > top) { sum += c - Math.max(a, top); top = c; }
    if (sum > 0.9) ghost.push({ x, z, gap: 0, by: 'outline' });
  }
  const name = (q: Omit<Find, 'id' | 'name'>): Find => ({ id: b.id, name: b.name ?? '', ...q });
  return { air: groups(air).filter((q) => q.len >= 0.6).map(name), ghost: groups(ghost).filter((q) => q.len >= 0.6).map(name) };
}
export const modelled = (T: Town): number[] => T.builder.prep.flatMap((P, k) => (landmarkFor(P) && !(P.b.id in OPEN) && !OPEN_STANDS.includes(P.b.id) ? [k] : []));
