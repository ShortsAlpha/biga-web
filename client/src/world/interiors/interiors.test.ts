import type { Building } from '@shared/world';
import { describe, expect, it } from 'vitest';
import { ROOMS } from './dukkanlar';
import { buildHead } from './head';
import { HEADS } from './heads';
import { script, whereIs } from './people';
import { clearance, Shell } from './solids';

const KAHVE = { id: 'w1323975194', p: [-30.1, 51, -30.1, 55.9, -22.8, 55.7, -22.4, 51.8, -25.1, 50.8], f: 3, h: 9.6, front: [2, 0, 4] } as unknown as Building, BAHARAT = { id: 'w1323975168', p: [-29.8, 59.5, -24.9, 59.5, -23.8, 56.1, -29.8, 55.9], f: 2, h: 6.6, front: [1, 3] } as unknown as Building;
const ground = (x: number) => 37.15 - (x + 22.6) * 0.073, shells = [new Shell(ROOMS[0]!, KAHVE, ground), new Shell(ROOMS[1]!, BAHARAT, ground)];

describe('friends', () => {
  it('fill every round without gaps or jumps, both screens alike', () => {
    for (let k = 1000; k < 1040; k++) for (const who of ['sahip', 'dost'] as const) {
      const legs = script(k)[who]; expect(legs[0]!.t0).toBe(0); for (let i = 1; i < legs.length; i++) expect(legs[i]!.t0).toBeCloseTo(legs[i - 1]!.t1, 6); expect(legs.at(-1)!.t1).toBeCloseTo(900, 6);
      let last = whereIs(who, k * 9e5); for (let t = 0.5; t < 901; t += 0.5) { const n = whereIs(who, k * 9e5 + t * 1000); expect(Math.hypot(n.x - last.x, n.z - last.z)).toBeLessThan(0.7); last = n; }
    }
  });
});
describe('shops', () => {
  it('have a floor above the ground everywhere, with a low step at every door', () => {
    for (const s of shells) for (let x = s.box[0]; x < s.box[2]; x += 0.1) for (let z = s.box[1]; z < s.box[3]; z += 0.1) { const f = s.floor(x, z); if (f !== null) expect(f).toBeGreaterThan(ground(x) + 0.01); }
    expect(shells[0]!.floor(-22.75, 54.2)! - ground(-22.4)).toBeLessThan(0.3); expect(shells[1]!.floor(-24.5, 58.3)! - ground(-24.2)).toBeLessThan(0.15); expect(shells[1]!.floor(-29.7, 58.3)! - ground(-30)).toBeLessThan(0.15);
  });
  it('stop the camera at walls and let it through doors', () => {
    const y = shells[1]!.y + 1.5, a = { x: -27, y, z: 58.3 }; expect(clearance(shells, a, { x: -27, y, z: 62 })).toBeLessThan(0.35); expect(clearance(shells, a, { x: -31, y, z: 58.3 })).toBe(1); expect(clearance(shells, a, { x: -27, y: y + 3, z: 58.3 })).toBeLessThan(0.3);
  });
});
describe('heads', () => {
  it('are whole, keep to their budget and move only where they should', () => {
    for (const spec of Object.values(HEADS)) { const h = buildHead(spec, true); expect(h.idx.length / 3).toBeLessThan(19_000); expect(h.pos.every(Number.isFinite) && h.nor.every(Number.isFinite)).toBe(true); expect(Math.max(...h.idx)).toBeLessThan(h.pos.length / 3); for (const m of h.morphs) expect(Math.max(...m.pos.map(Math.abs))).toBeLessThan(40); }
  });
});
