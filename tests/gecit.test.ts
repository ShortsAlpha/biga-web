import { beforeAll, describe, expect, it } from 'vitest';
import { archParts } from '../client/src/world/places';
import { real } from './laidout';
import { solids } from './sokak';

type P = [number, number];
/** D555 üstündeki kemerli yaya köprüsü: iki rampadan ve merdivenden çıkılır, kimse takılmaz ya da düşmez, altından araç geçer. */
describe.skipIf(!real)('kemerli yaya köprüsü', () => {
  let S: ReturnType<typeof solids>;
  beforeAll(() => { S = solids(); }, 600_000);
  const A = archParts();
  const line = (a: number[]) => Array.from({ length: a.length / 2 }, (_, i): P => [a[i * 2]!, a[i * 2 + 1]!]);
  /** Ucundan üç metre ötesi: oradan yaklaşılır. */
  const beyond = (p: P[]): P => { const [a, b] = [p[p.length - 2]!, p[p.length - 1]!], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [b[0] + ((b[0] - a[0]) / l) * 3, b[1] + ((b[1] - a[1]) / l) * 3]; };
  const dense = (w: P[]) => w.flatMap((p, i) => { if (!i) return [p]; const q = w[i - 1]!, n = Math.max(1, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]) / 2.5)); return Array.from({ length: n }, (_, j): P => [q[0] + ((p[0] - q[0]) * (j + 1)) / n, q[1] + ((p[1] - q[1]) * (j + 1)) / n]); });
  const [west, east, stairs, over] = [line(A.ramps[0]!), line(A.ramps[1]!), line(A.stairs), [A.at(-1.4, 0), A.at(A.len / 2, 0), A.at(A.len + 1.4, 0)] as P[]];
  const down = (p: P[]): P[] => [...p, beyond(p)];
  const up = (p: P[]) => down(p).reverse();

  it.each([['batı rampası, doğu rampası', [...up(west), ...over, ...down(east)]], ['doğu, batı', [...up(east), ...over.slice().reverse(), ...down(west)]], ['merdiven, doğu rampası', [...up(stairs), A.at(-1.3, 0), ...over.slice(1), ...down(east)]], ['batı rampası, merdiven', [...up(west), A.at(-1.3, 0), ...down(stairs)]]] as [string, P[]][])('%s: yürünür, itilse de', (_, way) => {
    for (const push of [0, 0.6, -0.6]) {
      const w = dense(way);
      let [x, z] = w[0]!;
      let y = S.ground.groundAt(x, z, 29.4);
      let [i, top, fall] = [1, y, 0];
      for (let t = 0; t < 60 * 120 && i < w.length; t++) {
        const [dx, dz] = [w[i]![0] - x, w[i]![1] - z], d = Math.hypot(dx, dz);
        if (d < 0.9) { i++; continue; }
        const k = Math.sin(t / 40) > 0 ? push : 0;
        const h = S.ground.collide(x + ((dx - dz * k) / d) * 0.053, z + ((dz + dx * k) / d) * 0.053, 0.3, y);
        const g = S.ground.groundAt(h.x, h.z, y);
        fall = Math.max(fall, Math.abs(y - g));
        [x, z, y] = [h.x, h.z, g];
        top = Math.max(top, y);
      }
      expect(i, `itme ${push}: (${x.toFixed(1)}, ${z.toFixed(1)})`).toBe(w.length);
      expect(top).toBeGreaterThan(34.9);
      expect(fall).toBeLessThan(0.4);
    }
  }, 120_000);

  it('korkuluğa yüklenen düşmez', () => {
    let [tried, fell] = [0, 0];
    for (const d of S.surface.decks.filter((q) => q.arch)) for (let i = 1; i < d.s.length - 1; i++) for (let a = 0; a < 12; a++) {
      let [x, y, z] = [d.p[i * 2]!, d.y[i]! + 0.02, d.p[i * 2 + 1]!];
      if (y < 30.5) continue;
      tried++;
      for (let t = 0; t < 200; t++) {
        const h = S.ground.collide(x + Math.cos(a * 0.5236) * 0.09, z + Math.sin(a * 0.5236) * 0.09, 0.3, y), g = S.ground.groundAt(h.x, h.z, y);
        if (y - g > 0.7) { fell++; break; }
        [x, z, y] = [h.x, h.z, g];
      }
    }
    expect(tried).toBeGreaterThan(400);
    expect(fell).toBe(0);
  }, 120_000);

  it('altından geçilir', () => {
    for (const [a, b] of [[[829.5, 292], [818.3, 331]], [[835.9, 334.3], [847.5, 294]]] as [P, P][]) for (let k = 0; k <= 60; k++) for (const o of [-1.8, 0, 1.8]) {
      const [x, z] = [a[0] + ((b[0] - a[0]) * k) / 60 + o, a[1] + ((b[1] - a[1]) * k) / 60], y = S.ground.groundAt(x, z, 29.4), deck = S.ground.groundAt(x, z);
      expect(S.ground.collide(x, z, 1.1, y).hit, `${x.toFixed(0)}, ${z.toFixed(0)}`).toBe(false);
      if (deck - y > 1) expect(deck - y).toBeGreaterThan(5.5);
    }
  });
});
