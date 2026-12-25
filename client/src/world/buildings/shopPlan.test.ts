import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { WorldData } from '@shared/world';
import { DOOR_W, planShop } from './shopPlan';

const world = fileURLToPath(new URL('../../../public/world/world.json', import.meta.url));
describe.skipIf(!existsSync(world))('dükkân planı', () => {
  const d = JSON.parse(readFileSync(world, 'utf8')) as WorldData;
  it('kapı ve masalar dükkânın içinde, masalar kapıyı kapatmaz, sonuç hep aynı', () => {
    let n = 0;
    for (const b of d.buildings) for (const s of b.shops ?? []) {
      const k = s.edge * 2, m = (s.edge * 2 + 2) % b.p.length, len = Math.hypot(b.p[m]! - b.p[k]!, b.p[m + 1]! - b.p[k + 1]!), a = planShop(b.id, s, len, d.places[s.place], 9);
      if (a.u1 - a.u0 < 1.05) continue; n++;
      expect(a.door[0]).toBeGreaterThanOrEqual(a.u0 - 1e-6); expect(a.door[1]).toBeLessThanOrEqual(a.u1 + 1e-6); expect(a.door[1] - a.door[0]).toBeCloseTo(DOOR_W, 6);
      for (const u of a.tables) { expect(u).toBeGreaterThan(a.u0); expect(u + 0.6).toBeLessThan(a.u1); expect(u + 0.6 < a.door[0] || u > a.door[1]).toBe(true); }
      expect(planShop(b.id, s, len, d.places[s.place], 9).door).toEqual(a.door);
    }
    expect(n).toBeGreaterThan(500);
  });
});
