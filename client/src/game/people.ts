import type { WorldData } from '@shared/world';
import { along, clamp, lengthOf, lerp, random, slicer, yawOf } from './math';
import { randomLook, type Look } from './models/human';
import { square, zones } from './quarter';
import { CYCLE, signalsOf, walkStart, type Group, type Junction } from './signals';
import { kerb, offset } from './traffic';
import { wholeRoads } from '../world/yollar';
import { HASTANE, measure } from '../world/kavsak';
import { walked } from './npc/siviller';
import type { Border } from './border';
import type { Ground } from './worldApi';

/** Passers-by follow from the server clock and a seed, like the traffic. People who belong to a place are in npc/. */
const SEED = 4711;
export interface Stroller { line: number[]; len: number; speed: number; pause: number; phase: number; look: Look; night: boolean; /** Goes to and fro over a crossing with a light, `pause` seconds after it turns green. */ light?: { j: Junction; g: Group } }
export interface Folk { x: number; z: number; yaw: number; v: number }

export interface People { strollers: Stroller[]; grid: Map<number, Stroller[]> }
export async function buildPeople(data: WorldData, ground: Ground, border: Border, center: { x: number; z: number }, tick = slicer()): Promise<People> {
  // Every street side is one candidate; the busy quarter and its pedestrian streets get most people.
  const sides: { road: number; off: number; weight: number }[] = [];
  const zone = zones(data);
  await tick();
  const streets = wholeRoads(data.roads).list;
  for (const [road, r] of streets.entries()) {
    if (road % 30 === 0) await tick();
    if (/motorway|trunk|track|service/.test(r.cls)) continue;
    const len = lengthOf(r.p);
    if (len < 25) continue;
    const mid = { x: 0, z: 0, dx: 0, dz: 0 };
    along(r.p, len / 2, mid);
    if (!border.contains(mid.x, mid.z, 15) || walked(r.name, mid.x, mid.z)) continue;
    const near = zone(mid.x, mid.z);
    // An asphalted walk is there for going for a walk.
    const w = len * (!r.car && r.surface === 'asphalt' ? 7 : near === 'carsi' ? 22 : near === 'merkez' ? 1 : 0.12) * (r.car ? 1 : 1.8) * (Math.hypot(mid.x - center.x, mid.z - center.z) < 350 ? 1.6 : 1);
    if (r.car) {
      // Without a pavement along the very edge, not on the street.
      const off = r.sidewalk > 0 ? r.w / 2 + r.sidewalk * 0.5 : r.w / 2 + 0.55;
      const bare = r.w / 2 + 0.55;
      sides.push({ road, off: r.side === -1 ? bare : off, weight: w }, { road, off: -(r.side === 1 ? bare : off), weight: w });
    } else sides.push({ road, off: r.w * 0.22, weight: w }, { road, off: -r.w * 0.22, weight: w });
  }
  const sums: number[] = [];
  let total = 0;
  for (const s of sides) sums.push((total += s.weight));

  await tick();
  const road = kerb(data);
  await tick();
  const lights = signalsOf(data);
  /** Over the streets of these junctions one goes only at the lights. */
  const barred = (x: number, z: number) => lights.some((j) => Math.hypot(j.x - x, j.z - z) < Math.max(j.r, 6) + 14);
  const strollers: Stroller[] = [];
  const want = Math.min(950, Math.round(total / 220));
  for (let i = 0, tries = 0; strollers.length < want && tries < want * 4; i++, tries++) {
    const rnd = random(SEED + i * 7919);
    const at = rnd() * total;
    let lo = 0;
    let hi = sums.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (sums[m]! < at) lo = m + 1;
      else hi = m;
    }
    const s = sides[lo]!;
    const r = streets[s.road]!;
    const line = beside(cut(offset(r.p, s.off + (rnd() - 0.5) * (r.car ? 0.7 : r.w * 0.4)), rnd, 150), road, barred);
    const len = lengthOf(line);
    const look = randomLook(rnd);
    const one: Stroller = { line, len, speed: lerp(1.0, 1.55, rnd()), pause: lerp(2, 14, rnd()), phase: rnd() * 1000, look, night: rnd() < 0.35 };
    if (len > 15 && free(line, len, ground, border)) strollers.push(one);
    await tick();
  }

  // People at the lights.
  /** Beside every street; on the traced junction the islands say where that is. */
  const aside = (j: Junction, x: number, z: number) => {
    if (!j.ring) return road(x, z) > 0.25;
    const m = measure(HASTANE, x, z);
    return m.isle < -0.2 || m.out > 0.2;
  };
  lights.forEach((j, ji) => j.walks.forEach((w, wi) => {
    // From kerb to kerb, wherever those really are.
    const reach = (s: number) => {
      for (let d = w.len / 2 - 0.5; d < w.len / 2 + 4; d += 0.25) if (aside(j, w.x + w.dx * d * s, w.z + w.dz * d * s)) return d + 0.5;
      return 0;
    };
    const [a, b] = [reach(-1), reach(1)];
    if (!a || !b) return;
    for (let k = 0; k < 3; k++) {
      const rnd = random(SEED * 3 + ji * 97 + wi * 13 + k);
      // Three beside each other on a crossing of three metres.
      const [ox, oz] = [-w.dz * (k - 1) * 0.95, w.dx * (k - 1) * 0.95];
      const line = [w.x - w.dx * a + ox, w.z - w.dz * a + oz, w.x + w.dx * b + ox, w.z + w.dz * b + oz];
      const look = randomLook(rnd);
      const one: Stroller = { line, len: lengthOf(line), speed: lerp(1.15, 1.5, rnd()), pause: lerp(0.6, 4, rnd()), phase: rnd() * 1000, look, night: k === 0, light: { j, g: w.group } };
      const clear = [0, 1].every((e) => !ground.collide(line[e * 2]!, line[e * 2 + 1]!, 0.25, ground.groundAt(line[e * 2]!, line[e * 2 + 1]!)).hit && border.contains(line[e * 2]!, line[e * 2 + 1]!, 4) && aside(j, line[e * 2]!, line[e * 2 + 1]!));
      if (clear && (k < 2 || rnd() < 0.5)) strollers.push(one);
    }
  }));

  const grid = new Map<number, Stroller[]>();
  const p = { x: 0, z: 0, dx: 0, dz: 0 };
  for (const s of strollers) {
    await tick();
    const keys = new Set<number>();
    for (let d = 0; d <= s.len; d += 12) if (along(s.line, d, p) || true) keys.add(square(p.x, p.z));
    for (const k of keys) (grid.get(k) ?? grid.set(k, []).get(k)!).push(s);
  }
  return { strollers, grid };
}

