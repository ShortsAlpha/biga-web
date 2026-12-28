import { clamp, lerp, lerpAngle, random, smooth, yawOf } from '../math';
import { birdOf, calm, type Kanatli, type Wing } from './kuslar';
import type { Flock, Glider, Site } from './yerler';

/** Flocks: who sits where, and how they fly from one place to the other. Follows from the clock alone; a fright only starts such a flight early. */
export interface Fly { x: number; y: number; z: number; yaw: number; wing: Wing; /** In the air. */ up: boolean; /** Feathers beat. */ beats: boolean }
export const newFly = (): Fly => ({ x: 0, y: 0, z: 0, yaw: 0, wing: calm(), up: false, beats: false });
/** Seconds from the first wing beat until the last one stands again. */
export const FLIGHT: Record<Kanatli, number> = { guvercin: 22, marti: 22, serce: 7, karga: 13, tavuk: 0, horoz: 0 };
const hash = (a: number, b: number) => random(Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263))();

export interface Turn { site: number; next: number; /** Seconds into the flight, below zero on the ground: so long until it begins. */ t: number }
/** Mostly on the ground, where one meets them; every fourth time or so on the roof (or up in a tree: the same kind of site). */
function siteAt(f: Flock, n: number): number {
  const roof = f.sites.findIndex((s) => s.kind === 'dam');
  const m = f.sites.length;
  // Sparrows are in their tree every other time.
  if (m === 1 || roof < 0 || f.cins === 'serce') return ((n % m) + m) % m;
  const k = ((n % 4) + 4) % 4;
  return k === 3 ? roof : m > 2 && k === 1 ? [0, 1, 2].find((i) => i !== 0 && i !== roof)! : 0;
}
/** Which place it is the turn of. */
export function turnOf(f: Flock, seconds: number): Turn {
  const fly = FLIGHT[f.cins];
  if (f.stay > 1e5 || !fly) return { site: 0, next: 0, t: -1e6 };
  const whole = f.stay + fly;
  const at = seconds + f.shift;
  const n = Math.floor(at / whole);
  const q = at - n * whole;
  return { site: siteAt(f, n), next: siteAt(f, n + 1), t: q - f.stay };
}

/** Pecking about, looking round: a bird on its feet. `rest`: it sleeps. */
export function onFeet(f: Flock, s: Site, i: number, seconds: number, rest: boolean, o: Fly): Fly {
  const w = Object.assign(o.wing, calm());
  const [bx, by, bz, yaw] = [s.at[i * 4]!, s.at[i * 4 + 1]!, s.at[i * 4 + 2]!, s.at[i * 4 + 3]!];
  const own = f.id * 131 + i;
  o.x = bx;
  o.y = by;
  o.z = bz;
  o.yaw = yaw;
  o.up = o.beats = false;
  const t = seconds + hash(own, 1) * 100;
  w.breath = Math.sin(t * 5);
  if (rest) {
    // Fluffed up, head drawn in.
    w.nod = -0.15;
    w.push = -0.5;
    w.breath = 2 + Math.sin(t * 1.6);
    return o;
  }
  const look = (k: number) => (hash(own, k * 7 + 3) - 0.5) * 2.2;
  if (s.kind === 'dam') {
    // In a row on the edge: only the head goes, now and then a wing is stretched.
    const k = Math.floor(t / 2.7);
    w.look = lerp(look(k), look(k + 1), smooth(0.8, 0.92, t / 2.7 - k));
    return o;
  }
  const { walk, hop, high } = birdOf(f.cins);
  const fowl = f.cins === 'tavuk' || f.cins === 'horoz';
  const beat = fowl ? 8 : hop ? 3.4 : 6;
  const k = Math.floor(t / beat);
  const roam = Math.min(s.r * 0.55, fowl ? 1.4 : hop ? 0.5 : 0.7);
  /** Where it has got to after so many errands; never out of the free round place. */
  const goal = (n: number): [number, number] => {
    const a = hash(own, n * 3) * 6.283;
    const r = roam * hash(own, n * 3 + 1);
    let [x, z] = [bx + Math.cos(a) * r, bz + Math.sin(a) * r];
    const d = Math.hypot(x - s.x, z - s.z);
    if (d > s.r) (x = s.x + ((x - s.x) * s.r) / d), (z = s.z + ((z - s.z) * s.r) / d);
    return [x, z];
  };
  const [ax, az] = goal(k);
  const [cx, cz] = goal(k + 1);
  const len = Math.hypot(cx - ax, cz - az);
  const pace = walk * (0.8 + 0.4 * hash(own, 5));
  const dur = Math.min(beat * 0.8, len / pace);
  const q = t - k * beat;
  const f0 = dur > 0 ? clamp(q / dur, 0, 1) : 1;
  o.x = ax + (cx - ax) * f0;
  o.z = az + (cz - az) * f0;
  const go = yawOf(cx - ax, cz - az);
  const [px, pz] = goal(k - 1);
  o.yaw = lerpAngle(yawOf(ax - px, az - pz), go, smooth(0, 0.35, q));
  if (f0 < 1 && len > 0.05) {
    const steps = (f0 * len) / (high * 0.22);
    if (hop) {
      const h = Math.abs(Math.sin(steps * Math.PI * 0.5));
      w.lift = h * high * 0.16;
      w.left = w.right = -0.5 * h;
    } else {
      // The head is thrown forward and then waits for the body: that nodding walk.
      const p = steps * Math.PI;
      w.left = 0.62 * Math.sin(p);
      w.right = -w.left;
      const c = (steps * 1) % 1;
      w.push = (c < 0.3 ? c / 0.3 : 1 - (c - 0.3) / 0.7) * (fowl ? 0.6 : 1) - 0.2;
      w.roll = 0.05 * Math.sin(p);
    }
    return o;
  }
  // On the spot: a few pecks, then a look around.
  const u = q - dur;
  const left = beat - dur;
  const eats = hash(own, k * 11 + 2) < (hop ? 0.7 : 0.75);
  if (eats && u < left * 0.62) {
    const each = hop ? 0.45 : 0.8;
    const c = (u % each) / each;
    w.peck = smooth(0, 0.3, c) * (1 - smooth(0.45, 0.8, c)) * smooth(0, 0.2, u);
  } else {
    const j = Math.floor(u / 1.1);
    w.look = lerp(look(j + k), look(j + 1 + k), smooth(0.75, 0.9, u / 1.1 - j)) * (1 - smooth(left - 0.3, left, u));
    if (f.cins === 'horoz' && hash(own, k * 17) < 0.12) { const c = smooth(0.3, 0.8, u) * (1 - smooth(2.2, 2.8, u)); w.nod = 0.5 * c; w.push = 0.5 * c; w.pitch = 0.2 * c; }
  }
  return o;
}

