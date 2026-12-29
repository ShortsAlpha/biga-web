import { beforeAll, describe, expect, it } from 'vitest';
import { makeWalker, stepWalker } from '../client/src/game/walker';
import { AMFI, AMFI_SEATS, amfiAt, amfiLift, inAmfi, onStair, STAIRS } from '../client/src/world/amfi';
import { newOut } from '../client/src/world/buildings/geo';
import { STRIDE } from '../client/src/world/layout';
import { find, indexOf } from '../client/src/ui/search';
import { real } from './laidout';
import { solids } from './sokak';
import { town as built } from './tarama';

/** Şehir Parkı'ndaki amfi: basamaklarına çıkılır ve oturulur, dış duvardan düşülmez, içinde ağaç ve eşya yoktur. */
describe.skipIf(!real)('amfi', () => {
  let S: ReturnType<typeof solids>;
  beforeAll(() => { S = solids(); }, 600_000);
  const go = (from: [number, number], to: [number, number], seconds = 30) => {
    const w = makeWalker(from[0], S.ground.groundAt(from[0], from[1]), from[1], 0);
    let drop = 0;
    for (let t = 0; t < seconds; t += 1 / 60) {
      const [dx, dz] = [to[0] - w.x, to[1] - w.z], d = Math.hypot(dx, dz);
      if (d < 0.05) {
        // The body follows the step within a moment.
        for (let i = 0; i < 30; i++) stepWalker(w, { dx: 0, dz: 0, run: false, jump: false }, S.ground, [], null, 1 / 60);
        break;
      }
      const y = w.y;
      stepWalker(w, { dx: dx / d, dz: dz / d, run: false, jump: false }, S.ground, [], null, 1 / 60);
      drop = Math.max(drop, y - w.y);
    }
    return { w, left: Math.hypot(to[0] - w.x, to[1] - w.z), up: w.y - S.surface.h(w.x, w.z), drop };
  };
  it('dört merdivenden ve basamaklardan en üste çıkılır, aşağı inilir', () => {
    for (const d of [...STAIRS, -40, 15, 80]) {
      const up = go(amfiAt(9, d), amfiAt(18, d));
      expect(up.left, `yön ${d}`).toBeLessThan(0.1);
      expect(up.up).toBeGreaterThan(AMFI.rows * AMFI.rise - 0.1);
      expect(go(amfiAt(18, d), amfiAt(9, d)).left).toBeLessThan(0.1);
    }
  });
  it('en üst sıradan dışarı, dışarıdan içeri geçilmez', () => {
    for (let d = AMFI.from + 4; d < AMFI.to - 4; d += 8) {
      const out = go(amfiAt(17.9, d), amfiAt(23, d), 5);
      expect(Math.hypot(out.w.x - AMFI.x, out.w.z - AMFI.z), `yön ${d}`).toBeLessThan(AMFI.out);
      const into = go(amfiAt(21, d), amfiAt(12, d), 6);
      expect(Math.hypot(into.w.x - AMFI.x, into.w.z - AMFI.z), `yön ${d}`).toBeGreaterThan(AMFI.out);
    }
  });
  it('yerleri basamak kenarındadır, ayak bir alttakindedir, merdiven boş kalır', () => {
    expect(AMFI_SEATS.length).toBeGreaterThan(200);
    for (const q of AMFI_SEATS) {
      const dir = (Math.atan2(q.x - AMFI.x, -(q.z - AMFI.z)) * 180) / Math.PI;
      expect(onStair(dir)).toBe(false);
      // The row behind is one step higher, and one looks at the middle.
      expect(amfiLift(...q.out) - amfiLift(q.x, q.z)).toBeCloseTo(AMFI.rise, 5);
      expect(-Math.sin(q.yaw) * (AMFI.x - q.x) - Math.cos(q.yaw) * (AMFI.z - q.z)).toBeGreaterThan(5);
    }
  });
  it('içinde ağaç, bank, direk yok; yazı yok; aramada bulunur', () => {
    const bad: string[] = [];
    for (let i = 0; i < S.layout.trees.length; i += 8) if (inAmfi(S.layout.trees[i + 1]!, S.layout.trees[i + 3]!)) bad.push('ağaç');
    for (const [k, v] of Object.entries(S.layout.items)) for (let i = 0; i < v.length; i += STRIDE) if (inAmfi(v[i]!, v[i + 2]!)) bad.push(k);
    expect(bad).toEqual([]);
    const { builder } = built();
    const o = newOut();
    builder.one(o, builder.prep.findIndex((p) => p.b.id === 'e78'), 0);
    expect(o.solid.raw().index.length).toBeGreaterThan(2000);
    expect(o.text.raw().index.length).toBe(0);
    expect(find(indexOf(S.data), 'amfi')[0]?.name).toBe('Şehir Parkı Amfisi');
  });
  it('üst kattaki tabela aramada bulunur', () => {
    const f = find(indexOf(S.data), 'semih mobilya')[0];
    expect(f?.name).toBe('Semih Mobilya');
    expect(Math.hypot(f!.x - 127, f!.z - 522)).toBeLessThan(12);
  });
});
