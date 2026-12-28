import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { WorldData } from '@shared/world';
import { Border, heart, playArea } from '../client/src/game/border';
import { buildFleet } from '../client/src/game/fleet';
import { FRIEND, friendPlace } from '../client/src/game/friend';
import { laidOut, posts } from './laidout';
import { LOT, SHOP, VAN, buildLines } from '../client/src/game/lines';
import { wrap } from '../client/src/game/math';
import { shapeOf } from '../client/src/game/car';
import { SPECS } from '../client/src/game/specs';
import { place, type Spot } from '../client/src/game/traffic';

const file = 'client/public/world/world.json';
const spot = (): Spot => ({ x: 0, z: 0, yaw: 0, v: 0, bridge: false });

describe.skipIf(!existsSync(file))('municipal minibuses on the real map', () => {
  const town = JSON.parse(readFileSync(file, 'utf8')) as WorldData;
  const border = new Border(playArea(town));
  const allowed = (x: number, z: number) => border.contains(x, z, 3);
  const t0 = performance.now();
  // With the posts of the prepared ground, as they are published.
  const { loops, lines } = buildLines(town, allowed, posts);
  const took = performance.now() - t0;

  it('drives three lines with two or three vehicles, every few minutes', () => {
    console.log(`${Math.round(took)} ms`, lines.map((l) => `${l.name}: ${l.count} araç, ${l.minutes} dk arayla, ${l.stops.map((s) => s.name).join(' > ')}`).join('\n'));
    expect(lines).toHaveLength(3);
    for (const l of lines) {
      expect(l.count).toBeGreaterThanOrEqual(2);
      expect(l.count).toBeLessThanOrEqual(3);
      expect(l.minutes).toBeGreaterThanOrEqual(2);
      expect(l.minutes).toBeLessThanOrEqual(9);
    }
    expect(loops).toEqual(buildLines(structuredClone(town), allowed, posts).loops);
  });

  it('halts at every stop for 5 to 8 seconds, close to the kerb where people wait, and rests at the first one', () => {
    for (const [li, l] of lines.entries()) {
      const loop = loops.find((x) => x.line === li)!;
      const seen: { x: number; z: number; s: number }[] = [];
      for (let s = 0; s < loop.period; s += 0.25) {
        const p = place(loop, s - loop.phase, spot());
        if (p.v > 0.02) continue;
        const last = seen.at(-1);
        if (last && Math.hypot(last.x - p.x, last.z - p.z) < 0.5) last.s += 0.25;
        else seen.push({ x: p.x, z: p.z, s: 0.25 });
      }
      // What stands far from every stop stands before a light.
      const far = (h: { x: number; z: number }) => Math.min(...l.stops.map((q) => Math.hypot(q.x - h.x, q.z - h.z)));
      const halts = seen.filter((h) => far(h) < 6.5);
      expect(seen.length - halts.length).toBeLessThanOrEqual(loop.gates?.length ?? 0);
      expect(halts.length).toBeGreaterThanOrEqual(l.stops.length);
      for (const h of halts) {
        if (Math.hypot(h.x - l.stops[0]!.x, h.z - l.stops[0]!.z) < 6.5) {
          expect(h.s).toBeLessThan(150);
          continue;
        }
        expect(h.s).toBeGreaterThanOrEqual(5);
        expect(h.s).toBeLessThanOrEqual(8.5);
      }
    }
  });

  it('sends five vans around, one past the shop every few minutes', () => {
    const vans = loops.filter((l) => l.fixed && l.line === undefined);
    expect(vans).toHaveLength(5);
    // Somebody stands in front of the shop: how long until the next one comes by?
    let since = 0;
    let longest = 0;
    let passes = 0;
    // Each van by itself: one may rest at the door while the next one comes by.
    const away = vans.map(() => 0);
    for (let s = 0; s < 3600; s += 1) {
      vans.forEach((l, i) => {
        const p = place(l, s, spot());
        const here = Math.hypot(p.x - SHOP.x, p.z - SHOP.z) < 35;
        if (here && away[i]! > 20) passes++;
        away[i] = here ? 0 : away[i]! + 1;
      });
      since = away.includes(0) ? 0 : since + 1;
      longest = Math.max(longest, since);
    }
    console.log(`servis aracı: saatte ${passes} geçiş, en uzun ara ${longest} sn, tur ${vans.map((v) => Math.round(v.period)).join(' ')} sn`);
    expect(longest).toBeLessThan(240);
    expect(passes).toBeGreaterThan(15);
  });

  it('keeps clear of the car in front of the shops, and never sends a copy of it around', async () => {
    const car = friendPlace(town)!;
    expect(Math.hypot(car.x - SHOP.x, car.z - SHOP.z)).toBeLessThan(6);
    const all = [...(await laidOut()).loops, ...loops];
    expect(all.filter((l) => l.kind === FRIEND)).toHaveLength(0);
    let least = Infinity;
    let passing = 0;
    for (const l of all) {
      let near = false;
      const half = SPECS[l.kind].width / 2;
      for (let s = 0; s < l.period; s += 0.1) {
        const p = place(l, s, spot());
        const [ox, oz] = [p.x - car.x, p.z - car.z];
        if (Math.abs(ox * car.dx + oz * car.dz) > (SPECS[l.kind].length + SPECS[FRIEND].length) / 2 || Math.hypot(ox, oz) > 9) continue;
        // Also what the drivers themselves take for a blocked lane, otherwise they would stop first.
        const beside = Math.abs(ox * car.dz - oz * car.dx);
        near = true;
        least = Math.min(least, beside - half - SPECS[FRIEND].width / 2);
        expect(beside).toBeGreaterThan(shapeOf(SPECS[FRIEND]).r + 1.05);
      }
      if (near) passing++;
    }
    console.log(`Golf'un yanından geçen ${passing} araç, en dar aralık ${least.toFixed(2)} m`);
    expect(passing).toBeGreaterThan(5);
    expect(least).toBeGreaterThan(0.25);
  }, 600_000);

  it('stays on the asphalt in the curves', async () => {
    const pieces = town.roads.filter((r) => r.car).flatMap((r) => Array.from({ length: r.p.length / 2 - 1 }, (_, i) => [r.p[i * 2]!, r.p[i * 2 + 1]!, r.p[i * 2 + 2]!, r.p[i * 2 + 3]!, r.w / 2] as const));
    const grid = new Map<string, (typeof pieces)[number][]>();
    for (const s of pieces)
      for (let a = Math.floor((Math.min(s[0], s[2]) - 12) / 30); a <= (Math.max(s[0], s[2]) + 12) / 30; a++)
        for (let b = Math.floor((Math.min(s[1], s[3]) - 12) / 30); b <= (Math.max(s[1], s[3]) + 12) / 30; b++) (grid.get(`${a},${b}`) ?? grid.set(`${a},${b}`, []).get(`${a},${b}`)!).push(s);
    /** Metres beyond the edge of the nearest street. */
    const beyond = (x: number, z: number) => {
      let m = Infinity;
      for (const [ax, az, bx, bz, h] of grid.get(`${Math.floor(x / 30)},${Math.floor(z / 30)}`) ?? []) {
        const [dx, dz] = [bx - ax, bz - az];
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t) - h);
      }
      return m;
    };
    let [seen, out, worst] = [0, 0, 0];
    for (const l of [...(await laidOut()).loops, ...loops]) {
      const [w, d] = [SPECS[l.kind].width / 2, SPECS[l.kind].length * 0.4];
      for (let s = 0; s < l.period; s += 0.5) {
        const p = place(l, s, spot());
        let o = -1;
        for (const f of [-d, 0, d]) for (const c of [-w, w]) o = Math.max(o, beyond(p.x - Math.sin(p.yaw) * f + Math.cos(p.yaw) * c, p.z - Math.cos(p.yaw) * f - Math.sin(p.yaw) * c));
        seen++;
        if (o > 0.25) out++;
        worst = Math.max(worst, o);
      }
    }
    console.log(`kaldırıma taşan: %${((out / seen) * 100).toFixed(2)}, en çok ${worst.toFixed(2)} m`);
    expect(out / seen).toBeLessThan(0.004);
    expect(worst).toBeLessThan(1);
  }, 600_000);

  it('parks one minibus and one van where they can be taken', async () => {
    const cars = await buildFleet(town, { groundAt: () => 0, collide: (x, z) => ({ x, z, hit: false, nx: 0, nz: 0 }) }, border, heart(town));
    expect(cars.filter((c) => c.kind === 'belediye')).toHaveLength(1);
    const van = cars.filter((c) => c.kind === VAN);
    expect(van).toHaveLength(1);
    expect(Math.hypot(van[0]!.x - LOT.x, van[0]!.z - LOT.z)).toBeLessThan(16);
    const golf = cars.filter((c) => c.kind === FRIEND);
    expect(golf).toHaveLength(1);
    expect(Math.hypot(golf[0]!.x - SHOP.x, golf[0]!.z - SHOP.z)).toBeLessThan(6);
  });

  it('moves smoothly, inside the play area and never against a one-way street', () => {
    // Long straight pieces of one-way streets, by squares of 50 m.
    const squares = new Map<string, number[][]>();
    for (const e of town.graph.edges) {
      if (!e.oneway) continue;
      for (let i = 0; i + 3 < e.p.length; i += 2) {
        const [ax, az, bx, bz] = [e.p[i]!, e.p[i + 1]!, e.p[i + 2]!, e.p[i + 3]!];
        const l = Math.hypot(bx - ax, bz - az);
        if (l < 20) continue;
        for (const t of [0.35, 0.5, 0.65]) {
          const k = `${Math.floor((ax + (bx - ax) * t) / 50)},${Math.floor((az + (bz - az) * t) / 50)}`;
          (squares.get(k) ?? squares.set(k, []).get(k)!).push([ax, az, (bx - ax) / l, (bz - az) / l, l, e.oneway]);
        }
      }
    }
    const worst = { step: 0, turn: 0, out: 0, wrong: 0, checked: 0 };
    for (const loop of loops.filter((l) => l.id.endsWith('0'))) {
      let last = place(loop, 0, spot());
      for (let i = 1; i < loop.period * 5; i++) {
        const p = place(loop, i / 5, spot());
        worst.step = Math.max(worst.step, Math.hypot(p.x - last.x, p.z - last.z));
        worst.turn = Math.max(worst.turn, Math.abs(wrap(p.yaw - last.yaw)));
        last = p;
        if (i % 10) continue;
        if (!border.contains(p.x, p.z)) worst.out++;
        for (const [ax, az, ux, uz, l, oneway] of squares.get(`${Math.floor(p.x / 50)},${Math.floor(p.z / 50)}`) ?? []) {
          const t = (p.x - ax!) * ux! + (p.z - az!) * uz!;
          if (t < l! * 0.3 || t > l! * 0.7 || Math.abs((p.x - ax!) * uz! - (p.z - az!) * ux!) > 1.2) continue;
          worst.checked++;
          if ((-Math.sin(p.yaw) * ux! - Math.cos(p.yaw) * uz!) * oneway! < -0.9) worst.wrong++;
        }
      }
    }
    // 82 km/h on the ring road.
    expect(worst.step).toBeLessThan(4.6);
    expect(worst.turn).toBeLessThan(1.2);
    expect(worst.checked).toBeGreaterThan(20);
    expect(worst).toMatchObject({ out: 0, wrong: 0 });
  });
});
