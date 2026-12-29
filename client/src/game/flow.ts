import { clamp, wrap } from './math';
import { SPECS } from './specs';
import { goLeft, goWait, type Junction } from './signals';
import type { LoopGate } from './timetable';
import { fastest, place, type Loop, type Spot } from './traffic';

/** Something in the way: a player on foot, a vehicle of a player, another car. */
export interface Blocker { x: number; z: number; r: number; vx: number; vz: number; /** Stands for good: may be passed. */ still: boolean; /** Traffic itself: one queues behind it. */ car?: boolean; /** Its number in the traffic. */ who?: number }

/** m/s²: how drivers pull away, how they brake, and what they can do when something jumps in front of them. */
export const PULL = 1.5;
export const EASE = 2.5;
export const HARD = 7.5;
/** m/s²: no car ever gathers speed faster than this, whatever its timetable, another player or a stutter asks for. */
export const PULL_MAX = 2.5;
/** m/s it may move aside at. */
const ASIDE = 1.5;
/** Seconds in which a car that has only just come into sight may still be put where it belongs. */
const FRESH = 1.5;
/** Metres left to whatever one stops behind. */
const GAP = 1.6;
const HALF = 0.95;
/** Longest piece of time looked at in one go, s. */
const PIECE = 0.1;

/**
 * How far one car is behind its timetable and what it does about the things ahead. It never makes up for lost time: the timetable
 * slips, and is taken up again only where nobody can see it (see Street).
 */