/** Height and pace of a bird on the wing. */
export interface Way { from: readonly [number, number, number, number]; to: readonly [number, number, number, number]; high: number; wide: number; total: number; /** Seconds it hesitates. */ late: number; seed: number; cins: Kanatli }
const P: [number, number, number] = [0, 0, 0];
function onWay(w: Way, u: number, land: number, o: [number, number, number]): void {
  const k = Math.min(1, w.total / 18);
  const turn = w.seed < 0.5 ? 1 : -1;
  // They keep together: nearly the same circle, each a little beside the other.
  const [a, b, c] = [hash(w.late * 9973, 1) - 0.5, hash(w.late * 9973, 2) - 0.5, hash(w.late * 9973, 3) - 0.5];
  const angle = w.seed * 6.283 + turn * ((9 * u) / Math.max(6, w.wide) + a * 0.45);
  const r = w.wide * (1 + b * 0.22 + 0.08 * Math.sin(u * 0.9 + w.seed * 9));
  const f = clamp(u / land, 0, 1);
  const cx = lerp(w.from[0], w.to[0], f);
  const cz = lerp(w.from[2], w.to[2], f);
  const out = smooth(0.25 * k, 4.2 * k, u);
  const back = smooth(land - 5.6 * k, land - 0.7 * k, u);
  o[0] = lerp(lerp(w.from[0], cx + Math.cos(angle) * r, out), w.to[0], back);
  o[2] = lerp(lerp(w.from[2], cz + Math.sin(angle) * r, out), w.to[2], back);
  const top = w.high + c * 2.2 * k + 0.8 * k * Math.sin(u * 0.7 + a * 5);
  o[1] = lerp(lerp(w.from[1], top, 1 - (1 - smooth(-0.6 * k, 3.4 * k, u)) / (1 - smooth(-0.6 * k, 3.4 * k, 0))), w.to[1], smooth(land - 4.2 * k, land, u));
}
/** `t` seconds after the alarm. */
export function inAir(w: Way, t: number, o: Fly): Fly {
  const bird = birdOf(w.cins);
  const land = w.total - w.late * 2 - 0.4;
  const u = t - w.late;
  const g = Object.assign(o.wing, calm());
  if (u <= 0 || u >= land) {
    const [x, y, z, yaw] = u <= 0 ? w.from : w.to;
    Object.assign(o, { x, y, z, yaw, up: false, beats: false });
    // Ducks before it jumps.
    if (u <= 0) g.pitch = -0.1 * smooth(-0.3, 0, u);
    return o;
  }
  onWay(w, u, land, P);
  const [x, y, z] = P;
  const e = 0.06;
  onWay(w, Math.min(land, u + e), land, P);
  const e1 = Math.max(1e-3, Math.min(land, u + e) - u);
  const [vx, vy, vz] = [(P[0] - x) / e1, (P[1] - y) / e1, (P[2] - z) / e1];
  onWay(w, Math.max(0, u - e), land, P);
  const flat = Math.hypot(vx, vz);
  const [wx, wz] = [(x - P[0]) / Math.min(e, u), (z - P[2]) / Math.min(e, u)];
  const bend = flat > 0.5 ? (vx * wz - vz * wx) / (flat * flat * 0.06 + 1e-6) : 0;
  o.x = x;
  o.y = y;
  o.z = z;
  const head = flat > 0.15 ? yawOf(vx, vz) : u < land / 2 ? w.from[3] : w.to[3];
  o.yaw = lerpAngle(lerpAngle(w.from[3], head, smooth(0, 0.5, u)), w.to[3], smooth(land - 0.5, land, u));
  const flare = smooth(land - 1.5, land - 0.5, u);
  g.open = smooth(0, 0.18, u) * (1 - smooth(land - 0.16, land, u));
  g.pitch = clamp(Math.atan2(vy, Math.max(2, flat)) * 0.7, -0.5, 0.8) * (1 - flare) + 0.75 * flare * (1 - smooth(land - 0.3, land, u));
  g.roll = clamp(-bend * 0.16, -0.7, 0.7) * (1 - flare);
  g.nod = -g.pitch * 0.2;
  g.tuck = smooth(0.15, 0.8, u) * (1 - smooth(land - 1.6, land - 0.9, u));
  g.fan = 1 + 0.9 * Math.max(flare, 1 - smooth(0.4, 1.4, u));
  // Hard work upwards and when landing, in between a few beats and a glide.
  const work = Math.max(1 - smooth(3, 5, u), smooth(land - 4, land - 2, u), smooth(0.35, 0.6, Math.sin(u * 1.1 + w.late * 30) * 0.5 + 0.5) * 0.8);
  const p = u * bird.beat * 6.283 * (0.85 + 0.15 * work) + w.late * 40;
  g.flap = lerp(0.16, Math.sin(p) * bird.wide * 0.85 + 0.12, work);
  g.hand = lerp(-0.05, Math.sin(p - 1.1) * bird.wide * 0.55, work);
  o.up = true;
  o.beats = work > 0.5;
  return o;
}

