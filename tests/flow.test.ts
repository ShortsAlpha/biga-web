import { existsSync, readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { WorldData } from '@shared/world';
import { Border, heart, playArea } from '../client/src/game/border';
import { AWARE, DRAWN, Flow, Street, type Blocker, type Eye, type Mover } from '../client/src/game/flow';
import { MAP, laidOut } from './laidout';
import { buildPeople, strollerAt } from '../client/src/game/people';
import { sidestep, type Step, type Threat } from '../client/src/game/sidestep';
import { signalsOf } from '../client/src/game/signals';
import { SPECS } from '../client/src/game/specs';
import { stubData } from '../client/src/game/stub';
import { buildTraffic, kerb, place, trafficFor, type Loop, type Spot } from '../client/src/game/traffic';

const spot = (): Spot => ({ x: 0, z: 0, yaw: 0, v: 0, bridge: false });
const file = MAP;
const real = existsSync(file);
const town = real ? (JSON.parse(readFileSync(file, 'utf8')) as WorldData) : stubData();
const border = new Border(playArea(town));
const allowed = (x: number, z: number) => border.contains(x, z, 3);
let loops: Loop[];
beforeAll(async () => {
  if (real) {
    const all = await laidOut();
    loops = [...all.lines.loops, ...all.loops];
  } else loops = await buildTraffic(town, trafficFor(town), heart(town), allowed);
}, 600_000);

const LIMITS: Record<string, number> = { trunk: 90, motorway: 90, trunk_link: 90, primary: 50, secondary: 50, tertiary: 50, unclassified: 50 };
/** Class of the street under a place, by squares. */
const streets = (() => {
  const grid = new Map<string, [number, number, number, number, number, string][]>();
  for (const r of town.roads) {
    if (!r.car) continue;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const s = [r.p[i]!, r.p[i + 1]!, r.p[i + 2]!, r.p[i + 3]!, r.w / 2, r.cls] as [number, number, number, number, number, string];
      for (let a = Math.floor((Math.min(s[0], s[2]) - 6) / 30); a <= (Math.max(s[0], s[2]) + 6) / 30; a++)
        for (let b = Math.floor((Math.min(s[1], s[3]) - 6) / 30); b <= (Math.max(s[1], s[3]) + 6) / 30; b++) (grid.get(`${a},${b}`) ?? grid.set(`${a},${b}`, []).get(`${a},${b}`)!).push(s);
    }
  }
  return (x: number, z: number) => {
    let best = Infinity;
    let cls = '';
    for (const [ax, az, bx, bz, h, c] of grid.get(`${Math.floor(x / 30)},${Math.floor(z / 30)}`) ?? []) {
      const [dx, dz] = [bx - ax, bz - az];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      // Where streets of two kinds share a place the larger one counts.
      const d = Math.max(0, Math.hypot(x - ax - dx * t, z - az - dz * t) - h);
      if (d < best || (d === best && (LIMITS[c] ?? 0) > (LIMITS[cls] ?? 0))) (best = d), (cls = c);
    }
    return cls;
  };
})();

describe('speeds', () => {
  it('stay those of a small town on every kind of street', () => {
    const seen: Record<string, number[]> = {};
    for (const l of loops) {
      expect(l.pace).toBeLessThanOrEqual(1.0001);
      for (let s = 0; s < l.period; s += 1) {
        const p = place(l, s, spot());
        (seen[streets(p.x, p.z)] ??= []).push(p.v * 3.6);
      }
    }
    for (const [cls, v] of Object.entries(seen)) {
      v.sort((a, b) => a - b);
      console.log('hız', cls.padEnd(14), 'ort', Math.round(v.reduce((a, b) => a + b, 0) / v.length), 'en çok', Math.round(v.at(-1)!), 'km/sa');
      // A little more just where a side street meets a larger one.
      expect(v[Math.floor(v.length * 0.98)]!).toBeLessThanOrEqual(LIMITS[cls] ?? 34);
      expect(v.at(-1)!).toBeLessThanOrEqual((LIMITS[cls] ?? 34) + 16);
    }
  });

  it('change calmly', () => {
    let [pull, brake] = [0, 0];
    for (const l of loops) {
      let last = place(l, 0, spot()).v;
      for (let s = 0.2; s < Math.min(l.period, 480); s += 0.2) {
        const { v } = place(l, s, spot());
        pull = Math.max(pull, (v - last) / 0.2);
        brake = Math.max(brake, (last - v) / 0.2);
        last = v;
      }
    }
    console.log('kalkış', pull.toFixed(2), 'fren', brake.toFixed(2), 'm/sn2');
    expect(pull).toBeLessThan(1.7);
    expect(brake).toBeLessThan(2.4);
  });
});