export class Flow {
  /** Seconds behind the timetable. */
  lag = 0;
  /** Real speed, m/s. */
  u = NaN;
  /** Share of the scheduled speed that is driven right now. */
  rate = 1;
  /** Metres beside the lane, negative is to the left. */
  side = 0;
  wait = 0;
  /** Seconds it stays stopped after a knock. */
  stun = 0;
  braking = false;
  /** The car of the traffic it waits for, -1 for anything else. */
  by = -1;
  /** Squeezes past that one until then, or drives on as if it were not there. */
  before = { who: -1, until: 0, through: false };
  /** Held up by a player, not by a light or the queue before it. */
  odd = false;
  /** Server time up to which it has driven, s. */
  private last = NaN;
  /** Seconds that it is still to fall behind, bit by bit: somebody else saw it held up. */
  owe = 0;
  /** What was last shown: when, the time of the timetable, m/s, metres aside and m/s sideways. */
  private was = NaN;
  private shown = NaN;
  pace = 0;
  private aside = 0;
  private drift = 0;
  /** Direction of the road by which `side` is measured. */
  slant = NaN;
  /** m/s that are allowed until the next picture, see `heed`. */
  private most = Infinity;
  private readonly here: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
  private readonly probe: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };

  /** Time of the timetable it has driven up to; not `now - lag`, which after a stutter lies beyond whatever stands in front. */
  reached(now: number): number {
    return (Number.isNaN(this.last) ? now : Math.min(now, this.last)) - this.lag;
  }
  /** Nobody near: from here on it drives by the clock, as late as it is. */
  rest(): void {
    this.last = NaN;
    this.u = NaN;
    this.rate = 1;
    this.braking = false;
  }
  /** Somebody else has moved it up to here. */
  touch(now: number): void {
    this.last = now;
  }
  reset(): void {
    this.lag = this.side = this.wait = this.stun = this.owe = 0;
    this.by = -1;
    this.u = NaN;
    this.rate = 1;
    this.braking = false;
    this.last = NaN;
  }

  /** Out of sight: may be anywhere next time. */
  unseen(): void {
    this.was = NaN;
  }
  /** m/s it really does, as it was last shown. */
  moves(p: Spot): number {
    return Number.isNaN(this.was) ? p.v * this.rate : this.pace;
  }
  /** Nobody has seen lately where it was. */
  fresh(now: number): boolean {
    return !(now - this.was < FRESH);
  }
  /**
   * The last word on every car in sight, whoever has moved it: from one picture to the next it goes forwards, no faster than its
   * street allows, and gathers and loses speed as a car can. What it is not allowed becomes delay.
   */
  tame(now: number, l: Loop): void {
    const dt = now - this.was;
    if (dt === 0) return;
    const fresh = this.fresh(now);
    this.was = now;
    const want = now - this.lag;
    const from = this.shown;
    this.shown = want;
    const s1 = second(l, want);
    const v1 = speed(l, s1);
    if (fresh) {
      this.pace = v1 * this.rate;
      this.aside = this.side;
      this.drift = 0;
      return;
    }
    // Sideways it starts softly as well.
    const over = Math.min(ASIDE, Math.abs(this.drift) + PULL_MAX * dt);
    this.drift = clamp((this.side - this.aside) / dt, -over, over);
    this.side = this.aside += this.drift * dt;
    const s0 = second(l, from);
    const w = (want < from ? -apart(l, want, from) : apart(l, from, want)) / dt;
    const low = Math.max(0, this.pace - HARD * dt);
    const most = Math.min(fastest(l.kind) * 1.1, Math.max(allowed(l, s0), v1, this.u || 0) * 1.12 + 0.3);
    const high = Math.max(low, Math.min(most, this.pace + PULL_MAX * dt, this.most));
    const loose = this.most < Infinity ? 0.02 : 0.25;
    this.most = Infinity;
    // After a stutter `w` is the middle of it, and the speed at its end counts.
    const end = dt > 0.1 && w >= low && w <= high ? (Number.isNaN(this.u) ? v1 : this.u) : w;
    this.pace = clamp(end, low, high);
    // Rounding, and a road that bends a little between two samples.
    if (w >= low - 0.25 && w <= high + loose) {
      // What the others are told: the share it really drives, also where it goes through a junction by metres.
      if (v1 > 0.5) this.rate = clamp(this.pace / v1, 0, 1);
      return;
    }
    this.shown = from + along(l, from, this.pace * dt);
    this.lag = Math.max(0, now - this.shown);
    this.rate = clamp(this.pace / Math.max(0.5, speed(l, second(l, this.shown))), 0, 1);
    this.u = this.pace;
  }

  /**
   * Drives on until `now`. All of the time that has passed counts, also after a stutter: otherwise the car would leap ahead by what
   * was left out, into whoever stands before it. `open`: nobody comes the other way, so a wreck may be passed.
   */
  update(now: number, l: Loop, blockers: readonly Blocker[], open = true, lights: readonly Junction[] = []): void {
    const passed = now - this.last;
    this.last = now;
    if (!(passed > 0)) {
      if (Number.isNaN(this.u)) this.u = place(l, now - this.lag, this.here).v;
      return;
    }
    // On time the timetable knows the lights; late, one has to look at them.
    if (!blockers.length && !this.side && !this.stun && !(l.gates && this.lag > LATE)) {
      const v = place(l, now - this.lag, this.here).v;
      // Nothing around and at the speed of the timetable: just drive.
      if (Number.isNaN(this.u) || this.u >= v - 0.05 || v < 0.6) {
        this.u = v;
        this.rate = 1;
        this.braking = false;
        this.wait = 0;
        return;
      }
    }
    if (Number.isNaN(this.u)) this.u = place(l, now - passed - this.lag, this.here).v;
    // Away for long, for instance in another tab: the car has stood still where it was as far as anybody can tell.
    const span = Math.min(passed, 3);
    this.lag += passed - span;
    for (let left = span; left > 1e-6; left -= PIECE) this.piece(Math.min(left, PIECE), now - left, l, blockers, open, lights);
  }

  private piece(h: number, t: number, l: Loop, blockers: readonly Blocker[], open: boolean, lights: readonly Junction[]): void {
    let v0 = place(l, t - this.lag, this.here).v;
    let safe = Infinity;
    let hard = false;
    let still = false;
    let brake = EASE;
    /** Something of a player's is in the way, not a light or the queue before it. */
    let odd = false;
    this.by = -1;
    /** The light would let it go on although its timetable has it stand here. */
    let free = false;
    const s = second(l, t - this.lag);
    let g = l.gates && this.lag > LATE ? nextGate(l.gates, s) : null;
    // A queue may have stopped it with the bumper before the line, though by the timetable it is past it: the light still counts.
    const [last, short] = l.gates && this.lag > LATE ? this.atLine(l, l.gates, s, lights) : [null, 0];
    if (last) g = last;
    const j = g ? lights[g.j] : undefined;
    if (g && j) {
      const left = goWait(j, g.g, t) ? 0 : goLeft(j, g.g, t);
      // Enough green for a car at speed is not enough for one that creeps along in a queue: it has to be over the line before the red.
      const go = left > 0.6 && (left > 9 || ((last ? short : metres(l, s, g.c)) + OVER) / Math.max(1, this.u) < left + AMBER);
      if (go) {
        free = !last && s >= g.b - 0.01 && s <= g.e && g.e > g.b;
        if (free) v0 = Math.max(v0, g.v);
      } else if (!last && s >= g.a - 0.05 && s < g.go) {
        // In the queue: until the light changes, whatever the timetable says.
        if (s + h >= g.go) safe = 0;
      } else {
        const d = last ? short : metres(l, s, g.c);
        if ((this.u * this.u) / (2 * 3.4) <= d + 0.4) {
          safe = d < 0.5 ? 0 : Math.sqrt(2 * EASE * 0.7 * (d - 0.3));
          // Having decided to stop it brakes as hard as that takes; braking less it would have to change its mind right before the line.
          brake = clamp((this.u * this.u) / (2 * Math.max(0.3, d - 0.2)), EASE, 5);
        }
      }
    }
    if (this.stun > 0) {
      this.stun -= h;
      safe = 0;
    } else if (blockers.length) {
      const q = this.look(t, l, blockers);
      hard = q.hard;
      still = q.still;
      odd = q.odd && q.speed <= safe;
      if (q.speed < 0.5 && q.speed <= safe) this.by = q.who;
      safe = Math.min(safe, q.speed);
    }
    const next = this.side < -0.05 ? this.beside(blockers) : null;
    // Past something that stands; whoever drives beside it is let go, and it falls in behind.
    const wish = Math.min(v0, safe, next === 'drives' ? 1.5 : this.side < -0.2 ? 4.5 : Infinity);
    if (wish < this.u) this.u = Math.max(wish, this.u - (hard ? HARD : brake) * h);
    else this.u = Math.min(wish, this.u + PULL * h);
    this.braking = wish < v0 - 0.3 && (this.u > wish + 0.05 || this.u < 0.3);

    if (safe < 0.3 && this.u < 0.3) this.wait += h;
    else if (safe > 3) this.wait = Math.max(0, this.wait - h * 0.5);
    // A car left in the lane is passed after a while, a person is given more time; back into the lane only behind it.
    const out = this.side < -0.05 ? next : this.wait > (still ? 2.5 : 8) && open && odd && this.straight(l, t - this.lag);
    this.side += clamp((out ? -2.9 : 0) - this.side, -1.2 * h, 1.2 * h);

    this.odd = odd;
    if (free) {
      // Its own way through the junction: by metres instead of seconds, over the wait that is not needed, but never ahead of the timetable.
      const to = further(l, s, this.u * h, g!);
      this.rate = clamp(this.u / Math.max(0.5, v0), 0, 1);
      this.lag = Math.max(0, this.lag + h - (to - s));
      return;
    }
    // At a stop of the timetable itself time simply goes by.
    this.rate = v0 > 0.4 ? clamp(this.u / v0, 0, 1) : safe < 0.3 ? 0 : 1;
    this.lag += h * (1 - this.rate);
  }

  /** The light it has just passed by its timetable while its bumper is still before the line, and how far. */
  private atLine(l: Loop, gates: readonly LoopGate[], s: number, lights: readonly Junction[]): [LoopGate, number] | [null, 0] {
    const g = gates.findLast((q) => q.c <= s - 0.02);
    // Whoever is still rolling over it at some speed has long decided to go; braking now would only leave him on the line.
    if (!g || s - g.c > 3 || this.u > CREEP) return [null, 0];
    const [fx, fz] = [-Math.sin(this.here.yaw), -Math.cos(this.here.yaw)];
    const half = SPECS[l.kind].length / 2;
    const [x, z] = [this.here.x + fx * half, this.here.z + fz * half];
    for (const q of lights[g.j]?.lines ?? []) {
      const d = (q.x - x) * q.dx + (q.z - z) * q.dz;
      if (q.group === g.g && d > 0 && d < 3.5 && Math.abs((x - q.x) * -q.dz + (z - q.z) * q.dx) < q.w / 2 && fx * q.dx + fz * q.dz > 0.5) return [g, d];
    }
    return [null, 0];
  }

  /** The highest speed at which there is still room to stop, and whether calm braking is no longer enough. */
  private look(t: number, l: Loop, blockers: readonly Blocker[]): { speed: number; hard: boolean; still: boolean; odd: boolean; who: number } {
    const half = SPECS[l.kind].length / 2;
    const reach = half + 7 + this.u + (this.u * this.u) / (2 * EASE);
    const { x: hx, z: hz } = this.here;
    const [hs, hc] = [Math.sin(this.here.yaw), Math.cos(this.here.yaw)];
    const close = blockers.filter((b) => Math.hypot(b.x - hx, b.z - hz) < reach + b.r + 3);
    const r = { speed: Infinity, hard: false, still: false, odd: false, who: -1 };
    if (!close.length) return r;
    const found = new Set<Blocker>();
    /** Beside the rear or behind: driving on does not hurt them, unless the way turns round and comes back to them. */
    const past = new Set(close.filter((b) => -(b.x - hx) * hs - (b.z - hz) * hc <= 0.3));
    const p = this.probe;
    let ahead = 0;
    for (let s = 0; s < reach && found.size < close.length; s += 1.2) {
      // The wait at a light is no distance.
      if (l.gates) {
        const at = second(l, t - this.lag + ahead);
        const g = l.gates.find((q) => at >= q.a && at < q.go);
        if (g) ahead += g.go - at + 0.05;
      }
      place(l, t - this.lag + ahead, p);
      ahead += 1.2 / Math.max(1.5, p.v);
      const [cos, sin] = [Math.cos(p.yaw), Math.sin(p.yaw)];
      const [x, z] = [p.x + cos * this.side, p.z - sin * this.side];
      for (const b of close) {
        if (found.has(b)) continue;
        if (Math.hypot(b.x - x, b.z - z) >= b.r + HALF + 0.25) {
          past.delete(b);
          continue;
        }
        if (past.has(b)) continue;
        found.add(b);
        // Its nearest edge, seen along the lane.
        const gap = Math.max(0, s + (b.x - x) * -sin + (b.z - z) * -cos - b.r - half) - GAP;
        const vb = Math.max(0, -b.vx * sin - b.vz * cos);
        let speed = gap <= 0 ? 0 : Math.sqrt(vb * vb + 2 * EASE * 0.7 * gap);
        // One second of distance to whoever drives in front.
        if (vb > 1) speed = Math.min(speed, Math.max(0, vb + (gap - vb) * 0.7));
        if (speed < r.speed) (r.speed = speed), (r.still = b.still), (r.odd = !b.car), (r.who = b.who ?? -1);
        if (this.u > vb && (this.u * this.u - vb * vb) / (2 * Math.max(0.2, gap)) > EASE * 1.3 && (this.u > 1.5 || gap <= 0)) r.hard = true;
      }
    }
    return r;
  }

  /** Nobody pulls out before a bend: beside its lane a car would be flung round it. */
  private straight(l: Loop, at: number): boolean {
    for (const d of [8, 16, 24]) if (Math.abs(wrap(place(l, at + along(l, at, d), this.probe).yaw - this.here.yaw)) > 0.5) return false;
    return true;
  }

  /** For a car that somebody else decides on: how fast it may be with what I see in front of it. */
  heed(l: Loop, blockers: readonly Blocker[]): void {
    if (!blockers.length || Number.isNaN(this.was)) return;
    place(l, this.shown, this.here);
    const u = this.u;
    this.u = this.pace;
    // Drives at most that far; the rest becomes delay in `tame`.
    this.most = this.look(this.shown + this.lag, l, blockers).speed;
    this.u = u;
  }

  /** Is something that stands in the lane still next to the car or right ahead? */
  private beside(blockers: readonly Blocker[]): 'stands' | 'drives' | null {
    const [sin, cos] = [Math.sin(this.here.yaw), Math.cos(this.here.yaw)];
    let r: 'stands' | 'drives' | null = null;
    for (const b of blockers) {
      const [dx, dz] = [b.x - this.here.x, b.z - this.here.z];
      const along = -dx * sin - dz * cos;
      if (Math.abs(dx * cos - dz * sin) > b.r + HALF + 0.3 || along < -22 || along > 12) continue;
      const v = Math.hypot(b.vx, b.vz);
      if (v < 1) {
        if (along > -7) return 'stands';
        continue;
      }
      // Nor right before somebody who could not brake for it any more.
      const more = Math.max(0, v - this.pace);
      if (b.car && along > -5 - (more * more) / (2 * EASE) - more * 0.5 && along < 4) r = 'drives';
    }
    return r;
  }
}

