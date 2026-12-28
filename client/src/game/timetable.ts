import type { Kind } from '@shared/protocol';

import { clamp } from './math';
import { goLeft, goWait, type Group, type Junction } from './signals';
import { SPECS } from './specs';
import { place, type Loop, type Spot } from './traffic';

/**
 * Turns a traced round into a timetable that obeys the lights. All rounds take a multiple of PERIOD, and the lights a part of it, so a
 * car meets every light at the same moment of its cycle each time: waiting, the place in the queue and the order of starting are part of
 * the timetable, and nobody has to tell anybody anything.
 */

/** A place on a round where a light has a say. */
export interface Gate { /** Sample at which the bumper is just before the line. */ at: number; j: number; g: Group; inner: boolean; /** Line and lane, for the queue. */ lane: string }
/** A round without times. `v`: speed if every light were green. The last sample is the first one again. */
export interface Track {
  id: string; kind: Kind; color: string; n: number;
  x: Float32Array; z: Float32Array; v: Float32Array; bridge: Uint8Array; far: Float32Array;
  /** Seconds at stops of a line, by sample. */
  halts: Map<number, number>;
  gates: Gate[];
  /** Metres by which it still cuts a corner at the worst place. */
  over: number;
  /** Sharpest turn from one sample to the next. */
  kink: number;
}
/** What a loop knows about its lights, in seconds of the loop: comes to a stop (or goes over) at `a`, leaves at `go`, is at the line at `c`; between `b` and `e` it is slower than it had to be without the light, `v`. */
export interface LoopGate { j: number; g: Group; a: number; go: number; c: number; b: number; e: number; v: number }

export const PULL_AWAY = 1.35;
export const BRAKE = 1.8;
/** Seconds between two cars over the line, and between two that start one after the other. */
const APART = 1.9;
const REACT = 0.8;
const START = 1.15;
/** Metres between two cars that stand. */
const GAP = 2.1;
const INNER_MAX = 2;

interface Booking { arr: number; cross: number; back: number; len: number; stop: boolean }
/** Who goes over which line in which green, for all cars laid out so far. */
export class Book {
  private readonly lists = new Map<string, Booking[]>();
  constructor(readonly junctions: readonly Junction[], readonly period: number) {}
  at(lane: string, green: number): Booking[] {
    const k = `${lane}|${((Math.round(green) % this.period) + this.period) % this.period}`;
    let l = this.lists.get(k);
    if (!l) this.lists.set(k, (l = []));
    return l;
  }
}

const scratch = [0, 1, 2, 3].map(() => new Float32Array(4000));
const NONE = new Uint8Array(4500);
let work = { V: new Float32Array(3000), T: new Float64Array(3000), keep: new Float32Array(3000) };
const frees = new WeakMap<Track, Float64Array>();
/** Times if every light were green: the same for every departure. */
function free0(t: Track): Float64Array {
  let T = frees.get(t);
  if (T) return T;
  T = new Float64Array(t.n + 1);
  for (let i = 0; i < t.n; i++) T[i + 1] = T[i]! + (t.halts.get(i) ?? 0) + (2 * t.far[i]!) / Math.max(0.5, t.v[i]! + t.v[i + 1]!);
  frees.set(t, T);
  return T;
}

/** Moves a track so that it begins just before the first light after its longest free stretch; what is left of the period is spent there. */
export function turned(t: Track): Track {
  const m = t.gates.length;
  if (!m) return t;
  const sorted = [...t.gates].sort((a, b) => a.at - b.at);
  let best = 0;
  let long = -1;
  for (let k = 0; k < m; k++) {
    const was = sorted[(k + m - 1) % m]!.at;
    const free = ((sorted[k]!.at - was + t.n - 1) % t.n) + 1;
    if (free > long) (long = free), (best = k);
  }
  let s = sorted[best]!.at;
  for (let d = 0, steps = 0; d < 170 && steps < long * 0.45; steps++) (s = (s + t.n - 1) % t.n), (d += t.far[s]!);
  const roll = <T extends Float32Array | Uint8Array>(a: T): T => {
    const o = a.slice() as T;
    for (let i = 0; i <= t.n; i++) o[i] = a[(i + s) % t.n]!;
    return o;
  };
  const move = (i: number) => (i - s + t.n) % t.n;
  return {
    ...t, x: roll(t.x), z: roll(t.z), v: roll(t.v), bridge: roll(t.bridge), far: roll(t.far),
    halts: new Map([...t.halts].map(([i, w]) => [move(i), w])),
    gates: sorted.map((g) => ({ ...g, at: move(g.at) })).sort((a, b) => a.at - b.at),
  };
}

