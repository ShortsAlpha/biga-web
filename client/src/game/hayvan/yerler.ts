import type { WorldData } from '@shared/world';
import { wholeRoads } from '../../world/yollar';
import { inMemorial } from '../../world/sehitlik';
import { inside, random, yawOf } from '../math';
import { Plan } from '../npc/ground';
import { zones } from '../quarter';
import type { Is } from './durus';
import type { Dortayak } from './turler';
import type { Kanatli } from './kuslar';
import { hopLength } from './zaman';

/** What the town has besides its map data: everything animals sit on, under or beside. */
export interface Around {
  data: WorldData;
  groundAt(x: number, z: number, y?: number): number;
  collide(x: number, z: number, r: number, y: number): { hit: boolean };
  /** Metres to the carriageway, negative on it. */
  kerb(x: number, z: number, y?: number): number;
  center: { x: number; z: number };
  /** Cars parked for good, six numbers each: x, y, z, yaw, scale, colour. */
  cars?: { hatch?: ArrayLike<number>; suv?: ArrayLike<number> };
  trees?: readonly { x: number; y: number; z: number; h: number; r: number }[];
  /** Gardens: tools/yards/build.mjs. */
  yards?: { tur: string[]; esya: string[]; duvar: number[]; nesne: number[] } | undefined;
  benches?: readonly { x: number; z: number; yaw: number }[];
  /** Places that belong to somebody else: people with a place, tables, vehicles one may take. */
  taken?: readonly { x: number; z: number; r: number }[];
  /** Houses modelled by hand: their roofs are not where the map says. */
  odd?: ReadonlySet<string>;
}

export interface Spot { x: number; y: number; z: number; yaw: number }
export type Where = 'yer' | 'duvar' | 'kaput' | 'alt' | 'bank';
/** One thing after another, over and over. A step with a pace leads from one spot to the next. */
export interface Step { is: Is; dur: number; from: number; to: number; v: number; len: number }
export interface Walker { id: number; cins: Dortayak; seed: number; where: Where; spots: Spot[]; steps: Step[]; total: number; shift: number; /** Comes to people who stand still. */ tame: boolean }
export interface Site { x: number; z: number; r: number; kind: 'yer' | 'dam'; /** x, y, z and direction for every bird. */ at: Float32Array }
export interface Flock { id: number; cins: Kanatli; seed: number; n: number; sites: Site[]; /** Metres over the sea at which they circle, and how wide. */ high: number; wide: number; stay: number; shift: number }
/** Gulls on the wing: an oval that wanders up and down the river. */
export interface Glider { id: number; seed: number; line: number[]; len: number; /** Highest bank along this water, and metres over it. */ floor: number; high: number; a: number; b: number; pace: number }
export interface Zoo { walkers: Walker[]; flocks: Flock[]; gliders: Glider[] }

const hash = (a: number, b: number) => random(Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663))();
const mid = (p: ArrayLike<number>) => { let [x, z] = [0, 0]; for (let i = 0; i < p.length; i += 2) (x += p[i]!), (z += p[i + 1]!); return { x: (x * 2) / p.length, z: (z * 2) / p.length }; };