const LATE = 0.15;
/** Metres from where the bumper stands at a light to the far side of the line, and seconds between the last moment at which one may go (`goLeft`) and the red. */
const OVER = 2;
const AMBER = 1.8;
/** Seconds after which another one, who stands further away, is believed about a car. */
const SILENT = 0.75;
/** m/s: slower than this a car moves up in a queue. */
const CREEP = 1.5;
const second = (l: Loop, at: number) => (((at + l.phase) % l.period) + l.period) % l.period;
/** The light whose line is still ahead. */
function nextGate(gates: readonly LoopGate[], s: number): LoopGate | null {
  for (const g of gates) if (g.c > s - 0.02) return g;
  return null;
}
/** Is the car in a queue before a light, by its timetable? A minibus keeps its door shut there. */
export const atLight = (l: Loop, at: number): boolean => {
  const s = second(l, at);
  return !!l.gates?.some((g) => s > g.a - 0.2 && s < g.go + 0.2);
};
/** Sample before a second of the loop. */
function sample(l: Loop, s: number): number {
  const h = l.last?.i ?? -1;
  if (h >= 0 && l.t[h]! <= s && l.t[h + 1]! > s) return h;
  let a = 0;
  let b = l.t.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (l.t[m]! <= s) a = m;
    else b = m;
  }
  return a;
}
const piece = (l: Loop, i: number) => Math.hypot(l.x[i + 1]! - l.x[i]!, l.z[i + 1]! - l.z[i]!);
/** Metres driven between a sample and second `s`. */
function into(l: Loop, i: number, s: number): number {
  const T = l.t[i + 1]! - l.t[i]!;
  const [v0, v1] = [l.v[i]!, l.v[i + 1]!];
  if (T < 1e-6 || v0 + v1 < 1e-3) return 0;
  const u = clamp((s - l.t[i]!) / T, 0, 1);
  return (piece(l, i) * ((v0 * u + ((v1 - v0) * u * u) / 2) * 2)) / (v0 + v1);
}
/** Speed of the timetable at a second of the loop. */
function speed(l: Loop, s: number): number {
  const i = sample(l, s);
  const T = l.t[i + 1]! - l.t[i]!;
  return T < 1e-6 ? l.v[i + 1]! : l.v[i]! + (l.v[i + 1]! - l.v[i]!) * clamp((s - l.t[i]!) / T, 0, 1);
}
/** What it may drive there: before a light the timetable may only be slow because of the red it expected. */
function allowed(l: Loop, s: number): number {
  const g = l.gates?.find((q) => s >= q.b && s <= q.e);
  return Math.max(speed(l, s), g ? g.v : 0);
}
/** Metres driven between two moments of the timetable; the end of the loop may lie between them. */
function apart(l: Loop, from: number, to: number): number {
  if (to - from >= l.period) return Infinity;
  const [a, b] = [second(l, from), second(l, to)];
  return a <= b ? metres(l, a, b) : metres(l, a, l.period) + metres(l, 0, b);
}
/** Seconds of the timetable until it is `d` metres further on than at moment `at`; a wait that begins there is not used up. */
function along(l: Loop, at: number, d: number): number {
  if (d < 1e-6) return 0;
  const s = second(l, at);
  const n = l.t.length - 1;
  let i = sample(l, s);
  let left = d + into(l, i, s);
  let laps = 0;
  for (let k = 0; k < 2 * n; k++) {
    const long = piece(l, i);
    if (left <= long) break;
    left -= long;
    if (++i === n) (i = 0), laps++;
  }
  return Math.max(0, laps * l.period + reachedAt(l, i, left) - s);
}
/** Metres between two seconds of a loop. */
function metres(l: Loop, from: number, to: number): number {
  const [a, b] = [sample(l, from), sample(l, to)];
  let d = into(l, b, to) - into(l, a, from);
  for (let i = a; i < b; i++) d += piece(l, i);
  return d;
}
/** The second of the loop at which it is `d` metres further on, without the wait at `g`. */
function further(l: Loop, s: number, d: number, g: LoopGate): number {
  let i = sample(l, s);
  if (s >= g.a - 0.01 && s < g.go) (s = g.go), (i = sample(l, s + 1e-4));
  let left = d + into(l, i, s);
  for (; i < l.t.length - 1; i++) {
    const long = piece(l, i);
    if (left <= long) break;
    left -= long;
    // Two samples at one place: a wait.
    if (long < 1e-4 && l.t[i + 1]! <= g.a + 0.01) return l.t[i]!;
  }
  if (i >= l.t.length - 1) return l.period;
  return reachedAt(l, i, left);
}
/** Second at which it is `left` metres beyond sample `i`. */
function reachedAt(l: Loop, i: number, left: number): number {
  const [v0, v1] = [l.v[i]!, l.v[i + 1]!];
  const T = l.t[i + 1]! - l.t[i]!;
  const f = piece(l, i) > 1e-4 ? left / piece(l, i) : 0;
  // From metres back to seconds, with constant acceleration in between.
  const a = (v1 - v0) / 2;
  const c = -(f * (v0 + v1)) / 2;
  const u = Math.abs(a) < 1e-4 ? -c / Math.max(1e-3, v0) : (-v0 + Math.sqrt(Math.max(0, v0 * v0 - 4 * a * c))) / (2 * a);
  return l.t[i]! + clamp(u, 0, 1) * T;
}

