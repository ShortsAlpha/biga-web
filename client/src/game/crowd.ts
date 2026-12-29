import * as THREE from 'three';
import { Arrivals } from './arrive';
import { CrowdMesh } from './crowdMesh';
import type { AtWheel } from './drivers';
import { ease, lerpAngle, yawOf } from './math';
import { stride, type Look } from './models/human';
import { strollerAt, type Folk, type People } from './people';
import { SQUARE, square } from './quarter';
import { sidestep, walls, type Step, type Threat } from './sidestep';
import { kerb } from './traffic';
import type { World } from './worldApi';
import { TEL } from '../telefon/butce';

/** Somebody one can see, for talking. */
export interface Seen { id: object; x: number; y: number; z: number; look: Look; /** Just jumped out of the way of a car. */ fled: boolean; d: number }

/** As far as scooters themselves are drawn, m: further away than people on foot, or they would drive alone. */
const SCOOTERS = 285;

/** Shows the passers-by around the camera and lets them step out of the way. Where they walk is decided in people.ts. */
export class Crowd {
  readonly group = new THREE.Group();
  /** On the lightest phones the riders of the motorcycles are the only ones; the simple figure does for them. */
  private readonly near: CrowdMesh;
  private readonly far: CrowdMesh;
  private readonly arrive: Arrivals<object> | null;
  /** How far somebody has stepped aside; only while he is close to a car or a player. */
  private readonly aside = new Map<object, { step: Step; yaw: number; /** Where he is about to stand. */ x: number; z: number }>();
  private readonly f: Folk = { x: 0, z: 0, yaw: 0, v: 0 };
  private readonly g: Folk = { x: 0, z: 0, yaw: 0, v: 0 };
  private readonly heights = new WeakMap<object, { x: number; z: number; y: number }>();
  range = 75;
  /** Everybody within 30 m of the camera, also behind it. */
  seen: Seen[] = [];
  /** The same a frame ago, complete while the new one is being made. */
  private seen0: Seen[] = [];
  private fleeing = new Set<object>();
  /** People this class does not know, near a place. */
  others: (x: number, z: number) => readonly { x: number; z: number }[] = () => [];
  /** People who drive in the traffic, on scooters and behind clear windows: the game says where. */
  riders: (add: (x: number, y: number, z: number, yaw: number, look: Look, clip: AtWheel) => void) => void = () => {};
  private readonly kerb: NonNullable<World['kerb']>;
  get counts() {
    return { strollers: this.people.strollers.length, seen: this.near.mesh.count + this.far.mesh.count };
  }
  /** `shapes`: bodies made elsewhere already, on phones, where somebody walks by then (arrive.ts). */
  constructor(private readonly people: People, private readonly world: World, shapes?: { near: THREE.BufferGeometry; far: THREE.BufferGeometry }) {
    this.near = new CrowdMesh(26, !TEL.on || TEL.insan, shapes?.near);
    this.far = new CrowdMesh(130, false, shapes?.far);
    this.arrive = shapes ? new Arrivals() : null;
    this.group.add(this.near.mesh, this.far.mesh);
    this.kerb = world.kerb ?? kerb(world.data);
  }

  /** The passers-by near a place, where they are and where they are making way to. */
  beside(x: number, z: number, not?: object): { x: number; z: number }[] {
    const close = (q: { x: number; z: number }) => Math.abs(q.x - x) < 5 && Math.abs(q.z - z) < 5;
    const out: { x: number; z: number }[] = this.seen0.filter((q) => q.id !== not && close(q));
    for (const [who, a] of this.aside) if (who !== not && close(a)) out.push(a);
    return out;
  }