/** Free ground beside the streets, the same on every screen. */
class Free {
  readonly plan: Plan;
  private readonly full = new Map<number, number[]>();
  constructor(readonly a: Around) {
    this.plan = new Plan(a.data, undefined, undefined, true);
  }
  /** In small steps; before that nothing may be asked. */
  *fill(): Generator<void> {
    yield* this.plan.fill();
    // Squares of 8 m near a river; only there somebody has to ask how far the water is.
    for (const w of this.a.data.water) for (let i = 0; i + 3 < w.p.length; i += 2) {
      if (i % 40 === 0) yield;
      const [x, z, dx, dz] = [w.p[i]!, w.p[i + 1]!, w.p[i + 2]! - w.p[i]!, w.p[i + 3]! - w.p[i + 1]!];
      const n = Math.ceil(Math.hypot(dx, dz) / 6) || 1;
      const m = Math.ceil((w.w / 2 + 4) / 8);
      for (let k = 0; k <= n; k++) for (let p = -m; p <= m; p++) for (let q = -m; q <= m; q++) this.damp.add(this.key(x + (dx * k) / n + p * 8, z + (dz * k) / n + q * 8));
    }
  }
  private readonly damp = new Set<number>();
  wet(x: number, z: number): boolean {
    return this.damp.has(this.key(x, z)) && this.plan.wet(x, z);
  }
  private key(x: number, z: number): number {
    return Math.floor(x / 8) * 65536 + Math.floor(z / 8);
  }
  take(x: number, z: number, r: number): void {
    const k = this.key(x, z);
    const l = this.full.get(k);
    if (l) l.push(x, z, r);
    else this.full.set(k, [x, z, r]);
  }
  taken(x: number, z: number, r: number): boolean {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const l = this.full.get(this.key(x + i * 8, z + j * 8));
      if (l) for (let k = 0; k < l.length; k += 3) if (Math.hypot(l[k]! - x, l[k + 1]! - z) < r + l[k + 2]!) return true;
    }
    return false;
  }
  /** Nothing solid within `r`, level enough, not in the water, not on or right beside a carriageway. */
  bare(x: number, z: number, r: number, edge = 0.35, level?: number): boolean {
    const { a } = this;
    const play = a.data.meta.play;
    if (a.kerb(x, z) < r + edge || this.wet(x, z) || inMemorial(x, z, r + 0.5) || (play?.length && !inside(play, x, z))) return false;
    const y = a.groundAt(x, z);
    // `level`: the height it should have; else the ground around it is asked for.
    if (level !== undefined && Math.abs(y - level) > 0.3) return false;
    // The last question is for shops one can walk into: their houses are not solid.
    if (a.collide(x, z, r, y).hit || this.plan.wall(x, z) < 0) return false;
    if (level === undefined) for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]] as const) if (Math.abs(a.groundAt(x + dx, z + dz) - y) > 0.07 + r * 0.22) return false;
    return true;
  }
  /** Room to stay: also out of the way of passers-by. */
  open(x: number, z: number, r: number, lane = 0.25): boolean {
    return !this.taken(x, z, r) && this.plan.lane(x, z) > lane && this.bare(x, z, r);
  }
  /** Can one go straight from one place to the other? */
  clear(ax: number, az: number, bx: number, bz: number, r: number): boolean {
    const l = Math.hypot(bx - ax, bz - az);
    let last = this.a.groundAt(ax, az);
    for (let s = 0; s <= l; s += 0.3) {
      const [x, z] = [ax + ((bx - ax) * s) / l, az + ((bz - az) * s) / l];
      const y = this.a.groundAt(x, z);
      if (Math.abs(y - last) > 0.13 || !this.bare(x, z, r, 0.2, y) || this.taken(x, z, r * 0.8)) return false;
      last = y;
    }
    return true;
  }
  spot(x: number, z: number, yaw: number): Spot {
    return { x, y: this.a.groundAt(x, z), z, yaw };
  }
}

/** The course of an animal's day, repeated for ever. */
function course(cins: Dortayak, spots: Spot[], rnd: () => number, sleepy: number): Step[] {
  const out: Step[] = [];
  const stay = (is: Is, dur: number, at: number) => out.push({ is, dur, from: at, to: at, v: 0, len: 0 });
  const between = (a: number, b: number) => a + (b - a) * rnd();
  const cat = cins === 'kedi';
  const rest = (at: number) => {
    const deep = rnd() < sleepy;
    if (deep) {
      stay(cat ? (rnd() < 0.7 ? 'uyu' : 'top') : rnd() < 0.5 ? 'yan' : rnd() < 0.5 ? 'uyu' : 'yat', between(70, 200), at);
      stay('gerin', 2.6, at);
    }
    stay(cins === 'esek' ? 'dur' : 'otur', between(8, 26), at);
    if (cat && rnd() < 0.75) stay('yala', between(12, 30), at), stay('otur', between(5, 12), at);
    if (!cat && cins !== 'esek' && rnd() < 0.4) stay('kasin', between(4, 7), at), stay('otur', between(5, 14), at);
    if (!deep && cins !== 'esek' && rnd() < 0.5) stay(cat ? 'top' : 'yat', between(30, 80), at);
    if (cins === 'esek') stay('otla', between(30, 80), at), stay('dur', between(8, 20), at);
  };
  if (spots.length < 2) {
    rest(0);
    if (cat || cins === 'kopek') rest(0);
  } else for (let i = 0; i < spots.length; i++) {
    const [a, b] = [spots[i]!, spots[(i + 1) % spots.length]!];
    rest(i);
    stay('dur', between(1.5, 4), i);
    const v = cat ? between(0.45, 0.75) : cins === 'kopek' ? between(0.75, 1.15) : 0.7;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    out.push({ is: 'yuru', dur: hopLength(len, v), from: i, to: (i + 1) % spots.length, v, len });
    if (rnd() < 0.6) stay('kokla', between(2.5, 6), (i + 1) % spots.length);
  }
  return out;
}

/** Height of the bonnet and its place before the middle of the car (measured on the models, vehicles/cars.ts). */
const BONNET = { hatch: [-1.2, 0.962], suv: [-1.38, 1.113] } as const;
const GOOD = new Set(['kasap', 'balikci', 'kafe', 'lokanta', 'cayevi', 'firin', 'pastane', 'doner', 'kofte', 'pide', 'market', 'manav']);

