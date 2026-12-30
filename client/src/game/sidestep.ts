import { AHEAD, courseOf, type Course, type Kerb, type Threat } from './approach';
import { clamp } from './math';

export type { Threat } from './approach';

/**
 * Somebody on foot who makes way. Where to is decided once and kept until everything has gone by; then he walks back. Without that
 * memory he would jump aside and back in every frame while a car passes.
 *
 * Whoever is beside the carriageway has nothing to do with cars that stay on it, however close they pass: only what comes over the
 * kerb to him counts (approach.ts), and he never makes way onto the carriageway.
 */
export interface Step {
  /** Metres he is away from his way, all in all. */
  x: number;
  z: number;
  /** Direction he has decided for. */
  nx: number;
  nz: number;
  /** Metres gone that way, speed, and how far he wants to go. */
  o: number;
  s: number;
  want: number;
  /** How far he was away from his way already when he decided. */
  lx: number;
  lz: number;
  /** Where he stood a moment ago. */
  px: number;
  pz: number;
  /** Seconds he still waits before he goes back. */
  hold: number;
  /** Runs from a car, not only makes room. */
  car: boolean;
  /** Metres per second he thinks he needs. */
  pace: number;
  /** Seconds he has seen it coming; one frame is not enough. */
  warn: number;
  /** Seconds until he may think again, from which vehicle he makes way, and how often he has changed his mind about it. */
  wait: number;
  by: object | null | undefined;
  turns: number;
  /** There is no room but on the carriageway: around something that stands on the sidewalk. */
  road: boolean;
}
export interface Around {
  kerb?: Kerb;
  /** Other people near a place, and where they are about to go. */
  others?: (x: number, z: number) => readonly { x: number; z: number }[];
  /** Where his own way takes him in so many seconds. Without it he goes straight on, which in a bend would lead him onto the street. */
  ahead?: (seconds: number, out: { x: number; z: number }) => void;
}

/** Is a place closed to somebody who stands at (x, z)? Whoever leans on a wall already may still walk along it. */
export function walls(x: number, z: number, collide: (x: number, z: number) => { x: number; z: number; hit: boolean }): (px: number, pz: number) => boolean {
  let deep = -1;
  const into = (px: number, pz: number) => {
    const c = collide(px, pz);
    return c.hit ? Math.hypot(c.x - px, c.z - pz) : 0;
  };
  return (px, pz) => {
    if (deep < 0) deep = into(x, z);
    // Three centimetres more than where he leans on it, but not deeper than one can press against a wall, unless his own way leads him there.
    return into(px, pz) > Math.max(Math.hypot(px - x, pz - z) < 0.2 ? deep + 0.005 : 0, Math.min(deep + 0.03, 0.08));
  };
}

/** Metres between him and the side of a car: less makes him go, and what he wants to have then. */
const CLOSE = 0.42;
const ROOM = 0.6;
/** This far from the kerb he stops when he makes way. */
const EDGE = 0.15;
/** Somebody who stands aside already looks for every hand's breadth: seconds before it reaches him and metres it leaves him, per m/s of the car. */
const UPON = 0.15;
const NEAR = 0.025;
/** Seconds until he believes it. */
const SURE = 0.12;
/** Metres he keeps from others where he makes way, and with how much he makes do rather than be run over. */
const ELBOW = 0.55;
const SQUEEZE = 0.38;
const CALM = 1.3;
/** Making room, running, and the leap of the last moment. */
const PACES = [2.3, 3.6, 5.2];
/** How fast he gets going, m/s². */
const push = (pace: number) => (pace > 4 ? 30 : 14);
/** Nobody stops dead: the last bit goes slower and slower, by this much per second of what is left. */
const SETTLE = 5;
const FAR = [0.35, 0.6, 0.9, 1.3, 1.8, 2.5, 3.2, 4];
/** Whoever stands aside already may only have to draw in a little more: a hand's breadth decides. */
const MORE = [0.12, 0.22, ...FAR];
/** Nowhere marked as a sidewalk: all of it belongs to everybody. */
const SHARED: Kerb = () => -1;
const NOBODY: { x: number; z: number }[] = [];

/** The way of the one who is asked about right now, every half second, worked out as far as somebody wants to know. */
const LATER = 0.5;
const later = new Float64Array(24);
let known = 0;
let way: (seconds: number, out: { x: number; z: number }) => void = () => undefined;
const Q = { x: 0, z: 0 };
function wayAt(t: number, out: { x: number; z: number }): void {
  const i = Math.min(10, Math.floor(t / LATER));
  for (; known <= i + 1; known++) way(known * LATER, Q), (later[known * 2] = Q.x), (later[known * 2 + 1] = Q.z);
  const f = Math.min(1, t / LATER - i);
  out.x = later[i * 2]! + (later[i * 2 + 2]! - later[i * 2]!) * f;
  out.z = later[i * 2 + 1]! + (later[i * 2 + 3]! - later[i * 2 + 1]!) * f;
}

