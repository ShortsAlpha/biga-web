import { beforeAll, describe, expect, it } from 'vitest';
import { Plan } from '../client/src/game/npc/ground';
import { arrange, type Person, type Scene } from '../client/src/game/npc/place';
import { makeWalker, stepWalker } from '../client/src/game/walker';
import { inPoly, polyDist } from '../client/src/world/geo';
import { KAHVE_MASA, PLACED, PLACED_TREES } from '../client/src/world/places';
import { treeMatrix } from '../client/src/world/trees/orman';
import { Matrix4, Vector3 } from 'three';
import { real, town, type Town } from './tarama';

/** The coffee house in the yard off Kasaplar Sokak (buildings/kahve.ts). */
const near = (q: { x: number; z: number }) => q.x > 26 && q.x < 45 && q.z > -14 && q.z < 23;
it('eğik ağaç dibinden eğilir, ötekiler dik durur', () => {
  const put = (egim: readonly [number, number] | undefined, x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(new Matrix4().fromArray(treeMatrix({ x: 5, y: 2, z: 7, ...(egim ? { egim } : {}) }, 1.5, 2, 0))).toArray().map((v) => +v.toFixed(6));
  expect(put(undefined, 0, 0, 0)).toEqual([5, 2, 7]); expect(put(undefined, 1, 3, 1)).toEqual([6.5, 8, 8.5]);
  expect(put([0.4, 0.1], 0, 0, 0)).toEqual([5, 2, 7]); expect(put([0.4, 0.1], 0, 3, 0)).toEqual([7.4, 8, 7.6]);
});
describe.skipIf(!real)('Kasaplar avlusundaki kahve', () => {
  let T: Town, folk: Person[];
  beforeAll(() => {
    T = town();
    const collide = (x: number, z: number, r: number, y: number) => T.solid.collide(x, z, r, y);
    const scene: Scene = { people: [], things: [] };
    for (const _ of arrange({ data: T.data, plan: new Plan(T.data, collide, (x: number, z: number, y?: number) => T.surface.groundAt(x, z, y)), slots: [], fittings: [] }, scene)) void _;
    folk = scene.people.filter((p) => !p.walk && near(p));
  }, 900_000);
  it('masalarda insan, arada garson var', () => {
    const full = KAHVE_MASA.filter(([x, z]) => folk.some((p) => p.sit && Math.hypot(p.x - x, p.z - z) < 0.8));
    expect(full.length).toBeGreaterThan(8);
    expect(folk.some((p) => p.kind === 'cayci' && p.stops?.length)).toBe(true);
  });
  it('kimse masanın, ağacın, motosikletin, duvarın ya da bir başkasının içinde değil', () => {
    const bad: string[] = [], tree = PLACED_TREES.find((t) => t.egim)!, bikes = PLACED.filter((q) => q.kind === 'moto' && near(q));
    expect(bikes.length).toBe(3);
    const at = (p: Person) => (p.stops ? p.stops.flatMap((s, i) => { const n = p.stops![(i + 1) % p.stops!.length]!; return Array.from({ length: 20 }, (_, k) => ({ x: s.x + ((n.x - s.x) * k) / 20, z: s.z + ((n.z - s.z) * k) / 20 })); }) : [{ x: p.x, z: p.z }]);
    for (const p of folk) for (const q of at(p)) {
      const say = (w: string) => { const t = `${p.kind} ${q.x.toFixed(2)} ${q.z.toFixed(2)}: ${w}`; if (!bad.includes(t)) bad.push(t); };
      for (const [x, z] of KAHVE_MASA) if (Math.max(Math.abs(q.x - x), Math.abs(q.z - z)) < 0.44) say('masa');
      if (Math.hypot(q.x - tree.x, q.z - tree.z) < 0.6) say('ağaç');
      for (const b of bikes) if (Math.hypot(q.x - b.x, q.z - b.z) < 0.8) say('motosiklet');
      for (const b of T.data.buildings) if (['e15', 'e16', 'w1323975445'].includes(b.id) && (inPoly(q.x, q.z, b.p) || polyDist(q.x, q.z, b.p) < 0.2)) say(b.id);
      for (const o of folk) if (o !== p && !o.stops && Math.hypot(q.x - o.x, q.z - o.z) < 0.42) say(`${o.kind} ${o.x.toFixed(2)} ${o.z.toFixed(2)}`);
    }
    expect(bad).toEqual([]);
  });
  it('eşyalar da birbirinin içinde değil', () => {
    const bad: string[] = [], tree = PLACED_TREES.find((t) => t.egim)!;
    for (const [x, z] of KAHVE_MASA) { if (Math.hypot(x - tree.x, z - tree.z) < 1.2) bad.push(`ağaç ${x} ${z}`); for (const b of PLACED) if (b.kind === 'moto' && Math.hypot(b.x - x, b.z - z) < 1.6) bad.push(`motosiklet ${x} ${z}`); }
    expect(bad).toEqual([]);
  });
  it('Kasaplar\'dan yürüyüp saçağın altına, boş bir iskemlenin yanına varılır', () => {
    const start: [number, number] = [41.5, -9], way: [number, number][] = [[38.5, 4], [36.6, 9.2], [33.7, 10.6], [33.9, 13.2], [34.85, 14.2], [34.85, 16.36], [30.7, 16.36]];
    const ground = { groundAt: T.floorAt, collide: (x: number, z: number, r: number, y: number) => T.solid.collide(x, z, r, y) };
    const w = makeWalker(start[0], T.floorAt(...start), start[1], 0), missed: string[] = [];
    for (const [x, z] of way) {
      for (let t = 0; t < 20 && Math.hypot(x - w.x, z - w.z) > 0.35; t += 1 / 60) { const d = Math.hypot(x - w.x, z - w.z); stepWalker(w, { dx: (x - w.x) / d, dz: (z - w.z) / d, run: false, jump: false }, ground as never, [], null, 1 / 60); }
      if (Math.hypot(x - w.x, z - w.z) > 0.6) missed.push(`${x} ${z}: ${w.x.toFixed(2)} ${w.z.toFixed(2)}`);
    }
    expect(missed).toEqual([]);
    const free = KAHVE_MASA.flatMap(([x, z, a]) => [0, 1, 2, 3].map((q) => ({ x: x + Math.cos(a + (q * Math.PI) / 2) * 0.66, z: z + Math.sin(a + (q * Math.PI) / 2) * 0.66 }))).filter((c) => !folk.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < 0.4));
    expect(free.length).toBeGreaterThan(5);
  });
});
