import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WorldData } from '@shared/world';
import { COACH_IDS, isCoach, standing } from '../client/src/game/birlik';
import { Border, heart, playArea } from '../client/src/game/border';
import { shapeOf } from '../client/src/game/car';
import { buildFleet, type Home } from '../client/src/game/fleet';
import { minibusHome } from '../client/src/game/lines';
import { lookOf } from '../client/src/game/models/vehicles/signs';
import { fields } from '../client/src/game/quarter';
import { SPECS } from '../client/src/game/specs';
import { PERIOD, place, type Spot } from '../client/src/game/traffic';
import { laidOut } from './laidout';
import { inPoly } from '../client/src/world/geo';
import { buildLayout, CARS, STRIDE, type Kind } from '../client/src/world/layout';
import { parkingOf } from '../client/src/world/parking';
import { QUAY } from '../client/src/world/kibris';
import { GRAVEL_LOTS, PLACED, TAXIS, TERMINAL_APRON } from '../client/src/world/places';
import { LOT } from '../client/src/world/sehitlikmah';
import { Surface } from '../client/src/world/surface';

const dir = 'client/public/world/';
/** Stand where the world or a photo wants them: village buses on their yard, the van on the empty lot, the white car before the shop. */
const WANTED = ['otobus', 'ikikapili', 'golf8'];