const fresh = (): Step => ({ x: 0, z: 0, nx: 1, nz: 0, o: 0, s: 0, want: 0, lx: 0, lz: 0, px: NaN, pz: NaN, hold: 0, car: false, pace: CALM, warn: 0, wait: 0, by: null, turns: 0, road: false });

/** `x`, `z`, `vx`, `vz`: where he would be without all this. Returns null when nothing is the matter. `blocked`: a wall is there. */
export function sidestep(s: Step | null, x: number, z: number, vx: number, vz: number, dt: number, threats: readonly Threat[], blocked: (x: number, z: number) => boolean, { kerb = SHARED, others, ahead }: Around = {}): Step | null {
  known = 0;
  way = ahead ?? ((t, p) => ((p.x = x + vx * t), (p.z = z + vz * t)));
  let coming: Course[] | null = null;
  const wide = ROOM + Math.sqrt(vx * vx + vz * vz) * AHEAD + 0.1;
  const far = wide + 12 + (s ? 5 : 0);
  for (const t of threats) {
    const v2 = t.vx * t.vx + t.vz * t.vz;
    const d2 = (t.x - x) * (t.x - x) + (t.z - z) * (t.z - z);
    // Most of them are nowhere near.
    if (d2 > far * far && d2 > 2 * (far * far + v2 * AHEAD * AHEAD)) continue;
    if (v2 < 0.64) s = around(s, x, z, vx, vz, t, blocked, kerb);
    else {
      const c = courseOf(t);
      if (c.about(x, z, wide) || (s && c.about(x + s.x, z + s.z, wide))) (coming ??= []).push(c);
    }
  }
  if (coming) s = dodge(s, x, z, vx, vz, dt, coming, blocked, kerb, others);
  else if (s) s.warn = 0;
  if (!s) return null;

  s.hold -= dt;
  s.wait -= dt;
  const back = s.hold <= 0;
  if (back && s.o + Math.hypot(s.lx, s.lz) > 0 && (s.lx || s.lz)) {
    // Straight home, not by the way he came.
    s.o = Math.hypot(s.x, s.z);
    if (s.o > 1e-6) (s.nx = s.x / s.o), (s.nz = s.z / s.o);
    s.lx = s.lz = 0;
    s.s = Math.min(0, s.s);
  }
  /** Beside the carriageway he stays there, unless his own way leads over it. */
  const shut = (px: number, pz: number) => blocked(px, pz) || (!s!.road && kerb(px, pz) < EDGE && kerb(x, z) > 0 && kerb(px, pz) < kerb(x + s!.x, z + s!.z) - 1e-3);
  let wish = clamp((s.want - s.o) * SETTLE, 0, s.pace);
  if (back) wish = Math.max(-homeward(s, vx, vz), -s.o * 2.2 - 0.12);
  // His way goes on while he stands aside: where he cannot follow it there, he stops.
  if (s.hold > -3 && s.x * s.x + s.z * s.z > 0.0025 && (vx || vz)) {
    const [ax, az] = [x + s.x + vx * 0.2, z + s.z + vz * 0.2];
    if (blocked(ax, az) || (!s.road && kerb(x, z) > 0 && kerb(ax, az) < 0.05)) (s.lx -= vx * dt), (s.lz -= vz * dt);
  }
  s.s += clamp(wish - s.s, -(s.s > 0 ? push(s.pace) : 5) * dt, push(s.pace) * dt);
  const o = Math.max(0, s.o + s.s * dt);
  const [px, pz] = [x + s.lx + s.nx * o, z + s.lz + s.nz * o];
  // Against a wall he stays where he is.
  if (o > s.o && shut(px, pz)) (s.s = 0), (s.want = s.o);
  else s.o = o;
  // To stay where he is, seen from his way, which goes on. By his speed alone he would drift into the wall wherever his way bends.
  let [ox, oz] = [s.x - vx * dt, s.z - vz * dt];
  if (Math.hypot(s.px - x - ox, s.pz - z - oz) < 0.05) (ox = s.px - x), (oz = s.pz - z);
  s.x = s.lx + s.nx * s.o;
  s.z = s.lz + s.nz * s.o;
  // On the way home there may be something as well: then he waits until his way has got past it. Also when he touches it already where he
  // stands, or he would walk home right through the tree he has stopped at.
  const corner = () => !s!.road && kerb(x, z) > 0 && kerb(x + s!.x, z + s!.z) < Math.min(0.05, kerb(x + ox, z + oz));
  if (back && s.hold > -9 && (blocked(x + s.x, z + s.z) || corner())) (s.s = 0), (s.x = s.lx = ox), (s.z = s.lz = oz), (s.o = 0);
  if (back) {
    s.want = s.o;
    if (Math.hypot(s.x, s.z) < 0.02 && s.warn <= 0) return null;
  }
  (s.px = x + s.x), (s.pz = z + s.z);
  return s;
}

