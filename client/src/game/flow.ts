import { clamp } from './math';
import { SPECS } from './specs';
import { goLeft, goWait, type Junction } from './signals';
import type { LoopGate } from './timetable';
import { place, type Loop, type Spot } from './traffic';

/** Something in the way: a player on foot, a vehicle of a player, another car. */
export interface Blocker { x: number; z: number; r: number; vx: number; vz: number; /** Stands for good: may be passed. */ still: boolean; /** Traffic itself: one queues behind it. */ car?: boolean }

/** m/s²: how drivers pull away, how they brake, and what they can do when something jumps in front of them. */
export const PULL = 1.5;
export const EASE = 2.5;
export const HARD = 7.5;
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
  /** Held up by a player, not by a light or the queue before it. */
  odd = false;
  /** Server time up to which it has driven, s. */
  private last = NaN;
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
    this.lag = this.side = this.wait = this.stun = 0;
    this.u = NaN;
    this.rate = 1;
    this.braking = false;
    this.last = NaN;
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
    /** Something of a player's is in the way, not a light or the queue before it. */
    let odd = false;
    /** The light would let it go on although its timetable has it stand here. */
    let free = false;
    const s = second(l, t - this.lag);
    const g = l.gates && this.lag > LATE ? nextGate(l.gates, s) : null;
    const j = g ? lights[g.j] : undefined;
    if (g && j) {
      const go = goWait(j, g.g, t) === 0 && goLeft(j, g.g, t) > 0.6;
      if (go) {
        free = s >= g.b - 0.01 && s <= g.e && g.e > g.b;
        if (free) v0 = Math.max(v0, g.v);
      } else if (s >= g.a - 0.05 && s < g.go) {
        // In the queue: until the light changes, whatever the timetable says.
        if (s + h >= g.go) safe = 0;
      } else {
        const d = metres(l, s, g.c);
        if ((this.u * this.u) / (2 * 3.4) <= d + 0.4) safe = d < 0.5 ? 0 : Math.sqrt(2 * EASE * 0.7 * (d - 0.3));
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
      safe = Math.min(safe, q.speed);
    }
    const wish = Math.min(v0, safe, this.side < -0.2 ? 4.5 : Infinity);
    if (wish < this.u) this.u = Math.max(wish, this.u - (hard ? HARD : EASE) * h);
    else this.u = Math.min(wish, this.u + PULL * h);
    this.braking = wish < v0 - 0.3 && (this.u > wish + 0.05 || this.u < 0.3);

    if (safe < 0.3 && this.u < 0.3) this.wait += h;
    else if (safe > 3) this.wait = Math.max(0, this.wait - h * 0.5);
    // A car left in the lane is passed after a while, a person is given more time; back into the lane only behind it.
    const out = this.side < -0.05 ? this.beside(blockers) : this.wait > (still ? 2.5 : 8) && open && odd;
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

  /** The highest speed at which there is still room to stop, and whether calm braking is no longer enough. */
  private look(t: number, l: Loop, blockers: readonly Blocker[]): { speed: number; hard: boolean; still: boolean; odd: boolean } {
    const half = SPECS[l.kind].length / 2;
    const reach = half + 7 + this.u + (this.u * this.u) / (2 * EASE);
    const { x: hx, z: hz } = this.here;
    const [hs, hc] = [Math.sin(this.here.yaw), Math.cos(this.here.yaw)];
    // Beside the rear or behind: driving on does not hurt them.
    const close = blockers.filter((b) => Math.hypot(b.x - hx, b.z - hz) < reach + b.r + 3 && -(b.x - hx) * hs - (b.z - hz) * hc > 0.3);
    const r = { speed: Infinity, hard: false, still: false, odd: false };
    if (!close.length) return r;
    const found = new Set<Blocker>();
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
        if (found.has(b) || Math.hypot(b.x - x, b.z - z) >= b.r + HALF + 0.25) continue;
        found.add(b);
        // Its nearest edge, seen along the lane.
        const gap = Math.max(0, s + (b.x - x) * -sin + (b.z - z) * -cos - b.r - half) - GAP;
        const vb = Math.max(0, -b.vx * sin - b.vz * cos);
        let speed = gap <= 0 ? 0 : Math.sqrt(vb * vb + 2 * EASE * 0.7 * gap);
        // One second of distance to whoever drives in front.
        if (vb > 1) speed = Math.min(speed, Math.max(0, vb + (gap - vb) * 0.7));
        if (speed < r.speed) (r.speed = speed), (r.still = b.still), (r.odd = !b.car);
        if (this.u > vb && (this.u * this.u - vb * vb) / (2 * Math.max(0.2, gap)) > EASE * 1.3 && (this.u > 1.5 || gap <= 0)) r.hard = true;
      }
    }
    return r;
  }

  /** Is something that stands in the lane still next to the car or right ahead? */
  private beside(blockers: readonly Blocker[]): boolean {
    const [sin, cos] = [Math.sin(this.here.yaw), Math.cos(this.here.yaw)];
    return blockers.some((b) => {
      const [dx, dz] = [b.x - this.here.x, b.z - this.here.z];
      const along = -dx * sin - dz * cos;
      return Math.abs(dx * cos - dz * sin) < b.r + HALF + 0.3 && along > -7 && along < 12 && Math.hypot(b.vx, b.vz) < 1;
    });
  }
}