export interface Mover { loop: Loop; flow: Flow; spot: Spot }
export interface Eye { id: number; x: number; z: number }
/** What the others are told about a car that is held up: number, seconds behind, share of its speed (%), cm beside the lane. */
export type Held = [car: number, lag: number, rate: number, side: number];

/** Cars are drawn up to here. */
export const DRAWN = 330;
/** Cars this close to a player look where they drive: all that he can see. */
export const AWARE = DRAWN;
/** Further away from everybody than this a car may take up its timetable again: nobody sees it leap. */
export const UNSEEN = DRAWN + 15;

interface Told { at: number; lag: number; rate: number; side: number; /** m/s, where it drives faster than the timetable has it there: a light that turned out green. */ fast: number; /** m/s², how hard it brakes from that. */ drop: number; /** This player's page tells such speeds itself; from older ones they are worked out. */ tells: boolean; /** It has just begun to brake hard: another word follows soon, and this one is not drawn out until then. */ hard: boolean; /** How `rate` changes, per second. */ trend: number; /** Who says so, and how far from the car he was. */ by: number; d: number }

/**
 * The share of its speed in per cent. A car that drives clearly faster than the timetable has it there, before a light that has turned green, is told
 * by its speed: a thousandth for each decimetre a second behind the 99. To a page or a room of an older release that is just 99 per cent.
 */