/** Back to his way at a walk: whoever has stood still while his way went on hurries a little, but does not run. */
function homeward(s: Step, vx: number, vz: number): number {
  const a = -(vx * s.nx + vz * s.nz);
  const v = vx * vx + vz * vz;
  return clamp(-a + Math.sqrt(Math.max(0, a * a - v + 1.9 * 1.9)), 0.3, 1);
}

/** Something stands there: he goes round it, seen along his own way, and stays aside until he is past. */
function around(s: Step | null, x: number, z: number, vx: number, vz: number, t: Threat, blocked: (x: number, z: number) => boolean, kerb: Kerb): Step | null {
  const rx = x - t.x;
  const rz = z - t.z;
  const w = Math.hypot(vx, vz);
  const room = t.r + 0.4;
  const along = w > 0.1 ? -(rx * vx + rz * vz) / w : 0;
  const reach = room + (w > 0.1 ? 0.7 : 0);
  const d = Math.hypot(rx, rz);
  if (Math.min(d, Math.hypot(rx + (s?.x ?? 0), rz + (s?.z ?? 0))) > reach || (w > 0.1 && along < -room)) return s;
  // A car that stands at the kerb is in nobody's way beside it.
  const beside = kerb(x, z) > 0;
  if (beside && t.r > 0.5 && d > t.r * 0.6 && kerb(x - (rx / d) * (d - t.r), z - (rz / d) * (d - t.r)) <= 0.05) return s;
  if (!s || (s.o < 1e-3 && s.hold <= 0)) {
    const g = w > 0.1 && (rx * -vz + rz * vx) / w < 0 ? -1 : 1;
    const [ax, az] = w > 0.1 ? [(-vz / w) * g, (vx / w) * g] : d > 0.05 ? [rx / d, rz / d] : [1, 0];
    const need = (g: number) => Math.max(0.2, Math.min(room - (rx * ax + rz * az) * g, room * 2));
    /** Metres he can go that way. */
    const free = (g: number, road: boolean) => {
      const n = need(g);
      for (let o = 0.2; ; o = Math.min(n, o + 0.2)) {
        const [px, pz] = [x + ax * g * o, z + az * g * o];
        if (blocked(px, pz) || (!road && kerb(px, pz) < Math.min(EDGE, kerb(x, z)))) return o - 0.2;
        if (o >= n) return n;
      }
    };
    s = Object.assign(s ?? fresh(), { nx: ax, nz: az, o: 0, s: 0, want: 0, road: !beside });
    if (free(1, !beside) < need(1) - 0.05) {
      if (free(-1, !beside) >= need(-1) - 0.05) (s.nx = -ax), (s.nz = -az);
      // Sidelong, if that is enough to get past; else, for want of anything better, over the carriageway.
      else if (beside && free(1, false) < need(1) - 0.25) {
        if (free(-1, false) >= need(-1) - 0.25) (s.nx = -ax), (s.nz = -az);
        else if (free(1, true) >= need(1) - 0.05) s.road = true;
        else if (free(-1, true) >= need(-1) - 0.05) (s.road = true), (s.nx = -ax), (s.nz = -az);
      }
    }
  }
  const need = Math.min(room - (rx * s.nx + rz * s.nz), room * 2);
  if (need > s.want) s.want = need;
  if (need > 0) s.hold = Math.max(s.hold, 0.5);
  return s;
}