/** Runs a street for one player, 60 pictures a second with a stutter now and then. */
function run(cars: Mover[], from: number, to: number, stutter: boolean, at: (t: number) => { eyes: Eye[]; blockers: Blocker[] }, each: (t: number, dt: number) => void): void {
  const street = new Street(cars, signalsOf(town));
  let n = 0;
  for (let t = from; t < to; ) {
    const dt = stutter && ++n % 240 === 200 ? 1 : 1 / 60;
    t += dt;
    const { eyes, blockers } = at(t);
    street.step(t, dt, 1, eyes, blockers, () => false);
    each(t, dt);
  }
}
const mover = (loop: Loop): Mover => ({ loop, flow: new Flow(), spot: spot() });

describe('a car that is held up', () => {
  it('stops in time, waits, and then never drives faster than usual, stutters or not', () => {
    let [closest, ratio, fastest, hardest] = [Infinity, 0, 0, 0];
    for (const stutter of [false, true])
      for (const l of loops.filter((x) => !x.fixed && !x.gates).slice(0, 40)) {
        const t0 = 1000 - l.phase;
        // Somewhere it really drives, and has not been in the fourteen seconds before: round an island it comes by twice.
        const twice = (s: number) => { const p = place(l, t0 + s, spot()); return Array.from({ length: 11 }, (_, i) => place(l, t0 + s - 4 - i, spot())).some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 9); };
        let s = 40;
        while (place(l, t0 + s, spot()).v < 4 || twice(s)) s++;
        const wall = place(l, t0 + s, spot());
        const me = [{ id: 1, x: wall.x + 6, z: wall.z }];
        const c = mover(l);
        let last: Spot | null = null;
        const past: [number, number][] = [];
        const begin = t0 + s - 14;
        run([c], begin, begin + 100, stutter, (t) => ({ eyes: [{ ...me[0]!, ...(t > begin + 46 ? { x: c.spot.x, z: c.spot.z } : {}) }], blockers: t < begin + 46 ? [{ x: wall.x, z: wall.z, r: 0.9, vx: 0, vz: 0, still: false }] : [] }), (t, dt) => {
          const v = last ? Math.hypot(c.spot.x - last.x, c.spot.z - last.z) / dt : 0;
          // Not when it comes by in the other direction, on its way to a turning place.
          if (t < begin + 46 && !c.flow.side && Math.cos(c.spot.yaw - wall.yaw) > 0.7) closest = Math.min(closest, Math.hypot(c.spot.x - wall.x, c.spot.z - wall.z) - SPECS[l.kind].length / 2 - 0.9);
          if (last && t > begin + 46) {
            ratio = Math.max(ratio, v / Math.max(3, last.v, c.spot.v));
            fastest = Math.max(fastest, v * 3.6);
          }
          // Over half a second, as somebody watching it would feel it.
          if (Number.isNaN(c.flow.u)) past.length = 0;
          else past.push([t, c.flow.u]);
          while (past.length > 1 && t - past[1]![0] >= 0.5) past.shift();
          if (past.length && t < begin + 46 && t - past[0]![0] >= 0.5) hardest = Math.max(hardest, (past[0]![1] - c.flow.u) / (t - past[0]![0]));
          last = { ...c.spot };
        });
        expect(c.flow.lag).toBeGreaterThan(10);
      }
    console.log(`en yakın ${closest.toFixed(2)} m, normal hızın ${ratio.toFixed(2)} katı, en çok ${Math.round(fastest)} km/sa, en sert fren ${hardest.toFixed(1)}`);
    expect(closest).toBeGreaterThan(0.3);
    // Swinging out round something adds a little to the side.
    expect(ratio).toBeLessThan(1.2);
    expect(fastest).toBeLessThan(90);
    expect(hardest).toBeGreaterThan(1);
    expect(hardest).toBeLessThan(3.2);
  }, 120_000);

  it('brakes hard for somebody who steps in front of it, and follows a slow player at a distance', () => {
    const l = loops.find((x) => !x.fixed && !x.gates && x.kind === 'sedan')!;
    let s = 0;
    for (let i = 0; i < 480 && !s; i++) if ([0, 2, 4, 6].every((k) => place(l, i + k - l.phase, spot()).v > 7)) s = i;
    const t0 = s - l.phase;
    // Sixteen metres in front of the bumper.
    const c = mover(l);
    const wall = place(l, t0 + 16 / place(l, t0, spot()).v + 0.3, spot());
    let near = Infinity;
    run([c], t0 - 1, t0 + 8, false, (t) => ({ eyes: [{ id: 1, x: wall.x, z: wall.z }], blockers: t > t0 ? [{ x: wall.x, z: wall.z, r: 0.45, vx: 0, vz: 0, still: false }] : [] }), () => (near = Math.min(near, Math.hypot(c.spot.x - wall.x, c.spot.z - wall.z) - SPECS[l.kind].length / 2 - 0.45)));
    expect(near).toBeGreaterThan(0);
    // The player drives the same way at 60 % of the speed.
    let gap = Infinity;
    for (const o of loops.filter((x) => !x.fixed && !x.gates).slice(0, 25))
      for (const stutter of [false, true]) {
        const d = mover(o);
        const from = 40 - o.phase;
        const ahead = (t: number) => place(o, from + 4 + (t - from) * 0.6, spot());
        run([d], from, from + 60, stutter, (t) => {
          const p = ahead(t);
          return { eyes: [{ id: 1, x: p.x, z: p.z }], blockers: [{ x: p.x, z: p.z, r: 0.9, vx: -Math.sin(p.yaw) * p.v * 0.6, vz: -Math.cos(p.yaw) * p.v * 0.6, still: false }] };
        }, (t) => {
          const p = ahead(t);
          // The other side of the same street, or a crossing: not behind him.
          if (Math.cos(p.yaw - d.spot.yaw) > 0.7) gap = Math.min(gap, Math.hypot(p.x - d.spot.x, p.z - d.spot.z) - SPECS[o.kind].length / 2 - 0.9);
        });
      }
    console.log(`önüne atlayana ${near.toFixed(2)} m, yavaş oyuncunun arkasında en az ${gap.toFixed(2)} m`);
    expect(gap).toBeGreaterThan(0);
  });

  it('takes up its timetable only where nobody can see it', () => {
    const cars = loops.filter((x) => !x.fixed).slice(0, 80).map(mover);
    const street = new Street(cars, signalsOf(town));
    const eye = { id: 1, x: heart(town).x, z: heart(town).z };
    for (const c of cars) c.flow.lag = 9;
    let back = 0;
    const last = cars.map(() => ({ x: NaN, z: NaN, lag: 0 }));
    for (let t = 3000; t < 3400; t += 0.1) {
      street.step(t, 0.1, 1, [eye], [], () => false);
      cars.forEach((c, i) => {
        const l = last[i]!;
        // On time again also after a red light it did not have to wait for; that takes it nowhere else.
        if (l.lag && !c.flow.lag) back++;
        if (Math.hypot(l.x - c.spot.x, l.z - c.spot.z) > 2.6) for (const p of [l, c.spot]) expect(Math.hypot(p.x - eye.x, p.z - eye.z)).toBeGreaterThan(DRAWN);
        Object.assign(l, { x: c.spot.x, z: c.spot.z, lag: c.flow.lag });
      });
    }
    expect(back).toBeGreaterThan(5);
  });

  it('does not believe a stranger who wants to stop the traffic of others', () => {
    const cars = loops.filter((x) => !x.fixed).slice(0, 80).map(mover);
    const street = new Street(cars, signalsOf(town));
    // The same cars where nobody says anything: one of them may owe a fraction of a millisecond to a bend.
    const calm = cars.map((c) => mover(c.loop));
    const quiet = new Street(calm, signalsOf(town));
    const me = { id: 1, x: heart(town).x, z: heart(town).z };
    const far = { id: 2, x: me.x + 5000, z: me.z };
    const lies = cars.map((_, i): [number, number, number, number] => [i, 5, 0, 0]);
    for (let t = 3000; t < 3030; t += 0.1) {
      street.hear(t, lies, far);
      street.hear(t, lies.map(([i]) => [i, 9000, 0, 0]), { id: 3, x: me.x + 10, z: me.z });
      street.step(t, 0.1, 1, [me, far], [], () => false);
      quiet.step(t, 0.1, 1, [me, far], [], () => false);
    }
    cars.forEach((c, i) => {
      expect(c.flow.lag).toBe(calm[i]!.flow.lag);
      expect(c.flow.lag).toBeLessThan(0.001);
    });
  });

  it('stops for a guest on every screen, though nobody passes on what he says, wherever he stands', () => {
    // The guest (3) stands in the street; two friends (1, 2) look on, and only their word goes round, also to him. Not at one place that
    // happens to work: before twelve cars all over the town, at lights, in bends and on straight roads.
    const all = loops.filter((x) => !x.fixed);
    const t0 = 2000;
    const rows = Array.from({ length: 12 }, (_, n) => all[(3 + n * 17) % all.length]!).map((l) => {
      let s = 0;
      while (place(l, t0 + s, spot()).v < 6 && s < l.period) s++;
      const wall = place(l, t0 + s + 6, spot());
      const cars = [l, ...all.filter((x) => x !== l && x.x.some((q, i) => Math.hypot(q - wall.x, x.z[i]! - wall.z) < 120)).slice(0, 40)];
      const block = [{ x: wall.x, z: wall.z, r: 0.45, vx: 0, vz: 0, still: false }];
      const eyes: Eye[] = [{ id: 1, x: wall.x + 40, z: wall.z }, { id: 2, x: wall.x - 45, z: wall.z + 5 }, { id: 3, x: wall.x, z: wall.z }];
      const seen = eyes.map(() => cars.map(mover));
      const streets = seen.map((c) => new Street(c, signalsOf(town)));
      const post: { at: number; to: number; from: Eye; k: number; list: NonNullable<ReturnType<Street['news']>> }[] = [];
      let [worst, closest, beside, leap, late, words] = [0, Infinity, Infinity, 0, 0, 0];
      let last = seen.map((c) => ({ x: c[0]!.spot.x, z: c[0]!.spot.z }));
      for (let t = t0 + s - 5; t < t0 + s + 45; ) {
        t += 1 / 30;
        const there = t < t0 + s + 25;
        for (const m of post.splice(0)) (m.at <= t ? streets[m.to]!.hear(m.k, m.list, m.from) : post.push(m));
        // Not all computers draw at the same moment.
        streets.forEach((q, i) => q.step(t - i * 0.015, 1 / 30, i + 1, eyes, there ? block : [], () => false));
        for (const i of [0, 1]) {
          const list = streets[i]!.news(t);
          if (list) words++;
          if (list) for (let to = 0; to < 3; to++) if (to !== i) post.push({ at: t + 0.08, to, from: eyes[i]!, k: t, list });
        }
        const at = seen.map((c) => c[0]!.spot);
        for (const [i, p] of at.entries()) {
          late = Math.max(late, seen[i]![0]!.flow.lag);
          // Where somebody can see it.
          const near = eyes.some((e) => Math.hypot(p.x - e.x, p.z - e.z) < DRAWN);
          if (near) for (const q of at) worst = Math.max(worst, Math.hypot(p.x - q.x, p.z - q.z));
          if (near && t > t0 + s - 4) leap = Math.max(leap, Math.hypot(p.x - last[i]!.x, p.z - last[i]!.z));
          const d = Math.hypot(p.x - wall.x, p.z - wall.z);
          if (!there) continue;
          // Before him it stops; after a while it drives round him, a lane's width aside.
          beside = Math.min(beside, d);
          if (!seen[i]![0]!.flow.side) closest = Math.min(closest, d - SPECS[l.kind].length / 2 - 0.45);
        }
        last = at.map((p) => ({ x: p.x, z: p.z }));
      }
      return { id: l.id, worst, closest, beside, leap, late, words };
    });
    const [least, most] = [(k: 'closest' | 'beside' | 'late') => Math.min(...rows.map((r) => r[k])), (k: 'worst' | 'leap' | 'words') => Math.max(...rows.map((r) => r[k]))];
    console.log(`misafirin önünde en yakın ${least('closest').toFixed(2)} m, yanından geçerken ${least('beside').toFixed(2)} m, üç ekran arasında ${rows.map((r) => r.worst.toFixed(1)).join(' ')} m, bir karede en çok ${most('leap').toFixed(2)} m, 50 sn'de en çok ${most('words') / 2} ileti`);
    expect(least('late')).toBeGreaterThan(1);
    expect(least('closest')).toBeGreaterThan(0.3);
    expect(least('beside')).toBeGreaterThan(2);
    // Nearly always within a metre and a half on all three; for a moment, when the word passes from one friend to the other, a little more.
    expect(rows.filter((r) => r.worst < 1.5).length).toBeGreaterThanOrEqual(9);
    expect(most('worst')).toBeLessThan(2.5);
    expect(most('leap')).toBeLessThan(1);
    // The room takes four messages a second from each.
    expect(most('words') / 2 / 50).toBeLessThan(3.5);
  }, 120_000);

  it('is at the same place for two players who both see it, and for one who comes later', () => {
    // Player 1 stands in the street; player 2 is 60 m further on and only knows what the room tells.
    const cars = loops.filter((x) => !x.fixed).slice(0, 60);
    // One that gets that fast at all: some only know the lanes of the workshops.
    const who = cars.findIndex((c, i) => i >= 3 && Array.from({ length: Math.ceil(c.period) }, (_, k) => place(c, 2000 + k, spot()).v).some((v) => v >= 6));
    const l = cars[who]!;
    const t0 = 2000;
    let s = 0;
    while (place(l, t0 + s, spot()).v < 6) s++;
    const wall = place(l, t0 + s + 6, spot());
    const block = [{ x: wall.x, z: wall.z, r: 0.45, vx: 0, vz: 0, still: false }];
    const eyes: Eye[] = [{ id: 1, x: wall.x, z: wall.z }, { id: 2, x: wall.x + 60, z: wall.z }];
    const [a, b] = [1, 2].map(() => cars.map(mover)) as [Mover[], Mover[]];
    const [sa, sb] = [new Street(a, signalsOf(town)), new Street(b, signalsOf(town))];
    const post: { at: number; to: Street; from: Eye; k: number; list: ReturnType<Street['news']> }[] = [];
    let [worst, held] = [0, 0];
    for (let i = 0, t = t0 + s - 5; t < t0 + s + 60; i++) {
      t += 1 / 30;
      const late = t > t0 + s + 20;
      const free = t > t0 + s + 25 ? [] : block;
      for (const m of post) if (m.at <= t && m.list) m.to.hear(m.k, m.list, m.from), (m.list = null);
      sa.step(t, 1 / 30, 1, late ? eyes : [eyes[0]!], free, () => false);
      // The second one joins late, and its picture comes a little later.
      if (late) sb.step(t - 0.02, 1 / 30, 2, eyes, free, () => false);
      held = Math.max(held, a[who]!.flow.lag); // far away, where nobody sees it any more, it is on time again
      const n = sa.news(t);
      if (n) post.push({ at: t + 0.08, to: sb, from: eyes[0]!, k: t, list: n });
      const m = late ? sb.news(t) : null;
      if (m) post.push({ at: t + 0.08, to: sa, from: eyes[1]!, k: t, list: m });
      if (t > t0 + s + 22)
        for (let k = 0; k < cars.length; k++) {
          if (!eyes.some((e) => Math.hypot(e.x - a[k]!.spot.x, e.z - a[k]!.spot.z) < AWARE * 0.8)) continue;
          worst = Math.max(worst, Math.hypot(a[k]!.spot.x - b[k]!.spot.x, a[k]!.spot.z - b[k]!.spot.z));
        }
    }
    console.log(`iki ekran arasında en çok ${worst.toFixed(2)} m; gecikme ${held.toFixed(1)} sn`);
    expect(held).toBeGreaterThan(8);
    expect(worst).toBeLessThan(2.5);
  });
});

