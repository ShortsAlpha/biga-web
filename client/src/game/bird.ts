import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import type { Border } from './border';
import { clamp, ease, inside, lerp, smooth, wrap } from './math';
import type { World } from './worldApi';

/** Where a camera is and looks; pitch 0 is level, negative looks down. Height is over the sea, as everywhere. */
export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; fov: number }
/** A smooth curve through points that never swings beyond them (Fritsch and Carlson); level at both ends if asked. */
export function curve(points: readonly (readonly [number, number])[], from: number | null = null, to: number | null = null): (t: number) => number {
  const n = points.length;
  const d: number[] = [];
  for (let i = 0; i + 1 < n; i++) d.push((points[i + 1]![1] - points[i]![1]) / (points[i + 1]![0] - points[i]![0]));
  const m = points.map((_, i) => (i === 0 ? (from ?? d[0]!) : i === n - 1 ? (to ?? d[n - 2]!) : d[i - 1]! * d[i]! <= 0 ? 0 : (2 * d[i - 1]! * d[i]!) / (d[i - 1]! + d[i]!)));
  return (t) => {
    if (t <= points[0]![0]) return points[0]![1];
    if (t >= points[n - 1]![0]) return points[n - 1]![1];
    let i = 0;
    while (t > points[i + 1]![0]) i++;
    const [x0, y0] = points[i]!;
    const [x1, y1] = points[i + 1]!;
    const w = x1 - x0;
    const u = (t - x0) / w;
    return (2 * u ** 3 - 3 * u * u + 1) * y0 + (u ** 3 - 2 * u * u + u) * w * m[i]! + (3 * u * u - 2 * u ** 3) * y1 + (u ** 3 - u * u) * w * m[i + 1]!;
  };
}

/** Lowest and highest camera on the map, metres over the ground. */
export const LOW = 115;
export const HIGH = 2600;
/** Height at which the map opens, and the one from which one drops into a street. */
const OPEN = 950;
const HOVER = 135;
const UP_S = 1.5;
const DIVE_S = 1.1;
/** So long one waits over the place for its houses, at most. */
const PATIENCE_S = 2.4;
const LENS = 44;
const RAD = Math.PI / 180;
const OPEN_AIR = new Set(['park', 'plaza', 'pitch', 'cemetery']);

// Shares of the way, over shares of the time. Heights are shares of the logarithm: from a street to the clouds every doubling
// takes equally long, only so does it feel like one movement. Read off a recording: second floor after 0.25 s, roofs after 0.45 s.
const RISE = curve([[0, 0], [0.16, 0.2], [0.3, 0.47], [0.45, 0.7], [0.6, 0.86], [0.72, 0.935], [0.86, 0.985], [1, 1]], 0.35, 0);
const FALL = curve([[0, 0], [0.2, 0.035], [0.38, 0.15], [0.55, 0.36], [0.7, 0.6], [0.84, 0.83], [1, 1]], 0, 0.55);

type Mode = 'yok' | 'kalkis' | 'harita' | 'suzul' | 'dalis';
interface Flight { t: number; from: Pose; ground: number }
interface Landing { x: number; z: number; /** Metres from the middle of the street to the player at its right edge. */ side: number; go: () => { x: number; z: number; side?: number } | void; gone: boolean; ready: () => boolean; hold: () => boolean; waited: number; first: number }

/**
 * The town from above: not a picture of it but the town itself, seen by a camera that rises out of the street, can be moved over
 * the roofs, and drops into a street again. While it is `on` it has the game's camera.
 */