/** Cars that come. */
function dodge(s: Step | null, x: number, z: number, vx: number, vz: number, dt: number, coming: readonly Course[], blocked: (x: number, z: number) => boolean, kerb: Kerb, others: Around['others']): Step | null {
  const going = !!s && s.hold > 0;
  /** As he goes now. */
  const now = plan(s, s?.nx ?? 0, s?.nz ?? 0, going ? s!.want - s!.o : 0, s?.pace ?? CALM);
  let [first, by, d]: [number, Course | null, number] = [Infinity, null, CLOSE];
  for (const c of coming) {
    const g = c.gap(now, kerb, CLOSE, !going || !s!.car);
    if (g.d < CLOSE && g.s < first) (first = g.s), (by = c), (d = g.d);
  }
  // Who stands aside already reckons with every way the car may still take, as when he chose his place: it need not go where it seemed to.
  let wary = false;
  if (!by && going && s!.car) for (const c of coming) {
    const g = c.gap(now, kerb, CLOSE, false, true);
    if (g.d < CLOSE && g.s < first) (first = g.s), (by = c), (d = g.d), (wary = true);
  }
  /**
   * Every step counts now. Before a slow car there is time: it sways to and fro, and he would with it; a fast one leaves none for a second look.
   */
  const v = by ? Math.hypot(by.t.vx, by.t.vz) : 0;
  const upon = first < UPON * v && d < NEAR * v;
  if (wary && !upon) by = null;
  if (s && going) {
    // Not back into the way of the next one.
    const home = plan(null, 0, 0, 0, CALM);
    if (coming.some((c) => c.gap(home, kerb, ROOM, false).d < ROOM)) s.hold = Math.max(s.hold, 0.7);
  }
  if (!by) {
    if (s) s.warn = Math.max(0, s.warn - 2 * dt);
    return s;
  }
  s ??= fresh();
  s.warn = Math.min(SURE * 2, s.warn + dt);
  // One that still is on the street and hardly turns will most likely be steered straight again.
  const drifts = !by.out(kerb) && Math.abs(by.t.body?.w ?? 1) < 0.1;
  if (s.warn < (first < 0.5 && !drifts ? SURE / 3 : SURE) - 1e-6 || s.warn <= dt + 1e-6 || s.wait > 0) return s;
  const same = s.by !== null && s.by === by.id && (going || s.o > 0.05);
  const bound = same && s.turns > 0;
  // Further the way he goes already, or a little to the side of it, if that is enough; he changes his mind about a car once at most. Without
  // that little he would stand at the end of his way and look on while the car comes over to him.
  const more = same && s.o > 0.05 && going ? choose(s, x, z, vx, vz, by.t, coming, blocked, kerb, others, upon ? 'aim' : 'on', Math.min(d, ...coming.map((c) => c.gap(now, kerb, CLOSE, false, true).d))) : null;
  let other = more?.safe || (bound && !upon) ? null : choose(s, x, z, vx, vz, by.t, coming, blocked, kerb, others, null, d);
  // He does not turn on his heel a second time, but he may run a bend to where it is safe.
  if (other && bound) other = other.safe ? bend(s, other) : null;
  // For something that is only possible he turns round if that really helps; else he draws in further.
  const to = other && (other.safe || !wary) ? other : more;
  s.wait = first < 0.6 ? 0.06 : 0.2;
  s.hold = Math.max(s.hold, 1.1);
  if (!to) return s;
  const cos = to.nx * s.nx + to.nz * s.nz;
  if (going && cos > 0.99) s.want = Math.max(s.want, s.o + to.d);
  else {
    // Another way than before: from where he is.
    if (same && !bound && cos < 0.5) s.turns++;
    else if (!same) s.turns = 0;
    (s.lx = s.x), (s.lz = s.z), (s.nx = to.nx), (s.nz = to.nz), (s.o = 0), (s.s = Math.max(0, s.s * cos)), (s.want = to.d);
  }
  s.road = false;
  s.by = by.id;
  s.pace = to.pace;
  s.car ||= to.pace > 2 && to.d > 0.1;
  return s;
}

/** From the way he runs towards another one, by 45 degrees at most. */
function bend(s: Step, to: Way): Way {
  const a = Math.atan2(s.nx * to.nz - s.nz * to.nx, s.nx * to.nx + s.nz * to.nz);
  const b = clamp(a, -Math.PI / 4, Math.PI / 4);
  return a === b ? to : { ...to, nx: s.nx * Math.cos(b) - s.nz * Math.sin(b), nz: s.nx * Math.sin(b) + s.nz * Math.cos(b) };
}

/** Where he will be after some seconds if he goes `d` metres that way. */
function plan(s: Step | null, nx: number, nz: number, d: number, pace: number) {
  const ox = s?.x ?? 0;
  const oz = s?.z ?? 0;
  const late = 0.5 * (1 - clamp((s?.s ?? 0) / pace, 0, 1)) * (pace / push(pace));
  // As he really goes (`wish` above): who reckoned with full speed to the end would be there later than he thinks.
  const slow = Math.min(d, pace / SETTLE);
  const full = (d - slow) / pace;
  return (t: number, p: { x: number; z: number }) => {
    const go = Math.max(0, t - late);
    const o = d > 0 ? (go < full ? pace * go : d - slow * Math.exp(-SETTLE * (go - full))) : 0;
    wayAt(t, p);
    p.x += ox + nx * o;
    p.z += oz + nz * o;
  };
}