describe('people make way once and calmly', () => {
  const cases = [10, 30, 60].flatMap((k) => [0, 0.3, 0.6, 1.2, 1.6].flatMap((lat) => [0, 1.2].map((walk) => [k, lat, walk] as const)));
  it.each(cases)('a car at %i km/h, %f m beside, walking %f m/s', (kmh, lat, walk) => {
    const v = kmh / 3.6;
    for (const fps of [25, 60, 144]) {
      let s: Step | null = null;
      let [turns, sign, last, hit] = [0, 0, 0, Infinity];
      for (let t = -5; t < 9; t += 1 / fps) {
        const [bx, bz] = [walk * t, 0];
        // The car sways a little, as one driven by hand does.
        const cx = lat + Math.sin(t * 2.3) * 0.25;
        const cars: Threat[] = [-1.4, 0, 1.4].map((q) => ({ x: cx, z: v * t + q, vx: Math.cos(t * 2.3) * 0.57, vz: v, r: 0.95 }));
        s = sidestep(s, bx, bz, walk, 0, 1 / fps, cars, () => false);
        const [x, z] = [bx + (s ? s.nx * s.o : 0), bz + (s ? s.nz * s.o : 0)];
        for (const c of cars) hit = Math.min(hit, Math.hypot(x - c.x, z - c.z) - c.r);
        const o = s?.o ?? 0;
        const d = Math.abs(o - last) < 1e-4 ? 0 : Math.sign(o - last);
        if (d && sign && d !== sign) turns++;
        if (d) sign = d;
        last = o;
      }
      // Aside and back again: one change of direction.
      expect(turns).toBeLessThanOrEqual(1);
      expect(hit).toBeGreaterThan(0.1);
      expect(s).toBeNull();
    }
  });
  it('waits aside while a car stands where he wants to be, and lets several cars pass before he goes back', () => {
    let s: Step | null = null;
    let [turns, sign, last] = [0, 0, 0];
    for (let t = 0; t < 20; t += 1 / 60) {
      const cars: Threat[] = [0, 1.6, 3.2].map((late) => ({ x: 0.4, z: -40 + 10 * (t - late), vx: 0, vz: 10, r: 0.95 }));
      s = sidestep(s, 0, 0, 0, 0, 1 / 60, cars, () => false);
      const o = s?.o ?? 0;
      const d = Math.abs(o - last) < 1e-4 ? 0 : Math.sign(o - last);
      if (d && sign && d !== sign) turns++;
      if (d) sign = d;
      last = o;
    }
    expect(turns).toBe(1);
    for (let t = 0; t < 10; t += 1 / 60) s = sidestep(s, 0, 0, 0, 0, 1 / 60, [{ x: 0.5, z: 0, vx: 0, vz: 0, r: 0.95 }], () => false);
    expect(s!.o).toBeGreaterThan(0.6);
    expect(Math.abs(s!.s)).toBeLessThan(0.05);
  });
  it('rests off the carriageway and crosses in one go', async () => {
    const people = await buildPeople(town, { groundAt: () => 0, collide: (x, z) => ({ x, z, hit: false, nx: 0, nz: 0 }) }, border, heart(town), () => undefined);
    const road = kerb(town);
    let [rest, on, seen] = [0, 0, 0];
    for (const p of people.strollers)
      for (let t = 0; t < 600; t += 3) {
        const f = strollerAt(p, t, { x: 0, z: 0, yaw: 0, v: 0 });
        seen++;
        if (road(f.x, f.z) < 0) f.v ? on++ : rest++;
      }
    console.log(`${people.strollers.length} yaya; yolda bekleyen %${((rest / seen) * 100).toFixed(2)}, karşıya geçen %${((on / seen) * 100).toFixed(1)}`);
    expect(rest).toBe(0);
    expect(on / seen).toBeLessThan(0.06);
  }, 60_000);
});