  update(dt: number, seconds: number, night: boolean, cam: THREE.Vector3, look: THREE.Vector3, threats: Threat[]): void {
    this.near.begin();
    this.far.begin();
    const seen = new Set<object>();
    const fleeing = new Set<object>();
    this.seen0 = this.seen;
    this.seen = [];
    const show = (who: object, x: number, z: number, yaw: number, v: number, clock: number, l: Parameters<CrowdMesh['add']>[4], ahead: (t: number, out: { x: number; z: number }) => void) => {
      const dx = x - cam.x;
      const dz = z - cam.z;
      const d = Math.hypot(dx, dz);
      const hidden = d < 0.85 || (d > 8 && dx * look.x + dz * look.z < -4);
      if (d > this.range || (hidden && d > 30) || this.arrive?.hold(who, d, dx * look.x + dz * look.z > d * 0.5)) return;
      const old = this.aside.get(who);
      const [vx, vz] = [-Math.sin(yaw) * v, -Math.cos(yaw) * v];
      const floor = this.heights.get(who)?.y ?? 0;
      const step = sidestep(old?.step ?? null, x, z, vx, vz, dt, threats, walls(x, z, (px, pz) => this.world.collide(px, pz, 0.25, floor)), {
        kerb: (px, pz) => this.kerb(px, pz, floor),
        others: (px, pz) => [...this.beside(px, pz, who), ...this.others(px, pz)],
        ahead,
      });
      if (step) {
        seen.add(who);
        const [tx, tz] = [x + step.lx + step.nx * step.want, z + step.lz + step.nz * step.want];
        x += step.x;
        z += step.z;
        // He looks where he goes, not only where he wanted to go.
        const [ax, az] = [vx + step.nx * step.s, vz + step.nz * step.s];
        const pace = Math.hypot(ax, az);
        yaw = lerpAngle(old?.yaw ?? yaw, pace > 0.5 ? yawOf(ax, az) : yaw, ease(9, dt));
        if (old) (old.yaw = yaw), (old.x = tx), (old.z = tz);
        else this.aside.set(who, { step, yaw, x: tx, z: tz });
        v = pace > 0.25 ? pace : 0;
      }
      const busy = !!step?.car && step.hold > 0;
      const y = this.height(who, x, z, d < 25);
      if (d < 30) {
        if (busy) fleeing.add(who);
        this.seen.push({ id: who, x, y, z, look: l, fled: busy && !this.fleeing.has(who), d });
      }
      if (hidden) return;
      const clip = v > 2 ? 'kos' : v > 0 ? 'yuru' : 'dur';
      const phase = v > 2 ? clock / 0.6 : v > 0 ? (clock * v) / stride(v) : clock / 10.47;
      (d < 13 ? this.near : this.far).add(x, y, z, yaw, l, clip, phase);
    };
    // First of all, so that a crowd never leaves a scooter or a car without its driver.
    this.riders((x, y, z, yaw, l, clip) => {
      const d = Math.hypot(x - cam.x, z - cam.z);
      if (d < SCOOTERS && (d < 8 || (x - cam.x) * look.x + (z - cam.z) * look.z > -4)) (d < (clip === 'sur' ? 4 : 13) ? this.near : this.far).add(x, y, z, yaw, l, clip, 0);
    });
    this.arrive?.begin(seconds, cam.x, cam.z);
    const cx = Math.floor(cam.x / SQUARE);
    const cz = Math.floor(cam.z / SQUARE);
    const done = new Set<object>();
    const reach = Math.ceil(this.range / SQUARE);
    for (let i = -reach; i <= reach; i++)
      for (let j = -reach; j <= reach; j++)
        for (const s of this.people.grid.get(square((cx + i + 0.5) * SQUARE, (cz + j + 0.5) * SQUARE)) ?? []) {
          if (done.has(s) || (night && !s.night)) continue;
          done.add(s);
          strollerAt(s, seconds, this.f);
          show(s, this.f.x, this.f.z, this.f.yaw, this.f.v, seconds + s.phase, s.look, (t, out) => {
            strollerAt(s, seconds + t, this.g);
            out.x = this.g.x;
            out.z = this.g.z;
          });
        }
    this.arrive?.end();
    for (const k of this.aside.keys()) if (!seen.has(k)) this.aside.delete(k);
    this.fleeing = fleeing;
    this.near.end();
    this.far.end();
  }

  /** The ground is only asked again after half a metre; far away that is not visible. */
  private height(who: object, x: number, z: number, exact: boolean): number {
    let h = this.heights.get(who);
    if (!h) this.heights.set(who, (h = { x, z, y: this.world.groundAt(x, z) }));
    else if (Math.abs(h.x - x) + Math.abs(h.z - z) > (exact ? 0.02 : 0.6)) (h.x = x), (h.z = z), (h.y = this.world.groundAt(x, z, h.y + 1));
    return h.y;
  }
  shadows(on: boolean): void {
    this.near.mesh.castShadow = on;
    this.far.mesh.castShadow = false;
  }
  dispose(): void {
    this.near.dispose();
    this.far.dispose();
  }
}
