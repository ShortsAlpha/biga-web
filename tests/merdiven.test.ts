import { beforeAll, describe, expect, it } from 'vitest';
import { BED_BUSHES, BEDS, bedAt, FLIGHT, flightAt, flightLift, MAVI, PATIKA, stepY } from '../client/src/world/merdiven';
import { newOut } from '../client/src/world/buildings/geo';
import { real } from './hayvan-sehir';
import { solids } from './sokak';
import { town as built } from './tarama';

/** The steps from Yeniyol Caddesi up to Okul Sokak, with the fountain at the top; seven visitors missed them. */
describe.skipIf(!real)('Yeniyol basamakları', () => {
  let S: ReturnType<typeof solids>;
  beforeAll(() => { S = solids(); }, 600_000);
  const h = (x: number, z: number) => S.surface.h(x, z), floor = (x: number, z: number) => S.surface.groundAt(x, z, h(x, z) + 0.4) + S.surface.lift(x, z);
  it('climb all the way, step by step, and never lie under the hill', () => {
    let last = -Infinity;
    for (let k = 0; k < FLIGHT.n; k++) { const y = stepY(k, h); expect(y - last, `basamak ${k}`).toBeGreaterThan(-0.05); if (k) expect(y - last, `basamak ${k}`).toBeLessThan(0.45); last = y; }
    expect(stepY(FLIGHT.n - 1, h) - stepY(0, h)).toBeGreaterThan(4);
    expect(flightLift(...flightAt(FLIGHT.len + 0.3, 0), h)).toBe(0);
  });
  it('can be walked on both sides of the railing, from the street below to the one above', () => {
    for (const d of [-1, 1]) for (let u = -1.5; u < FLIGHT.len + 2.5; u += 0.2) {
      const [x, z] = flightAt(u, d), [a, b] = flightAt(u + 0.2, d), y = floor(x, z);
      expect(S.ground.collide(x, z, 0.3, y).hit, `u ${u.toFixed(1)} d ${d}`).toBe(false);
      expect(Math.abs(floor(a, b) - y), `u ${u.toFixed(1)} d ${d}`).toBeLessThan(0.5);
    }
  });
  it('the blue steps and the broken ones climb as evenly, from the pavement to the street above', () => {
    for (const F of [MAVI, PATIKA]) {
      let last = -Infinity;
      for (let k = 0; k < F.n; k++) { const y = stepY(k, h, F); if (k) { expect(y - last, `basamak ${k}`).toBeGreaterThan(-0.05); expect(y - last, `basamak ${k}`).toBeLessThan(0.45); } last = y; }
      expect(last - stepY(0, h, F)).toBeGreaterThan(2.5);
      for (let u = -0.6; u < F.len + 0.6; u += 0.2) { const [x, z] = flightAt(u, 0, F), [a, b] = flightAt(u + 0.2, 0, F), y = floor(x, z); expect(S.ground.collide(x, z, 0.3, y).hit, `u ${u.toFixed(1)}`).toBe(false); expect(Math.abs(floor(a, b) - y), `u ${u.toFixed(1)}`).toBeLessThan(0.5); }
    }
  });
  it('no car drives there', () => {
    const near = S.surface.data.roads.filter((r) => r.car && r.p.some((v, i) => i % 2 === 0 && i + 3 < r.p.length && [0.25, 0.5, 0.75].some((t) => { const x = v + (r.p[i + 2]! - v) * t, z = r.p[i + 1]! + (r.p[i + 3]! - r.p[i + 1]!) * t; return flightLift(x, z, () => 0) > 0; })));
    expect(near.map((r) => r.id)).toEqual([]);
  });
  it('the beds hold their bushes, and the model has steps, beds and fountain', () => {
    expect(BED_BUSHES.length).toBeGreaterThan(BEDS.length * 4);
    for (const [x, z] of BED_BUSHES) expect(bedAt(x, z, h) - h(x, z)).toBeGreaterThan(0.1);
    const { builder } = built(), k = builder.prep.findIndex((p) => p.b.id === 'e200'); expect(k).toBeGreaterThan(-1);
    for (const lod of [0, 1, 2]) { const o = newOut(); builder.one(o, k, lod); expect(o.solid.raw().index.length).toBeGreaterThan(500); }
  });
});
