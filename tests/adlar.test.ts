import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Road, WorldData } from '@shared/world';
import { Border, heart, playArea } from '../client/src/game/border';
import { buildFleet } from '../client/src/game/fleet';
import { buildPeople } from '../client/src/game/people';
import { buildLayout, STRIDE, TREE_STRIDE } from '../client/src/world/layout';
import { parkingOf } from '../client/src/world/parking';
import { Surface } from '../client/src/world/surface';
import { wholeRoads } from '../client/src/world/yollar';
import { laidOut, real, town } from './laidout';
// @ts-expect-error araç dosyası, türü yok
import { buildGraph } from '../tools/steps/roads.mjs';

/**
 * A new name for a street, or a street cut in two because its name changes half way, is a change of the signs. Nothing that stands or walks in the
 * town may move because of it: once 8 such cuts laid out the whole traffic anew, and with it every parked car.
 */
const piece = (r: Road) => /\.9\d\d$/.test(r.id);
const copy = (w: WorldData): WorldData => JSON.parse(JSON.stringify(w)) as WorldData;

/** The same town, its streets put together again; the pieces stood at the end of the list, so all others keep their places. */
function whole(w: WorldData): WorldData {
  const out = copy(w);
  const { list, at } = wholeRoads(w.roads);
  out.roads = JSON.parse(JSON.stringify(list)) as Road[];
  for (const e of out.graph.edges) e.road = at[e.road]!;
  return out;
}
/**
 * A name for every street that has none, and a dozen long streets more cut in two. Not the main roads: two one-way halves of the same name are
 * one road with a strip between them (surface.ts), so there a name does build something.
 */
function renamed(w: WorldData): WorldData {
  const out = copy(w);
  out.roads.forEach((r, i) => { if (!r.name && !/^(trunk|primary|secondary)/.test(r.cls)) r.name = `${9000 + i}. Sokak`; });
  const long = out.roads.map((r, i) => ({ r, i })).filter(({ r }) => r.car && !r.bridge && !r.oneway && r.cls === 'residential' && r.p.length >= 12 && !piece(r) && !out.roads.some((q) => q !== r && q.id.startsWith(r.id.replace(/\.\d+$/, '')))).slice(0, 12);
  expect(long.length).toBeGreaterThan(5);
  for (const { r } of long) {
    const k = 2 * Math.floor(r.p.length / 4);
    out.roads.push({ ...r, id: `${r.id.replace(/\.\d+$/, '')}.901`, name: 'Yeni Sokak', p: r.p.slice(k) });
    r.p = r.p.slice(0, k + 2);
  }
  return out;
}

/** The largest difference between two lists of things of `n` numbers each: in height, and in all the rest. */
function apart(a: number[], b: number[], n: number, height: number): { height: number; rest: number } {
  const out = { height: 0, rest: a.length === b.length ? 0 : Infinity };
  a.forEach((v, i) => { const k = i % n === height ? 'height' : 'rest'; out[k] = Math.max(out[k], Math.abs(v - (b[i] ?? 0))); });
  return out;
}

