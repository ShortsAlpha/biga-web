import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import type { WorldData } from '@shared/world';
import { beforeAll, describe, expect, it } from 'vitest';
import { surfaceOf, unpack, type Baked } from '../client/src/world/bake';
import { bodies, footed } from '../client/src/world/bodies';
import type { Kati } from '../client/src/world/buildings/builder';
import { Collision, type Footing } from '../client/src/world/collision';
import { STRIDE, TREE_STRIDE } from '../client/src/world/layout';
import { PLACES } from '../client/src/ui/places';
import { AtOnce } from './duvarHemen';

const MAP = 'client/public/world/', BAKED = 'client/public/zemin/zemin.bin';
const real = existsSync(MAP + 'world.json') && existsSync(BAKED);
type Block = { ids: number[]; n: number; cells: (number[] | undefined)[] };
type Inside = { blocks: Map<number, Block>; polys: { p: ArrayLike<number>; y0: number; y1: number; on: unknown }[] };

/** Walls are looked up only when somebody asks about a place. Nobody may notice: every answer is that of a town whose walls were all there from the start. */
describe.skipIf(!real)('walls on demand', () => {
  let file: () => { now: AtOnce; later: Collision; asked: () => number }, data: WorldData, high: (x: number, z: number) => number;
  beforeAll(() => {
    const json = readFileSync(MAP + 'world.json', 'utf8'), b = gunzipSync(readFileSync(BAKED)), baked = unpack<Baked>(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), surface = surfaceOf(json, baked);
    data = JSON.parse(json) as WorldData; high = (x, z) => surface.groundAt(x, z, surface.h(x, z) + 0.4);
    const yards = JSON.parse(readFileSync(MAP + 'yards.json', 'utf8')) as { duvar: number[] };
    // What the models of the houses add, in every way they may give its height: by the ground, fixed, flat, and in place of a ground storey.
    const parts = data.buildings.filter((_, i) => i % 9 === 0).map((h, i): Kati => { const y = high(h.p[0]!, h.p[1]!); return { p: h.p.map((v, k) => v + (k % 2 ? 0.7 : -0.4)), ...(i % 2 ? { y0: y + (i % 5) } : {}), ...(i % 3 ? { y1: y + 4 } : {}), ...(i % 4 === 0 ? { zemin: h.id } : {}) } as Kati; });
    file = () => {
      const now = new AtOnce(surface), later = new Collision(surface); let asked = 0; const at = (x: number, z: number) => (asked++, high(x, z)), footing: Footing[] = [0, 1, 2, 3, 4, 5, 6, 7].map((fixed) => ({ at, fixed }));
      for (const s of [now, later]) {
        for (const w of baked.frame.walls) s.wall(w.ax, w.az, w.bx, w.bz, w.y0, w.y1); for (const q of baked.frame.piers) s.post(q.x, q.z, q.r, q.y0, q.y1);
        for (const [k, it] of Object.entries(baked.layout.items)) for (let i = 0; i < it.length; i += STRIDE) { const [x, y, z, yaw] = [it[i]!, it[i + 1]!, it[i + 2]!, it[i + 3]!]; if (k === 'hatch' || k === 'bank') s.box(x, z, yaw, 0.9, 2.2, y - 0.5, y + 1.45); else s.post(x, z, 0.12, y - 0.5, y + 2); }
        for (let k = 0, t = baked.layout.trees; k < t.length; k += TREE_STRIDE) s.post(t[k + 1]!, t[k + 3]!, 0.07 + t[k + 4]! * 0.018, t[k + 2]! - 1, t[k + 2]! + 3);
      }
      const open = (id: string) => id.endsWith('77');
      for (const q of bodies(data.buildings, parts, high, open)) now.poly(...q);
      for (const [p, y0, y1, fixed] of footed(data.buildings, parts, open)) later.poly(p, y0, y1, (fixed & 3) === 3 ? null : footing[fixed]!);
      for (let i = 0; i < yards.duvar.length; i += 7) { const [ax, az, bx, bz] = yards.duvar.slice(i, i + 4).map((v) => v / 10) as [number, number, number, number], p = [ax, az, bx, bz, bx + 0.2, bz + 0.2, ax + 0.2, az + 0.2], h = yards.duvar[i + 5]! / 10; now.poly(p, high(ax, az) - 1, high(ax, az) + h); later.poly(p, -1, h, footing[4]!); }
      return { now, later, asked: () => asked };
    };
  }, 300_000);
  let seed = 5; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const house = () => { const p = data.buildings[Math.floor(r() * data.buildings.length)]!.p, k = Math.floor(r() * (p.length / 2)) * 2; return [p[k]! + (r() - 0.5) * 8, p[k + 1]! + (r() - 0.5) * 8] as const; };

  it('nothing is worked out before somebody asks', () => {
    const { later, asked } = file(); expect(asked()).toBe(0); expect([...(later as unknown as Inside).blocks.values()].every((b) => b.n === 0)).toBe(true);
  });
  it('the first question after a jump gets the right answer, at every start place, at addresses and anywhere else', () => {
    const at = [...PLACES.map((p) => [p.x, p.z] as const), ...data.places.filter((_, i) => i % 40 === 0).map((p) => [p.x, p.z] as const), ...Array.from({ length: 40_000 }, house)]; let hits = 0;
    const { now, later } = file();
    for (const [x, z] of at) for (const radius of [0.3, 1]) { const y = high(x, z) + (r() < 0.2 ? 3 : 0), a = now.collide(x, z, radius, y); expect(later.collide(x, z, radius, y)).toEqual(a); if (a.hit) hits++; }
    expect(hits).toBeGreaterThan(10_000);
    // Each of them as the very first question of a fresh town.
    for (const p of PLACES) { const { now, later } = file(); for (let q = 0; q < 200; q++) { const x = p.x + (r() - 0.5) * 60, z = p.z + (r() - 0.5) * 60, y = high(x, z); expect(later.collide(x, z, 0.3, y)).toEqual(now.collide(x, z, 0.3, y)); } }
  }, 600_000);
  it('a car at 60 m/s straight across the town is stopped by the same walls', () => {
    const { now, later } = file(); let hits = 0;
    for (const p of PLACES) for (let a = 0; a < 6.28; a += 0.4) { let [x, z] = [p.x, p.z]; for (let t = 0; t < 30; t += 1 / 60) { x += Math.cos(a); z += Math.sin(a); const y = high(x, z), w = now.collide(x, z, 0.95, y); expect(later.collide(x, z, 0.95, y)).toEqual(w); if (w.hit) hits++; } }
    expect(hits).toBeGreaterThan(2000);
  }, 600_000);
  it('the camera sees as far', () => {
    const { now, later } = file(); let short = 0;
    for (let i = 0; i < 12_000; i++) { const [x, z] = house(), y = high(x, z) + 1.5, a = r() * 6.28, l = 2 + r() * 30, from = { x, y, z }, to = { x: x + Math.cos(a) * l, y: y + r() * 12 - 2, z: z + Math.sin(a) * l }, c = now.clearance(from, to); expect(later.clearance(from, to)).toBe(c); if (c < 1) short++; }
    expect(short).toBeGreaterThan(2000);
  }, 600_000);
  it('in the end every wall is there, in every cell and in the same order', () => {
    const { now, later } = file(), q = later as unknown as Inside; for (const k of now.cells.keys()) { const i = Math.round(k / 65537), j = k - i * 65537; later.collide(i * 10 + 5, j * 10 + 5, 4.9, 0); }
    // A flat ground storey keeps its number without being there; the others are counted without it, as they were.
    const number = new Map<number, number>(); q.polys.forEach((g, i) => { const o = g.on as Footing | null; if (o) { const y = o.at(g.p[0]!, g.p[1]!); if (!(o.fixed & 1)) g.y0 += y; if (!(o.fixed & 2)) g.y1 += y; if (!(o.fixed & 4) && !(g.y1 > g.y0)) return; } if (g.y0 !== Infinity) number.set(i, number.size); });
    expect(number.size).toBe(now.polys.length); expect(number.size).toBeLessThan(q.polys.length);
    for (const [i, k] of number) { const g = q.polys[i]!, o = now.polys[k]!; if (g.p.length !== o.p.length || Array.from(g.p).some((v, n) => v !== o.p[n]) || Math.abs(g.y0 - o.y0) > 1e-9 || Math.abs(g.y1 - o.y1) > 1e-9) expect(g).toEqual(o); }
    let cells = 0; for (const [k, b] of q.blocks) {
      const bi = Math.round(k / 65537), bj = k - bi * 65537; expect(b.n).toBe(b.ids.length);
      b.cells.forEach((ids, c) => { const mine = ids!.filter((id) => id % 3 || number.has(id / 3)).map((id) => (id % 3 ? id : number.get(id / 3)! * 3)); if (!mine.length) return; cells++; expect(mine).toEqual(now.cells.get((bi * 4 + (c >> 2)) * 65537 + bj * 4 + (c & 3))); });
    }
    expect(cells).toBe(now.cells.size);
  }, 600_000);
});