describe.skipIf(!existsSync(dir + 'world.json'))('vehicles left standing in the real town', async () => {
  const town = JSON.parse(readFileSync(dir + 'world.json', 'utf8')) as WorldData;
  const h = readFileSync(dir + town.terrain.file);
  const s = new Surface(town, new Int16Array(h.buffer.slice(h.byteOffset, h.byteOffset + h.byteLength)));
  const l = buildLayout(s);
  const parking = parkingOf(s, l.gaps);
  const { loops, lines } = await laidOut();
  const slots = Array.from({ length: l.slots.length / 3 }, (_, i) => ({ kind: 'otobus', x: l.slots[i * 3]!, z: l.slots[i * 3 + 1]!, yaw: l.slots[i * 3 + 2]! }));
  for (const q of GRAVEL_LOTS) if (q.van) slots.push({ kind: 'ikikapili', ...q.van });
  // What stands on the ground: posts, benches, trees, parked cars.
  const things: [string, number, number, number][] = [];
  const cars: Kind[] = [...CARS, 'midibus', 'minibus', 'moto'];
  for (const [k, v] of Object.entries(l.items)) if (k !== 'saz') for (let i = 0; i < v.length; i += STRIDE) {
    const long = k === 'midibus' ? 3.4 : k === 'minibus' ? 2.6 : (CARS as string[]).includes(k) ? 1.5 : 0;
    for (const f of long ? [-long, -long / 2, 0, long / 2, long] : [0]) things.push([k, v[i]! - Math.sin(v[i + 3]!) * f, v[i + 2]! - Math.cos(v[i + 3]!) * f, long ? 0.85 : 0.12]);
  }
  for (let i = 0; i < l.trees.length; i += 8) things.push(['ağaç', l.trees[i + 1]!, l.trees[i + 3]!, 0.2]);
  const grid = new Map<string, typeof things>();
  for (const t of things) { const k = `${Math.floor(t[1] / 8)},${Math.floor(t[2] / 8)}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(t); }
  const touches = (x: number, z: number, r: number) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of grid.get(`${Math.floor(x / 8) + i},${Math.floor(z / 8) + j}`) ?? []) if (Math.hypot(t[1] - x, t[2] - z) < r + t[3]) return t; return null; };
  const ground = { groundAt: (x: number, z: number, y?: number) => s.groundAt(x, z, y) + s.lift(x, z), collide: (x: number, z: number, r: number) => ({ x, z, hit: !!touches(x, z, r) || s.wallAt(x, z, r) < r, nx: 0, nz: 0 }) };
  const fleet = await buildFleet(town, ground, new Border(playArea(town)), heart(town), slots, undefined, { ...parking, loops: [...lines.loops, ...loops] });
  const parts = (c: Home) => { const { at, r } = shapeOf(SPECS[c.kind]); return at.map((f) => ({ x: c.x - Math.sin(c.yaw) * f, z: c.z - Math.cos(c.yaw) * f, r })); };
  const name = (c: Home) => `${c.id} ${c.kind} ${c.x.toFixed(0)},${c.z.toFixed(0)}`;

  it('there are enough of them, everywhere, each with its own id', () => {
    expect(fleet.length).toBeGreaterThan(450);
    expect(new Set(fleet.map((c) => c.id)).size).toBe(fleet.length);
    expect(fleet.filter((c) => c.kind === 'otobus').length).toBeGreaterThanOrEqual(6);
    for (const k of ['belediye', 'ikikapili', 'golf8']) expect(fleet.filter((c) => c.kind === k)).toHaveLength(1);
    for (const a of town.spawns) expect(fleet.filter((c) => Math.hypot(c.x - a.x, c.z - a.z) < 270).length, a.label).toBeGreaterThanOrEqual(3);
  });
  it('a tractor only stands among the workshops or on open land, none in the town or beside a main road', () => {
    const field = fields(town);
    const tractors = fleet.filter((c) => c.kind === 'traktor');
    console.log('traktör:', tractors.map(name).join(', ') || 'yok');
    expect(tractors.filter((c) => !field(c.x, c.z)).map(name)).toEqual([]);
  });
  it('they stand on the street or in a car park with their whole footprint, not on sidewalks, medians, crossings, junctions or before gates', () => {
    const platform = new Set(standing(town).filter((c) => c.x < -1000).map((c) => c.id));
    // The town's minibus waits at the head of the long stop, as in the picture; that is nearer to the corner than one would park.
    const head = (c: Home) => c.kind === 'belediye' && Math.hypot(c.x - minibusHome().x, c.z - minibusHome().z) < 0.1;
    expect(fleet.filter((c) => !WANTED.includes(c.kind) && !head(c) && !platform.has(c.id) && !parking.fits(c.x, c.z, c.yaw, SPECS[c.kind].width / 2, SPECS[c.kind].length / 2)).map(name)).toEqual([]);
    const golf = fleet.find((c) => c.kind === 'golf8')!;
    for (const q of parts(golf)) expect(s.near(q.x, q.z).c).toBeLessThan(-0.8);
  });
  it('they touch neither each other nor anything else, and nobody drives into them', () => {
    const bad: string[] = [];
    for (const [i, c] of fleet.entries()) for (const p of parts(c)) {
      const t = WANTED.includes(c.kind) ? null : touches(p.x, p.z, p.r);
      if (t) bad.push(`${name(c)}: ${t[0]}`);
      for (const o of fleet.slice(i + 1)) if (Math.hypot(o.x - c.x, o.z - c.z) < 12) for (const q of parts(o)) if (Math.hypot(q.x - p.x, q.z - p.z) < q.r + p.r - 0.05) bad.push(`${name(c)}: ${name(o)}`);
    }
    const near = new Map<string, Home[]>();
    for (const c of fleet) if (!WANTED.includes(c.kind)) for (const p of parts(c)) { const k = `${Math.floor(p.x / 6)},${Math.floor(p.z / 6)}`; (near.get(k) ?? near.set(k, []).get(k)!).push(c); }
    const sp: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
    for (const o of [...lines.loops, ...loops]) for (let t = 0; t < PERIOD; t += 0.5) {
      place(o, t, sp);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const c of near.get(`${Math.floor(sp.x / 6) + i},${Math.floor(sp.z / 6) + j}`) ?? []) for (const p of parts(c)) if (Math.hypot(p.x - sp.x, p.z - sp.z) < p.r + SPECS[o.kind].width / 2) bad.push(`${name(c)}: ${o.kind}`);
    }
    expect([...new Set(bad)]).toEqual([]);
  }, 60_000);
  it('the midibuses of Biga Birlik wait at their office, among the village buses and at the terminal', () => {
    const coaches = fleet.filter((c) => isCoach(c.kind));
    const at = (x: number, z: number, d: number) => coaches.filter((c) => Math.hypot(c.x - x, c.z - z) < d);
    expect([at(292, 60, 15).length, at(150, -190, 75).length, at(-1420, -1706, 45).length]).toEqual([2, 3, 4]);
    // Before the office: nose west as the street runs, at the kerb, not on the sidewalk.
    for (const c of at(292, 60, 15)) { expect(-Math.sin(c.yaw)).toBeLessThan(-0.95); for (const q of parts(c)) expect(s.near(q.x, q.z).c).toBeLessThan(-0.9); }
    // A way out: fourteen metres behind the ones at the platforms are free, for their whole width.
    for (const c of at(-1420, -1706, 45)) for (let d = SPECS[c.kind].length / 2 + 0.5; d < 18; d += 0.5) {
      const [x, z] = [c.x + Math.sin(c.yaw) * d, c.z + Math.cos(c.yaw) * d];
      expect(ground.collide(x, z, 1.3).hit).toBe(false);
      expect(Math.abs(ground.groundAt(x, z) - ground.groundAt(c.x, c.z))).toBeLessThan(1.5);
    }
    // No fence of the plots across the way from the platforms to the road, except the one that is left out (world/yards/index.ts).
    const yards = JSON.parse(readFileSync(dir + 'yards.json', 'utf8')) as { duvar: number[] };
    const apart = (x: number, z: number, i: number) => { const [ax, az, bx, bz] = yards.duvar.slice(i, i + 4).map((v) => v / 10) as [number, number, number, number]; const l = (bx - ax) ** 2 + (bz - az) ** 2 || 1; const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l)); return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t); };
    const fences = Array.from({ length: yards.duvar.length / 7 }, (_, i) => i * 7).filter((i) => !inPoly((yards.duvar[i]! + yards.duvar[i + 2]!) / 20, (yards.duvar[i + 1]! + yards.duvar[i + 3]!) / 20, TERMINAL_APRON));
    const way: [number, number][] = [...at(-1420, -1706, 45).flatMap((c): [number, number][] => [6, 10, 14].map((d) => [c.x + Math.sin(c.yaw) * d, c.z + Math.cos(c.yaw) * d])), [-1420, -1700], [-1435, -1687], [-1450, -1672]];
    for (const [x, z] of way) for (const i of fences) expect(apart(x, z, i), `${x.toFixed(0)},${z.toFixed(0)}`).toBeGreaterThan(1.6);
    for (const id of COACH_IDS.striped) expect(lookOf(id).variant % 2).toBe(0);
    for (const id of COACH_IDS.plain) expect(lookOf(id).variant % 2).toBe(1);
  });
  it('cars of the scenery stand on the asphalt or in a car park as well', () => {
    const bad: string[] = []; let n = 0;
    const lots = [...town.areas.filter((a) => a.kind === 'parking').map((a) => a.p), ...s.bays, ...GRAVEL_LOTS.map((q) => q.ring), QUAY, LOT];
    for (const k of cars) { const v = l.items[k] ?? []; for (let i = 0; i < v.length; i += STRIDE) {
      const [x, z, yaw] = [v[i]!, v[i + 2]!, v[i + 3]!];
      // Scooters stand on the sidewalk in Biga too (docs/gezi/carsi-ara.md), or where the photo has them, but not at a crossing or a gate. Taxis wait on the paved bay behind it.
      if (k === 'moto') { if (s.passage(x, z, 0.2) && !PLACED.some((q) => q.kind === 'moto' && Math.hypot(q.x - x, q.z - z) < 0.05)) bad.push(`moto ${x.toFixed(0)},${z.toFixed(0)}`); continue; }
      const taxi = TAXIS.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.05);
      n++; const [hw, hl] = k === 'midibus' ? [1.05, 3.6] : k === 'minibus' ? [1, 2.9] : [0.88, 2.15];
      for (const f of [-hl, 0, hl]) for (const r of [-hw, hw]) { const px = x - Math.sin(yaw) * f + Math.cos(yaw) * r, pz = z - Math.cos(yaw) * f - Math.sin(yaw) * r, q = s.near(px, pz); if (s.medianH(px, pz) && q.c > 0 || !(q.c < 0.1 || lots.some((p) => inPoly(px, pz, p)) || (taxi && q.s > 0))) { bad.push(`${k} ${x.toFixed(0)},${z.toFixed(0)}`); break; } }
    } }
    expect(n).toBeGreaterThan(500);
    expect([...new Set(bad)]).toEqual([]);
  });
});