describe.skipIf(!real)('sokak adları hiçbir şeyi yerinden oynatmaz', () => {
  const h = readFileSync('client/public/world/' + town.terrain.file);
  const heights = () => new Int16Array(h.buffer.slice(h.byteOffset, h.byteOffset + h.byteLength) as ArrayBuffer);
  const look = async (w: WorldData) => {
    const s = new Surface(w, heights());
    const l = buildLayout(s);
    const { loops, lines } = await laidOut();
    const ground = { groundAt: (x: number, z: number, y?: number) => s.groundAt(x, z, y) + s.lift(x, z), collide: (x: number, z: number, r: number) => ({ x, z, hit: s.wallAt(x, z, r) < r, nx: 0, nz: 0 }) };
    const border = new Border(playArea(w));
    const fleet = await buildFleet(w, ground, border, heart(w), [], undefined, { ...parkingOf(s, l.gaps), loops: [...lines.loops, ...loops] });
    const { strollers } = await buildPeople(w, ground, border, heart(w), () => undefined);
    return { fleet: fleet.map((c) => `${c.id} ${c.kind} ${c.x.toFixed(2)},${c.z.toFixed(2)},${c.yaw.toFixed(2)}`), people: strollers.map((q) => `${q.line.map((v) => v.toFixed(2)).join()} ${q.speed} ${q.phase}`), trees: Array.from(l.trees), things: Object.fromEntries(Object.entries(l.items).map(([k, v]) => [k, Array.from(v)])) };
  };

  it('ayrılan yollar yine bütündür: aynı sayıda, aynı sırada', () => {
    const { list, at } = wholeRoads(town.roads);
    expect(list.length).toBe(town.roads.filter((r) => !piece(r)).length);
    town.roads.forEach((r, i) => { if (!piece(r)) expect(list[at[i]!]!.id).toBe(r.id); });
    // Every piece found the one it was cut from, and nothing is lost on the way.
    const points = (rs: readonly Road[]) => rs.reduce((n, r) => n + r.p.length / 2, 0);
    expect(points(town.roads) - points(list)).toBe(town.roads.length - list.length);
  });

  it('park eden araçlar, yürüyenler, ağaçlar, direkler: adlar ve kesimler olmadan da aynı yerde', async () => {
    const now = await look(town);
    expect(now.fleet.length).toBeGreaterThan(400);
    expect(now.people.length).toBeGreaterThan(100);
    for (const w of [whole(town), renamed(town)]) {
      const then = await look(w);
      // One car on the very edge of a place may fit with one map and not with the other; then those that wait behind it in the same street move up by one.
      const at = new Map(now.fleet.map((c) => [c.split(' ')[0]!, c])), xz = (c: string) => c.split(' ')[2]!.split(',').map(Number) as [number, number, number];
      const moved = then.fleet.filter((c) => !now.fleet.includes(c)), lost = moved.filter((c) => { const o = at.get(c.split(' ')[0]!); return !o || Math.hypot(xz(o)[0] - xz(c)[0], xz(o)[1] - xz(c)[1]) > 7; });
      expect(lost.length, `araç ${lost.join(' | ')}`).toBeLessThanOrEqual(1);
      expect(moved.length, `araç ${moved.join(' | ')}`).toBeLessThan(now.fleet.length * 0.02);
      expect(Math.abs(then.fleet.length - now.fleet.length)).toBeLessThanOrEqual(1);
      expect(then.people.filter((c) => !now.people.includes(c)), 'yaya').toEqual([]);
      // A through road that gets a name gets the kerb of a street as well (kerbs.ts), 3 cm higher; nothing moves along the ground.
      expect(Object.keys(then.things)).toEqual(Object.keys(now.things));
      for (const [what, d] of [['ağaç', apart(then.trees, now.trees, TREE_STRIDE, 2)] as const, ...Object.keys(now.things).map((k) => [k, apart(then.things[k]!, now.things[k]!, STRIDE, 1)] as const)]) {
        expect(d.rest, what).toBeLessThan(0.001);
        expect(d.height, what).toBeLessThan(0.035);
      }
    }
  }, 900_000);

  it('yol ağı kesilen yolu yerinde sayar: kenarların sırası, dolayısıyla trafik, değişmez', () => {
    const road = (id: string, p: number[], name?: string) => ({ id, p, name, car: true, cls: 'residential', w: 6, oneway: 0 });
    const pos = new Map([[1, [0, 0]], [2, [50, 0]], [3, [100, 0]], [4, [50, 60]], [5, [100, 60]], [6, [0, 60]]]);
    const line = (...n: number[]) => n.flatMap((q) => pos.get(q)!);
    const graph = (roads: object[], nodesOf: number[][], order?: object[]) => (buildGraph(roads, nodesOf, pos, order) as { graph: WorldData['graph'] }).graph;
    const [a, b, c] = [road('w1', line(1, 2, 3)), road('w2', line(6, 4, 5)), road('w3', line(1, 6))];
    const [d, e] = [road('w4', line(2, 4)), road('w5', line(3, 5))];
    const before = graph([a, b, c, d, e], [[1, 2, 3], [6, 4, 5], [1, 6], [2, 4], [3, 5]]);
    const [first, rest] = [{ ...a, p: line(1, 2) }, road('w1.901', line(2, 3), 'Yeni Sokak')];
    const after = graph([first, b, c, d, e, rest], [[1, 2], [6, 4, 5], [1, 6], [2, 4], [3, 5], [2, 3]], [first, rest, b, c, d, e]);
    const bare = (g: WorldData['graph']) => ({ nodes: g.nodes, edges: g.edges.map(({ road: _, ...q }) => q) });
    expect(bare(after)).toEqual(bare(before));
    expect(after.edges.filter((q) => q.road === 5)).toHaveLength(1);
  });
});
