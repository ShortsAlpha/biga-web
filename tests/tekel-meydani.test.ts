import { expect, it } from 'vitest';
import { shapeOf } from '../client/src/game/car';
import { SPECS } from '../client/src/game/specs';
import { solids } from './sokak';
import { real } from './tarama';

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
