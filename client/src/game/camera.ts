import * as THREE from 'three';
import { clamp, ease, lerp, lerpAngle, smooth, wrap } from './math';
import type { World } from './worldApi';
import type { Input } from './input';
import { goz } from '../telefon/goz';

export type View = 'yakin' | 'uzak' | 'on';
const VIEWS: View[] = ['yakin', 'uzak', 'on'];

export interface Followed {
  x: number;
  y: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  /** Null on foot, else the size of the vehicle and the driver's eye. */
  /** Height of the pivot over the feet; lower for somebody who sits. */
  up?: number;
  car: { length: number; height: number; eye: [number, number, number]; pitch: number; roll: number } | null;
}

/** Third person behind a walker or a car. The mouse turns it; behind a car it finds its way back by itself. */
export class Rig {
  yaw = 0;
  pitch = -0.12;
  view: View = 'yakin';
  sensitivity = 1;
  private dist = 4;
  private zoom = 1;
  private idle = 9;
  private shake = 0;
  private time = 0;
  private height = 0;
  private readonly from = new THREE.Vector3();
  private readonly to = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private first = true;
  /** 0 in the street, 1 inside a building. */
  private room = 0;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  next(): View {
    this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length]!;
    return this.view;
  }
  jolt(v: number): void {
    this.shake = Math.min(1, Math.max(this.shake, v));
  }
  /** After a jump to another place: no gliding across the town. */
  cut(yaw: number): void {
    this.yaw = yaw;
    this.pitch = -0.12;
    this.first = true;
    this.idle = 9;
  }

  update(dt: number, t: Followed, input: Input, world: World): void {
    this.time += dt;
    const turn = 0.0023 * this.sensitivity;
    if (input.mouseX || input.mouseY || input.bakiyor) this.idle = 0;
    else this.idle += dt;
    this.yaw = wrap(this.yaw - input.mouseX * turn);
    this.pitch = clamp(this.pitch - input.mouseY * turn, -1.25, 0.75);
    if (input.wheel) this.zoom = clamp(this.zoom * 1.12 ** input.wheel, 0.55, 2.2);
    const speed = Math.hypot(t.vx, t.vz);

    if (t.car && this.view === 'on') {
      // Through the windscreen, looking where the car does plus what the mouse adds.
      const free = wrap(this.yaw - t.yaw);
      if (this.idle > 1.2 && speed > 2) this.yaw = wrap(t.yaw + free * (1 - ease(4, dt)));
      else this.yaw = wrap(t.yaw + clamp(free, -2.2, 2.2));
      if (this.idle > 1.2 && speed > 2) this.pitch += (-0.05 - this.pitch) * ease(3, dt);
      const [ex, ey, ez] = t.car.eye;
      const s = Math.sin(t.yaw);
      const c = Math.cos(t.yaw);
      this.camera.position.set(t.x + ex * c + ez * s, t.y + ey, t.z - ex * s + ez * c);
      this.look(lerp(68, 82, smooth(8, 42, speed)), dt, t.car.pitch, t.car.roll, 0.05);
      this.first = true;
      return;
    }

    let want: number;
    if (t.car) {
      // Behind the direction of travel rather than of the nose: in a slide one sees the car from the side.
      const forward = -Math.sin(t.yaw) * t.vx - Math.cos(t.yaw) * t.vz;
      const travel = speed > 3 && forward > 0 ? lerpAngle(t.yaw, Math.atan2(-t.vx, -t.vz), 0.45) : t.yaw;
      if (this.idle > 1.1 && speed > 1.2) {
        const rate = lerp(1.2, 3.6, smooth(1, 14, speed)) * smooth(1.1, 2, this.idle);
        this.yaw = wrap(lerpAngle(this.yaw, travel, ease(rate, dt)));
        this.pitch += (-0.16 - this.pitch) * ease(rate * 0.6, dt);
      }
      want = (t.car.length * 0.78 + 2.1 + t.car.height * 0.5) * (this.view === 'uzak' ? 1.5 : 1) + smooth(4, 40, speed) * 2;
    } else {
      // Inside a shop there is no room for the usual distance.
      this.room += ((world.indoors?.(t.x, t.z, t.y) ? 1 : 0) - this.room) * ease(4, dt);
      want = lerp(this.view === 'uzak' ? 5.4 : 3.3, 1.85, this.room);
    }
    want *= this.zoom;

    // Pivot over the head or roof; its height glides, so that steps and kerbs do not shake the picture.
    this.height = this.first ? t.y : Math.abs(this.height - t.y) > 4 ? t.y : lerp(this.height, t.y, ease(13, dt));
    const side = t.car ? 0 : 0.38 * Math.min(1, this.zoom);
    const up = t.car ? t.car.height * 0.82 + 0.25 : (t.up ?? 1.52);
    this.from.set(t.x, this.height + up, t.z);
    if (side) {
      this.to.set(t.x + Math.cos(this.yaw) * (side + 0.25), this.from.y, t.z - Math.sin(this.yaw) * (side + 0.25));
      const room = clamp(world.clearance(this.from, this.to), 0, 1) * (side + 0.25) - 0.25;
      this.from.addScaledVector(this.dir.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), clamp(room, 0, side));
    }
    const cp = Math.cos(this.pitch);
    this.dir.set(Math.sin(this.yaw) * cp, -Math.sin(this.pitch), Math.cos(this.yaw) * cp);

    // Looks for the wall a bit further back than the camera goes and stays that much in front of it.
    const pad = 0.35;
    this.to.copy(this.from).addScaledVector(this.dir, want + pad);
    let room = clamp(world.clearance(this.from, this.to), 0, 1) * (want + pad) - pad;
    // The corners of the picture must not cut into a wall beside it either.
    for (const s of [-1, 1]) {
      this.to.copy(this.from).addScaledVector(this.dir, want + pad);
      this.to.x += Math.cos(this.yaw) * s * 0.3;
      this.to.z -= Math.sin(this.yaw) * s * 0.3;
      room = Math.min(room, clamp(world.clearance(this.from, this.to), 0, 1) * (want + pad) - pad);
    }
    room = clamp(room, t.car ? 1.2 : 0.35, want);
    // In at once, out slowly.
    this.dist = this.first || room < this.dist ? room : lerp(this.dist, room, ease(3.2, dt));
    const p = this.camera.position.copy(this.from).addScaledVector(this.dir, this.dist);
    const floor = world.groundAt(p.x, p.z, p.y + 0.4) + 0.28;
    if (p.y < floor) p.y = floor;
    this.first = false;
    this.look(t.car ? lerp(58, 77, smooth(6, 42, speed)) : lerp(lerp(60, 66, smooth(3, 6.5, speed)), 70, this.room), dt, 0, 0, t.car ? smooth(24, 45, speed) * 0.012 : 0);
  }
  /** Whether the camera is so close that one's own body would fill the picture. */
  get tight(): boolean {
    return this.dist < 0.8 && !this.first;
  }

  private look(fov: number, dt: number, pitch: number, roll: number, rumble: number): void {
    this.shake *= Math.exp(-5 * dt);
    const s = this.shake * 0.035 + rumble * 0.12;
    const n = (f: number) => Math.sin(this.time * f) * 0.6 + Math.sin(this.time * f * 1.73 + 1.3) * 0.4;
    this.camera.rotation.set(this.pitch + pitch + n(47) * s, this.yaw + n(39) * s * 0.7, roll + n(31) * s * 0.5, 'YXZ');
    const next = lerp(this.camera.fov, goz(fov, this.camera.aspect), ease(5, dt));
    if (Math.abs(next - this.camera.fov) > 0.005) {
      this.camera.fov = next;
      this.camera.updateProjectionMatrix();
    }
  }
}