/** Seconds a track takes if every light is green. */
export function bare(t: Track): number {
  let s = 0;
  for (let i = 0; i < t.n; i++) s += (2 * t.far[i]!) / Math.max(0.5, t.v[i]! + t.v[i + 1]!);
  for (const w of t.halts.values()) s += w;
  return s;
}

/**
 * The timetable for one departure, or null if it does not work out: somebody already laid out is in the way, the queue does not fit, or
 * the round does not fill `period` at a believable speed. Loop second s is second s - phase of the clock.
 */
export function schedule(t: Track, phase: number, period: number, book: Book, yard?: Yard): { loop: Loop; entries: { list: Booking[]; b: Booking }[] } | null {
  const { n, far } = t;
  // Tried a hundred thousand times in a build, so the arrays are not made anew each time; `compose` copies what is kept.
  if (work.V.length < n + 1) work = { V: new Float32Array(n + 500), T: new Float64Array(n + 500), keep: new Float32Array(n + 500) };
  const V = work.V.subarray(0, n + 1);
  const T = work.T.subarray(0, n + 1);
  V.set(t.v);
  T.set(free0(t));
  const holds = new Map<number, number>();
  const len = SPECS[t.kind].length;
  const run = (from: number, to: number) => {
    for (let i = from; i < to; i++) {
      const stay = (t.halts.get(i) ?? 0) + (holds.get(i) ?? 0);
      T[i + 1] = T[i]! + stay + (2 * far[i]!) / Math.max(0.5, V[i]! + V[i + 1]!);
    }
  };
  /** Brakes towards sample `i` and pulls away from it, within what is comfortable. */
  const ease = (i: number, low: number) => {
    let k = i;
    for (; k > low; k--) {
      const most = Math.sqrt(V[k]! ** 2 + 2 * BRAKE * far[k - 1]!);
      if (V[k - 1]! <= most) break;
      V[k - 1] = most;
    }
    for (let q = i; q < n; q++) {
      const most = Math.sqrt(V[q]! ** 2 + 2 * PULL_AWAY * far[q]!);
      if (V[q + 1]! <= most) break;
      V[q + 1] = most;
    }
    return Math.max(low, k - 1);
  };
  /** No faster than `c` between two samples, with soft ends. */
  const limit = (from: number, to: number, c: number) => {
    for (let i = from; i <= to; i++) if (V[i]! > c) V[i] = c;
    ease(from, low);
    ease(to, from);
  };
  const entries: { list: Booking[]; b: Booking }[] = [];
  const gates: { gate: Gate; stop: number; from: number }[] = [];
  let low = 0;
  /** Halts are drawn out with everything else where the round has no lights. */
  let slack = 1;
  for (const gate of t.gates) {
    const j = book.junctions[gate.j]!;
    const g0 = gate.at;
    const free = T[g0]!;
    const wait = goWait(j, gate.g, free - phase);
    // Which green it takes: named by its beginning on the clock.
    let green = Math.round(wait ? free + wait - phase : free - phase + goLeft(j, gate.g, free - phase) - j.green[gate.g] - 1.2);
    let done = false;
    for (let round = 0; round < 2 && !done; round++, green += 60) {
      const list = book.at(gate.lane, green);
      const mine = green + phase;
      // Bookings are kept as seconds since the green began.
      const before = list.filter((b) => mine + b.arr <= free + 0.01);
      const after = list.filter((b) => mine + b.arr > free + 0.01);
      const last = before.reduce((m, b) => Math.max(m, b.cross), -Infinity);
      let target = Math.max(free, mine + REACT * 0.7, mine + last + APART);
      const standing = before.filter((b) => b.stop);
      const back = standing.length ? Math.max(...standing.map((b) => b.back + b.len + GAP)) : 0;
      const end = mine + j.green[gate.g] + 1;
      if (target > end) continue;
      if (after.some((b) => target > mine + b.arr - APART)) return null;
      // Nothing changes before the last light, nor further on than a car needs to be at full speed again.
      const keep = work.keep.subarray(0, Math.min(n, g0 + 140) + 1 - low);
      for (let i = 0; i < keep.length; i++) keep[i] = V[low + i]!;
      let stop = -1;
      if (target - free > 0.05) {
        // A little late or early: rolls up slowly. The window begins where the last light no longer matters.
        let a = g0;
        for (let d = 0; a > low + 2 && d < 130; a--) d += far[a - 1]!;
        let slow = 2.4;
        let quick = 0;
        for (let i = a; i <= g0; i++) quick = Math.max(quick, V[i]!);
        const reached = (c: number) => {
          V.set(keep, low);
          limit(Math.min(g0, a + Math.ceil((g0 - a) * 0.35)), g0, c);
          run(low, g0);
          return T[g0]!;
        };
        if (target - free < 7 && !standing.some((b) => mine + b.cross > target - 1.2) && reached(slow) >= target) {
          for (let k = 0; k < 11; k++) {
            const c = (slow + quick) / 2;
            if (reached(c) > target) slow = c;
            else quick = c;
          }
          reached(slow);
        } else {
          // Stops: at the line, or behind those who are there already.
          if (gate.inner && standing.length >= INNER_MAX) return null;
          V.set(keep, low);
          stop = g0;
          for (let d = 0; d < back && stop > low; ) d += far[--stop]!;
          if (stop <= low) return null;
          V[stop] = 0;
          ease(stop, low);
          run(low, stop);
          const there = T[stop]!;
          // Somebody who would have had to come first is not there yet.
          if (standing.some((b) => mine + b.arr > there - 0.8) || after.some((b) => mine + b.arr < there + 0.8)) return null;
          let leave = Math.max(mine + REACT + START * standing.length, there + 0.4);
          for (let k = 0; k < 6; k++) {
            holds.set(stop, leave - there);
            run(stop, Math.min(n, g0 + 1));
            const cross = stop === g0 ? leave : T[g0]!;
            const need = Math.max(mine + last + APART, mine) - cross;
            if (need <= 0.01) break;
            leave += need;
          }
          target = stop === g0 ? leave : T[g0]!;
          if (target > end) {
            // Not in this green any more; the next one is a whole cycle away, and nobody waits that long here.
            return null;
          }
        }
      }
      const arr = stop >= 0 ? T[stop]! : Math.min(target, T[g0]!);
      entries.push({ list, b: { arr: arr - mine, cross: target - mine, back: stop >= 0 ? back : 0, len, stop: stop >= 0 } });
      gates.push({ gate, stop, from: low });
      low = g0;
      // Further on than that it drives as before, only so much later.
      const far1 = Math.min(n, g0 + 140);
      const was = T[far1]!;
      run(Math.max(0, Math.min(stop < 0 ? g0 : stop, g0) - 1), far1);
      const shift = T[far1]! - was;
      if (shift) for (let i = far1 + 1; i <= n; i++) T[i] = T[i]! + shift;
      done = true;
    }
    if (!done) return null;
  }
  /** Samples and times up to `to`; a halt is a sample that comes twice, with the wait in between. */
  const compose = (to: number, own: boolean) => {
    const m = to + 1 + t.halts.size + holds.size;
    if (scratch[0]!.length < m) for (let i = 0; i < 4; i++) scratch[i] = new Float32Array(m + 500);
    const [st, sx, sz, sv] = scratch as [Float32Array, Float32Array, Float32Array, Float32Array];
    const bridge = own ? new Uint8Array(m) : NONE;
    let k = 0;
    for (let i = 0; i <= to; i++) {
      const stay = i < n ? (t.halts.get(i) ?? 0) * slack + (holds.get(i) ?? 0) : 0;
      for (let twice = stay ? 2 : 1; twice--; k++) {
        (st[k] = stay && !twice ? T[i]! + stay : T[i]!), (sx[k] = t.x[i]!), (sz[k] = t.z[i]!), (sv[k] = V[i]!);
        if (own) bridge[k] = t.bridge[i]!;
      }
    }
    if (to === n) st[k - 1] = period;
    const cut = (q: Float32Array) => (own ? q.slice(0, k) : q.subarray(0, k));
    return { id: t.id, kind: t.kind, color: t.color, t: cut(st), x: cut(sx), z: cut(sz), v: cut(sv), bridge: own ? bridge.slice(0, k) : bridge };
  };
  // Whether somebody is in the way at a light is known before the rest of the round is.
  if (yard && gates.length && yard.hits({ ...compose(Math.min(n, low + 12), false), phase, period, pace: 1 })) return null;
  const rest = period - T[n]!;
  if (rest < 0) return null;
  // What is left is spent on the free stretch, by driving a little slower there.
  let a = low;
  for (let d = 0; a < n && d < (t.gates.length ? 60 : 0); a++) d += far[a]!;
  let b = n;
  for (let d = 0; b > a && d < (t.gates.length ? (V[n]! ** 2 * 0.55) / (2 * PULL_AWAY) + 15 : 0); b--) d += far[b - 1]!;
  // Even at its slowest it would be back too early.
  if (t.gates.length && rest > (T[b]! - T[a]!) * 0.5) return null;
  if (rest > 0.02) {
    if (!t.gates.length) {
      const q = T[n]! / period;
      for (let i = 0; i <= n; i++) (V[i] = V[i]! * q), (T[i] = T[i]! / q);
      slack = 1 / q;
    } else {
      if (b - a < 20) return null;
      const keep = V.slice();
      const q = (c: number) => {
        V.set(keep);
        // Everybody a little below his limit first, so that nobody crawls along an empty road.
        for (let i = a; i <= b; i++) V[i] = Math.min(V[i]!, V[i]! * c + 0.6 * (1 - c));
        ease(a, low);
        ease(b, a);
        run(low, n);
        return T[n]! - period;
      };
      let [slow, quick] = [0.68, 1];
      let over = q(slow);
      if (over < 0) return null;
      let under = -rest;
      // Nearly a straight line in 1/c, so a few steps are enough.
      for (let k = 0; k < 12 && under < -0.004; k++) {
        const c = 1 / (1 / slow + ((1 / quick - 1 / slow) * over) / (over - under));
        const g = clamp(k % 3 === 2 ? (slow + quick) / 2 : c, slow + 1e-6, quick - 1e-6);
        const d = q(g);
        if (d > 0) (slow = g), (over = d);
        else (quick = g), (under = d);
      }
      q(quick);
    }
  }
  // What the last piece has to take up is rounding, nothing more.
  if (Math.abs(T[n]! - period) > 0.05) return null;
  // The end is the beginning again.
  if (Math.abs(V[0]! - V[n]!) > 0.05) return null;
  // Two lights close together may ask for more than brakes can do.
  for (let i = 0; i < n; i++) if (V[i]! ** 2 - V[i + 1]! ** 2 > 2 * BRAKE * 1.2 * far[i]! + 0.2) return null;
  const loop: Loop = { ...compose(n, true), phase, period, pace: bare(t) / period };
  if (gates.length)
    loop.gates = gates.map(({ gate, stop }): LoopGate => {
      const at = stop < 0 ? gate.at : stop;
      let [p, q] = [at, gate.at];
      while (p > 0 && V[p]! < t.v[p]! - 0.3) p--;
      while (q < n && V[q]! < t.v[q]! - 0.3) q++;
      const wait = stop < 0 ? 0 : holds.get(stop)!;
      return { j: gate.j, g: gate.g, a: T[at]!, go: T[at]! + wait, c: stop === gate.at ? T[at]! + wait : T[gate.at]!, b: T[p]!, e: T[q]!, v: t.v[at]! };
    });
  return { loop, entries };
}

