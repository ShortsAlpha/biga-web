import { existsSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { Approach, type Threat } from '../client/src/game/approach';
import { sidestep, type Step } from '../client/src/game/sidestep';
import { NEW, none, notAtOnce, pass, plus, rides, through, town, townsfolk, offRoad, type Count, type Town } from './kacma';

const real = existsSync('client/public/world/world.json');
const short = (c: Count) => `${c.people} kişi, yolundan çıkan ${c.left} (koşan ${c.ran}), yola inen ${c.onto}, önünde kalan ${c.due}, çarpılan ${c.hit}, duvarda ${c.inWall}, başkasının içinde ${c.inOther}, en çok ${c.turns} yön değişimi, sıçrama ${c.jumps}; karşıya geçen ${c.crossing} (yolunu değiştiren ${c.crossingMoved}, çarpılan ${c.crossingHit})`;

describe.skipIf(!real)('kaldırımdaki yayalar', () => {
  let T: Town;
  beforeAll(async () => { T = await town(); }, 300_000);

  it.each(['İstiklal', 'İstiklal güney', 'Kıbrıs Şehitleri', 'Çan Caddesi', 'İnönü', 'Kevser Özengil', 'dar sokak', 'viraj', 'göbek', 'kafeler'])('%s: yolda kalan araç kimseyi kıpırdatmaz', (street) => {
    let all = none();
    for (const kmh of [30, 50, 70]) for (const [k, r] of rides(T, street, kmh / 3.6).entries()) {
      // Every speed along the kerb and by hand; in the lane and swaying the slow one adds nothing but time.
      if (kmh === 30 && k !== 1 && k !== 3) continue;
      const c = pass(T, r, townsfolk(T, r.at, 5000 + kmh * 7), NEW, true);
      all = plus(all, c);
    }
    console.log(`${street}: ${short(all)}\n${all.who.slice(0, 5).join('\n')}`);
    expect(all.people).toBeGreaterThan(50);
    expect(all.left).toBe(0);
    expect(all.onto).toBe(0);
    expect(all.jumps).toBe(0);
    expect(all.turns).toBeLessThanOrEqual(1);
  }, 900_000);

  // Counted against those who would be knocked down if they stayed on their way, however many live in the town. When everybody still ran from every car
  // 1.1, 1.6 and 2.4 % of them were touched. Those who are left stand a step from the kerb where it is crossed, or where a narrow sidewalk ends.
  const FEW = 0.02;
  /** Who is where changes from minute to minute; one lucky moment proves nothing. */
  const MOMENTS = [5000, 5200, 5400];
  it.each([20, 40, 60])('kaldırıma çıkan araç, %i km/sa: yer olan yerde herkes çekilir', (kmh) => {
    let all = none();
    for (const at of MOMENTS) for (const r of offRoad(T, kmh / 3.6)) all = plus(all, pass(T, r, townsfolk(T, r.at, at), NEW, false));
    console.log(`${kmh} km/sa: ${short(all)}\n${all.bad.filter((b) => /^(çarptı|yola|duvarda)/.test(b)).join('\n')}`);
    expect(all.left).toBeGreaterThan(100);
    expect(all.due).toBeGreaterThan(100);
    expect(all.hit / all.due).toBeLessThan(FEW);
    // Who stands right where the car climbs the kerb has no time at all; that must stay as rare.
    expect(all.soon / all.due).toBeLessThan(FEW);
    expect(all.onto).toBe(0);
    expect(all.inWall).toBe(0);
    expect(all.jumps).toBe(0);
    expect(all.turns).toBeLessThanOrEqual(1);
  }, 900_000);

  it.each([20, 60])('kalabalığın içinden geçen araç, %i km/sa: kimse kimsenin yolunu kapatmaz', (kmh) => {
    let all = none();
    // Twelve of the busiest places: with eight, one crowded corner more or less decided it.
    const rides = through(T, kmh / 3.6, 12);
    for (const at of MOMENTS) {
      const c = rides.reduce((c, r) => plus(c, pass(T, r, notAtOnce(r, townsfolk(T, r.at, at)), NEW, false)), none());
      console.log(`kalabalık ${kmh} km/sa, an ${at}: ${short(c)}\n${c.bad.filter((b) => /^(çarptı|yola|duvarda)/.test(b)).join('\n')}`);
      // One moment has some seven hundred of them: chance alone moves it by a third. What counts is the mean below.
      expect(c.hit / c.due, `an ${at}`).toBeLessThan(FEW);
      all = plus(all, c);
    }
    expect(all.due).toBeGreaterThan(200);
    // The places are chosen anew with every map: 0.4 % on one, 1.2 % on the next (31 December 2026), where two of the lines first cross the street and leave those on
    // the far pavement one second.
    expect(all.hit / all.due).toBeLessThan(FEW * 0.75);
    // On the way back, seconds later, one or the other has to go round a corner of the street; from every car it was a third of them.
    expect(all.onto / all.due).toBeLessThan(0.005);
    // Who has to stand closer to somebody than he would like, rather than be run over
    expect(all.inOther / all.due).toBeLessThan(0.03);
    expect(all.jumps).toBe(0);
    expect(all.turns).toBeLessThanOrEqual(1);
  }, 900_000);
});

/**
 * A straight street along x: carriageway for z < 0, sidewalk from there to a wall at z = 2.6. One person, one car; what becomes of him.
 */
describe('bir kişi, bir araç', () => {
  const kerb = (_x: number, z: number) => z;
  const wall = (_x: number, z: number) => z > 2.35;
  interface Car { x: number; z: number; yaw: number }
  const run = (z0: number, vx: number, vz: number, car: ((t: number) => Car) | null, extra: Threat[] = [], seconds = 9) => {
    const see = new Approach();
    let s: Step | null = null;
    let was: Car | null = null;
    const out = { far: 0, minZ: Infinity, maxZ: -Infinity, near: Infinity, first: Infinity, ran: false, end: null as Step | null };
    for (let t = 0; t < seconds; t += 1 / 60) {
      const c: Car | null = car?.(t) ?? null;
      const list = [...extra];
      if (c && was) list.push(see.of(out, c.x, c.z, c.yaw, (c.x - was.x) * 60, (c.z - was.z) * 60, 1.8, 4.4, 1 / 60));
      was = c;
      const [x, z] = [vx * t, z0 + vz * t];
      s = sidestep(s, x, z, vx, vz, 1 / 60, list, wall, { kerb });
      const [px, pz] = [x + (s?.x ?? 0), z + (s?.z ?? 0)];
      const off = Math.hypot(s?.x ?? 0, s?.z ?? 0);
      if (off > 0.03 && out.first === Infinity) out.first = t;
      out.far = Math.max(out.far, off);
      out.ran ||= !!s?.car;
      out.minZ = Math.min(out.minZ, pz);
      out.maxZ = Math.max(out.maxZ, pz);
      if (c) {
        const [fx, fz] = [-Math.sin(c.yaw), -Math.cos(c.yaw)];
        const [dx, dz] = [px - c.x, pz - c.z];
        out.near = Math.min(out.near, Math.hypot(Math.max(0, Math.abs(dx * fx + dz * fz) - 2.2), Math.max(0, Math.abs(-dx * fz + dz * fx) - 0.9)));
      }
    }
    out.end = s;
    return out;
  };
  /** Along the street, `z` from the kerb to the middle of the car. */
  const along = (v: number, z: number, x0 = -40) => (t: number): Car => ({ x: x0 + v * t, z, yaw: -Math.PI / 2 });

  it('bordüre sürterek geçen araç kimseyi kıpırdatmaz, hızı ne olursa olsun', () => {
    for (const v of [1.5, 5, 10, 20, 30]) for (const z of [0.2, 0.5, 1.5]) for (const walk of [0, 1.3, -1.3]) expect(run(z, walk, 0, along(v, -0.92)).far, `${v} ${z} ${walk}`).toBe(0);
  });
  it('bir karelik sapma ve kısa bir düzeltme de kıpırdatmaz', () => {
    expect(run(0.5, 0, 0, (t) => ({ x: -30 + 12 * t, z: -1.2, yaw: -Math.PI / 2 + (Math.abs(t - 1.8) < 0.02 ? 0.5 : 0) })).far).toBe(0);
    // Four degrees towards the kerb for a moment, as a tap of the key does it
    let [x, z] = [-30, -1.75];
    const p: Car[] = [];
    for (let t = 0; t < 9; t += 1 / 60) { const a = 0.07 * Math.sin(t * 2.4); (x += 14 / 60), (z += (14 / 60) * Math.sin(a)); p.push({ x, z, yaw: -Math.PI / 2 - a }); }
    expect(Math.max(...p.map((q) => q.z)) + 0.95).toBeLessThan(0.05);
    for (const at of [0.35, 0.8]) expect(run(at, 0, 0, (t) => p[Math.min(p.length - 1, Math.round(t * 60))]!).far).toBe(0);
  });
  it('kaldırımda üstüne gelen araçtan duvara doğru çekilir, yola inmez, sonra yerine döner', () => {
    for (const v of [3, 8, 16]) for (const walk of [0, 1.3]) {
      const r = run(0.9, walk, 0, along(v, -0.1));
      expect(r.near, `${v} ${walk}`).toBeGreaterThan(0.2);
      expect(r.minZ).toBeGreaterThan(0.1);
      expect(r.maxZ).toBeLessThanOrEqual(2.35);
      expect(r.end).toBeNull();
    }
  });
  it('yavaş gelene sakince yer açar, koşmaz; uzaktakini beklemez', () => {
    const slow = run(1, 0, 0, along(3, -0.1, -20));
    expect(slow.ran).toBe(false);
    expect(20 - slow.first * 3).toBeLessThan(3 * 1.4 + 2.2);
  });
  it('kaldırım baştan sona kapanıyorsa bile yola atlamaz', () => {
    for (const z of [0.4, 1.2, 2.2]) expect(run(z, 0, 0, along(8, 1.2)).minZ).toBeGreaterThan(0);
  });
  it('kaldırımda duran birinin çevresinden yola inmeden geçer', () => {
    for (const z of [0.7, 1, 1.4]) {
      const r = run(1, 1.3, 0, null, [{ x: 4, z, vx: 0, vz: 0, r: 0.28 }]);
      expect(r.far).toBeGreaterThan(0.1);
      expect(r.minZ).toBeGreaterThan(0);
      expect(r.maxZ).toBeLessThanOrEqual(2.35);
    }
    // A car that stands at the kerb is in nobody's way
    expect(run(0.5, 1.3, 0, null, [{ x: 4, z: -1, vx: 0, vz: 0, r: 0.94 }]).far).toBe(0);
  });
  it('karşıya geçen ya geçişini bitirir ya bekler; ezilmez, ileri geri gitmez', () => {
    for (const v of [6, 10, 14]) for (const z0 of [1.5, 3, 4.5, 6]) {
      const r = run(z0, 0, -1.3, along(v, -2, -v * 3), [], 16);
      expect(r.near, `${v} ${z0}`).toBeGreaterThan(0.2);
      expect(r.end, `${v} ${z0}`).toBeNull();
    }
  });
});
