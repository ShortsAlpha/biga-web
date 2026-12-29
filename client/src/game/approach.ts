import { clamp, wrap } from './math';

/** Metres to the kerb, negative on the carriageway. */
export type Kerb = (x: number, z: number) => number;

/** Something people make way for: a player on foot, a vehicle that stands, or one that comes. */
export interface Threat {
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Half its width. */
  r: number;
  /** Of a vehicle that moves: the whole of it, not only a circle. */
  body?: Body;
  /** Where it goes, once somebody has asked (courseOf). */
  course?: Course;
}
export interface Body {
  /** The same for as long as it is the same vehicle. */
  id: object;
  yaw: number;
  /** Half its length. */
  l: number;
  /** How fast it turns, rad/s. */
  w: number;
}

/** Turns what one sees of vehicles into threats: how fast each one turns has to be watched. */
export class Approach {
  private readonly was = new WeakMap<object, { yaw: number; w: number }>();
  of(id: object, x: number, z: number, yaw: number, vx: number, vz: number, width: number, length: number, dt: number): Threat {
    let o = this.was.get(id);
    if (!o) this.was.set(id, (o = { yaw, w: 0 }));
    const d = wrap(yaw - o.yaw);
    // Tyres do not hold more than this; whatever turns further within one frame has been put there.
    const most = Math.min(2.5, 9 / Math.max(1, Math.hypot(vx, vz)));
    if (dt > 0) o.w = Math.abs(d) > 0.5 ? 0 : clamp(o.w + (d / dt - o.w) * (1 - Math.exp(-dt / 0.15)), -most, most);
    o.yaw = yaw;
    return { x, z, vx, vz, r: width / 2, body: { id, yaw, l: length / 2, w: o.w } };
  }
}

/** Seconds between two looks ahead, how far people look who stand on the carriageway, and those beside it. */
const TICK = 0.1;
export const AHEAD = 2.4;
export const SOON = 1.2;
/** Whoever decides where to go wants to be out of its way until it has gone by. */
export const PAST = 5;
/** A wheel this far over the kerb is still a car that hugs it; for one that drives on the sidewalk already the kerb is no border any more. */
const OVER = 0.15;
/** Corners of a body are round. */
const ROUND = 0.4;
/** What a driver can still do about it: turn that hard (m/s² sideways, rad/s per m/s), brake, or both, which leaves less for the turn. */
const GRIP = 6;
const LOCK = 0.2;
const BRAKE = 4;
/** Seconds until that has taken effect: hands, steering and tyres. */
const LAG = 0.25;
/** So many looks ahead nothing he does can change much. */
const SURELY = 3;
const CHOICES = [[-GRIP, 0], [GRIP, 0], [0, BRAKE], [-0.85 * GRIP, BRAKE], [0.85 * GRIP, BRAKE]] as const;

/** Where a vehicle will be: x, z and the direction of its length, one place after another. */
type Way = Float64Array;