/** Where cars are near the junctions, every quarter of a second of the period: two must never be at the same place. */
export class Yard {
  private readonly slots: number[][][];
  private readonly steps: number;
  private readonly spot: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
  constructor(private readonly junctions: readonly Junction[], period: number, private readonly step = 0.25) {
    this.steps = Math.round(period / step);
    this.slots = junctions.map(() => Array.from({ length: this.steps }, () => []));
  }
  private each(l: Loop, f: (slot: number[]) => boolean | void): boolean {
    const { spot, step } = this;
    const n = l.t.length - 1;
    for (let q = 0; q < this.junctions.length; q++) {
      const j = this.junctions[q]!;
      const r = reach(j);
      let done = -Infinity;
      for (let i = 0; i < n; i++) {
        if (Math.abs(l.x[i]! - j.x) > r || Math.abs(l.z[i]! - j.z) > r) continue;
        // Moments of the clock between this sample and the next one.
        for (let k = Math.max(done + 1, Math.ceil((l.t[i]! - l.phase) / step)); k * step + l.phase < l.t[i + 1]!; k++) {
          done = k;
          place(l, k * step, spot, i);
          if (f(this.slots[q]![((k % this.steps) + this.steps) % this.steps]!)) return true;
        }
      }
    }
    return false;
  }
  hits(l: Loop): boolean {
    const { spot } = this;
    const half = SPECS[l.kind].length / 2 - R;
    return this.each(l, (slot) => {
      const [fx, fz] = [-Math.sin(spot.yaw), -Math.cos(spot.yaw)];
      for (let i = 0; i < slot.length; i += 5) {
        const [x, z, ox, oz, oh] = [slot[i]!, slot[i + 1]!, slot[i + 2]!, slot[i + 3]!, slot[i + 4]!];
        if (Math.abs(x - spot.x) + Math.abs(z - spot.z) > 16) continue;
        for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) if (Math.hypot(spot.x + fx * half * p - x - ox * oh * q, spot.z + fz * half * p - z - oz * oh * q) < R * 2 + 0.2) return true;
      }
      return false;
    });
  }
  add(l: Loop): void {
    const { spot } = this;
    const half = SPECS[l.kind].length / 2 - R;
    this.each(l, (slot) => void slot.push(spot.x, spot.z, -Math.sin(spot.yaw), -Math.cos(spot.yaw), half));
  }
}
const R = 0.95;
const reach = (j: Junction) => j.r + 70;