export class Bird {
  mode: Mode = 'yok';
  /** The place in the middle of the picture, on the ground; camera height over it; direction, 0 = north up. */
  x = 0;
  z = 0;
  h = OPEN;
  yaw = 0;
  /** Where these are gliding to. */
  private goal = { x: 0, z: 0, h: OPEN, yaw: 0 };
  private glide = { x: 0, z: 0 };
  /** Ground under the middle, smoothed: hills must not shake the picture. */
  private floor = 0;
  /** What the pointer holds while zooming: a point of the ground and the place in the picture it has to stay at. */
  private pin: { x: number; z: number; px: number; py: number } | null = null;
  private held: { x: number; z: number } | null = null;
  private flight: Flight | null = null;
  private landing: Landing | null = null;
  private readonly at: Pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, fov: LENS };
  private readonly keep = { near: 0.12, far: 4000 };
  private readonly ray = new THREE.Vector3();
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');

  constructor(private readonly camera: THREE.PerspectiveCamera, private readonly world: World, private readonly border: Border) {
    this.keep = { near: camera.near, far: camera.far };
  }
  get on(): boolean {
    return this.mode !== 'yok';
  }
  /** How fast the picture rushes by, 0..1. */
  get rush(): number {
    const f = this.flight;
    if (!f || (this.mode !== 'kalkis' && this.mode !== 'dalis')) return 0;
    return smooth(0.06, 0.3, f.t) * (1 - smooth(0.62, 0.95, f.t));
  }
  /** How much of the map is there, 0..1: for its names and for what is drawn differently from above. */
  get share(): number {
    return this.mode === 'harita' ? 1 : this.mode === 'kalkis' ? smooth(0.55, 1, this.flight!.t) : this.mode === 'suzul' ? 1 : 0;
  }
  /** What the picture is about at the moment, and how high the camera is over it. */
  get middle(): { x: number; z: number; h: number } {
    const l = this.landing ?? this;
    return { x: l.x, z: l.z, h: Math.max(1, this.camera.position.y - this.floor) };
  }

  /** Out of the street, from wherever the camera is now. */
  rise(over: { x: number; z: number }): void {
    const from = this.pose();
    Object.assign(this, { x: over.x, z: over.z, h: OPEN, yaw: 0 });
    this.goal = { x: over.x, z: over.z, h: OPEN, yaw: 0 };
    this.glide = { x: 0, z: 0 };
    this.pin = this.held = this.landing = null;
    this.floor = this.world.groundAt(over.x, over.z);
    this.flight = { t: 0, from, ground: this.world.groundAt(from.x, from.z, from.y) };
    this.mode = 'kalkis';
  }
  /**
   * Down to a place: over it first, then between the roofs into the street. `go` puts the player there, once the way down has
   * begun, and says where he really stands; `ready` says whether his street is there; while `hold` is true one keeps gliding.
   */
  land(x: number, z: number, go: Landing['go'], ready: () => boolean, hold: () => boolean = () => false, from: Pose = this.pose()): void {
    this.flight = { t: 0, from, ground: this.world.groundAt(from.x, from.z) };
    const h = Math.max(20, from.y - this.flight.ground);
    const far = Math.hypot(from.x - x, from.z - z) / h;
    this.landing = { x, z, side: 1.5, go, gone: false, ready, hold, waited: 0, first: clamp(0.55 + 0.27 * Math.abs(Math.log2(h / HOVER)) + 0.1 * far, 0.6, 1.7) };
    this.pin = this.held = null;
    this.floor = this.flight.ground;
    this.mode = 'suzul';
  }
  /** On the way down for good. */
  get committed(): boolean {
    return this.mode === 'dalis' || (this.mode === 'suzul' && !!this.landing?.gone);
  }
  /** A second click right after the first means something else. */
  stay(): boolean {
    const l = this.landing;
    if (this.mode !== 'suzul' || !l || l.gone) return false;
    this.landing = this.flight = null;
    this.mode = 'harita';
    return true;
  }
  end(): void {
    this.mode = 'yok';
    this.flight = this.landing = null;
    this.camera.near = this.keep.near;
    this.camera.far = this.keep.far;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- moving over the town

  /** The point of the ground under a place in the picture (-1..1, up is +). */
  under(px: number, py: number): { x: number; z: number } {
    const c = this.camera;
    this.ray.set(px, py, 0.5).unproject(c).sub(c.position).normalize();
    // Above the horizon there is no ground; far away is far enough.
    const s = this.ray.y < -0.02 ? (this.floor - c.position.y) / this.ray.y : (c.position.y - this.floor) * 20;
    return { x: c.position.x + this.ray.x * s, z: c.position.z + this.ray.z * s };
  }
  grab(px: number, py: number): void {
    if (this.mode !== 'harita') return;
    this.held = this.under(px, py);
    this.pin = null;
    this.glide = { x: 0, z: 0 };
    Object.assign(this.goal, { x: this.x, z: this.z });
  }
  /** What was grabbed stays under the pointer. */
  drag(px: number, py: number, dt: number): void {
    if (!this.held || this.mode !== 'harita') return;
    const p = this.under(px, py);
    const [dx, dz] = [this.held.x - p.x, this.held.z - p.z];
    this.shift(dx, dz);
    this.place();
    const s = clamp(dt, 0.004, 0.1);
    const k = ease(18, s);
    this.glide.x += (dx / s - this.glide.x) * k;
    this.glide.z += (dz / s - this.glide.z) * k;
  }
  /** `idle`: seconds since the pointer last moved; whoever stops before letting go wants to stay. */
  release(idle = 0): void {
    this.held = null;
    if (idle > 0.08) this.glide = { x: 0, z: 0 };
  }
  /** Steps of the wheel; + is away. */
  zoom(steps: number, px = 0, py = 0): void {
    if (this.mode !== 'harita') return;
    this.goal.h = clamp(this.goal.h * 1.24 ** steps, LOW, HIGH);
    this.pin = { ...this.under(px, py), px, py };
    this.glide = { x: 0, z: 0 };
  }
  turn(by: number): void {
    if (this.mode !== 'harita') return;
    this.goal.yaw = wrap(this.goal.yaw + by);
    this.pin = null;
  }
  north(): void {
    this.goal.yaw = 0;
  }
  /** Keys: right and up in the picture, -1..1. */
  pan(right: number, up: number, dt: number): void {
    if (this.mode !== 'harita' || (!right && !up)) return;
    const v = this.h * 0.95;
    const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    const k = ease(9, dt);
    this.glide.x += ((c * right - s * up) * v - this.glide.x) * k;
    this.glide.z += ((-s * right - c * up) * v - this.glide.z) * k;
  }
  /** To a place found by its name. */
  show(x: number, z: number, h = 330): void {
    if (this.mode !== 'harita') return;
    this.pin = null;
    this.glide = { x: 0, z: 0 };
    Object.assign(this.goal, { x, z, h: Math.min(this.goal.h, h) });
  }
  private shift(dx: number, dz: number): void {
    this.x += dx;
    this.z += dz;
    this.goal.x += dx;
    this.goal.z += dz;
  }
  /** The middle stays inside the play area, and from very high so far inside that the picture does not end beyond the town's data. */
  private bound(o: { x: number; z: number; h: number }): void {
    const b = this.world.data?.meta.bounds;
    if (b) {
      const side = o.h * 0.56 * this.camera.aspect;
      const [w, e, n, s] = [b.minX + side, b.maxX - side, b.minZ + o.h * 0.66, b.maxZ - o.h * 0.25];
      o.x = w < e ? clamp(o.x, w, e) : (w + e) / 2;
      o.z = n < s ? clamp(o.z, n, s) : (n + s) / 2;
    }
    for (let i = 0; i < 3; i++) {
      const b = this.border.at(o.x, o.z);
      if (b.d >= 0) return;
      o.x += b.nx * (0.5 - b.d);
      o.z += b.nz * (0.5 - b.d);
    }
  }

  // ---------------------------------------------------------------- frames

  /** Sets the camera. `street`: where the game's own camera is in this frame, for the end of the way down. True while it has it. */
  update(dt: number, street: Pose): boolean {
    if (this.mode === 'yok') return false;
    // A long frame (the first detail arriving) must not swallow a part of the flight.
    const step = Math.min(dt, 0.034);
    if (this.mode === 'harita') this.browse(dt);
    else if (this.mode === 'kalkis') {
      const f = this.flight!;
      f.t = Math.min(1, f.t + step / UP_S);
      const u = f.t;
      const to = this.map();
      const [ha, hb] = [Math.max(1, f.from.y - f.ground), to.y - this.floor];
      const h = Math.exp(lerp(Math.log(ha), Math.log(hb), RISE(u)));
      const b = clamp((h - ha) / Math.max(1, hb - ha), 0, 1) ** 1.12;
      // The horizon stays in the picture until one is high up, then the look tips over.
      const level = lerp(f.from.pitch, -8 * RAD, smooth(0, 0.24, u));
      const pitch = lerp(lerp(level, -19 * RAD, smooth(0.28, 0.62, u)), to.pitch, smooth(0.47, 0.93, u) ** 1.1);
      this.put({ x: lerp(f.from.x, to.x, b), y: lerp(f.ground, this.floor, b) + h, z: lerp(f.from.z, to.z, b), yaw: f.from.yaw + wrap(to.yaw - f.from.yaw) * smooth(0.12, 0.92, u), pitch, fov: lerp(f.from.fov, to.fov, smooth(0.1, 0.9, u)) });
      if (u >= 1) (this.mode = 'harita'), (this.flight = null);
    } else if (this.mode === 'suzul') this.approach(dt, step, street);
    else {
      const f = this.flight!;
      f.t = Math.min(1, f.t + step / DIVE_S);
      const u = f.t;
      const [ha, hb] = [Math.max(1, f.from.y - f.ground), Math.max(0.6, street.y - f.ground)];
      const h = Math.exp(lerp(Math.log(ha), Math.log(hb), FALL(u)));
      // In along the street from behind, so that one comes down between the houses and not through them.
      const back = 0.62 * Math.max(0, h - hb);
      // Down the middle of the street; the player stands at its right edge.
      const side = this.landing!.side * smooth(0.6, 5, h - hb);
      const [s, c] = [Math.sin(street.yaw), Math.cos(street.yaw)];
      const [px, pz] = [street.x + s * back - c * side, street.z + c * back + s * side];
      const w = smooth(0, 0.6, u);
      const pitch = lerp(lerp(f.from.pitch, -13 * RAD, smooth(0.05, 0.62, u)), street.pitch, smooth(0.6, 1, u));
      this.put({ x: lerp(f.from.x, px, w), y: f.ground + h, z: lerp(f.from.z, pz, w), yaw: f.from.yaw + wrap(street.yaw - f.from.yaw) * smooth(0, 0.72, u), pitch, fov: lerp(f.from.fov, street.fov, smooth(0.2, 1, u)) });
      if (u >= 1) this.end();
    }
    return true;
  }
  private approach(dt: number, step: number, street: Pose): void {
    const f = this.flight!;
    const l = this.landing!;
    f.t += step;
    // Decided a moment later, so that a second click can take the first one back.
    if (!l.gone && f.t > 0.26) (l.gone = true), Object.assign(l, l.go() ?? {});
    const u = clamp(f.t / l.first, 0, 1);
    const k = u * u * (3 - 2 * u);
    const late = Math.max(0, f.t - l.first * 0.85);
    const ground = this.world.groundAt(l.x, l.z);
    const ha = Math.max(1, f.from.y - f.ground);
    // Arrived and still waiting: one goes on sinking a little, it looks like the end of the movement.
    const hover = HOVER * (0.86 + 0.14 * Math.exp(-late * 0.55));
    const h = Math.exp(lerp(Math.log(ha), Math.log(hover), k));
    const yaw = f.from.yaw + wrap((l.gone ? street.yaw : f.from.yaw) - f.from.yaw) * 0.22 * smooth(0.45, 1, u);
    const pitch = lerp(f.from.pitch, -57 * RAD, k);
    const back = hover / Math.tan(57 * RAD) - Math.min(late, 5) * 3;
    this.put({ x: lerp(f.from.x, l.x + Math.sin(yaw) * back, k), y: lerp(f.ground, ground, k) + h, z: lerp(f.from.z, l.z + Math.cos(yaw) * back, k), yaw, pitch, fov: lerp(f.from.fov, LENS, k) });
    if (u < 1) return;
    l.waited += dt;
    if (l.hold() || (!l.ready() && l.waited < PATIENCE_S)) return;
    this.flight = { t: 0, from: this.pose(), ground };
    this.mode = 'dalis';
  }
  private browse(dt: number): void {
    if (!this.held) {
      if (Math.abs(this.glide.x) + Math.abs(this.glide.z) > this.h * 0.002) this.shift(this.glide.x * dt, this.glide.z * dt);
      const k = Math.exp(-4.2 * dt);
      this.glide.x *= k;
      this.glide.z *= k;
    }
    this.bound(this.goal);
    this.bound(this);
    const k = ease(7.5, dt);
    this.h = Math.exp(lerp(Math.log(this.h), Math.log(this.goal.h), k));
    this.yaw = wrap(this.yaw + wrap(this.goal.yaw - this.yaw) * ease(8, dt));
    if (!this.held) {
      const s = ease(5, dt);
      this.x += (this.goal.x - this.x) * s;
      this.z += (this.goal.z - this.z) * s;
    }
    this.floor += (this.world.groundAt(this.x, this.z) - this.floor) * ease(3, dt);
    this.place();
    if (this.pin) {
      const p = this.under(this.pin.px, this.pin.py);
      this.shift(this.pin.x - p.x, this.pin.z - p.z);
      this.place();
      if (Math.abs(Math.log(this.h / this.goal.h)) < 0.002) this.pin = null;
    }
  }
  private place(): void {
    this.put(this.map());
  }
  /** The map's own view of the middle: tilted, a little flatter close to the roofs. */
  private map(): Pose {
    const s = clamp(Math.log(this.h / LOW) / Math.log(HIGH / LOW), 0, 1);
    const down = lerp(54, 66, smooth(0, 0.75, s)) * RAD;
    const back = this.h / Math.tan(down);
    return { x: this.x + Math.sin(this.yaw) * back, y: this.floor + this.h, z: this.z + Math.cos(this.yaw) * back, yaw: this.yaw, pitch: -down, fov: LENS };
  }
  /** Where the camera is at the moment, whoever has put it there. */
  pose(): Pose {
    const c = this.camera;
    this.euler.setFromQuaternion(c.quaternion);
    return { x: c.position.x, y: c.position.y, z: c.position.z, yaw: this.euler.y, pitch: this.euler.x, fov: c.fov };
  }
  private put(p: Pose): void {
    Object.assign(this.at, p);
    const c = this.camera;
    const h = p.y - this.floor;
    c.position.set(p.x, p.y, p.z);
    c.quaternion.setFromEuler(this.euler.set(p.pitch, p.yaw, 0));
    // From high up nothing is close: more depth for the marks on the streets, and room for the hills behind the town.
    c.near = clamp(h * 0.03, this.keep.near, 12);
    c.far = clamp(h * 6, this.keep.far, 12_000);
    c.fov = p.fov;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }
}

