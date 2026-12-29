import { expect, it } from 'vitest';
import { shapeOf } from '../client/src/game/car';
import { SPECS } from '../client/src/game/specs';
import { WALKS } from '../client/src/world/carsi';
import { ChunkBuilder } from '../client/src/world/chunk';
import { L } from '../client/src/world/layers';
import { CHUNK } from '../client/src/world/surface';
import { solids } from './sokak';
import { real, town } from './tarama';

type P = readonly [number, number];
/** The way a driver takes across Tekel Meydanı from every street into every other, x and z; corners are rounded below. */
const WAYS: Record<string, readonly P[]> = {
  'Bayram, Okul': [[-86.1, 235.2], [-105.4, 283.1], [-107.6, 289.8], [-114.8, 299], [-121.6, 306.8], [-121.8, 310.8], [-120.8, 316.4], [-120.4, 320.5], [-122.3, 336], [-132.3, 367.4], [-139.4, 386], [-145.6, 402.5], [-155.6, 430], [-161.6, 451.2]],
  'Bayram, Sezai Suda': [[-105.4, 283.1], [-107.6, 289.8], [-114.8, 299], [-121.6, 306.8], [-126.4, 298], [-135, 275.4]],
  'Bayram, Yeniyol': [[-107.6, 289.8], [-114.8, 299], [-121.6, 306.8], [-126, 310.6], [-131.4, 310.6], [-146.3, 311.4]],
  'Bayram, Cumru': [[-107.6, 289.8], [-114.8, 299], [-121.6, 306.8], [-121.8, 310.8], [-119.6, 316.4], [-113.4, 317], [-105.6, 324], [-89.6, 334.9]],
  'Yeniyol, Okul': [[-146.3, 311.4], [-131.4, 310.6], [-123, 311.5], [-120.6, 318], [-122.3, 336]],
  'Yeniyol, Cumru': [[-146.3, 311.4], [-131.4, 310.6], [-122, 313.6], [-113.4, 317], [-105.6, 324]],
  'Yeniyol, Sezai Suda': [[-146.3, 311.4], [-131.4, 310.6], [-124.6, 310.8], [-121.8, 306.2], [-123.8, 300.8], [-128, 294.4], [-135, 275.4]],
  'Cumru, Okul': [[-89.6, 334.9], [-105.6, 324], [-113.4, 317], [-119.4, 317.2], [-120.6, 323], [-122.3, 336]],
  'Cumru, Yeniyol': [[-89.6, 334.9], [-105.6, 324], [-113.4, 317], [-122, 313.6], [-131.4, 310.6], [-146.3, 311.4]],
  'Cumru, Sezai Suda': [[-105.6, 324], [-113.4, 317], [-121, 314], [-123.6, 305], [-126.4, 298], [-135, 275.4]],
};
/** Streets too narrow for the village bus. */
const NARROW: Record<string, readonly P[]> = {
  'Çınarlı, Okul': [[-184, 372.8], [-175, 357], [-172.6, 353.4], [-172, 352.6], [-170, 353], [-142, 363.7], [-132.3, 367.4], [-139.4, 386]],
  'above the park': [[-131.4, 310.6], [-130.6, 316], [-133.9, 335], [-137.2, 352], [-142, 363.7]],
};
/** Cuts the corners three times over: every turn becomes a curve. */
const rounded = (p: readonly P[]): readonly P[] => { let q = p; for (let k = 0; k < 3; k++) { const o: P[] = [q[0]!]; for (let i = 0; i + 1 < q.length; i++) { const [a, b] = [q[i]!, q[i + 1]!]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } o.push(q.at(-1)!); q = o; } return q; };

it.skipIf(!real)('lets cars, minibuses and the village bus through in every direction', () => {
  const { ground, surface } = solids(), bad = new Set<string>();
  const drive = (kind: 'sedan' | 'minibus' | 'otobus', name: string, line: readonly P[]): void => {
    const { at, r } = shapeOf(SPECS[kind]);
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i]!, line[i + 1]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      for (let t = 0; t < l; t += 0.4) for (const f of at) { const [x, z] = [a[0] + dx * (t + f), a[1] + dz * (t + f)]; if (ground.collide(x, z, r, surface.h(x, z) + 0.1).hit) bad.add(`${kind} ${name}: ${x.toFixed(0)}, ${z.toFixed(0)}`); }
    }
  };
  for (const [name, p] of Object.entries(WAYS)) for (const k of ['sedan', 'minibus', 'otobus'] as const) drive(k, name, rounded(p));
  for (const [name, p] of Object.entries(NARROW)) for (const k of ['sedan', 'minibus'] as const) drive(k, name, p);
  expect([...bad]).toEqual([]);
}, 300_000);

