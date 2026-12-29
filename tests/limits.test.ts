import { beforeAll, describe, expect, it } from 'vitest';
import { DRAWN, Flow, HARD, PULL_MAX, Street, type Blocker, type Eye, type Mover } from '../client/src/game/flow';
import { random, wrap } from '../client/src/game/math';
import { buildTraffic, fastest, mend, type Loop, type Spot } from '../client/src/game/traffic';
import { awkward } from './awkward';
import { laidOut, real } from './laidout';

/** No road and no message may ever make a car shoot forward: what is drawn stays within what a car can do. */

const spot = (): Spot => ({ x: 0, z: 0, yaw: 0, v: 0, bridge: false });

/** The same loops after somebody has moved the road under a timetable that was worked out before. */
function shifted(loops: Loop[], seed: number): Loop[] {
  const rnd = random(seed);
  return loops.map((l) => {
    const [x, z, t, v] = [l.x.slice(), l.z.slice(), l.t.slice(), l.v.slice()];
    const n = x.length - 1;
    for (let k = 0; k < 12; k++) {
      const i = 1 + Math.floor(rnd() * (n - 2));
      const what = rnd();
      // A sample far away, a piece that takes no time, or a speed that nobody can drive.
      if (what < 0.5) (x[i] = x[i]! + (rnd() - 0.5) * 160), (z[i] = z[i]! + (rnd() - 0.5) * 160);
      else if (what < 0.8) t[i] = t[i - 1]!;
      else v[i] = 60;
    }
    return { ...l, x, z, t, v };
  });
}

/**
 * Drives with everything that may go wrong at once: somebody runs about in the street, others tell lies about cars, pictures come late.
 * Looks only at what is drawn.
 */
function wild(loops: Loop[], seed: number, seconds: number): { over: number; pull: number; brake: number; frames: number; late: number } {
  const rnd = random(seed);
  const cars = loops.map((loop): Mover => ({ loop, flow: new Flow(), spot: spot() }));
  const street = new Street(cars);
  const middle = { x: 20, z: 10 };
  const eyes: Eye[] = [{ id: 1, ...middle }, { id: 2, x: middle.x + 30, z: middle.z }];
  const r = { over: 0, pull: 0, brake: 0, frames: 0, late: 0 };
  const past = cars.map(() => [] as { x: number; z: number; yaw: number; side: number; w: number }[]);
  let t = 5000 + rnd() * 1000;
  const end = t + seconds;
  let wall: Blocker[] = [];
  const begun = t;
  for (let n = 0; t < end; n++) {
    const dt = n % 211 === 210 ? 0.4 : [1 / 144, 1 / 60, 1 / 30, 1 / 20][Math.floor(n / 300) % 4]!;
    t += dt;
    if (n % 400 === 0) {
      const c = cars[Math.floor(rnd() * cars.length)]!.spot;
      wall = rnd() < 0.7 ? [{ x: c.x - Math.sin(c.yaw) * 9, z: c.z - Math.cos(c.yaw) * 9, r: 0.9, vx: 0, vz: 0, still: rnd() < 0.5 }] : [];
    }
    if (n % 23 === 0) {
      const i = Math.floor(rnd() * cars.length);
      street.hear(t, [[i, rnd() < 0.5 ? rnd() * 3 : rnd() * 280, Math.floor(rnd() * 100), -Math.floor(rnd() * 290)]], { ...eyes[1]!, x: cars[i]!.spot.x, z: cars[i]!.spot.z });
      // He stands where he can see it, and so nearer than I do.
      Object.assign(eyes[1]!, { x: cars[i]!.spot.x + 5, z: cars[i]!.spot.z });
    }
    if (n % 97 === 0) cars[Math.floor(rnd() * cars.length)]!.flow.stun = 1;
    street.step(t, dt, 1, eyes, wall, () => false);
    cars.forEach((c, i) => {
      const list = past[i]!;
      // Further away nothing is drawn, and there a car may be put back into its timetable.
      if (Math.hypot(c.spot.x - middle.x, c.spot.z - middle.z) > DRAWN) return void (list.length = 0);
      const b = list.at(-1);
      // Beside its lane it swings a little wider in a bend.
      const swing = b ? Math.abs(c.flow.side * wrap((Number.isNaN(c.flow.slant) ? c.spot.yaw : c.flow.slant) - b.yaw)) / dt : 0;
      const w = b ? Math.max(0, Math.hypot(c.spot.x - b.x, c.spot.z - b.z) / dt - swing) : 0;
      if (b && t - begun > 2) {
        r.frames++;
        r.late = Math.max(r.late, c.flow.lag);
        r.over = Math.max(r.over, w - fastest(c.loop.kind) * 1.1 - 1.5 - 0.3);
        // Its own account, by metres of road; what is drawn never goes further than that.
        expect(w).toBeLessThan(Math.max(b.w, c.flow.pace) + PULL_MAX * dt + Math.abs(c.flow.side - b.side) / dt + 0.3);
        r.pull = Math.max(r.pull, (c.flow.pace - b.w) / dt);
        r.brake = Math.max(r.brake, (b.w - c.flow.pace) / dt);
      }
      list.push({ x: c.spot.x, z: c.spot.z, yaw: Number.isNaN(c.flow.slant) ? c.spot.yaw : c.flow.slant, side: c.flow.side, w: c.flow.pace });
      if (list.length > 2) list.shift();
    });
  }
  return r;
}