const LATE = 0.15;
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
  let [a, b] = [0, l.t.length - 1];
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

/** Cars this close to a player look where they drive. */
export const AWARE = 190;
/** Cars are drawn up to here. */
export const DRAWN = 330;
/** Further away from everybody than this a car may take up its timetable again: nobody sees it leap. */
export const UNSEEN = DRAWN + 15;

interface Told { at: number; lag: number; rate: number; side: number; /** Who says so, and how far from the car he was. */ by: number; d: number }

/**
 * All cars around the players. Whoever is nearest to a car decides what it does and tells the others, so that everybody sees it at the
 * same place although each computer works the traffic out by itself. Guests are not listened to (the room does not pass their word on),
 * so nobody waits for one: a car follows only somebody who has spoken and is nearer to it than oneself.
 */
export class Street {
  private readonly told = new Map<number, Told>();
  private readonly own = new Set<number>();
  private spoke = 0;
  constructor(readonly cars: readonly Mover[], private readonly lights: readonly Junction[] = []) {}

  /** `me` is 0 while nobody plays here. `skip`: cars that are not out, or that a player has taken. */
  step(now: number, dt: number, me: number, eyes: readonly Eye[], blockers: readonly Blocker[], skip: (i: number) => boolean): void {
    this.own.clear();
    const near: number[] = [];
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i]!;
      if (skip(i)) {
        c.flow.reset();
        continue;
      }
      place(c.loop, c.flow.reached(now), c.spot);
      let best = Infinity;
      for (const e of eyes) best = Math.min(best, Math.hypot(e.x - c.spot.x, e.z - c.spot.z));
      const told = this.told.get(i);
      if (told && now - told.at > 2) this.told.delete(i);
      if (c.flow.lag > LATE_MAX) c.flow.lag = LATE_MAX;
      if (best > UNSEEN && c.flow.lag) {
        // Nobody there, and nobody where it should be by now.
        const p = place(c.loop, now, { ...c.spot });
        if (eyes.every((e) => Math.hypot(e.x - p.x, e.z - p.z) > UNSEEN)) c.flow.reset(), this.told.delete(i), place(c.loop, now, c.spot);
      }
      const heard = this.told.get(i);
      if (heard && this.nearer(heard.by, me, c.spot, eyes)) {
        this.follow(c, heard, now, dt);
        continue;
      }
      // Late already when it came to me; the one who saw it before has told me.
      if (heard && !(c.flow.lag > 0.05) && heard.lag > 0.05) (c.flow.lag = heard.lag), (c.flow.side = heard.side);
      // Mine, or nobody else speaks of it.
      this.own.add(i);
      if (best <= AWARE) near.push(i);
      else c.flow.rest();
    }
    for (const i of near) {
      const c = this.cars[i]!;
      c.flow.update(now, c.loop, this.ahead(i, near, blockers), this.open(c), this.lights);
    }
    for (let i = 0; i < this.cars.length; i++) {
      const c = this.cars[i]!;
      if (skip(i)) continue;
      place(c.loop, now - c.flow.lag, c.spot);
      if (!c.flow.side) continue;
      c.spot.x += Math.cos(c.spot.yaw) * c.flow.side;
      c.spot.z -= Math.sin(c.spot.yaw) * c.flow.side;
    }
  }

  private nearer(a: number, b: number, at: Spot, eyes: readonly Eye[]): boolean {
    const far = (id: number) => {
      const e = eyes.find((q) => q.id === id);
      return e ? Math.hypot(e.x - at.x, e.z - at.z) : Infinity;
    };
    const [p, q] = [far(a), far(b)];
    return p < q - 0.5 || (p < q + 0.5 && a < b);
  }

  /** What another player's computer says about a car is taken over; the difference is closed without a leap where it is small. */
  private follow(c: Mover, t: Told, now: number, dt: number): void {
    const f = c.flow;
    const want = t.lag + clamp(now - t.at, 0, 2) * (1 - t.rate);
    // As held up as over there, so that it stands when it stands there; what is left is made up while it drives, never backwards.
    const held = (1 - t.rate) * dt;
    const off = want - f.lag - held;
    // In a queue the seconds change without a metre: then it can be taken over at once.
    const p = place(c.loop, now - Math.max(0, want), { ...c.spot });
    const apart = Math.hypot(p.x - c.spot.x, p.z - c.spot.z);
    f.lag = apart > 12 || (apart < 0.4 && Math.abs(off) > 0.3) ? Math.max(0, want) : f.lag + held + clamp(off, -0.1 * dt, t.rate * dt);
    f.side += (t.side - f.side) * Math.min(1, dt * 3);
    f.rate = t.rate;
    f.u = c.spot.v * t.rate;
    f.braking = t.rate < 0.4;
    f.touch(now);
  }

  /** The cars that count for car `i`, and everything the players have put on the street. */
  private ahead(i: number, near: readonly number[], blockers: readonly Blocker[]): Blocker[] {
    const c = this.cars[i]!;
    const { x, z, yaw } = c.spot;
    const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
    const far = 16 + c.spot.v * 5;
    const list = blockers.filter((b) => Math.abs(b.x - x) < far && Math.abs(b.z - z) < far && (b.x - x) * fx + (b.z - z) * fz > -8);
    const late = c.flow.lag > 0.2;
    for (const j of near) {
      if (j === i) continue;
      const o = this.cars[j]!;
      const [dx, dz] = [o.spot.x - x, o.spot.z - z];
      if (Math.abs(dx) > far || Math.abs(dz) > far) continue;
      const otherLate = o.flow.lag > 0.2;
      // Two cars on time meet nobody; that has been seen to when the timetable was made.
      if (!late && !otherLate) continue;
      const along = dx * fx + dz * fz;
      const same = Math.cos(o.spot.yaw - yaw);
      if (along < 0.5 || same < -0.5) continue;
      // Crossing: the one who is on time goes first, then the lower number; nobody waits for ever.
      if (same < 0.5 && (!late || (otherLate && i < j) || along > 15 || c.flow.wait > 4)) continue;
      const v = Number.isNaN(o.flow.u) ? o.spot.v : o.flow.u;
      const [ox, oz] = [-Math.sin(o.spot.yaw), -Math.cos(o.spot.yaw)];
      const back = SPECS[o.loop.kind].length / 2 - HALF;
      for (const f of [-back, back]) list.push({ x: o.spot.x + ox * f, z: o.spot.z + oz * f, r: HALF, vx: ox * v, vz: oz * v, still: false, car: true });
    }
    return list;
  }

  /** Is the other half of the street free for passing? */
  private open(c: Mover): boolean {
    if (c.flow.wait < 2) return true;
    const [fx, fz] = [-Math.sin(c.spot.yaw), -Math.cos(c.spot.yaw)];
    return !this.cars.some((o) => {
      if (o === c || Math.abs(o.spot.x - c.spot.x) > 45 || Math.abs(o.spot.z - c.spot.z) > 45 || Math.cos(o.spot.yaw - c.spot.yaw) > -0.5) return false;
      const along = (o.spot.x - c.spot.x) * fx + (o.spot.z - c.spot.z) * fz;
      return along > -4 && along < 40 && Math.abs((o.spot.x - c.spot.x) * fz - (o.spot.z - c.spot.z) * fx) < 7;
    });
  }

  /** Twice a second: the cars I decide on that are not where the timetable has them. */
  news(now: number): Held[] | null {
    if (now - this.spoke < 0.5 && now >= this.spoke) return null;
    this.spoke = now;
    const list: Held[] = [];
    for (const i of this.own) {
      const f = this.cars[i]!.flow;
      if (f.lag > 0.05 || f.side) list.push([i, Math.round(f.lag * 100) / 100, Math.round(f.rate * 100), Math.round(f.side * 100)]);
    }
    return list.length ? list.slice(0, HELD_MAX) : null;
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
      if (old && old.by !== teller.id && at - old.at < 1.2 && old.d <= d) continue;
      this.told.set(i, { at, lag, rate: clamp(rate, 0, 100) / 100, side: clamp(side, -300, 0) / 100, by: teller.id, d });
    }
  }
}
export const HELD_MAX = 24;
/** Seconds behind that are believed: nobody waits longer, wrecks and people are passed long before. */
export const LATE_MAX = 300;