it.skipIf(!real)('has whole kerbs and plain slabs where people start', () => {
  const { surface: s } = town(), g = s.grid, b = new ChunkBuilder(s), tiles = new Map<string, ReturnType<ChunkBuilder['build']>['ground']>();
  const tile = (x: number, z: number) => { const ox = g.minX + Math.floor((x - g.minX) / CHUNK) * CHUNK, oz = g.minZ + Math.floor((z - g.minZ) / CHUNK) * CHUNK, k = `${ox},${oz}`; let m = tiles.get(k); if (!m) tiles.set(k, (m = b.build(ox, oz).ground)); return { m, x: x - ox, z: z - oz }; };
  /** Does an upright piece of kerb stand within 20 cm of this place? */
  const kerb = (X: number, Z: number) => {
    const { m, x, z } = tile(X, Z);
    for (let i = 0; i < m.idx.length; i += 3) {
      const v = [m.idx[i]!, m.idx[i + 1]!, m.idx[i + 2]!], P = v.map((j) => [m.pos[j * 3]!, m.pos[j * 3 + 1]!, m.pos[j * 3 + 2]!] as const) as [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]]; if (m.lay[v[0]! * 4] !== L.kerb) continue;
      const area = Math.abs((P[1][0] - P[0][0]) * (P[2][2] - P[0][2]) - (P[2][0] - P[0][0]) * (P[1][2] - P[0][2])), ys = P.map((q) => q[1]); if (area > 1e-3 || Math.max(...ys) - Math.min(...ys) < 0.08) continue;
      for (const [p, q] of [[P[0], P[1]], [P[1], P[2]], [P[2], P[0]]] as const) { const dx = q[0] - p[0], dz = q[2] - p[2], l = dx * dx + dz * dz; if (l < 1e-4) continue; const u = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[2]) * dz) / l)); if (Math.hypot(x - p[0] - dx * u, z - p[2] - dz * u) < 0.2) return true; }
    }
    return false;
  };
  for (const [x, z] of [[-122.9, 321.6], [-123.1, 323.7], [-125.6, 316.9], [-122.6, 297.6], [-113.6, 301.6]] as const) expect(kerb(x, z), `kerb is missing at ${x}, ${z}`).toBe(true);
  // slits of the cutting: across the parking bay of Okul Sokak, out of the corner of Bayram, over the square
  for (const [x, z] of [[-123.9, 330.1], [-124.2, 332.3], [-119.7, 300.1], [-117.4, 306]] as const) expect(kerb(x, z), `a sheet stands at ${x}, ${z}`).toBe(false);
  // the ground round the start place is one kind of slab, not a mix of two patterns
  for (let X = -124; X <= -116; X += 0.5) for (let Z = 293; Z <= 299; Z += 0.5) {
    const n = s.near(X, Z); if (n.c < 0.4 || n.s > -0.1) continue; const { m, x, z } = tile(X, Z);
    for (let i = 0; i < m.idx.length; i += 3) {
      const v = [m.idx[i]!, m.idx[i + 1]!, m.idx[i + 2]!], [ax, az, bx, bz, cx, cz] = v.flatMap((j) => [m.pos[j * 3]!, m.pos[j * 3 + 2]!]) as [number, number, number, number, number, number];
      const e = [(bx - ax) * (z - az) - (bz - az) * (x - ax), (cx - bx) * (z - bz) - (cz - bz) * (x - bx), (ax - cx) * (z - cz) - (az - cz) * (x - cx)]; if (!(e.every((q) => q > 1e-6) || e.every((q) => q < -1e-6))) continue;
      expect(v.map((j) => [m.lay[j * 4], m.lay[j * 4 + 3]]), `${X}, ${Z}`).toEqual(v.map(() => [L.sidewalk, WALKS.levha]));
    }
  }
}, 120_000);