/** Metres kept between the sides of two cars. */
const BESIDE = 0.05;
/** Metres of free road a car wants before it, the more the faster; on a roundabout so much that nobody drives in before it. */
const room = (p: Spot) => (p.ring ? Math.min(5, p.v * 1.2) : Math.min(6, p.v * 0.5));
/** Numbers for one car at one moment: middle, direction, half length without and with that room, speed. */
const WORDS = 7;
type Body = readonly [x: number, z: number, fx: number, fz: number, half: number, nose: number, v: number];
const bodyOf = (p: Spot, half: number): Body => [p.x, p.z, -Math.sin(p.yaw), -Math.cos(p.yaw), half, half + room(p), p.v];
/** Metres, along both axes together, beyond which two cars have nothing to do with each other for a moment. */
const NEAR = 36;
/**
 * Do car `a` and the one that begins at `i` in the list touch, or is one too close before the bonnet of the other, at any time from `h`
 * seconds before this moment until `h` seconds after it? In a quarter of a second a fast car goes further than it is long, so looking at
 * the moments alone is not enough.
 */
function touch([ax, az, afx, afz, ah, an, av]: Body, o: readonly number[], i: number, h: number): boolean {
  const dx = ax - o[i]!;
  const dz = az - o[i + 1]!;
  if (Math.abs(dx) + Math.abs(dz) > NEAR) return false;
  const [bfx, bfz, bh, bn, bv] = [o[i + 2]!, o[i + 3]!, o[i + 4]!, o[i + 5]!, o[i + 6]!];
  const [wx, wz] = [afx * av - bfx * bv, afz * av - bfz * bv];
  const ww = wx * wx + wz * wz;
  /** Shortest distance between a place on one and a place on the other in that time, squared. */
  const least = (p: number, q: number) => {
    const ex = dx + afx * p - bfx * q;
    const ez = dz + afz * p - bfz * q;
    const s = ww > 1e-9 ? clamp(-(ex * wx + ez * wz) / ww, -h, h) : 0;
    return (ex + wx * s) ** 2 + (ez + wz * s) ** 2;
  };
  for (let p = -1; p <= 1; p++) {
    for (let q = -1; q <= 1; q++) if (least(ah * p, bh * q) < (R * 2 + BESIDE) ** 2) return true;
    if (least(an, bh * p) < 1.6 ** 2 || least(ah * p, bn) < 1.6 ** 2) return true;
  }
  return false;
}

