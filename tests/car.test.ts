import { describe, expect, it } from 'vitest';
import { STEP, forward, makeCar, shapeOf, stepCar, type Car, type CarInput, type Obstacle } from '../client/src/game/car';
import { SPECS } from '../client/src/game/specs';
import { random } from '../client/src/game/math';
import type { Ground } from '../client/src/game/worldApi';
import { KINDS } from '@shared/protocol';

const free = (x: number, z: number) => ({ x, z, hit: false, nx: 0, nz: 0 });
const flat: Ground = { groundAt: () => 0, collide: free };
const go = (steer = 0, throttle = 1, hand = false): CarInput => ({ steer, throttle, hand });
const run = (c: Car, seconds: number, input: CarInput | ((t: number) => CarInput), g = flat, o: Obstacle[] = []) => {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) stepCar(c, typeof input === 'function' ? input(i * STEP) : input, g, o);
  return c;
};
const make = (kind: (typeof KINDS)[number] = 'sedan') => makeCar(SPECS[kind], 0, 0, 0, 0);
const kmh = (c: Car) => Math.hypot(c.vx, c.vz) * 3.6;
const drift = (c: Car) => Math.abs(Math.atan2(c.vx * Math.cos(c.yaw) - c.vz * Math.sin(c.yaw), forward(c))) * 57.3;
/** Straight wall: everything with z < -40 is solid. */
const wall: Ground = { groundAt: () => 0, collide: (x, z, r) => (z - r < -40 ? { x, z: -40 + r, hit: true, nx: 0, nz: 1 } : free(x, z)) };

