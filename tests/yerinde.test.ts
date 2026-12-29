import { beforeAll, describe, expect, it } from 'vitest';
import { STEP, forward, makeCar, stepCar } from '../client/src/game/car';
import type { Home } from '../client/src/game/fleet';
import { SPECS } from '../client/src/game/specs';
import { real } from './laidout';
import { streets } from './sokak';

/**
 * Belli bir yeri olan araçlar. Servis minibüsü Köfteci Akif'in yanındaki boş arsada durur, dükkânın önünde değil: yerini oyunun sahibi gösterdi.
 * Dükkânın önünde görülenler turdaki servislerdir (lines.ts), birkaç dakikada bir gelip kısa süre beklerler.
 */
const PLACES = [['ikikapili', -101, 45], ['golf8', -18.9, 57.9], ['belediye', 77.3, 4]] as const;

describe.skipIf(!real)('yeri belli araçlar yerinde', () => {
  let S: Awaited<ReturnType<typeof streets>>;
  beforeAll(async () => { S = await streets(); }, 900_000);

  it.each(PLACES)('%s (%s, %s): tek, yerinde ve yola çıkabilir', (kind, x, z) => {
    const all = S.fleet.filter((c) => c.kind === kind);
    expect(all).toHaveLength(1);
    const q = all[0]!;
    expect(Math.hypot(q.x - x, q.z - z)).toBeLessThan(1);
    expect(freeWay(q)).not.toBe('');
  });
  it('köy otobüsleri ve Biga Birlik midibüsleri eksik değil', () => {
    expect(S.fleet.filter((c) => c.kind === 'otobus').length).toBeGreaterThanOrEqual(8);
    expect(S.fleet.filter((c) => c.kind === 'temsa' || c.kind === 'otokar')).toHaveLength(9);
  });

  /** İlk denemede hiçbir şeye değmeden on iki metre: önce `back` metre geri, sonra W ile, direksiyon baştan sona aynı yanda. Boş metin: çıkış yok. */
  function freeWay(q: Home): string {
    const others = S.standingBut(q);
    for (const back of [0, 2, 5, 8]) for (const turn of [0, 0.4, -0.4, 1, -1]) for (const rear of back ? [0, 1, -1] : [0]) {
      const c = makeCar(SPECS[q.kind], q.x, S.ground.groundAt(q.x, q.z), q.z, q.yaw);
      const hit = (throttle: number, steer: number) => { stepCar(c, { throttle, steer, hand: false }, S.ground, others); return c.hit > 0; };
      let ok = true;
      let t = 0;
      while (ok && back && Math.hypot(c.x - q.x, c.z - q.z) < back && (t += STEP) < 12) ok = !hit(forward(c) > -2 ? -1 : 0, rear);
      const from = { x: c.x, z: c.z };
      for (t = 0; ok && t < 14; t += STEP) {
        ok = !hit(forward(c) < 4 ? 1 : 0, turn);
        if (ok && Math.hypot(c.x - from.x, c.z - from.z) > 12) return `geri ${back} m, direksiyon ${turn}`;
        if (ok && turn && t > 4 && Math.hypot(c.x - q.x, c.z - q.z) > 10) return `geri ${back} m, direksiyon ${turn}`;
      }
    }
    return '';
  }
});