/** Finds everybody a place. Long; yields between small steps. */
export function* settle(a: Around, out: Zoo): Generator<void> {
  const free = new Free(a);
  yield* free.fill();
  // Up to here takes a moment in one piece and may be done early; `taken` has to be known from now on.
  yield;
  for (const t of a.taken ?? []) free.take(t.x, t.z, t.r);
  const { data, center } = a;
  const zone = zones(data);
  let id = 0;
  const add = (cins: Dortayak, where: Where, spots: Spot[], sleepy: number) => {
    const seed = hash(Math.round(spots[0]!.x * 10), Math.round(spots[0]!.z * 10) + (cins === 'kedi' ? 0 : 7));
    const rnd = random(Math.floor(seed * 2 ** 31));
    const steps = course(cins, spots, rnd, sleepy);
    const total = steps.reduce((s, q) => s + q.dur, 0);
    out.walkers.push({ id: ++id, cins, seed, where, spots, steps, total, shift: rnd() * total, tame: cins !== 'esek' && where !== 'alt' && rnd() < 0.72 });
    if (where === 'yer') for (const s of spots) free.take(s.x, s.z, cins === 'kedi' ? 0.45 : cins === 'kopek' ? 0.95 : 1.6);
  };
  const far = (list: readonly { x: number; z: number }[], x: number, z: number, d: number) => list.every((q) => Math.hypot(q.x - x, q.z - z) > d);
  const homes: { x: number; z: number }[] = [];

  /** Somewhere near a place, off the way; `wall`: likes to have its back covered. */
  const near = (x: number, z: number, r: number, from: number, to: number, seed: number, wall: number): Spot | null => {
    for (let i = 0; i < 46; i++) {
      const d = from + ((to - from) * i) / 46;
      const t = i * 2.4 + seed * 6.28;
      const [px, pz] = [x + Math.cos(t) * d, z + Math.sin(t) * d];
      if (!free.open(px, pz, r)) continue;
      const w = free.plan.wall(px, pz);
      if (w < r || w > wall) continue;
      return free.spot(px, pz, hash(px * 31, pz * 17) * 6.28);
    }
    return null;
  };
  /** Further spots from which and to which it goes. */
  const round = (s: Spot, r: number, n: number, from: number, to: number, seed: number): Spot[] => {
    const list = [s];
    for (let k = 1; k < n; k++) {
      const last = list.at(-1)!;
      for (let i = 0; i < 26; i++) {
        const d = from + (to - from) * hash(i * 7 + k, seed * 1e6);
        const t = i * 2.4 + seed * 6.28;
        const [x, z] = [last.x + Math.cos(t) * d, last.z + Math.sin(t) * d];
        if (list.some((q) => Math.hypot(q.x - x, q.z - z) < from * 0.7) || !free.open(x, z, r) || !free.clear(last.x, last.z, x, z, r)) continue;
        // From the last one it goes straight back to the first.
        if (k === n - 1 && n > 2 && !free.clear(x, z, s.x, s.z, r)) continue;
        list.push(free.spot(x, z, hash(x * 13, z * 29) * 6.28));
        break;
      }
      if (list.length <= k) break;
    }
    if (list.length > 2) { const e = list.at(-1)!; if (!free.clear(e.x, e.z, s.x, s.z, r)) list.length = 2; }
    return list;
  };

  // --- cats: where there is something to eat, first of all at the butcher's and the fishmongers'
  const CAT_R = 0.17;
  let cats = 0;
  const cat = (s: Spot | null, n: number, seed: number, sleepy = 0.45) => {
    if (!s) return false;
    homes.push(s);
    add('kedi', 'yer', round(s, CAT_R, n, 2.5, 9, seed), sleepy);
    cats++;
    return true;
  };
  for (const [i, p] of data.places.entries()) {
    if (!GOOD.has(p.cat)) continue;
    const d = Math.hypot(p.x - center.x, p.z - center.z);
    const meat = p.cat === 'kasap' || p.cat === 'balikci';
    const seed = hash(i, 11);
    const chance = d < 420 ? (meat ? 0.9 : 0.17) : d < 900 ? (meat ? 0.45 : 0.1) : meat ? 0.3 : 0.05;
    if (seed > chance || !far(homes, p.x, p.z, p.cat === 'balikci' ? 5 : 16)) continue;
    cat(near(p.x, p.z, CAT_R, 1.5, 11, hash(i, 3), 1.6), hash(i, 5) < 0.6 ? 2 + Math.floor(hash(i, 6) * 2) : 1, hash(i, 9));
    yield;
  }
  // Then by the houses, thinner towards the edge of the town.
  const step = Math.max(1, Math.floor(data.buildings.length / 420));
  for (let i = 0; i < data.buildings.length && cats < 150; i += step) {
    const b = data.buildings[(i * 7) % data.buildings.length]!;
    const e = b.front[0] ?? 0;
    const n = b.p.length / 2;
    const [ax, az, bx, bz] = [b.p[e * 2]!, b.p[e * 2 + 1]!, b.p[((e + 1) % n) * 2]!, b.p[((e + 1) % n) * 2 + 1]!];
    const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
    const where = zone(x, z);
    if (hash(i, 21) > (where === 'carsi' ? 0.75 : where === 'merkez' ? 0.4 : 0.12) || !far(homes, x, z, 26)) continue;
    cat(near(x, z, CAT_R, 0.6, 6, hash(i, 23), 1.4), hash(i, 25) < 0.5 ? 2 : 1, hash(i, 27));
    yield;
  }

  // --- cats on and under parked cars
  for (const kind of ['hatch', 'suv'] as const) {
    const v = a.cars?.[kind];
    if (!v) continue;
    for (let i = 0; i < v.length; i += 6) {
      const [x, y, z, yaw] = [v[i]!, v[i + 1]!, v[i + 2]!, v[i + 3]!];
      const d = Math.hypot(x - center.x, z - center.z);
      const seed = hash(i, kind === 'suv' ? 41 : 43);
      if (seed > (d < 450 ? 0.07 : 0.022) || !far(homes, x, z, 24)) continue;
      const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
      if (Math.abs(a.groundAt(x + fx * 1.4, z + fz * 1.4) - a.groundAt(x - fx * 1.4, z - fz * 1.4)) > 0.07) continue;
      const [back, up] = BONNET[kind];
      const at = seed * 1000 % 1 < 0.6;
      const [px, pz] = [x - fx * back, z - fz * back];
      // On the warm bonnet across the car, or below it between the wheels.
      if (at) add('kedi', 'kaput', [{ x: px, y: y + up, z: pz, yaw: yaw + Math.PI / 2 }], 0.9);
      else if (a.kerb(x, z) > -2.4) add('kedi', 'alt', [{ x: x + fx * 0.55, y: a.groundAt(x + fx * 0.55, z + fz * 0.55), z: z + fz * 0.55, yaw: yaw + 0.5 }], 1);
      homes.push({ x, z });
      yield;
    }
  }
  // --- on garden walls
  if (a.yards) {
    const { tur, duvar } = a.yards;
    let walls = 0;
    for (let i = 0; i < duvar.length && walls < 60; i += 7) {
      const kind = tur[duvar[i + 4]!]!;
      if (kind !== 'siva' && kind !== 'briket' && kind !== 'tas' && kind !== 'tugla') continue;
      const [ax, az, bx, bz, h] = [duvar[i]! / 10, duvar[i + 1]! / 10, duvar[i + 2]! / 10, duvar[i + 3]! / 10, duvar[i + 5]! / 10];
      const len = Math.hypot(bx - ax, bz - az);
      if (h < 0.6 || h > 2 || len < 3 || hash(i, 51) > 0.03) continue;
      const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
      if (!far(homes, x, z, 45) || !inside(data.meta.play ?? [], x, z) || a.kerb(x, z) > 9) continue;
      // The wall is drawn in straight pieces of about five metres between two heights of the ground.
      const n = Math.max(1, Math.round(len / 5));
      const k = Math.floor(hash(i, 53) * n);
      const at = (t: number): readonly [number, number] => [ax + (bx - ax) * t, az + (bz - az) * t];
      const [p, q] = [at(k / n), at((k + 1) / n)];
      const [hp, hq] = [a.groundAt(...p), a.groundAt(...q)];
      if (Math.abs(hp - hq) > 0.25) continue;
      const on = (t: number, yaw: number): Spot => ({ x: p[0] + (q[0] - p[0]) * t, y: hp + (hq - hp) * t + h + (kind === 'briket' ? 0 : 0.03), z: p[1] + (q[1] - p[1]) * t, yaw });
      const along = yawOf(q[0] - p[0], q[1] - p[1]);
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 2) continue;
      add('kedi', 'duvar', hash(i, 55) < 0.5 ? [on(0.5, along)] : [on(0.22, along), on(0.8, along + Math.PI)], 0.6);
      homes.push({ x, z });
      walls++;
      yield;
    }
  }
  // --- on benches where nobody sits
  for (const [i, b] of (a.benches ?? []).entries()) {
    if (hash(i, 61) > 0.1 || !far(homes, b.x, b.z, 30) || (a.taken ?? []).some((q) => Math.hypot(q.x - b.x, q.z - b.z) < 1.1)) continue;
    add('kedi', 'bank', [{ x: b.x + Math.cos(b.yaw) * 0.35, y: a.groundAt(b.x, b.z) + 0.455, z: b.z - Math.sin(b.yaw) * 0.35, yaw: b.yaw + 0.5 }], 0.7);
    homes.push(b);
    yield;
  }

  // --- dogs: squares, parks, wide pavements, taxi stands and markets
  const DOG_R = 0.42;
  const dogs: { x: number; z: number }[] = [];
  const dog = (x: number, z: number, from: number, to: number, seed: number, apart: number): boolean => {
    if (!far(dogs, x, z, apart)) return false;
    const s = near(x, z, DOG_R, from, to, seed, 99);
    if (!s || !far(dogs, s.x, s.z, apart * 0.7)) return false;
    dogs.push(s);
    add('kopek', 'yer', round(s, DOG_R * 0.8, seed * 97 % 1 < 0.55 ? 2 + Math.floor(seed * 31 % 1 * 3) : 1, 8, 30, seed), 0.6);
    return true;
  };
  for (const [i, r] of data.areas.entries()) {
    if (r.kind !== 'plaza' && r.kind !== 'park' && r.kind !== 'parking') continue;
    const m = mid(r.p);
    const n = r.kind === 'plaza' ? 3 : r.name ? 2 : hash(i, 71) < 0.3 ? 1 : 0;
    for (let k = 0; k < n; k++) {
      const p = Math.floor(hash(i, 73 + k) * (r.p.length / 2)) * 2;
      const t = 0.25 + hash(i, 79 + k) * 0.5;
      dog(m.x + (r.p[p]! - m.x) * t, m.z + (r.p[p + 1]! - m.z) * t, 0, 14, hash(i, 83 + k), 15);
      yield;
    }
  }
  for (const [i, r] of wholeRoads(data.roads).list.entries()) {
    if (/motorway|trunk|track|service/.test(r.cls) || r.p.length < 4) continue;
    const k = Math.floor(hash(i, 91) * (r.p.length / 2 - 1)) * 2;
    const [x, z] = [(r.p[k]! + r.p[k + 2]!) / 2, (r.p[k + 1]! + r.p[k + 3]!) / 2];
    const d = Math.hypot(x - center.x, z - center.z);
    if (hash(i, 93) > (d < 420 ? 0.14 : d < 1000 ? 0.09 : 0.05)) continue;
    dog(x, z, r.w / 2 + 0.6, r.w / 2 + 6, hash(i, 97), d < 420 ? 65 : 90);
    yield;
  }

  // --- pigeons and the other birds
  /** The widest free round place in a neighbourhood. */
  const ring = function* (x: number, z: number, within: number, most: number, least: number, seed: number): Generator<void, { x: number; z: number; r: number } | null> {
    let best: { x: number; z: number; r: number } | null = null;
    for (let i = 0; i < 40; i++) {
      const d = within * Math.sqrt((i + 0.5) / 40);
      const t = i * 2.4 + seed * 6.28;
      const [px, pz] = [x + Math.cos(t) * d, z + Math.sin(t) * d];
      let r: number = best ? best.r + 0.4 : least;
      if (!room(px, pz, r)) continue;
      while (r < most && room(px, pz, r + 0.5)) r += 0.5;
      best = { x: px, z: pz, r };
      if (r >= most) break;
      yield;
    }
    return best;
  };
  /** A flock takes up all of the room: at the edge of the map its middle may be inside and its birds not. */
  const edge = data.meta.play;
  const room = (x: number, z: number, r: number): boolean => {
    // Solid things, the street and other people's places are asked for as a whole, the ground at some points.
    if (!free.bare(x, z, 0.1) || a.kerb(x, z) < r + 0.35 || free.taken(x, z, r)) return false;
    const y = a.groundAt(x, z);
    if (a.collide(x, z, r + 0.05, y).hit) return false;
    for (let q = Math.min(0.7, r); ; q = Math.min(r, q + 1)) {
      const n = Math.ceil(q * 3.5);
      for (let k = 0; k < n; k++) { const t = (k / n) * 6.283; const [px, pz] = [x + Math.cos(t) * q, z + Math.sin(t) * q]; if (free.wet(px, pz) || (edge?.length && !inside(edge, px, pz)) || free.plan.wall(px, pz) < 0 || Math.abs(a.groundAt(px, pz) - y) > 0.12 + q * 0.07) return false; }
      if (q >= r) return true;
    }
  };
  const ground = (s: { x: number; z: number; r: number }, n: number, seed: number): Site => {
    const at = new Float32Array(n * 4);
    // Loose, but never two in one place.
    for (let i = 0; i < n; i++) {
      const q = s.r * Math.sqrt((i + 0.5) / n) * 0.92;
      const t = i * 2.399 + seed * 6.28;
      const [x, z] = [s.x + Math.cos(t) * q, s.z + Math.sin(t) * q];
      at.set([x, a.groundAt(x, z), z, hash(i, seed * 1e5) * 6.28], i * 4);
    }
    return { x: s.x, z: s.z, r: s.r, kind: 'yer', at };
  };
  /** The edge of a flat roof that looks to a place: its birds sit in a row on the parapet. */
  const roof = (x: number, z: number, within: number, n: number, gap: number, seed: number): Site | null => {
    let best: Site | null = null;
    let score = 0;
    for (const b of data.buildings) {
      if (b.roof !== 'flat' || b.holes?.length || b.f < 2 || b.name || a.odd?.has(b.id) || b.kind === 'shed' || Math.abs(b.p[0]! - x) > within + 30 || Math.abs(b.p[1]! - z) > within + 30) continue;
      const m = b.p.length / 2;
      const e0 = b.front[0] ?? 0;
      const y0 = (a.groundAt(b.p[e0 * 2]!, b.p[e0 * 2 + 1]!) + a.groundAt(b.p[((e0 + 1) % m) * 2]!, b.p[((e0 + 1) % m) * 2 + 1]!)) / 2;
      for (let e = 0; e < m; e++) {
        const [ax, az, bx, bz] = [b.p[e * 2]!, b.p[e * 2 + 1]!, b.p[((e + 1) % m) * 2]!, b.p[((e + 1) % m) * 2 + 1]!];
        const len = Math.hypot(bx - ax, bz - az);
        const [cx, cz] = [(ax + bx) / 2, (az + bz) / 2];
        const d = Math.hypot(cx - x, cz - z);
        if (d > within || len < 5) continue;
        const v = Math.min(1, len / (n * gap)) * (1 - d / within / 2) * (0.8 + 0.4 * hash(e, b.p[0]! * 10));
        if (v <= score) continue;
        score = v;
        const some = Math.min(n, Math.floor((len - 1) / gap));
        const at = new Float32Array(n * 4);
        const [ux, uz] = [(bx - ax) / len, (bz - az) / len];
        // Outward is to the left of the edge's direction for this order of corners; the coping is 18 cm wide, inside the wall line.
        for (let i = 0; i < n; i++) {
          const s = len / 2 + ((i % some) - (some - 1) / 2) * gap + (hash(i, seed * 1e4) - 0.5) * gap * 0.5;
          at.set([ax + ux * s + uz * -0.09, y0 + b.h + 0.75 + 0.005, az + uz * s - ux * -0.09, yawOf(uz, -ux) + (hash(i, 7) - 0.5) * 1.4 + (hash(i, 8) < 0.3 ? Math.PI : 0)], i * 4);
        }
        const m0 = mid(b.p);
        // Whatever way round the corners run: a little towards the middle of the house.
        if ((at[0]! - ax - ux * ((at[0]! - ax) * ux + (at[2]! - az) * uz)) * (m0.x - cx) + (at[2]! - az - uz * ((at[0]! - ax) * ux + (at[2]! - az) * uz)) * (m0.z - cz) < 0) for (let i = 0; i < n; i++) (at[i * 4]! += uz * 0.18), (at[i * 4 + 2]! -= ux * 0.18);
        best = { x: cx, z: cz, r: len / 2, kind: 'dam', at };
      }
    }
    return best;
  };
  // Trees by squares of 16 m, for birds that sit in them.
  const wood = new Map<number, NonNullable<Around['trees']>[number][]>();
  for (const t of a.trees ?? []) if (t.h > 4.5) { const k = Math.floor(t.x / 16) * 65536 + Math.floor(t.z / 16); const l = wood.get(k); if (l) l.push(t); else wood.set(k, [t]); }
  yield;
  /** The nearest tree: small birds among its branches, crows at its top. */
  const bough = (x: number, z: number, within: number, n: number, seed: number, top: boolean): Site | null => {
    let best: NonNullable<Around['trees']>[number] | null = null;
    let least = within;
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const t of wood.get((Math.floor(x / 16) + i) * 65536 + Math.floor(z / 16) + j) ?? []) { const d = Math.hypot(t.x - x, t.z - z); if (d < least) (least = d), (best = t); }
    if (!best) return null;
    const t = best;
    const at = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const g = i * 2.4 + seed * 6;
      const q = t.r * (top ? 0.12 : 0.3 + 0.35 * hash(i, seed * 1e4));
      at.set([t.x + Math.cos(g) * q, t.y + t.h * (top ? 0.9 : 0.52 + 0.2 * hash(i, seed * 1e4 + 1)), t.z + Math.sin(g) * q, hash(i, 5) * 6.28], i * 4);
    }
    return { x: t.x, z: t.z, r: t.r, kind: 'dam', at };
  };
  const tops = (x: number, z: number, r: number) => {
    let h = a.groundAt(x, z) + 9;
    for (const b of data.buildings) if (Math.abs(b.p[0]! - x) < r + 40 && Math.abs(b.p[1]! - z) < r + 40) for (let i = 0; i < b.p.length; i += 2) if (Math.hypot(b.p[i]! - x, b.p[i + 1]! - z) < r) { h = Math.max(h, a.groundAt(b.p[i]!, b.p[i + 1]!) + b.h + (b.roof === 'flat' ? 1 : 4)); break; }
    return h;
  };
  const flock = (cins: Kanatli, n: number, sites: (Site | null)[], stay: number, wide: number) => {
    const real = sites.filter((s) => s !== null);
    if (!real.length) return;
    const seed = hash(Math.round(real[0]!.x * 10), Math.round(real[0]!.z * 10));
    for (const s of real) if (s.kind === 'yer') free.take(s.x, s.z, s.r * 0.7);
    const high = cins === 'guvercin' ? Math.max(...real.map((s) => tops(s.x, s.z, wide + 6))) + 3 : Math.max(...real.map((s) => Math.max(a.groundAt(s.x, s.z) + (cins === 'karga' ? 11 : 3), s.at[1]! + (cins === 'karga' ? 3 : 0.5))));
    out.flocks.push({ id: ++id, cins, seed, n, sites: real, high, wide, stay, shift: seed * 4000 });
  };
  // Whole flocks on the squares and beside the mosques.
  const squares = data.areas.filter((q) => q.kind === 'plaza').map((q) => ({ ...mid(q.p), n: 26, within: 26, most: 5 }));
  const mosques = data.buildings.filter((b) => b.kind === 'mosque' && b.zone !== 'dis').map((b) => { const m = mid(b.p); return { ...m, n: Math.hypot(m.x - center.x, m.z - center.z) < 400 ? 18 : 11, within: 34, most: 3.6 }; });
  const others = data.areas.filter((q) => q.kind === 'park' && q.name).map((q) => ({ ...mid(q.p), n: 12, within: 30, most: 4 }));
  const fish = data.places.filter((p) => p.cat === 'firin' || p.cat === 'kuruyemis').filter((_, i) => i % 5 === 0).map((p) => ({ x: p.x, z: p.z, n: 8, within: 22, most: 2.2 }));
  for (const [i, s] of [...squares, ...mosques, ...others, ...fish].entries()) {
    const seed = hash(i, 101);
    const first = yield* ring(s.x, s.z, s.within, s.most, 1.1, seed);
    if (!first || out.flocks.some((f) => f.cins === 'guvercin' && Math.hypot(f.sites[0]!.x - first.x, f.sites[0]!.z - first.z) < 28)) continue;
    const n = Math.min(s.n, Math.floor(first.r * first.r * 2.4 + 5));
    const second = s.n > 15 ? yield* ring(s.x + Math.cos(seed * 6) * 16, s.z + Math.sin(seed * 6) * 16, s.within, s.most, 1.1, hash(i, 103)) : null;
    const up = roof(first.x, first.z, 75, n, 0.42, seed);
    yield;
    flock('guvercin', n, [ground(first, n, seed), up, second && Math.hypot(second.x - first.x, second.z - first.z) > 6 ? ground(second, n, seed * 0.7) : null], 100 + seed * 90, 13 + seed * 7);
    yield;
  }
  // Single ones on the edges of roofs all over the centre.
  for (let i = 0; i < 16; i++) {
    const [t, d] = [i * 2.4, 60 + 340 * Math.sqrt(hash(i, 107))];
    const s = roof(center.x + Math.cos(t) * d, center.z + Math.sin(t) * d, 60, 7, 0.5, hash(i, 109));
    if (s) flock('guvercin', 5 + (i % 3), [s], 1e6, 12);
    yield;
  }
  // Sparrows where crumbs fall and where a tree is close.
  let little = 0;
  for (const [i, p] of data.places.entries()) {
    if (!/kafe|firin|cayevi|pastane|lokanta/.test(p.cat) || hash(i, 113) > (Math.hypot(p.x - center.x, p.z - center.z) < 450 ? 0.24 : 0.07) || little > 44) continue;
    const s = yield* ring(p.x, p.z, 13, 1.3, 0.6, hash(i, 115));
    if (!s || !out.flocks.every((f) => Math.hypot(f.sites[0]!.x - s.x, f.sites[0]!.z - s.z) > 14)) continue;
    const n = 4 + Math.floor(hash(i, 117) * 5);
    flock('serce', n, [ground(s, n, hash(i, 119)), bough(s.x, s.z, 22, n, hash(i, 123), false)], 60 + hash(i, 121) * 60, 4);
    little++;
    yield;
  }
  // Crows in the parks, on open ground and on roofs.
  for (const [i, q] of data.areas.filter((r) => /park|grass|cemetery|pitch|forest/.test(r.kind)).entries()) {
    if (hash(i, 127) > 0.62) continue;
    const m = mid(q.p);
    const s = yield* ring(m.x, m.z, 30, 3.4, 1.4, hash(i, 129));
    if (!s) continue;
    const n = 2 + Math.floor(hash(i, 131) * 3);
    flock('karga', n, [ground(s, n, hash(i, 133)), i % 2 ? roof(s.x, s.z, 90, n, 2.2, hash(i, 137)) : bough(s.x, s.z, 30, n, hash(i, 141), true)], 80 + hash(i, 139) * 80, 16);
    yield;
  }

  // --- hens with a cockerel beside their coops
  if (a.yards) {
    const { esya, nesne } = a.yards;
    const coop = esya.indexOf('kumes');
    const made: { x: number; z: number }[] = [];
    for (let i = 0; i < nesne.length && made.length < 46; i += 6) {
      if (nesne[i] !== coop) continue;
      const [x, z] = [nesne[i + 1]! / 10, nesne[i + 2]! / 10];
      if (hash(i, 151) > 0.4 || !inside(data.meta.play ?? [], x, z) || !far(made, x, z, 90)) continue;
      const s = yield* ring(x, z, 9, 2.6, 0.9, hash(i, 153));
      if (!s) continue;
      made.push({ x, z });
      const n = 3 + Math.floor(hash(i, 155) * 3);
      flock('tavuk', n, [ground(s, n + 1, hash(i, 157))], 1e6, 0);
      const f = out.flocks.at(-1)!;
      // The last place belongs to the cockerel.
      const last = f.sites[0]!.at.slice(n * 4);
      out.flocks.push({ ...f, id: ++id, cins: 'horoz', n: 1, sites: [{ ...f.sites[0]!, at: last }], seed: hash(i, 159) });
      f.sites[0]!.at = f.sites[0]!.at.slice(0, n * 4);
      yield;
    }
    // One donkey, where the houses end but a street is not far.
    const lonely = (x: number, z: number) => data.buildings.reduce((n, b) => n + (Math.abs(b.p[0]! - x) < 70 && Math.abs(b.p[1]! - z) < 70 ? 1 : 0), 0);
    const edge = made.map((q) => ({ ...q, d: Math.hypot(q.x - center.x, q.z - center.z) })).filter((q) => q.d > 700 && a.kerb(q.x, q.z) < 40).map((q) => ({ ...q, d: q.d / 60 + lonely(q.x, q.z) })).sort((p, q) => p.d - q.d);
    for (const q of edge) {
      let s: Spot | null = null;
      for (let i = 0; i < 60 && !s; i++) { const [px, pz] = [q.x + Math.cos(i * 2.4) * (4 + i * 0.3), q.z + Math.sin(i * 2.4) * (4 + i * 0.3)]; if (free.open(px, pz, 1.25, 1)) s = free.spot(px, pz, hash(i, 163) * 6.28); }
      yield;
      if (!s) continue;
      add('esek', 'yer', round(s, 0.95, 2, 3, 9, 0.37), 0);
      break;
    }
  }

  // --- gulls over the river
  let gulls = 0;
  for (const w of data.water) {
    if (w.w < 9) continue;
    let len = 0;
    for (let i = 0; i + 3 < w.p.length; i += 2) len += Math.hypot(w.p[i + 2]! - w.p[i]!, w.p[i + 3]! - w.p[i + 1]!);
    const m = mid(w.p);
    let floor = -1e9;
    for (let i = 0; i < w.p.length; i += 6) floor = Math.max(floor, a.groundAt(w.p[i]!, w.p[i + 1]!));
    yield;
    const n = Math.hypot(m.x - center.x, m.z - center.z) < 900 ? Math.max(2, Math.round(len / 32)) : Math.round(len / 240);
    for (let i = 0; i < n; i++) out.gliders.push({ id: ++id, seed: hash(gulls, 171), line: w.p, len, floor, high: 8 + hash(gulls, 173) * 11, a: 14 + hash(gulls, 175) * 22, b: 8 + hash(gulls, 177) * 12, pace: 7 + hash(gulls++, 179) * 2.5 });
  }
}
