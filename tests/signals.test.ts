import { beforeAll, describe, expect, it } from 'vitest';
import { Border, heart, playArea } from '../client/src/game/border';
import { Flow, Street, type Blocker, type Mover } from '../client/src/game/flow';
import { Lamps, type LampHeads } from '../client/src/game/lamps';
import { buildPeople, strollerAt } from '../client/src/game/people';
import { CYCLE, countdown, goWait, light, signalsOf, walkLight, type Junction } from '../client/src/game/signals';
import { SPECS } from '../client/src/game/specs';
import { PERIOD, kerb, place, type Loop, type Spot } from '../client/src/game/traffic';
import { HASTANE, measure } from '../client/src/world/kavsak';
import { laidOut, real, town } from './laidout';

const spot = (): Spot => ({ x: 0, z: 0, yaw: 0, v: 0, bridge: false });
const R = 0.95;
/** Metres between two cars, each taken as three circles. */
function between(a: Spot, ka: Loop['kind'], b: Spot, kb: Loop['kind']): number {
  const [ha, hb] = [SPECS[ka].length / 2 - R, SPECS[kb].length / 2 - R];
  let d = Infinity;
  for (const p of [-1, 0, 1]) for (const q of [-1, 0, 1]) d = Math.min(d, Math.hypot(a.x - Math.sin(a.yaw) * ha * p - b.x + Math.sin(b.yaw) * hb * q, a.z - Math.cos(a.yaw) * ha * p - b.z + Math.cos(b.yaw) * hb * q));
  return d - R * 2;
}