const share = (f: Flow, v: number) => (f.rate > 0.995 && f.pace > v + 0.5 && f.pace < 50 ? 99 + Math.round(f.pace * 10) / 1000 : Math.round(f.rate * 100));
/** m/s slower than the others have it. */
const BRAKES = 0.8;
/** How late a car is by now that somebody has said this about, and at what share of its speed it drives. */
function behind(l: Loop, t: Told, now: number): { want: number; rate: number; fast: number } {
  const since = clamp(now - t.at, 0, 2);
  // Whoever is braking goes on braking until the next word, and so does whoever pulls away.
  const turn = Math.min(since, t.hard ? 0.35 : 0.6);
  const rate = clamp(t.rate + t.trend * turn, 0, 1);
  let want = t.lag + since - (turn * (t.rate + rate)) / 2 - (since - turn) * rate;
  const rolls = t.drop ? Math.min(since, t.fast / t.drop) : since;
  if (t.fast) want = Math.min(want, now - (t.at - t.lag) - along(l, t.at - t.lag, (t.fast - (t.drop * rolls) / 2) * rolls));
  return { want: Math.max(0, want), rate, fast: Math.max(0, t.fast - t.drop * since) };
}
/** What whoever hears it makes of a word, together with the one before by the same player. */
function heard(l: Loop, old: Told | undefined, at: number, lag: number, share: number, side: number, by: number, d: number): Told {
  const known = old && old.by === by && at > old.at + 0.1;
  let [fast, drop] = [0, 0];
  // Driving faster than the timetable the share is full and says nothing; its speed stands behind the point then: 99.053 is 5.3 m/s.
  const told = share > 0.99 && share < 1 ? (share - 0.99) * 1e4 : NaN;
  const tells = told >= 0 || (!!old && old.by === by && old.tells);
  if (!tells && known && old.lag - lag > 0.02) {
    const v = apart(l, old.at - old.lag, at - lag) / (at - old.at);
    fast = Math.min(v, allowed(l, second(l, at - lag)));
  }
  if (told >= 0) {
    share = 1;
    const was = known ? Math.max(0, old.fast - old.drop * (at - old.at)) : 0;
    // Slower than it was then: it is braking, and goes on until the next word.
    if (told < was - 0.3) drop = Math.min(HARD, known && at - old.at > 0.45 ? (2 * (was - told)) / (at - old.at) : HARD);
    fast = told;
  }
  const since = old && old.by === by ? at - old.at : Infinity;
  let hard = false;
  let trend = since > 0.1 && since < 0.8 ? clamp((share - old!.rate) / since, -1.5, 0.4) : 0;
  // A word before its time, and slower than one thought: it has only just begun to brake, and hard.
  if (since > 0.04 && since < 0.45) {
    const v = Math.max(1, speed(l, second(l, at - lag)));
    if ((clamp(old!.rate + old!.trend * since, 0, 1) - share) * v > BRAKES * 0.75) (trend = Math.min(trend, -HARD / v)), (hard = true);
  }
  return { at, lag, trend, rate: share, side, fast, drop, tells, hard, by, d };
}

/**
 * All cars around the players. Whoever is nearest to a car decides what it does and tells the others, so that everybody sees it at the
 * same place although each computer works the traffic out by itself. Guests are not listened to (the room does not pass their word on),
 * so nobody waits for one: a car follows only somebody who has spoken and is nearer to it than oneself. Whoever has no say himself
 * follows everybody who has.
 */
export class Street {
  private readonly told = new Map<number, Told>();
  private readonly own = new Set<number>();
  /** Whom each car follows. */
  private readonly led = new Map<number, number>();
  /** When I last had the word (`news`); guests never do. */
  private spoke = -Infinity;
  private turn = 0;
  /** What I have said last about each car, and messages I may still send out of turn. */
  private readonly said = new Map<number, Told>();
  private spare = 3;
  /** Those near a player that are late. */
  private behind: readonly number[] = [];
  /** When each car was last late. */
  private readonly late = new Map<number, number>();
  /** Where the own player was last, and when he came there out of the blue: then everything around him is new to him. */
  private stood: { x: number; z: number; at: number } | null = null;
  private landed = -Infinity;
  /** Phones: a car on time and far from everybody is looked at in every eighth picture only; it drives by the clock either way. */
  thin = false;
  private beat = 0;
  private away = new Uint8Array(0);
  private readonly soon: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
  constructor(readonly cars: readonly Mover[], private readonly lights: readonly Junction[] = []) {}

