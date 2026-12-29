import { beforeAll, describe, expect, it } from 'vitest';
import type { Road } from '@shared/world';
import { real, town, type Town } from './tarama';

/** Streets run level onto a bridge (docs/notlar-sonuc-2.md, "Yokuş"): no sudden step beside its ends, whatever the height data says. */
describe.skipIf(!real)('köprü başları', () => {
  let T: Town;
  beforeAll(() => { T = town(); }, 900_000);
  /** Heights each metre along a street, on the level one comes with. */
  const walk = (r: Road) => { const o: { x: number; z: number; y: number }[] = [], p = r.p; let y = NaN; for (let i = 2; i < p.length; i += 2) { const l = Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!); for (let t = 0; t < l; t++) { const x = p[i - 2]! + ((p[i]! - p[i - 2]!) * t) / l, z = p[i - 1]! + ((p[i + 1]! - p[i - 1]!) * t) / l; y = T.surface.groundAt(x, z, Number.isNaN(y) ? undefined : y + 0.5); o.push({ x, z, y }); } } return o; };
  it('Atatürk Köprüsü: kavşak, köprü başı ve köprü aynı düzlükte', () => {
    const y = (x: number, z: number) => T.surface.groundAt(x, z), here = y(-5, -281.5); expect(here).toBeGreaterThan(28.3);
    for (const [x, z] of [[-14, -273], [0, -284.6], [4.4, -287.3], [12, -293]] as const) expect(Math.abs(y(x, z) - here), `${x} ${z} ${y(x, z).toFixed(2)}`).toBeLessThan(0.45);
    expect(y(23, -285)).toBeLessThan(25.2); // the car park below stays where it is
  });
  it('hiçbir araba yolu köprü yanında 8 metrede 1,2 metreden çok inip çıkmaz', () => {
    const ends = T.data.roads.filter((r) => r.bridge && r.car).flatMap((r) => [[r.p[0]!, r.p[1]!], [r.p.at(-2)!, r.p.at(-1)!]] as const), bad: string[] = [];
    // down to the car parks by the river it may be steeper: service roads are left out
    for (const r of T.data.roads) { if (!r.car || r.bridge || /^(service|track)$/.test(r.cls)) continue; const q = walk(r); for (let i = 0; i + 8 < q.length; i++) { const m = q[i + 4]!; if (!ends.some(([x, z]) => Math.hypot(m.x - x, m.z - z) < 40)) continue; if (Math.abs(q[i + 8]!.y - q[i]!.y) > 1.2) { bad.push(`${r.name ?? r.id} ${m.x.toFixed(0)} ${m.z.toFixed(0)} ${(q[i + 8]!.y - q[i]!.y).toFixed(1)}`); break; } } }
    expect(bad).toEqual([]);
  });
});