/** A gull over the river: long wandering ovals, mostly gliding. */
export function glide(q: Glider, along: (p: number[], s: number, o: { x: number; z: number; dx: number; dz: number }) => boolean, floor: number, seconds: number, o: Fly): Fly {
  const spot = { x: 0, z: 0, dx: 0, dz: 1 };
  const at = (t: number): [number, number, number] => {
    // Up the river and down again within some minutes.
    const s = (Math.sin(t * 0.006 * (1 + q.seed * 0.5) + q.seed * 40) * 0.5 + 0.5) * q.len;
    along(q.line, s, spot);
    const a = (t * q.pace) / ((q.a + q.b) / 2) + q.seed * 60;
    const u = Math.cos(a) * q.a;
    const v = Math.sin(a) * q.b * (1 + 0.3 * Math.sin(a * 0.37));
    return [spot.x + spot.dx * u - spot.dz * v, q.high + 2.6 * Math.sin(t * 0.19 + q.seed * 20) + 1.3 * Math.sin(t * 0.43), spot.z + spot.dz * u + spot.dx * v];
  };
  const t = seconds;
  const [x, y, z] = at(t);
  const [x1, y1, z1] = at(t + 0.1);
  const [x0, , z0] = at(t - 0.1);
  const [vx, vz] = [x1 - x, z1 - z];
  const flat = Math.hypot(vx, vz);
  const bend = (vx * (z - z0) - vz * (x - x0)) / (flat * flat + 1e-6);
  const g = Object.assign(o.wing, calm());
  o.x = x;
  o.y = floor + y;
  o.z = z;
  o.yaw = yawOf(vx, vz);
  o.up = true;
  const work = smooth(0.55, 0.8, Math.sin(t * 0.55 + q.seed * 30) * 0.5 + 0.5 + (y1 - y) * 1.5);
  const p = t * birdOf('marti').beat * 6.283 + q.seed * 50;
  o.beats = work > 0.5;
  g.open = 1;
  g.tuck = 1;
  g.flap = lerp(0.2 + 0.03 * Math.sin(t * 1.7), Math.sin(p) * 0.6 + 0.1, work);
  g.hand = lerp(-0.22, Math.sin(p - 1) * 0.4 - 0.1, work);
  g.roll = clamp(-bend * 4, -0.65, 0.65);
  g.pitch = clamp(((y1 - y) / Math.max(0.1, flat)) * 0.8, -0.3, 0.3);
  g.look = 0.35 * Math.sin(t * 0.9 + q.seed * 9);
  g.nod = -0.25;
  return o;
}