/** A piece of at most `max` metres. */
function cut(p: number[], rnd: () => number, max: number): number[] {
  const len = lengthOf(p);
  if (len <= max) return p;
  const from = rnd() * (len - max);
  return between(p, from, from + max);
}
function between(p: number[], from: number, to: number): number[] {
  const a = { x: 0, z: 0, dx: 0, dz: 0 };
  const b = { ...a };
  along(p, from, a);
  along(p, to, b);
  const out = [a.x, a.z];
  for (let i = 0, s = 0; i + 1 < p.length; i += 2) {
    if (i) s += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
    if (s > from + 0.1 && s < to - 0.1) out.push(p[i]!, p[i + 1]!);
  }
  out.push(b.x, b.z);
  return out;
}
/** Longest crossing, m. */
const CROSS = 14;
/**
 * The longest part of a line that begins and ends off the carriageway, because people rest at the ends, and that crosses streets only
 * in one go.
 */
function beside(line: number[], road: (x: number, z: number) => number, barred: (x: number, z: number) => boolean): number[] {
  const len = lengthOf(line);
  const p = { x: 0, z: 0, dx: 0, dz: 0 };
  let best = [0, 0];
  let from = -1;
  let last = 0;
  for (let s = 0; s <= len; s += 0.5) {
    along(line, s, p);
    if (road(p.x, p.z) < 0.15) {
      if (from >= 0 && barred(p.x, p.z)) from = -1;
      continue;
    }
    if (from < 0 || s - last > CROSS) from = s;
    last = s;
    if (last - from > best[1]! - best[0]!) best = [from, last];
  }
  return between(line, best[0]!, best[1]!);
}
function free(line: number[], len: number, ground: Ground, border: Border): boolean {
  const p = { x: 0, z: 0, dx: 0, dz: 0 };
  for (let s = 0; s < len; s += 2) {
    along(line, s, p);
    if (ground.collide(p.x, p.z, 0.25, ground.groundAt(p.x, p.z)).hit) return false;
    if (s % 20 === 0 && !border.contains(p.x, p.z, 4)) return false;
  }
  return true;
}

const spot = { x: 0, z: 0, dx: 0, dz: 0 };
/** Up and down the street with a rest at both ends. */
export function strollerAt(s: Stroller, seconds: number, out: Folk): Folk {
  const walk = s.len / s.speed;
  if (s.light) {
    // Every green once over, the next one back.
    const at = seconds - walkStart(s.light.j, s.light.g);
    const turn = Math.floor(at / CYCLE);
    const t = at - turn * CYCLE - s.pause;
    const back = (((turn + (s.phase > 500 ? 1 : 0)) % 2) + 2) % 2 === 1;
    const go = clamp(t / walk, 0, 1);
    along(s.line, (back ? 1 - go : go) * s.len, spot);
    out.x = spot.x;
    out.z = spot.z;
    // Having arrived he turns round and waits for the next one.
    const there = t > walk + 1.5;
    out.yaw = yawOf(back !== there ? -spot.dx : spot.dx, back !== there ? -spot.dz : spot.dz);
    out.v = t > 0 && t < walk ? s.speed : 0;
    return out;
  }
  const whole = 2 * (walk + s.pause);
  let t = (seconds + s.phase) % whole;
  const back = t >= whole / 2;
  if (back) t -= whole / 2;
  const go = clamp(t / walk, 0, 1);
  along(s.line, (back ? 1 - go : go) * s.len, spot);
  out.x = spot.x;
  out.z = spot.z;
  out.yaw = yawOf(back ? -spot.dx : spot.dx, back ? -spot.dz : spot.dz);
  out.v = t < walk ? s.speed : 0;
  return out;
}
