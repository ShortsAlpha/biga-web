import { beforeAll, describe, expect, it } from 'vitest';
import { isCoach } from '../client/src/game/birlik';
import { STEP, forward, makeCar, stepCar } from '../client/src/game/car';
import type { Home } from '../client/src/game/fleet';
import { SPECS } from '../client/src/game/specs';
import { real } from './laidout';
import { streets } from './sokak';

type Way = [number, number][];
/** Yazıhanenin önündeki yolun ortası, trafiğin yönünde. */
const AVENUE: Way = [[277.3, 67.6], [262, 67.6], [240, 67.6]];
/** Peronların önünden dönüp D200'e. */
const OUT: Way = [[-1445, -1712], [-1470, -1738], [-1484, -1755], [-1494, -1769], [-1491, -1786], [-1478, -1798.5]];
/** Köy otobüslerinin alanından iki yandaki dar sokaklara; `waits`: direksiyonu çevirmeden önce kaç saniye düz gidilir. */
const LOT: Record<string, { way: Way; waits: number[] }> = {
  p900037: { way: [[159.2, -185], [164.9, -175], [171.7, -163], [179.7, -149]], waits: [0, 0.6, 1.2] },
  p900028: { way: [[165.8, -226.1], [170.7, -217.4], [176.6, -207]], waits: [1.4, 1.9, 2.4] },
  p900006: { way: [[125.5, -244.3], [130.4, -235.7], [136.3, -225.3]], waits: [1.6, 2.1, 2.6] },
};

describe.skipIf(!real)('Biga Birlik midibüsleri yerinden çıkar', () => {
  let S: Awaited<ReturnType<typeof streets>>;
  beforeAll(async () => { S = await streets(); }, 900_000);
  const at = (x: number, z: number, d: number) => S.fleet.filter((c) => isCoach(c.kind) && Math.hypot(c.x - x, c.z - z) < d);

  /**
   * Yalnız tuşlarla sürer, her tuş ya basılı ya değil: önce S ile `back` metre düz geri (yoksa hiç), sonra W, A ve D ile sırayla noktalara.
   * `wait`: direksiyonu çevirmeden önceki saniye; `top`: bu hızın üstünde W bir an bırakılır. İlk temasta biter.
   */
  const leave = (q: Home, way: Way, o: { back?: number; wait?: number; top?: number } = {}) => {
    const c = makeCar(SPECS[q.kind], q.x, S.ground.groundAt(q.x, q.z), q.z, q.yaw);
    const others = S.standingBut(q);
    const step = (throttle: number, steer: number) => { stepCar(c, { throttle, steer, hand: false }, S.ground, others); return c.hit > 0; };
    const end = (how: string) => ({ id: q.id, ...o, how: c.hit > 0 ? `${how}: ${c.hitId || 'duvar'} ${c.x.toFixed(1)},${c.z.toFixed(1)}` : how, road: S.surface.near(c.x, c.z).c < -0.5 });
    if (o.back) {
      for (let t = 0; Math.hypot(c.x - q.x, c.z - q.z) < o.back; t += STEP) if (step(forward(c) > -3 ? -1 : 0, 0) || t > 20) return end('geride çarptı');
      while (forward(c) < 0) if (step(1, 0)) return end('geride çarptı');
    }
    for (let t = 0, i = 0; t < 60; t += STEP) {
      const [dx, dz] = [way[i]![0] - c.x, way[i]![1] - c.z];
      if (Math.hypot(dx, dz) < 4 && ++i === way.length) return end('yolda');
      const off = Math.atan2(dx * -Math.cos(c.yaw) + dz * Math.sin(c.yaw), -dx * Math.sin(c.yaw) - dz * Math.cos(c.yaw)); // sola
      if (step(forward(c) < (o.top ?? 99) ? 1 : 0, t < (o.wait ?? 0) || Math.abs(off) < 0.06 ? 0 : Math.sign(off))) return end('çarptı');
      if (forward(c) < -0.05) return end('geri kaçtı');
    }
    return end('takıldı');
  };
  const free = { how: 'yolda', road: true };

  it('yazıhanenin önünden: W basılı, direksiyon yola, geri vitessiz', () => {
    const list = at(292, 62, 15).sort((a, b) => a.x - b.x);
    expect(list.length).toBe(2);
    const [front, rear] = list as [Home, Home];
    // Kimi direksiyonu hemen çevirir, kimi birkaç metre sonra: öndeki park etmiş araba o zaman da uzakta kalmalı.
    for (const wait of [0, 0.8, 1.6, 2.4]) expect(leave(front, AVENUE, { wait })).toMatchObject(free);
    for (const wait of [0, 0.6, 1.2]) expect(leave(rear, [[288, 69], ...AVENUE], { wait })).toMatchObject(free);
    const apart = rear.x - front.x - (SPECS[front.kind].length + SPECS[rear.kind].length) / 2;
    expect(apart).toBeGreaterThan(3);
    expect(apart).toBeLessThan(4);
  });
  it('köy otobüslerinin arasından: ileri, burun sokağa çıkınca direksiyon', () => {
    const list = at(150, -190, 75);
    expect(list.map((c) => c.id).sort()).toEqual(Object.keys(LOT).sort());
    for (const q of list) for (const wait of LOT[q.id]!.waits) expect(leave(q, LOT[q.id]!.way, { top: 4, wait })).toMatchObject(free);
  });
  it('perondan: düz geri, sonra ileri, D200\'e', () => {
    const list = at(-1420, -1706, 45);
    expect(list.length).toBe(4);
    for (const q of list) for (const back of [11, 13, 15]) expect(leave(q, OUT, { back, top: 5 })).toMatchObject(free);
  });
});