/** How a vehicle goes on if its driver keeps the wheel as it is, and what else he could do. Worked out when somebody is close enough to ask. */
export class Course {
  private went: Way | null = null;
  private wentOn: Way | null = null;
  private wentStraight: Way | null = null;
  private readonly else_: (Way | null)[] = CHOICES.map(() => null);
  private readonly v: number;
  private readonly l: number;
  private readonly w: number;
  /** How far to the side of its present direction it may get, at most. */
  private readonly side: number;
  private left: boolean | null = null;
  constructor(readonly t: Threat) {
    this.v = Math.hypot(t.vx, t.vz);
    // Between two looks it goes on: what it covers meanwhile belongs to it.
    this.l = (t.body?.l ?? t.r) - Math.min(ROUND, t.r) + (this.v * TICK) / 2;
    this.w = t.body?.w ?? 0;
    // Backwards it is as long as forwards; only in a slide it goes sideways.
    const askew = t.body ? Math.abs(t.vx * Math.cos(t.body.yaw) - t.vz * Math.sin(t.body.yaw)) / Math.max(0.1, this.v) : 0;
    this.side = t.r + this.l * askew + this.v * Math.abs(this.w) * SOON * (AHEAD - SOON / 2);
  }
  /** The way it goes if nothing changes. */
  private on(past: boolean): Way {
    return past ? (this.wentOn ??= this.way(PAST)) : (this.went ??= this.way(AHEAD));
  }
  get id(): object | undefined {
    return this.t.body?.id;
  }
  /** `side`: metres per second² to the left; without it the wheel stays as it is. */
  private way(until: number, side = 0, brake = 0, w0 = this.w): Way {
    const { t } = this;
    const n = Math.round(until / TICK) + 1;
    const out = new Float64Array(n * 4);
    let [x, z, v] = [t.x, t.z, this.v];
    let go = Math.atan2(t.vz, t.vx);
    let nose = t.body ? Math.atan2(-Math.cos(t.body.yaw), -Math.sin(t.body.yaw)) : go;
    for (let i = 0; i < n; i++) {
      out[i * 4] = x;
      out[i * 4 + 1] = z;
      out[i * 4 + 2] = Math.cos(nose);
      out[i * 4 + 3] = Math.sin(nose);
      // Nobody keeps the wheel turned for ever. Yaw grows against the angle in x, z.
      const want = side ? Math.sign(side) * Math.min(Math.abs(side) / Math.max(0.1, v), v * LOCK) : w0;
      const w = w0 + (want - w0) * Math.min(1, ((i + 0.5) * TICK) / LAG);
      const turn = i * TICK < SOON + 0.05 ? w * TICK : 0;
      const b = go - turn / 2;
      go -= turn;
      nose -= turn;
      v = Math.max(0, v - brake * TICK);
      x += Math.cos(b) * v * TICK;
      z += Math.sin(b) * v * TICK;
    }
    return out;
  }
  /** Could somebody within `m` metres of a place have to do with it at all? */
  about(x: number, z: number, m: number): boolean {
    const { t, v } = this;
    const dx = x - t.x;
    const dz = z - t.z;
    if (Math.abs(dz * t.vx - dx * t.vz) > (this.side + m) * v) return false;
    const a = (dx * t.vx + dz * t.vz) / v;
    return a > -this.l - t.r - m && a < v * AHEAD + this.l + t.r + m;
  }
  /** Has it left the carriageway with its front, or can its driver do nothing any more about leaving it? */
  out(kerb: Kerb): boolean {
    if (this.left !== null) return this.left;
    const { t } = this;
    const f = t.body?.l ?? 0;
    const over = (x: number, z: number, ux: number, uz: number) => [-1, 1].some((g) => kerb(x + ux * f - uz * g * t.r, z + uz * f + ux * g * t.r) > OVER + 0.1);
    if (over(t.x, t.z, t.vx / this.v, t.vz / this.v)) return (this.left = true);
    // Whoever stands a step from the kerb would else learn of it when it is upon him. Only the next moment is as sure as that: in a bend he
    // has more ways to stay on the street than the few reckoned with here.
    return (this.left = CHOICES.every((_, k) => {
      const way = this.other(k);
      for (let i = 0; i <= SURELY * 4; i += 4) if (over(way[i]!, way[i + 1]!, way[i + 2]!, way[i + 3]!)) return true;
      return false;
    }));
  }
  private other(k: number): Way {
    return (this.else_[k] ??= this.way(SOON, ...CHOICES[k]!));
  }
  /**
   * How close it comes to somebody who is at `at(s)` after s seconds, in metres from its side, and when. Whoever is beside the carriageway
   * only counts what comes over the kerb to him; `sure`: only what comes soon, and only if the driver cannot avoid it any more either.
   * `past`: until it has gone by, also if it stops turning.
   */
  gap(at: (s: number, p: { x: number; z: number }) => void, kerb: Kerb, near: number, sure: boolean, past = false): { d: number; s: number } {
    const g = this.along(this.on(past), at, kerb, near, past ? PAST : AHEAD, past ? PAST : SOON);
    if (past) {
      // Whoever turns may as well stop turning at any moment: good is a place that is out of both ways.
      if (Math.abs(this.w) < 0.03) return g;
      const q = this.along((this.wentStraight ??= this.way(PAST, 0, 0, 0)), at, kerb, near, PAST, PAST);
      return q.d < g.d ? q : g;
    }
    if (g.d >= near || !sure || g.road || this.out(kerb)) return g;
    for (let k = 0; k < CHOICES.length; k++) {
      if (this.along(this.other(k), at, kerb, near, SOON, SOON).d >= near) return { d: Infinity, s: Infinity };
    }
    return g;
  }
  private along(way: Way, at: (s: number, p: { x: number; z: number }) => void, kerb: Kerb, near: number, until: number, soon: number): { d: number; s: number; road: boolean } {
    const r = this.t.r;
    const c = Math.min(ROUND, r);
    const best = { d: Infinity, s: Infinity, road: false };
    // Asked thousands of times in a frame, and nearly always the answer is no: that has to be quick.
    const l = this.l;
    const h = r - c;
    let most = near + c;
    const n = Math.min(way.length, Math.round(until / TICK) * 4 + 4);
    for (let i = 0, s = 0; i < n; i += 4, s += TICK) {
      at(s, P);
      const ux = way[i + 2]!;
      const uz = way[i + 3]!;
      const dx = P.x - way[i]!;
      const dz = P.z - way[i + 1]!;
      const b = dz * ux - dx * uz;
      const eb = b > h ? b - h : b < -h ? b + h : 0;
      if (eb >= most || eb <= -most) continue;
      const a = dx * ux + dz * uz;
      const ea = a > l ? a - l : a < -l ? a + l : 0;
      if (ea * ea + eb * eb >= most * most) continue;
      const d = Math.sqrt(ea * ea + eb * eb) - c;
      const road = kerb(P.x, P.z) < 0;
      if (!road) {
        if (s > soon + 0.01) continue;
        const f = Math.max(0, d) / Math.max(1e-6, d + c);
        if (kerb(P.x - (ux * ea - uz * eb) * f, P.z - (uz * ea + ux * eb) * f) <= OVER && !this.out(kerb)) continue;
      }
      best.d = d;
      most = d + c;
      if (best.s === Infinity) (best.s = s), (best.road = road);
    }
    return best;
  }
}
const P = { x: 0, z: 0 };
/** One course for everybody who looks at the same vehicle in the same frame. */
export const courseOf = (t: Threat): Course => (t.course ??= new Course(t));