describe.skipIf(!real)('traffic lights', () => {
  let junctions: Junction[];
  let big: Junction;
  let all: Loop[];
  beforeAll(async () => {
    junctions = signalsOf(town);
    big = junctions.find((j) => j.ring)!;
    const t = await laidOut();
    all = [...t.lines.loops, ...t.loops];
  }, 600_000);

  it('never give way to both streets, and come round once a minute', () => {
    expect(junctions.map((j) => j.id)).toContain('hastane');
    // The one by the mall is a roundabout without lights in reality (docs/gezi/kibris-bas.md).
    expect(junctions.length).toBeGreaterThanOrEqual(8);
    expect(PERIOD % CYCLE).toBe(0);
    for (const j of junctions) {
      const seen = { yesil: 0, sari: 0, kirmizi: 0, hazir: 0 };
      for (let t = 1766680000; t < 1766680000 + CYCLE; t += 0.1) {
        const [a, b] = [light(j, 0, t), light(j, 1, t)];
        seen[a]++;
        expect(a === 'yesil' || a === 'sari' ? b === 'kirmizi' || b === 'hazir' : true).toBe(true);
        // People only while the cars of that street stand, and not in the last seconds.
        for (const g of [0, 1] as const) if (walkLight(j, g, t)) expect(goWait(j, g, t)).toBeGreaterThan(5);
      }
      expect(seen.sari).toBeCloseTo(30, -1);
      expect(seen.yesil / 10).toBeGreaterThanOrEqual(24);
    }
  });

  it('count down to the moment they change, and let people over İstiklal and Kasaplar while all cars stand', () => {
    const j = junctions.find((q) => q.id === 'kasaplar')!;
    expect(j.count).toBe(true);
    // İstiklal comes from the north only, Kasaplar from the river.
    expect(j.lines.filter((l) => l.group === 0)).toHaveLength(1);
    expect(j.lines.find((l) => l.group === 0)!.dz).toBeGreaterThan(0.7);
    expect(j.lines.some((l) => l.group === 1 && l.dx < -0.5)).toBe(true);
    let both = 0;
    for (const q of junctions)
      for (const g of [0, 1] as const)
        for (let t = 4000.05; t < 4000 + CYCLE; t += 0.5) {
          const { cars, people } = countdown(q, g, t);
          const go = (s: number) => light(q, g, s) === 'yesil';
          expect(go(t + cars - 0.01)).toBe(go(t));
          expect(go(t + cars + 0.01)).toBe(!go(t));
          expect(walkLight(q, g, t + people - 0.01)).toBe(walkLight(q, g, t));
          expect(walkLight(q, g, t + people + 0.01)).toBe(!walkLight(q, g, t));
          if (q === j && walkLight(j, 0, t)) both += Number(walkLight(j, 1, t) && goWait(j, 0, t) > 5 && goWait(j, 1, t) > 5);
        }
    // Eight seconds of every minute for everybody on foot.
    expect(both).toBe(2 * 16);
  });

  it('switch the lamps alike on two screens', () => {
    const heads = () => {
      const now: Record<string, string> = {};
      const h: LampHeads = { arms: HASTANE.arms, set: (id, lamp, walk) => void (now[id] = `${lamp} ${walk}`) };
      return { now, lamps: new Lamps(h, junctions) };
    };
    const [a, b] = [heads(), heads()];
    // One of them has only just joined.
    for (let t = 5000; t < 5130; t += 0.05) {
      a.lamps.update(t);
      if (t > 5071) {
        b.lamps.update(t);
        expect(b.now).toEqual(a.now);
      }
    }
    b.lamps.update(5130);
    // D555 has green, Kıbrıs Şehitleri red; whoever goes round waits before the arm that drives.
    const t = big.start + 10;
    a.lamps.update(t);
    expect(a.now['hastane/kuzey']).toBe('yesil kirmizi');
    expect(a.now['hastane/guney']).toBe('yesil kirmizi');
    expect(a.now['hastane/kuzeydogu']).toBe('kirmizi yesil');
    expect(a.now['hastane/ic-kuzey']).toMatch(/^kirmizi/);
    expect(a.now['hastane/ic-kuzeydogu']).toMatch(/^yesil/);
  });

  it('are obeyed: nobody drives over a line on red, all period long', () => {
    let [over, red] = [0, 0];
    const p = spot();
    for (const l of all) {
      if (!l.gates) continue;
      let last: Spot | null = null;
      const half = SPECS[l.kind].length / 2;
      for (let t = 0; t < l.period; t += 0.1) {
        place(l, t, p);
        const now = { ...p, x: p.x - Math.sin(p.yaw) * half, z: p.z - Math.cos(p.yaw) * half };
        if (last && Math.hypot(now.x - last.x, now.z - last.z) < 5)
          for (const j of junctions) {
            if (Math.abs(j.x - p.x) > 90 || Math.abs(j.z - p.z) > 90) continue;
            for (const q of j.lines) {
              const [a, b] = [(last.x - q.x) * q.dx + (last.z - q.z) * q.dz, (now.x - q.x) * q.dx + (now.z - q.z) * q.dz];
              const side = Math.abs((now.x - q.x) * -q.dz + (now.z - q.z) * q.dx);
              if (a >= 0 || b < 0 || side > q.w / 2 || -Math.sin(p.yaw) * q.dx - Math.cos(p.yaw) * q.dz < 0.6) continue;
              over++;
              if (['kirmizi', 'hazir'].includes(light(j, q.group, t))) red++;
            }
          }
        last = now;
      }
    }
    console.log(`çizgiyi geçen ${over}, kırmızıda ${red}`);
    expect(over).toBeGreaterThan(200);
    expect(red).toBe(0);
  });

  it('keep the cars apart: no collision at any junction in 24 minutes, nobody on an island', () => {
    let [least, most, isle, wheels] = [Infinity, 0, 0, 0];
    const spots = all.map(() => spot());
    for (let t = 0; t < PERIOD * 3; t += 0.25) {
      all.forEach((l, i) => place(l, t, spots[i]!));
      for (const j of junctions) {
        const near = all.map((_, i) => i).filter((i) => Math.abs(spots[i]!.x - j.x) < j.r + 40 && Math.abs(spots[i]!.z - j.z) < j.r + 40);
        if (j === big) most = Math.max(most, near.length);
        for (const a of near) {
          for (const b of near) if (b > a) least = Math.min(least, between(spots[a]!, all[a]!.kind, spots[b]!, all[b]!.kind));
          if (j !== big) continue;
          const { x, z, yaw } = spots[a]!;
          const k = SPECS[all[a]!.kind];
          for (const f of [-1, 1]) for (const c of [-1, 1]) {
            wheels++;
            if (measure(HASTANE, x - Math.sin(yaw) * f * k.length * 0.4 + Math.cos(yaw) * c * k.width * 0.45, z - Math.cos(yaw) * f * k.length * 0.4 - Math.sin(yaw) * c * k.width * 0.45).isle < -0.1) isle++;
          }
        }
      }
    }
    console.log(`en dar aralık ${least.toFixed(2)} m, hastane kavşağında aynı anda en çok ${most} araç, adaya taşan teker ${isle}/${wheels}`);
    expect(least).toBeGreaterThan(0.1);
    expect(most).toBeGreaterThan(6);
    expect(isle / wheels).toBeLessThan(0.002);
  }, 600_000);

  it('empty every queue within one green', () => {
    let [stops, longest] = [0, 0];
    const queue = new Map<string, number>();
    for (const l of all)
      for (const g of l.gates ?? []) {
        if (g.go - g.a < 0.5) continue;
        stops++;
        const j = junctions[g.j]!;
        longest = Math.max(longest, g.go - g.a);
        // Leaves in the first green after it has come to stand.
        expect(g.go - g.a).toBeLessThan(CYCLE - j.green[g.g] + 24);
        expect(g.c - g.go).toBeLessThan(j.green[g.g]);
        const k = `${g.j}.${g.g}.${Math.floor((g.go - l.phase - j.start) / CYCLE)}`;
        queue.set(k, (queue.get(k) ?? 0) + 1);
      }
    console.log(`${stops} duruş, en uzun bekleme ${longest.toFixed(0)} sn, bir ışıkta en çok ${Math.max(...queue.values())} araç`);
    expect(stops).toBeGreaterThan(80);
    expect(Math.max(...queue.values())).toBeGreaterThanOrEqual(3);
  });

  it.each([['hastane', 40], ['kasaplar', 20], ['ugurmumcu', 15]] as const)('are obeyed by cars that a player has held up as well, on every screen the same: %s', (id, some) => {
    const big = junctions.find((j) => j.id === id)!;
    // Somebody stands on the lane before the line for more than a minute, then walks away; another one looks on.
    const near = all.filter((l) => l.x.some((x, i) => Math.hypot(x - big.x, l.z[i]! - big.z) < 60));
    // In the lane that most cars use at that time, whatever today's map and rounds are.
    const p = spot();
    const places = big.lines.filter((l) => !l.inner).flatMap((l) => [-l.w / 4, l.w / 4].map((o) => ({ x: l.x - l.dz * o - l.dx * 9, z: l.z + l.dx * o - l.dz * 9 })));
    const used = places.map((q) => near.filter((l) => Array.from({ length: 200 }, (_, i) => place(l, 7205 + i * 0.25, p) && Math.hypot(p.x - q.x, p.z - q.z) < 1.8).some(Boolean)).length);
    const at = places[used.indexOf(Math.max(...used))]!;
    const eyes = [{ id: 1, ...at }, { id: 2, x: big.x + 30, z: big.z + 30 }];
    const screens = eyes.map(() => near.map((loop): Mover => ({ loop, flow: new Flow(), spot: spot() })));
    const streets = screens.map((s) => new Street(s, junctions));
    let [red, over, apart, least, late, top, frames, wide] = [0, 0, 0, Infinity, 0, 0, 0, 0];
    const post: { to: number; at: number; k: number; list: NonNullable<ReturnType<Street['news']>> }[] = [];
    let last: { x: number; z: number }[] = [];
    for (let t = 7200; t < 7200 + 420; ) {
      t += 1 / 20;
      const there = t < 7275;
      const block: Blocker[] = there ? [{ x: at.x, z: at.z, r: 0.45, vx: 0, vz: 0, still: false }] : [];
      for (const m of post.splice(0)) m.at <= t ? streets[m.to]!.hear(m.k, m.list, eyes[1 - m.to]!) : post.push(m);
      streets.forEach((s, i) => s.step(t, 1 / 20, i + 1, eyes, block, () => false));
      streets.forEach((s, i) => {
        const list = s.news(t);
        if (list) post.push({ to: 1 - i, at: t + 0.08, k: t, list });
      });
      const s = screens[0]!;
      const now = s.map((c) => ({ x: c.spot.x - Math.sin(c.spot.yaw) * SPECS[c.loop.kind].length * 0.5, z: c.spot.z - Math.cos(c.spot.yaw) * SPECS[c.loop.kind].length * 0.5 }));
      s.forEach((c, i) => {
        if (Math.hypot(c.spot.x - big.x, c.spot.z - big.z) > 80) return;
        late = Math.max(late, c.flow.lag);
        frames++;
        const d = Math.hypot(c.spot.x - screens[1]![i]!.spot.x, c.spot.z - screens[1]![i]!.spot.z);
        apart = Math.max(apart, d);
        if (d > 1) wide++;
        const b = last[i];
        if (!b || Math.hypot(b.x - now[i]!.x, b.z - now[i]!.z) > 4) return;
        top = Math.max(top, (Math.hypot(b.x - now[i]!.x, b.z - now[i]!.z) * 20 * 3.6));
        for (const q of big.lines) {
          const [u, v] = [(b.x - q.x) * q.dx + (b.z - q.z) * q.dz, (now[i]!.x - q.x) * q.dx + (now[i]!.z - q.z) * q.dz];
          if (u >= 0 || v < 0 || Math.abs((now[i]!.x - q.x) * -q.dz + (now[i]!.z - q.z) * q.dx) > q.w / 2 || -Math.sin(c.spot.yaw) * q.dx - Math.cos(c.spot.yaw) * q.dz < 0.6) continue;
          over++;
          if (light(big, q.group, t) === 'kirmizi') red++;
        }
        for (let k = 0; k < i; k++) if (Math.abs(s[k]!.spot.x - c.spot.x) < 9 && Math.abs(s[k]!.spot.z - c.spot.z) < 9) least = Math.min(least, between(c.spot, c.loop.kind, s[k]!.spot, s[k]!.loop.kind));
      });
      last = now;
    }
    const still = screens[0]!.filter((c) => c.flow.lag > 1 && Math.hypot(c.spot.x - big.x, c.spot.z - big.z) < 80).length;
    console.log(`${id}: geçen ${over}, kırmızıda ${red}; en çok ${late.toFixed(0)} sn gecikme, sonunda ${still} gecikmeli; en dar ${least.toFixed(2)} m; iki ekran en çok ${apart.toFixed(1)} m, 1 m üstü %${((wide / frames) * 100).toFixed(2)}; en hızlı ${top.toFixed(0)} km/sa`);
    expect(late).toBeGreaterThan(15);
    expect(red).toBe(0);
    expect(over).toBeGreaterThan(some);
    expect(least).toBeGreaterThan(-0.3);
    expect(wide / frames).toBeLessThan(0.01);
    expect(top).toBeLessThan(90);
  }, 600_000);

  it('hold the people back too: they cross on their green and wait beside the street', async () => {
    const border = new Border(playArea(town));
    const people = await buildPeople(town, { groundAt: () => 0, collide: (x, z) => ({ x, z, hit: false, nx: 0, nz: 0 }) }, border, heart(town), () => undefined);
    const here = people.strollers.filter((s) => s.light);
    expect(here.length).toBeGreaterThan(40);
    const road = kerb(town);
    let [walking, wrong, rest] = [0, 0, 0];
    for (const s of here) {
      const { j, g } = s.light!;
      let since = 99;
      for (let t = 9000; t < 9000 + CYCLE * 2; t += 0.25) {
        since = walkLight(j, g, t) ? 0 : since + 0.25;
        const f = strollerAt(s, t, { x: 0, z: 0, yaw: 0, v: 0 });
        const on = j.ring ? measure(HASTANE, f.x, f.z).out < 0 && measure(HASTANE, f.x, f.z).isle > 0 : road(f.x, f.z) < 0;
        if (f.v) walking++;
        else if (on) rest++;
        // Whoever has set out in time may finish.
        if (f.v && since > 6) wrong++;
      }
    }
    console.log(`${here.length} kişi ışıklarda, ${here.filter((s) => s.light!.j.ring).length} hastanede; kırmızıda yürüyen ${wrong}/${walking}, yolda bekleyen ${rest}`);
    expect(wrong).toBe(0);
    expect(rest).toBe(0);
    expect(walking).toBeGreaterThan(500);
    // Every junction with a crossing has its own people, and nobody else goes over there where he likes.
    for (const j of junctions) if (j.walks.length) expect(here.some((s) => s.light!.j.id === j.id), j.id).toBe(true);
    for (const s of people.strollers) {
      if (s.light) continue;
      for (let t = 0; t < 600; t += 4) {
        const f = strollerAt(s, t, { x: 0, z: 0, yaw: 0, v: 0 });
        if (junctions.some((j) => Math.hypot(f.x - j.x, f.z - j.z) < (j.ring ? 30 : 16))) expect(road(f.x, f.z)).toBeGreaterThan(0);
      }
    }
  }, 60_000);
});