/**
 * Where every car is, all over the town, every quarter of a second of the period. A departure at which it would drive through anybody is
 * not taken: cars on time keep their distance, let each other in and do not meet where a street is too narrow for two, and nobody has
 * to look out for that while playing.
 */
export class Roads {
  /** For each moment and square the cars in it or close to it, one after the other. */
  private readonly squares = new Map<number, number[]>();
  private readonly steps: number;
  private readonly spot: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
  constructor(private readonly period: number, private readonly step = 0.25) {
    this.steps = Math.round(period / step);
  }
  private key(k: number, cx: number, cz: number): number {
    return ((((k % this.steps) + this.steps) % this.steps) * 4096 + cx + 2048) * 4096 + cz + 2048;
  }
  private each(l: Loop, f: (k: number, b: Body) => boolean | void): boolean {
    const half = SPECS[l.kind].length / 2 - R;
    const first = Math.ceil(-l.phase / this.step);
    // Two who meet are together for a second or more: every fourth moment first, and most of those who cannot go are found out soon.
    for (const from of [0, 2, 1, 3])
      for (let i = 0, k = first + from; i < l.t.length - 1; i++)
        for (; k * this.step + l.phase < l.t[i + 1]!; k += 4) {
          if (f(k, bodyOf(place(l, k * this.step, this.spot, i), half))) return true;
          // On a roundabout also where it will be within the next second: nobody drives in right before it.
          if (this.spot.ring) for (const s of [0.45, 0.9]) if (f(k, bodyOf(place(l, k * this.step + s, this.spot), 0.3))) return true;
        }
    return false;
  }
  hits(l: Loop): boolean {
    return this.each(l, (k, b) => {
      const list = this.squares.get(this.key(k, Math.floor(b[0] / SQUARE), Math.floor(b[1] / SQUARE)));
      if (list) for (let i = 0; i < list.length; i += WORDS) if (touch(b, list, i, this.step / 2)) return true;
      return false;
    });
  }
  /** Several vehicles drive a long round a period apart: does one of them run into another? */
  itself(l: Loop): boolean {
    const laps = Math.round(l.period / this.period);
    const half = SPECS[l.kind].length / 2 - R;
    for (let k = 0; laps > 1 && k < this.steps; k++) {
      const at = Array.from({ length: laps }, (_, i) => bodyOf(place(l, k * this.step + i * this.period, this.spot), half));
      if (at.some((p, i) => at.slice(0, i).some((q) => touch(p, q, 0, this.step / 2)))) return true;
    }
    return false;
  }
  add(l: Loop): void {
    this.each(l, (k, b) => {
      const at = (q: number) => Math.floor(q / SQUARE);
      for (let x = at(b[0] - NEAR); x <= at(b[0] + NEAR); x++)
        for (let z = at(b[1] - NEAR); z <= at(b[1] + NEAR); z++) {
          const key = this.key(k, x, z);
          const list = this.squares.get(key);
          if (list) list.push(...b);
          else this.squares.set(key, [...b]);
        }
    });
  }
}
const SQUARE = 64;