  /** `me` is 0 while nobody plays here. `skip`: cars that are not out, or that a player has taken. */
  step(now: number, dt: number, me: number, eyes: readonly Eye[], blockers: readonly Blocker[], skip: (i: number) => boolean): void {
    this.own.clear();
    const near: number[] = [];
    /** All there are, also those somebody else decides on: they are in the way just the same. */
    const around: number[] = [];
    const eye = eyes.find((e) => e.id === me);
    const was = this.stood;
    if (!was !== !eye || (was && eye && (Math.hypot(was.x - eye.x, was.z - eye.z) > 40 || !(now - was.at < FRESH)))) this.landed = now;
    this.stood = eye ? { x: eye.x, z: eye.z, at: now } : null;
    const arriving = now - this.landed < FRESH;
    if (this.away.length !== this.cars.length) this.away = new Uint8Array(this.cars.length);
    else if (arriving || !this.thin) this.away.fill(0);
    this.beat = (this.beat + 1) % 8;
    const later = (i: number) => this.away[i] === 1 && (i + this.beat) % 8 !== 0;
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i]!;
      if (skip(i)) {
        c.flow.reset();
        c.flow.unseen();
        continue;
      }
      if (later(i)) continue;
      this.put(c, c.flow.reached(now));
      let best = Infinity;
      let mine = Infinity;
      for (const e of eyes) {
        const d = Math.hypot(e.x - c.spot.x, e.z - c.spot.z);
        best = Math.min(best, d);
        if (e.id === me || !me) mine = Math.min(mine, d);
      }
      if (arriving || mine > DRAWN) c.flow.unseen();
      // Eight pictures are a quarter of a second or so: nobody comes that much nearer meanwhile.
      this.away[i] = this.thin && best > UNSEEN + 160 && !c.flow.lag && !this.told.has(i) ? 1 : 0;
      const told = this.told.get(i);
      if (told && now - told.at > 2) this.told.delete(i);
      if (c.flow.lag > LATE_MAX) c.flow.lag = LATE_MAX;
      if (best > UNSEEN && c.flow.lag) {
        // Nobody there, and nobody where it should be by now.
        const p = place(c.loop, now, { ...c.spot });
        if (eyes.every((e) => Math.hypot(e.x - p.x, e.z - p.z) > UNSEEN)) c.flow.reset(), this.told.delete(i), place(c.loop, now, c.spot);
      }
      const heard = this.told.get(i);
      if (heard && (now - this.spoke > 2 || this.nearer(heard, me, now, c.spot, eyes, this.led.get(i) === heard.by))) {
        this.led.set(i, heard.by);
        this.follow(c, heard, now, dt);
        // Whatever the other one says: nobody is driven over before my eyes.
        if (best <= AWARE) c.flow.heed(c.loop, blockers), around.push(i);
        continue;
      }
      // Late already when it came to me; the one who saw it before has told me.
      if (heard && !(c.flow.lag > 0.05) && heard.lag > 0.05) {
        if (c.flow.fresh(now)) (c.flow.lag = heard.lag), (c.flow.side = heard.side);
        else c.flow.owe = heard.lag - c.flow.lag;
      }
      if (c.flow.owe > 0) {
        const part = Math.min(c.flow.owe, 0.6 * clamp(dt, 0, 1));
        c.flow.owe -= part;
        c.flow.lag += part;
      }
      // Mine, or nobody else speaks of it.
      this.own.add(i);
      // Taken over from somebody: at the speed at which it was last seen here, or it would judge its way to the next light wrongly.
      if (this.led.delete(i) && !c.flow.fresh(now)) c.flow.u = c.flow.pace;
      if (best <= AWARE) near.push(i), around.push(i);
      else c.flow.rest();
    }
    this.behind = around.filter((i) => this.cars[i]!.flow.lag > 0.2);
    for (const i of near) {
      const c = this.cars[i]!;
      c.flow.update(now, c.loop, this.ahead(now, i, around, blockers), this.open(c), this.lights);
    }
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i]!;
      if (skip(i) || later(i)) continue;
      c.flow.tame(now, c.loop);
      this.put(c, now - c.flow.lag, clamp(dt, 0, 0.5));
    }
  }

  /** Where it is by its timetable, and as far beside its lane as it has pulled out. */
  private put(c: Mover, at: number, dt = 0): void {
    place(c.loop, at, c.spot);
    const f = c.flow;
    // The side it is on turns with the road, but not at once: a metre or two out, a kink in the line would throw it across. Standing it stays.
    const turn = Math.min(1, f.pace / 3) * dt;
    if (!f.side) f.slant = NaN;
    else f.slant = Number.isNaN(f.slant) ? c.spot.yaw : f.slant + clamp(wrap(c.spot.yaw - f.slant), -turn, turn);
    const yaw = f.side ? f.slant : 0;
    c.spot.x += Math.cos(yaw) * f.side;
    c.spot.z -= Math.sin(yaw) * f.side;
  }

  /** Does the word of `a` count for `b`? It stays with whoever has it until the other one is clearly nearer. */
  private nearer(t: Told, b: number, now: number, at: Spot, eyes: readonly Eye[], already: boolean): boolean {
    // He speaks only of cars he decides on. An older word may be from before he began to follow me, and then nobody would look.
    if (!already && now - t.at > 1.2) return false;
    const a = t.by;
    const far = (id: number) => {
      const e = eyes.find((q) => q.id === id);
      return e ? Math.hypot(e.x - at.x, e.z - at.z) : Infinity;
    };
    const [p, q] = [far(a), far(b)];
    return p < q - 8 || (p < q + 8 && (already || a < b));
  }

  /** What another player's computer says about a car is taken over; the difference is closed while it drives, by a leap only as long as nobody has seen it. */
  private follow(c: Mover, t: Told, now: number, dt: number): void {
    const f = c.flow;
    const { want, rate, fast } = behind(c.loop, t, now);
    const at = f.reached(now);
    // Compared in metres, not in seconds: whoever goes over a light with others skips a wait, and is a minute less late at the same place.
    const speed = Math.max(fast, place(c.loop, now - want, { ...c.spot }).v * rate);
    const off = f.fresh(now) || !(dt > 0) ? 0 : (now - want < at ? -apart(c.loop, now - want, at) : apart(c.loop, at, now - want)) - speed * dt;
    if (Math.abs(off) < 0.03) f.lag = want;
    else {
      // As fast as over there, and a little faster or slower until it is at the same place; not by turns too fast and too slow.
      const pace = clamp(speed + clamp(off * (off < 0 ? 1.5 : 0.9), -speed, 6), f.pace - HARD * dt, f.pace + PULL_MAX * dt);
      f.lag = Math.max(0, now - at - along(c.loop, at, Math.max(0, pace) * dt));
    }
    f.owe = 0;
    f.side += (t.side - f.side) * Math.min(1, dt * 8);
    f.rate = t.rate;
    f.u = c.spot.v * t.rate;
    f.braking = t.rate < 0.4;
    f.touch(now);
  }

  /** The cars that count for car `i`, and everything the players have put on the street. */
  private ahead(now: number, i: number, near: readonly number[], blockers: readonly Blocker[]): Blocker[] {
    const c = this.cars[i]!;
    const { x, z, yaw } = c.spot;
    const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
    const far = 16 + c.spot.v * 5;
    const list = blockers.filter((b) => Math.abs(b.x - x) < far && Math.abs(b.z - z) < far && (b.x - x) * fx + (b.z - z) * fz > -16);
    const late = c.flow.lag > 0.2;
    // Two cars on time meet nobody; that has been seen to when the timetable was made.
    for (const j of late ? near : this.behind) {
      if (j === i) continue;
      const o = this.cars[j]!;
      const [dx, dz] = [o.spot.x - x, o.spot.z - z];
      if (Math.abs(dx) > far || Math.abs(dz) > far) continue;
      const otherLate = o.flow.lag > 0.2;
      const along = dx * fx + dz * fz;
      const same = Math.cos(o.spot.yaw - yaw);
      if ((late || (otherLate && o.spot.ring && !c.spot.ring)) && along > -9 - o.spot.v * 2 && same > -0.95) this.merging(now, i, j, along, same, dx * fz - dz * fx, list);
      // Oncoming ones have their own lane, unless one is just passing something or turns off before the other.
      const passing = o.flow.side < -0.8;
      if (same < -0.5 && !passing && along > 12) continue;
      // Behind it only for whoever wants back into the lane.
      if (along < 0.5 && !(c.flow.side < -0.3 && along > -24 && same > 0.5)) continue;
      // Crossing: whoever is in the way already is waited for; who goes first is seen to in `merging`.
      if (Math.abs(same) < 0.5 && along > 15) continue;
      const v = o.flow.moves(o.spot);
      const go = this.goes(now, i, j);
      if (go === 'through') continue;
      const [ox, oz] = [-Math.sin(o.spot.yaw), -Math.cos(o.spot.yaw)];
      const back = SPECS[o.loop.kind].length / 2 - HALF;
      // Somebody before it who has passed something is let back into the lane.
      if (same > 0.5 && o.flow.side < -0.3 && c.flow.side > -0.3 && along > 3.5)
        for (const f of [-back, back]) list.push({ x: o.spot.x + ox * f + oz * o.flow.side, z: o.spot.z + oz * f - ox * o.flow.side, r: HALF, vx: ox * v, vz: oz * v, still: false, car: true, who: j });
      // Whoever passes something needs room to come back into his lane.
      for (const f of same < -0.5 && passing ? [-back, back, back + 7, back + 14] : [-back, back]) list.push({ x: o.spot.x + ox * f, z: o.spot.z + oz * f, r: go ? HALF - 0.45 : same < -0.5 ? HALF - 0.25 : HALF, vx: ox * v, vz: oz * v, still: false, car: true, who: j });
    }
    return list;
  }

  /**
   * Cars that wait for each other in a ring would stand there for ever: they squeeze past each other, and where there is no room even for
   * that, the one with the lowest number drives on after a while.
   */
  private goes(now: number, i: number, j: number): 'past' | 'through' | null {
    const f = this.cars[i]!.flow;
    if (f.before.who === j && now < f.before.until && (f.before.through || f.wait < 20)) return f.before.through ? 'through' : 'past';
    if (f.wait < 1.5 || f.by !== j) return null;
    let k = j;
    let low = i;
    for (let n = 0; n < 8 && k !== i && k >= 0; n++) (low = Math.min(low, k)), (k = this.cars[k]!.flow.by);
    if (k !== i) return null;
    f.before = { who: j, until: now + 8, through: f.wait >= 20 && low === i };
    return f.before.through ? 'through' : 'past';
  }

  /**
   * Car `j` beside or before car `i`, which is late, may be about to come into its lane: `i` sees it where it will be in a moment. Whoever
   * is on a roundabout goes first, then a car on time, then the one in front, then the lower number.
   */
  private merging(now: number, i: number, j: number, along: number, same: number, across: number, list: Blocker[]): void {
    const [c, o] = [this.cars[i]!, this.cars[j]!];
    // Behind or before it in the same lane.
    if (Math.abs(across) < 1.3 && same > 0.85) return;
    const first = !!o.spot.ring !== !!c.spot.ring ? !!o.spot.ring : o.flow.lag <= 0.2 ? true : same > 0.7 && Math.abs(along) > 2 ? along > 0 : j < i;
    const v = o.flow.moves(o.spot);
    if (!first || v < 0.5) return;
    const at = now - o.flow.lag;
    const rate = clamp(v / Math.max(0.5, o.spot.v), 0, 1);
    const half = SPECS[o.loop.kind].length / 2 - HALF;
    const p = this.soon;
    // From the side it is let past; beside each other one falls in behind it.
    const w = same > 0.85 && along > 1 ? v : 0;
    const soon: Blocker[] = [];
    let [ax, az] = [o.spot.x, o.spot.z];
    for (const s of [0.7, 1.4, 2.1, 2.8, 3.5]) {
      place(o.loop, at + s * rate, p);
      // Its way leads through the very place where `i` is: it comes from behind in the same lane and will keep its distance itself.
      const [dx, dz] = [p.x - ax, p.z - az];
      const f = clamp(((c.spot.x - ax) * dx + (c.spot.z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      if (along < 0 && Math.hypot(ax + dx * f - c.spot.x, az + dz * f - c.spot.z) < 1.1) return;
      [ax, az] = [p.x, p.z];
      const [sin, cos] = [Math.sin(p.yaw), Math.cos(p.yaw)];
      // With half a metre to spare: on another screen either of them may stand a little further on.
      for (const f of [-half, half]) soon.push({ x: p.x - sin * f, z: p.z - cos * f, r: same < -0.5 ? HALF - 0.25 : HALF + 0.45, vx: -sin * w, vz: -cos * w, still: false, car: true, who: j });
    }
    list.push(...soon);
  }

  /** Is the other half of the street free for passing? */
  private open(c: Mover): boolean {
    if (c.flow.wait < 2) return true;
    const [fx, fz] = [-Math.sin(c.spot.yaw), -Math.cos(c.spot.yaw)];
    return !this.cars.some((o) => {
      if (o === c || Math.abs(o.spot.x - c.spot.x) > 95 || Math.abs(o.spot.z - c.spot.z) > 95) return false;
      const along = (o.spot.x - c.spot.x) * fx + (o.spot.z - c.spot.z) * fz;
      const same = Math.cos(o.spot.yaw - c.spot.yaw);
      // Somebody who goes the same way is stuck out there already.
      if (same > 0.5) {
        if (o.flow.side < -0.3 && along > -3 && along < 30 && o.flow.moves(o.spot) < 2) return true;
        // Or somebody comes up from behind in the lane beside it.
        const left = (o.spot.x - c.spot.x) * fz - (o.spot.z - c.spot.z) * fx;
        return left > 1.2 && left < 5.5 && along < 4 && along > -8 - o.flow.moves(o.spot) * 3;
      }
      if (same > -0.5) return false;
      // It takes about seven seconds to get past and back.
      return along > -4 && along < 25 + o.flow.moves(o.spot) * 7 && Math.abs((o.spot.x - c.spot.x) * fz - (o.spot.z - c.spot.z) * fx) < 7;
    });
  }

  /**
   * Twice a second: the cars I decide on that are not where the timetable has them. Sooner when the others, who go by my last word, would
   * by now draw one of them somewhere else; not often, as the room takes four messages a second.
   */
  news(now: number): Held[] | null {
    const since = now - this.spoke;
    if (since >= 0 && since < 0.5 && !(since > 0.1 && this.spare >= 1 && this.astray(now))) return null;
    if (since >= 0 && since < 0.5) this.spare--;
    this.spare = Math.min(3, this.spare + clamp(since, 0, 3) * 1.2);
    this.spoke = now;
    const list: Held[] = [];
    for (const i of this.own) {
      const f = this.cars[i]!.flow;
      if (f.lag > 0.05 || f.side) this.late.set(i, now);
      // That it is on time again, for instance by a green light, has to be told as well.
      if (now - (this.late.get(i) ?? -Infinity) < 2.5) list.push([i, Math.round(f.lag * 100) / 100, share(f, place(this.cars[i]!.loop, now - f.lag, this.soon).v), Math.round(f.side * 100)]);
    }
    // More than one message holds: by turns, so that each is told before the others forget it.
    const from = list.length > HELD_MAX ? this.turn % list.length : 0;
    this.turn = from + HELD_MAX;
    const said = [...list, ...list].slice(from, from + Math.min(HELD_MAX, list.length));
    for (const [i, lag, rate, side] of said) this.said.set(i, heard(this.cars[i]!.loop, this.said.get(i), now, lag, rate / 100, side / 100, 0, 0));
    return said.length ? said : null;
  }
  /** Is a car of mine close to somebody no longer where my last word puts it? */
  private astray(now: number): boolean {
    for (const i of this.own) {
      const { flow: f, loop } = this.cars[i]!;
      const w = this.said.get(i);
      if (!w || now - w.at > 1) {
        // Has only just been held up.
        if (f.lag > 0.1) return true;
        continue;
      }
      if (Math.abs(f.side - w.side) > 0.35) return true;
      const at = now - f.lag;
      // Exactly what the others make of it: a car that brakes while they still have it driving fast is told at once.
      const { want, rate, fast } = behind(loop, w, now);
      const told = now - want;
      // It has begun to brake while they still see it drive on: half a second later they could not stop behind the line any more.
      if (Math.max(fast, speed(loop, second(loop, told)) * rate) > f.pace + BRAKES) return true;
      if ((at > told ? apart(loop, told, at) : apart(loop, at, told)) > 0.3) return true;
    }
    return false;
  }
  /** Only what the teller can see from where he is counts, and no more delay than a car can really have. Of two tellers the nearer one is right. */
  hear(at: number, list: readonly Held[], teller: Eye | null): void {
    if (!teller) return;
    for (const [i, lag, rate, side] of list) {
      const c = this.cars[i];
      if (!c || !(lag >= 0 && lag <= LATE_MAX)) continue;
      const p = place(c.loop, at - lag, { ...c.spot });
      const d = Math.hypot(p.x - teller.x, p.z - teller.z);
      if (d > UNSEEN + 40) continue;
      const old = this.told.get(i);
      // Who decides says so every half second; silent for longer he has left it to the other one.
      if (old && old.by !== teller.id && at - old.at < SILENT && old.d <= d) continue;
      this.told.set(i, heard(c.loop, old, at, lag, clamp(rate, 0, 100) / 100, clamp(side, -300, 0) / 100, teller.id, d));
    }
  }
}
export const HELD_MAX = 24;
/** Seconds behind that are believed: nobody waits longer, wrecks and people are passed long before. */
export const LATE_MAX = 300;
