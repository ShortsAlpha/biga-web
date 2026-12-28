import type { Pose } from './bird';
import { clamp, ease, lerp, wrap } from './math';

export interface Point { x: number; y: number; z: number }
/** What the camera must know of the town. `clearance`: share of the way from a to b that is free, 0..1. */
export interface Space { groundAt(x: number, z: number, y?: number): number; clearance(a: Point, b: Point): number }

/** Metres from the person the camera may go, and how high over the person's head. */
export const REACH = 14;
export const UP = 9;
const FAR = 9;
const NEAR = 0.7;
/** Room left between the camera and a wall. */
const PAD = 0.32;
const FLOOR = 0.25;
const LENS = { figure: 48, town: 58 };

/**
 * The camera of the photo mode. With the person in the picture it moves around him; without him it is in one's own hands and
 * goes where one wants, a few steps away at most. Never through a wall, never into the ground.
 */
export class PhotoCam {
  yaw: number;
  pitch: number;
  /** Metres from the person, when he is in the picture. */
  dist: number;
  figure = true;
  /** Time of day in the picture; null is the real one. Only on this screen. */
  hour: number | null = null;
  /** Size of the preview in CSS pixels; the town is drawn no larger than that. */
  frame: { w: number; h: number } | null = null;
  private shift = { side: 0, up: 0 };
  private eye: Point;
  private fov: number;
  private shown = 0;
  private readonly at: Pose;

  constructor(private readonly space: Space, from: Pose, /** Length of the car or bus he sits in, m; 0 on foot. */ private readonly car = 0) {
    this.at = { ...from };
    this.eye = { x: from.x, y: from.y, z: from.z };
    this.yaw = from.yaw;
    this.pitch = clamp(from.pitch, -0.5, 0.2);
    this.fov = from.fov;
    this.dist = car ? car * 1.15 + 2.6 : 3.7;
  }
  /** Turns, in radians: + is left and up. */
  look(left: number, up: number): void {
    this.yaw = wrap(this.yaw + left);
    this.pitch = clamp(this.pitch + up, this.figure ? -1.2 : -1.35, this.figure ? 0.55 : 1.35);
  }
  /** Metres to the right, up and ahead in the picture. */
  move(right: number, up: number, ahead: number, who: Point): void {
    if (this.figure) {
      this.shift.side = clamp(this.shift.side + right, -2.2, 2.2);
      this.shift.up = clamp(this.shift.up + up, -1.2, 1.6);
      this.dist = this.within(this.dist - ahead);
      return;
    }
    const [s, c] = [Math.sin(this.yaw), Math.cos(this.yaw)];
    // First as asked, then along the wall in the way.
    const [dx, dz] = [c * right - s * ahead, -s * right - c * ahead];
    this.go(dx, 0, dz, who) || this.go(dx, 0, 0, who) || this.go(0, 0, dz, who);
    if (up) this.go(0, up, 0, who);
  }
  /** Steps of the wheel or of two fingers; + is away. */
  zoom(steps: number, who: Point): void {
    if (this.figure) this.dist = this.within(this.dist * 1.13 ** steps);
    else this.move(0, 0, clamp(-steps * 0.55, -1.5, 1.5), who);
  }
  /** Takes the person into the picture or out of it. */
  show(on: boolean): void {
    if (on === this.figure) return;
    this.figure = on;
    this.shift = { side: 0, up: 0 };
    if (!on) this.eye = { x: this.at.x, y: this.at.y, z: this.at.z };
    else this.shown = 0;
  }
  private within(d: number): number {
    return this.car ? clamp(d, this.car * 0.55 + 0.5, this.car * 1.6 + 10) : clamp(d, NEAR, FAR);
  }
  private go(dx: number, dy: number, dz: number, who: Point): boolean {
    const l = Math.hypot(dx, dy, dz);
    if (l < 1e-6) return false;
    const e = this.eye;
    const k = (l + PAD) / l;
    if (this.space.clearance(e, { x: e.x + dx * k, y: e.y + dy * k, z: e.z + dz * k }) < 1) return false;
    this.eye = this.held({ x: e.x + dx, y: e.y + dy, z: e.z + dz }, who);
    return true;
  }
  /** Not farther than one may go. The way back leads over ground that was free before. */
  private held(p: Point, who: Point): Point {
    const far = Math.hypot(p.x - who.x, p.z - who.z);
    const k = far > REACH ? REACH / far : 1;
    const [x, z] = [who.x + (p.x - who.x) * k, who.z + (p.z - who.z) * k];
    return { x, y: clamp(p.y, this.space.groundAt(x, z, p.y) + FLOOR, who.y + UP), z };
  }

  /** Once a frame. `who`: the head of the person, or the middle of his car. */
  update(dt: number, who: Point): Pose {
    const [s, c, cp] = [Math.sin(this.yaw), Math.cos(this.yaw), Math.cos(this.pitch)];
    let p: Point;
    if (this.figure) {
      // The middle of the picture moves sideways only as far as there is air.
      const over = { x: who.x + c * this.shift.side, y: who.y + this.shift.up, z: who.z - s * this.shift.side };
      const free = this.space.clearance(who, over);
      const m = { x: lerp(who.x, over.x, free * 0.92), y: lerp(who.y, over.y, free * 0.92), z: lerp(who.z, over.z, free * 0.92) };
      const want = this.dist + PAD;
      let room = want;
      for (const side of [0, -0.28, 0.28]) {
        const to = { x: m.x + s * cp * want + c * side, y: m.y - Math.sin(this.pitch) * want, z: m.z + c * cp * want - s * side };
        room = Math.min(room, this.space.clearance(m, to) * want);
      }
      room = clamp(room - PAD, 0.35, this.dist);
      // In at once, out slowly.
      this.shown = !this.shown || room < this.shown ? room : lerp(this.shown, room, ease(7, dt));
      p = { x: m.x + s * cp * this.shown, y: m.y - Math.sin(this.pitch) * this.shown, z: m.z + c * cp * this.shown };
      p.y = Math.max(p.y, this.space.groundAt(p.x, p.z, p.y + 0.4) + FLOOR);
      this.eye = p;
    } else p = this.eye = this.held(this.eye, who);
    this.fov = lerp(this.fov, this.figure ? LENS.figure : LENS.town, ease(6, dt));
    return Object.assign(this.at, p, { yaw: this.yaw, pitch: this.pitch, fov: this.fov });
  }
}