describe('whatever the roads are like', () => {
  const towns = [3, 8, 21].map(awkward);
  let all: Loop[][];
  beforeAll(async () => {
    all = [];
    for (const d of towns) all.push(await buildTraffic(d, 16, { x: 0, z: 0 }));
  }, 600_000);

  it('the timetable asks for nothing a car cannot do', () => {
    for (const loops of all) {
      expect(loops.length).toBeGreaterThan(5);
      for (const l of loops) {
        const most = fastest(l.kind) + 0.01;
        for (let i = 0; i + 1 < l.t.length; i++) {
          const T = l.t[i + 1]! - l.t[i]!;
          const d = Math.hypot(l.x[i + 1]! - l.x[i]!, l.z[i + 1]! - l.z[i]!);
          const [a, b] = [l.v[i]!, l.v[i + 1]!];
          expect(T).toBeGreaterThanOrEqual(0);
          expect(Math.max(a, b)).toBeLessThanOrEqual(most);
          if (d < 0.02) continue;
          // As fast as it says, and no harder than it says.
          expect(Math.abs(d / T - (a + b) / 2)).toBeLessThan(0.3);
          expect(Math.abs(b * b - a * a)).toBeLessThan(2 * 2.3 * d + 0.25);
        }
      }
    }
  });

  it('no car is drawn faster than it can drive, whatever others say and however the pictures stutter', () => {
    let [over, pull, brake, frames] = [-Infinity, 0, 0, 0];
    all.forEach((loops, k) => {
      const r = wild(loops, 40 + k, 200);
      expect(r.late).toBeGreaterThan(20);
      over = Math.max(over, r.over);
      pull = Math.max(pull, r.pull);
      brake = Math.max(brake, r.brake);
      frames += r.frames;
    });
    console.log(`${frames} görüntü; sınırın üstü ${over.toFixed(2)} m/sn, kalkış ${pull.toFixed(2)}, fren ${brake.toFixed(2)} m/sn2`);
    expect(frames).toBeGreaterThan(100_000);
    expect(over).toBeLessThan(0.1);
    expect(pull).toBeLessThan(PULL_MAX + 0.01);
    expect(brake).toBeLessThan(HARD + 0.01);
  }, 600_000);

  it('also when the road is not the one the timetable was worked out for', () => {
    for (const loops of all) for (const l of loops) expect(mend(l)).toBe(l);
    all.forEach((loops, k) => {
      const r = wild(shifted(loops, 60 + k).map(mend), 70 + k, 200);
      expect(r.over).toBeLessThan(0.1);
      expect(r.pull).toBeLessThan(PULL_MAX + 0.01);
      expect(r.brake).toBeLessThan(HARD + 0.01);
    });
  }, 600_000);

  it.skipIf(!real)('and in the real town', async () => {
    const t = await laidOut();
    for (const l of [...t.lines.loops, ...t.loops]) expect(mend(l)).toBe(l);
    const near = [...t.lines.loops, ...t.loops].filter((l) => l.x.some((x, i) => Math.hypot(x - 20, l.z[i]! - 10) < 200)).slice(0, 60);
    const r = wild(near, 5, 100);
    expect(r.over).toBeLessThan(0.1);
    expect(r.pull).toBeLessThan(PULL_MAX + 0.01);
    expect(r.brake).toBeLessThan(HARD + 0.01);
  }, 600_000);
});