describe('on a phone', () => {
  it('cars nobody can see are looked at less often, and everything around the player stays exactly as it is', () => {
    const make = () => loops.map((loop): Mover => ({ loop, flow: new Flow(), spot: spot() }));
    const [a, b] = [make(), make()];
    const [full, thin] = [new Street(a, signalsOf(town)), new Street(b, signalsOf(town))];
    thin.thin = true;
    const c = heart(town);
    let far = 0;
    for (let k = 0; k < 30 * 60; k++) {
      const now = 40_000 + k / 30;
      // Drives through the town at 15 m/s, and is somewhere else after half a minute.
      const eye: Eye = { id: 1, x: c.x + (k < 900 ? k * 0.5 : -900 + (k - 900) * 0.5), z: c.z + (k < 900 ? 0 : 600) };
      const block: Blocker[] = [{ x: eye.x, z: eye.z, r: 0.9, vx: 15, vz: 0, still: false }];
      full.step(now, 1 / 30, 1, [eye], block, () => false);
      thin.step(now, 1 / 30, 1, [eye], block, () => false);
      a.forEach((q, i) => {
        const p = b[i]!;
        const off = Math.hypot(q.spot.x - p.spot.x, q.spot.z - p.spot.z);
        if (Math.hypot(q.spot.x - eye.x, q.spot.z - eye.z) < DRAWN) expect(off, `${q.loop.id} at ${k}`).toBeLessThan(0.01);
        else (far = Math.max(far, off));
      });
    }
    // Eight pictures at the speed of the ring road.
    expect(far).toBeLessThan(12);
  });
});