describe('car', () => {
  it('ends at the same place at 30, 60 and 144 fps', () => {
    const drive = (fps: number) => {
      const c = make();
      let left = 0;
      let step = 0;
      for (let frame = 0; frame < fps * 10; frame++) {
        left += 1 / fps;
        while (left >= STEP - 1e-9) {
          const t = step++ * STEP;
          stepCar(c, go(Math.sin(t * 1.3) * 0.8, t < 7 ? 1 : -1, t > 4 && t < 4.6), flat);
          left -= STEP;
        }
      }
      return c;
    };
    const [a, b, d] = [drive(30), drive(60), drive(144)];
    for (const o of [b, d]) {
      expect(Math.hypot(o!.x - a!.x, o!.z - a!.z)).toBeLessThan(0.5);
      expect(Math.abs(o!.yaw - a!.yaw)).toBeLessThan(0.05);
    }
  });

  it.each(KINDS)('%s accelerates, tops out, stops and reverses', (kind) => {
    const c = make(kind);
    run(c, 60, go());
    const top = kmh(c);
    expect(top).toBeGreaterThan(SPECS[kind].top * 3.6 * 0.85);
    expect(top).toBeLessThan(SPECS[kind].top * 3.6 * 1.05);
    expect(Math.abs(c.x)).toBeLessThan(0.01);
    let t = 0;
    while (forward(c) > 0.7 && t < 20) t += (stepCar(c, go(0, -1), flat), STEP);
    expect(t).toBeLessThan(6.5);
    run(c, 3, go(0, -1));
    expect(forward(c)).toBeLessThan(-3);
  });

  it('turns left with positive steer, holds the line and does not spin', () => {
    const c = make();
    run(c, 3.5, go());
    const v = kmh(c);
    run(c, 0.6, go(1, 0.3));
    expect(c.yaw).toBeGreaterThan(0.1);
    run(c, 2, go(1, 0.3));
    expect(v).toBeGreaterThan(50);
    expect(drift(c)).toBeLessThan(12);
  });

  it('slides with the handbrake and catches itself after it', () => {
    const c = make();
    run(c, 4, go());
    let most = 0;
    for (let i = 0; i < 90; i++) {
      stepCar(c, go(1, 0.4, true), flat);
      most = Math.max(most, drift(c));
    }
    expect(most).toBeGreaterThan(20);
    for (let i = 0; i < 60; i++) {
      stepCar(c, go(0, 0.6), flat);
      most = Math.max(most, drift(c));
    }
    expect(most).toBeLessThan(75);
    run(c, 1.6, go(0, 0.6));
    expect(drift(c)).toBeLessThan(6);
    expect(kmh(c)).toBeGreaterThan(20);
  });

  it('stands still on a hill and climbs it', () => {
    const hill: Ground = { groundAt: (_, z) => -z * 0.12, collide: free };
    const c = make();
    run(c, 1, go(0, 0), hill);
    const z = c.z;
    run(c, 5, go(0, 0), hill);
    expect(Math.abs(c.z - z)).toBeLessThan(0.05);
    expect(c.pitch).toBeCloseTo(Math.atan(0.12), 2);
    run(c, 5, go(), hill);
    expect(kmh(c)).toBeGreaterThan(45);
    expect(c.grounded).toBe(true);
  });

  it.each([0.18, 0.26, 0.33])('keeps its wheels on a street that falls %f', (g) => {
    // With the unevenness of a real height map: a bend in the slope every five metres.
    const height = (z: number) => z * g + Math.sin(z / 5) * 0.06;
    const down: Ground = { groundAt: (_, z) => { const k = Math.floor(z / 5) * 5; const t = (z - k) / 5; return height(k) * (1 - t) + height(k + 5) * t; }, collide: free };
    for (const kind of ['sedan', 'eski', 'otobus'] as const) {
      const c = makeCar(SPECS[kind], 0, height(0), 0, 0);
      let air = 0;
      for (let i = 0; i < 6 * 120; i++) {
        stepCar(c, go(0, forward(c) < 14 ? 0.7 : 0), down);
        if (!c.grounded) air++;
        if (i > 120) expect(Math.abs(c.y - down.groundAt(c.x, c.z))).toBeLessThan(0.25);
      }
      expect(air / 720).toBeLessThan(0.03);
      expect(forward(c)).toBeGreaterThan(10);
      // And it still stops there.
      run(c, 6, go(0, -1), down);
      expect(forward(c)).toBeLessThan(1);
    }
  });

  it('flies over a crest and lands without bouncing off', () => {
    const jump: Ground = { groundAt: (_, z) => (z > -60 ? 0 : z > -75 ? (-60 - z) * 0.2 : 0), collide: free };
    const c = make();
    let air = 0;
    let high = 0;
    for (let i = 0; i < 9 * 120; i++) {
      stepCar(c, go(), jump);
      if (!c.grounded) air++;
      high = Math.max(high, c.y);
    }
    expect(air).toBeGreaterThan(20);
    expect(high).toBeLessThan(6);
    expect(c.grounded).toBe(true);
    expect(Math.abs(c.y)).toBeLessThan(0.02);
  });

  it('kerbs do not launch it', () => {
    const kerbs: Ground = { groundAt: (_, z) => (Math.floor(z / 7) % 2 ? 0.15 : 0), collide: free };
    const c = make();
    let high = 0;
    for (let i = 0; i < 8 * 120; i++) {
      stepCar(c, go(), kerbs);
      high = Math.max(high, c.y);
    }
    expect(high).toBeLessThan(0.45);
  });

  /** The street ends at z = -20: from there everything stands `h` higher, with the worn edge of the real ground. */
  const kerb = (h: number): Ground => ({ groundAt: (_, z) => { const t = Math.min(1, Math.max(0, (-20 - z) / 0.25)); return h * t * t * (3 - 2 * t); }, collide: free });
  it.each(KINDS)('%s climbs a kerb at every speed: slower, with a bump, on its wheels', (kind) => {
    for (const v of [4, 20, 40, 70])
      for (const yaw of [0, 1.1]) {
        const c = make(kind);
        c.yaw = yaw;
        c.z = -20 + (SPECS[kind].a + 1.5) * Math.cos(yaw);
        c.vx = (-Math.sin(yaw) * v) / 3.6;
        c.vz = (-Math.cos(yaw) * v) / 3.6;
        // The foot only holds the speed; from a crawl it gives gas.
        let slowest = 99;
        let land = 0;
        let air = 0;
        for (let i = 0; i < 5 * 120; i++) {
          stepCar(c, go(0, v < 10 ? 0.7 : 0.1), kerb(0.19));
          if (c.z < -21) slowest = Math.min(slowest, forward(c) * 3.6);
          land = Math.max(land, c.land);
          if (!c.grounded) air++;
          expect(Math.abs(c.roll) + Math.abs(c.pitch) + Math.abs(c.tip)).toBeLessThan(0.45);
        }
        expect(c.z).toBeLessThan(-22);
        expect(c.y).toBeCloseTo(0.19, 1);
        if (v >= 20) expect(land).toBeGreaterThan(2.5);
        expect(air).toBeLessThan(12);
        if (v >= 20) {
          expect(slowest).toBeLessThan(v - 2);
          expect(slowest).toBeGreaterThan(v * 0.35);
        }
      }
  });
  it.each(KINDS)('%s is stopped by an edge of 45 cm and can leave it, on both sides', (kind) => {
    for (const v of [5, 20, 40, 70])
      for (const yaw of [0, 0.7]) {
        const c = make(kind);
        c.yaw = yaw;
        c.z = -20 + SPECS[kind].length / 2 + SPECS[kind].width / 2 + 1;
        c.vx = (-Math.sin(yaw) * v) / 3.6;
        c.vz = (-Math.cos(yaw) * v) / 3.6;
        run(c, 3, go(0, 0.6), kerb(0.45));
        expect(c.y).toBeLessThan(0.05);
        expect(c.z).toBeGreaterThan(-20);
        if (v >= 20 && !yaw) expect(c.hit).toBeGreaterThan(v / 3.6 - 1.5);
        // Backwards out of there, along the edge or away from it.
        for (let i = 0; i < 600 && forward(c) > -0.5; i++) stepCar(c, go(0, -1), kerb(0.45));
        const [x, z] = [c.x, c.z];
        run(c, 3, go(0, -1), kerb(0.45));
        expect(Math.hypot(c.x - x, c.z - z)).toBeGreaterThan(3);
        expect(c.y).toBeLessThan(0.05);
      }
    // From above: it rolls off and drives on.
    const c = makeCar(SPECS[kind], 0, 0.45, -28, Math.PI);
    run(c, 7, go(0, 0.7), kerb(0.45));
    expect(c.z).toBeGreaterThan(-12);
    expect(c.y).toBeCloseTo(0, 1);
  });

  it('never enters a wall, loses speed there and can drive away', () => {
    for (const steer of [-1, -0.3, 0, 0.4]) {
      const c = make();
      let deepest = 0;
      let fastest = 0;
      for (let i = 0; i < 8 * 120; i++) {
        const before = kmh(c);
        stepCar(c, go(steer, 1), wall);
        for (const f of shapeOf(c.spec).at) deepest = Math.max(deepest, -40 - (c.z - Math.cos(c.yaw) * f - shapeOf(c.spec).r));
        fastest = Math.max(fastest, kmh(c) - before);
      }
      expect(deepest).toBeLessThan(0.1);
      expect(fastest).toBeLessThan(2);
      run(c, 2.5, go(steer, -1), wall);
      const z = c.z;
      expect(z).toBeGreaterThan(-37);
    }
  });

  it('survives a maze of boxes with random keys', () => {
    // Boxes of 6 m every 11 m: narrow lanes in which a car gets wedged easily.
    const maze: Ground = {
      groundAt: (x, z) => Math.sin(x * 0.05) * 1.5 + Math.cos(z * 0.04) * 1.5,
      collide(x, z, r) {
        const bx = Math.round((x - 5.5) / 11) * 11 + 5.5;
        const bz = Math.round((z - 5.5) / 11) * 11 + 5.5;
        const qx = Math.min(bx + 3, Math.max(bx - 3, x));
        const qz = Math.min(bz + 3, Math.max(bz - 3, z));
        const dx = x - qx;
        const dz = z - qz;
        const d = Math.hypot(dx, dz);
        if (d >= r) return free(x, z);
        if (d > 1e-6) return { x: qx + (dx / d) * r, z: qz + (dz / d) * r, hit: true, nx: dx / d, nz: dz / d };
        const ax = 3 - Math.abs(x - bx);
        const az = 3 - Math.abs(z - bz);
        return ax < az
          ? { x: bx + Math.sign(x - bx || 1) * (3 + r), z, hit: true, nx: Math.sign(x - bx || 1), nz: 0 }
          : { x, z: bz + Math.sign(z - bz || 1) * (3 + r), hit: true, nx: 0, nz: Math.sign(z - bz || 1) };
      },
    };
    const rnd = random(5);
    for (const kind of KINDS) {
      const c = make(kind);
      let input = go();
      let jump = 0;
      let stuck = 0;
      let worst = 0;
      for (let i = 0; i < 90 * 120; i++) {
        if (i % 90 === 0) input = go(Math.round(rnd() * 2 - 1), rnd() < 0.65 ? 1 : -1, rnd() < 0.15);
        const { x, z } = c;
        stepCar(c, input, maze);
        jump = Math.max(jump, Math.hypot(c.x - x, c.z - z) - (Math.hypot(c.vx, c.vz) + 3) * STEP);
        stuck = Math.hypot(c.vx, c.vz) < 0.3 ? stuck + 1 : 0;
        worst = Math.max(worst, stuck);
        expect(Math.hypot(c.vx, c.vz)).toBeLessThan(60);
      }
      expect(jump).toBeLessThan(0.6);
      expect(worst / 120).toBeLessThan(12);
    }
  });

  it('is stopped by a parked car and shoved by a moving one', () => {
    const parked: Obstacle[] = [{ x: 0, z: -30, r: 0.9, vx: 0, vz: 0, id: 'p1' }];
    const c = run(make(), 4, go(), flat, parked);
    expect(c.z).toBeGreaterThan(-28);
    expect(c.hitId).toBe('p1');
    const d = make();
    run(d, 0.2, go(0, 0), flat, [{ x: 0.3, z: 2.7, r: 0.9, vx: 0, vz: -8, id: 't1' }]);
    expect(d.vz).toBeLessThan(-1);
  });
});