const R = { x: 0, z: 0 };
interface Way { nx: number; nz: number; d: number; pace: number; /** Nothing comes close to him there. */ safe: boolean }
/** Out of the way by the shortest and calmest way that is open; if there is none, where the car comes least close. `keep`: only further that way, or about that way, by a few steps to either side. */
function choose(s: Step, x: number, z: number, vx: number, vz: number, t: Threat, coming: readonly Course[], blocked: (x: number, z: number) => boolean, kerb: Kerb, others: Around['others'], keep: 'on' | 'aim' | null, stay: number): Way | null {
  const [cx, cz] = [x + s.x, z + s.z];
  const here = kerb(cx, cz);
  const beside = here > 0;
  const folk = others?.(cx, cz) ?? NOBODY;
  const w = Math.hypot(vx, vz);
  const v = Math.hypot(t.vx, t.vz);
  // Straight aside first, then more and more along the way of the car.
  const [ax, az] = keep ? [s.nx, s.nz] : [-t.vz / v, t.vx / v];
  /** Where he can get to at a pace; his own way goes on meanwhile. */
  const reach = (pace: number) => {
    const open: { nx: number; nz: number; d: number; end: number; tight: boolean }[] = [];
    for (let k = 0; k < (keep === 'aim' ? 5 : keep ? 1 : 16); k++) {
      // Kept: straight on, then by turns to the left and to the right, up to 45 degrees.
      const a = ((keep ? (k % 2 ? -1 : 1) * ((k + 1) >> 1) : k) * Math.PI) / 8;
      const [nx, nz] = [ax * Math.cos(a) - az * Math.sin(a), ax * Math.sin(a) + az * Math.cos(a)];
      let [o, last] = [0, here];
      way: for (const d of keep === 'aim' ? MORE : FAR) {
        while (o < d) {
          o = Math.min(d, o + 0.3);
          wayAt(o / pace, R);
          const [px, pz] = [R.x + s.x + nx * o, R.z + s.z + nz * o];
          last = kerb(px, pz);
          if ((beside && last < Math.min(EDGE, here - 0.01)) || blocked(px, pz)) break way;
        }
        wayAt(d / pace, R);
        const [px, pz] = [R.x + s.x + nx * d, R.z + s.z + nz * d];
        let room = Infinity;
        for (const q of folk) {
          const e = Math.hypot(q.x - px, q.z - pz);
          if (e < room && e < Math.hypot(q.x - cx, q.z - cz)) room = e;
        }
        if (room >= SQUEEZE) open.push({ nx, nz, d, end: last, tight: room < ELBOW });
      }
    }
    return open;
  };
  const all = reach(PACES[2]!);
  let best: Way | null = null;
  // Whoever only has to stop needs his own pace for it.
  const calm = Math.max(CALM, w * 1.05);
  for (const [pace, tight] of [[calm, false], [PACES[0]!, false], [PACES[1]!, false], [PACES[2]!, false], [PACES[2]!, true]] as const) {
    const open = w > 0.1 && pace !== PACES[2] ? reach(pace) : all;
    let least = Infinity;
    for (const q of open) {
      if (q.tight !== tight) continue;
      // On the carriageway the near edge draws him, and whoever is crossing goes on or waits rather than walking along in front of the car.
      let cost = q.d * (1 + 0.6 * Math.abs(q.nx * t.vx + q.nz * t.vz) / v);
      if (!beside) cost += 0.6 * Math.max(0, -q.end) + (w > 0.1 ? 0.5 * Math.abs(q.nx * vz - q.nz * vx) / w : 0);
      if (cost >= least) continue;
      const at = plan(s, q.nx, q.nz, q.d, pace);
      if (coming.some((c) => c.gap(at, kerb, ROOM, false, true).d < ROOM)) continue;
      least = cost;
      best = { nx: q.nx, nz: q.nz, d: q.d, pace, safe: true };
    }
    if (best) return best;
  }
  let most = stay + (keep ? 0.05 : 0.1);
  const pace = PACES[2]!;
  for (const q of all) {
    const at = plan(s, q.nx, q.nz, q.d, pace);
    let d = ROOM;
    for (const c of coming) d = Math.min(d, c.gap(at, kerb, ROOM, false, !!keep).d);
    if (d > most) (most = d), (best = { nx: q.nx, nz: q.nz, d: q.d, pace, safe: false });
  }
  return best;
}