/**
 * The nearest street with its direction: from a click on a roof one lands beside the house, not on it. Whoever points into a park or
 * onto a square wants to stand there. `yaw`: the way one would rather look.
 */
export function streetNear(d: WorldData, x: number, z: number, yaw: number, reach = d.areas?.some((a) => OPEN_AIR.has(a.kind) && inside(a.p, x, z)) ? 6 : 220): { x: number; z: number; yaw: number; side: number } | null {
  let best = reach;
  let to: { x: number; z: number; yaw: number; side: number } | null = null;
  for (const r of d.roads) {
    // Paths without a name are often stairs and back yards.
    if (!r.car && !r.name) continue;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const [ax, az] = [r.p[i]!, r.p[i + 1]!];
      const [dx, dz] = [r.p[i + 2]! - ax, r.p[i + 3]! - az];
      const l = Math.hypot(dx, dz);
      if (l < 0.5) continue;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (l * l), 0, 1);
      const [px, pz] = [ax + dx * t, az + dz * t];
      const gap = Math.max(0, Math.hypot(x - px, z - pz) - r.w / 2) + (r.car ? 0 : 1);
      if (gap >= best) continue;
      best = gap;
      const along = Math.atan2(-dx, -dz);
      const way = Math.cos(along - yaw) >= 0 ? 1 : -1;
      // On the pavement at the right hand, on a footpath in its middle.
      const off = r.car ? (r.w / 2 + 0.8) * way : 0;
      to = { x: px - (dz / l) * off, z: pz + (dx / l) * off, yaw: way > 0 ? along : wrap(along + Math.PI), side: Math.abs(off) };
    }
  }
  return to;
}
