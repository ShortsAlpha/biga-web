import * as THREE from 'three';
import { SPECS, type CarKind } from '../../specs';
import { buildCar, type CarModel } from '../carbody';
import { parkedVariant, shellMaterial } from '../shell';
import type { Level } from './body';
import { Shade } from './shade';
import { TEL } from '../../../telefon/butce';
import { SAVING } from '../../../world/ufuk';
import { hurry, order } from './shop';
import { Signs } from './signs';
import { buildWheel, disc, type WheelStyle } from './wheels';

/** Names the ground uses for what it parks, and which models stand in for them: the list is walked through in turn. */
const AS = {
  sedan: ['sedan', 'eski', 'sedan', 'eski', 'sedan'],
  hatch: ['hatchback'],
  suv: ['suv'],
  kamyonet: ['ticari', 'ticari', 'pikap'],
  midibus: ['otobus'],
  minibus: ['minibus'],
  moto: ['motor'],
} satisfies Record<string, CarKind[]>;
export type ParkedKind = keyof typeof AS;
/** Numbers per vehicle: x, y, z, yaw, scale, colour as 0xrrggbb. */
export const PARKED_STRIDE = 6;
/** Metres from a vehicle's outline: level 3 for the closest one or two, level 2 for so many of the nearest, level 1, shadows. */
const BEST = 2;
const NEAR = 15;
const NEAR_MOST = 9;
const MID = SAVING ? 44 : 58;
const SHADE = 48;
/** From here on a car is some forty pixels long: a thinned version of the simplest model, corners merged in a grid of so many metres. */
const FAR = SAVING ? 85 : Infinity;
const GRID = 0.3;
/** And from here on, some twenty pixels long, a coarser one. */
const FARTHER = 150;
const COARSE = 0.5;
/** So long after the first better model was asked for, when the town stands, the others follow in the background. */
const REST_MS = 12_000;
const WHITE = new THREE.Color(1, 1, 1);
const NAMES = ['position', 'normal', 'aCol', 'aStuff'] as const;
/** Room in the buffers for all levels of one kind; they grow by themselves if a model does. */
const ROOM = TEL.on ? { vertices: [7_000, 13_000, 22_000, 22_000][TEL.arac]!, corners: [24_000, 45_000, 80_000, 80_000][TEL.arac]! } : { vertices: 62_000, corners: 250_000 }; // phones never show the best level
/** Rows of the same wheels would look odd, and one set per kind is enough to tell them apart. */
const WHEELS: Partial<Record<CarKind, WheelStyle>> = { sedan: 'kapak', hatchback: 'jant2', suv: 'jant', ticari: 'sac' };

let plain: THREE.BufferGeometry | null = null;
/** Body and wheels in one piece, without what only moving vehicles need. */
function whole(kind: CarKind, level: Level, model: CarModel): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, THREE.Matrix4 | null][] = [[model.body, null]];
  for (const w of model.wheels) {
    const m = new THREE.Matrix4().makeRotationY(w.x < 0 ? Math.PI : 0).scale(new THREE.Vector3(w.w, w.r, w.r)).setPosition(w.x, w.r, w.z);
    const style = WHEELS[kind] ?? w.style;
    parts.push([level > 1 ? buildWheel(level > 2 ? 2 : 1, style) : level ? buildWheel(0) : (plain ??= disc()), m]);
  }
  return join(parts);
}
function join(parts: [THREE.BufferGeometry, THREE.Matrix4 | null][]): THREE.BufferGeometry {
  const n = parts.reduce((a, [g]) => a + g.getAttribute('position').count, 0);
  const out = new THREE.BufferGeometry();
  const at: Record<string, THREE.BufferAttribute> = {};
  for (const name of NAMES) {
    const a = parts[0]![0].getAttribute(name) as THREE.BufferAttribute;
    at[name] = new THREE.BufferAttribute(new (a.array.constructor as Float32ArrayConstructor)(n * a.itemSize), a.itemSize, a.normalized);
    out.setAttribute(name, at[name]);
  }
  const v = new THREE.Vector3();
  const index = new Uint32Array(parts.reduce((a, [g]) => a + g.index!.count, 0));
  let k = 0;
  let o = 0;
  for (const [g, m] of parts) {
    const count = g.getAttribute('position').count;
    for (const name of NAMES) at[name]!.array.set(g.getAttribute(name).array, o * at[name]!.itemSize);
    if (m) {
      const [p, q] = [at.position!, at.normal!];
      const turn = new THREE.Matrix3().getNormalMatrix(m);
      for (let i = o; i < o + count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m);
        p.setXYZ(i, v.x, v.y, v.z);
        v.fromBufferAttribute(q, i).applyMatrix3(turn).normalize();
        q.setXYZ(i, v.x, v.y, v.z);
      }
    }
    const from = g.index!;
    for (let i = 0; i < from.count; i++) index[k++] = from.getX(i) + o;
    o += count;
  }
  return out.setIndex(new THREE.BufferAttribute(index, 1));
}

/** Merges the corners that fall into one cell and drops the triangles that vanish by it. Paint and glass stay apart. */
function thinned(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  const p = g.getAttribute('position'), look = g.getAttribute('aCol'), stuff = g.getAttribute('aStuff'), from = g.index!;
  const cells = new Map<string, number>(), first: number[] = [], sum: number[][] = [], of = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const key = [Math.round(p.getX(i) / cell), Math.round(p.getY(i) / cell), Math.round(p.getZ(i) / cell), Math.round(look.getX(i) * 4), Math.round(look.getY(i) * 4), Math.round(stuff.getX(i) * 2)].join();
    let k = cells.get(key);
    if (k === undefined) cells.set(key, (k = first.push(i) - 1)), sum.push([0, 0, 0, 0]);
    const q = sum[k]!;
    (q[0]! += p.getX(i)), (q[1]! += p.getY(i)), (q[2]! += p.getZ(i)), q[3]!++;
    of[i] = k;
  }
  const spot = (k: number) => sum[k]!.slice(0, 3).map((v) => Math.round(v / sum[k]![3]! / 0.01)).join();
  const index: number[] = [];
  for (let i = 0; i < from.count; i += 3) {
    const [a, b, c] = [of[from.getX(i)]!, of[from.getX(i + 1)]!, of[from.getX(i + 2)]!];
    if (a !== b && b !== c && a !== c && spot(a) !== spot(b) && spot(b) !== spot(c) && spot(a) !== spot(c)) index.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  for (const name of NAMES) {
    const a = g.getAttribute(name) as THREE.BufferAttribute, n = a.itemSize, to = new (a.array.constructor as Float32ArrayConstructor)(first.length * n);
    first.forEach((i, k) => { for (let q = 0; q < n; q++) to[k * n + q] = name === 'position' ? sum[k]![q]! / sum[k]![3]! : a.array[i * n + q]!; });
    out.setAttribute(name, new THREE.BufferAttribute(to, n, a.normalized));
  }
  g.dispose();
  return out.setIndex(index);
}

/** Shadows are cast by simpler models than the ones one sees, and far away by none. */
class Bodies extends THREE.BatchedMesh {
  swaps: { id: number; seen: number; shade: number }[] = [];
  override onBeforeShadow(...a: Parameters<THREE.BatchedMesh['onBeforeShadow']>): void {
    for (const c of this.swaps) c.shade < 0 ? this.setVisibleAt(c.id, false) : this.setGeometryIdAt(c.id, c.shade);
    super.onBeforeShadow(...a);
  }
  override onAfterShadow(): void {
    for (const c of this.swaps) c.shade < 0 ? this.setVisibleAt(c.id, true) : this.setGeometryIdAt(c.id, c.seen);
  }
}

const SLACK = 15;
/** world/ufuk.ts: is something out of sight behind the houses? */
interface Hider { hidesAt(x: number, z: number, r: number, top: number): boolean }
interface One { kind: CarKind; x: number; y: number; z: number; r: number; d: number; seen: boolean; level: Level; body: number; glass: number; m: THREE.Matrix4; name: string }

/**
 * All vehicles that only stand around, in four draw calls plus one for shadows, whatever their number and kinds: bodies,
 * windows of the close ones, their plates and stickers, the dark under them. The good models come from a worker.
 */
export class ParkedCars {
  readonly group = new THREE.Group();
  readonly count: number;
  private readonly all: One[] = [];
  /** Those that can come into sight before the camera has gone `SLACK` metres from `from`; the others are out of reach and stay as they are. */
  private near: One[] = [];
  private readonly from = new THREE.Vector3(1e9, 0, 0);
  private far = -1;
  private readonly bodies: Bodies;
  private readonly glass: THREE.BatchedMesh;
  private readonly signs = new Signs(120);
  private readonly shade = new Shade(220);
  private readonly ids = new Map<string, number>();
  private readonly panes = new Map<string, number>();
  private readonly models = new Map<string, CarModel>();
  private readonly arrived: [CarKind, Level, CarModel][] = [];
  private readonly asked = new Set<string>();
  private readonly close: One[] = [];
  private since = 0;
  /** What `update` was last called with. */
  private last: { cam: THREE.Vector3; frustum: THREE.Frustum; reach: number; keep: number; to: number; horizon: Hider | undefined } | null = null;
  private due = 0;
  private readonly sphere = new THREE.Sphere();

  /** `later`: they are made in small steps, by `grow`. */
  constructor(items: Partial<Record<ParkedKind, ArrayLike<number>>>, later = false) {
    const kinds = new Set<CarKind>();
    const list: { kind: CarKind; at: ArrayLike<number>; i: number }[] = [];
    for (const [name, at] of Object.entries(items) as [ParkedKind, ArrayLike<number>][]) {
      const as: readonly CarKind[] = AS[name] ?? [];
      if (!as.length) continue;
      for (let i = 0; i + PARKED_STRIDE <= at.length; i += PARKED_STRIDE) {
        const kind = as[(i / PARKED_STRIDE) % as.length]!;
        kinds.add(kind);
        list.push({ kind, at, i });
      }
    }
    this.count = list.length;
    const most = Math.max(1, list.length);
    this.bodies = new Bodies(most, Math.max(1, kinds.size) * ROOM.vertices, Math.max(1, kinds.size) * ROOM.corners, shellMaterial({ parked: true }));
    this.glass = new THREE.BatchedMesh(most, Math.max(1, kinds.size) * 3000, Math.max(1, kinds.size) * 9000, shellMaterial({ parked: true, glass: true }));
    for (const b of [this.bodies, this.glass]) {
      b.frustumCulled = b.perObjectFrustumCulled = b.sortObjects = false;
      b.receiveShadow = true;
      // From the start, not with the first car: whether there are colours is part of the shader, which is translated ahead.
      (b as unknown as { _initColorsTexture(): void })._initColorsTexture();
      this.group.add(b);
    }
    this.bodies.castShadow = true;
    this.glass.renderOrder = 1;
    this.group.add(this.signs.mesh, this.shade.mesh);
    this.growing = this.steps(kinds, list);
    if (!later) for (const _ of this.growing) void _;
  }
  private readonly growing: Generator<void>;
  async grow(tick: () => Promise<void> | undefined): Promise<void> {
    for (const _ of this.growing) await tick();
  }
  private *steps(kinds: Set<CarKind>, list: { kind: CarKind; at: ArrayLike<number>; i: number }[]): Generator<void> {
    for (const kind of kinds) {
      this.build(kind, 0, buildCar(kind, 0));
      yield;
      this.ids.set(kind + 'far', this.put(this.bodies, thinned(whole(kind, 0, this.models.get(kind + 0)!), GRID)));
      yield;
      this.ids.set(kind + 'farther', this.put(this.bodies, thinned(whole(kind, 0, this.models.get(kind + 0)!), COARSE)));
      yield;
    }
    // The simple bodies have no windows of their own; without any shape the shader of the glass would be translated only when the first good model comes.
    this.put(this.glass, join([[disc(), null]]));

    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion();
    const c = new THREE.Color();
    let n = 0;
    for (const { kind, at, i } of list) {
      if (++n % 40 === 0) yield;
      const [x, y, z, yaw, scale, tint] = [at[i]!, at[i + 1]!, at[i + 2]!, at[i + 3]!, at[i + 4]!, at[i + 5]!];
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, yaw), new THREE.Vector3(scale, scale, scale));
      const body = this.bodies.addInstance(this.ids.get(kind + 0)!);
      this.bodies.setMatrixAt(body, m);
      this.bodies.setColorAt(body, c.setHex(tint));
      this.bodies.setVisibleAt(body, false);
      this.all.push({ kind, x, y, z, r: SPECS[kind].length / 2 + 0.6, d: 0, seen: false, level: 0, body, glass: -1, m, name: `d${body}` });
    }
  }
  /** Asks for the better models of a kind the first time one of them is needed. */
  private want(kind: CarKind, level: Level, near = 1000): void {
    level = Math.min(level, TEL.arac) as Level;
    this.since ||= performance.now();
    for (let l = 1; l <= level; l++) {
      const key = kind + l;
      if (this.asked.has(key)) {
        hurry(kind, l as Level, near);
        continue;
      }
      this.asked.add(key);
      void order(kind, l as Level, near).then((m) => (this.arrived.push([kind, l as Level, m]), this.soon()));
    }
  }
  /** The town calls `update` only when the camera moves; a model that arrives while one stands still has to show as well. */
  private soon(): void {
    if (this.due || !this.last) return;
    this.due = window.setTimeout(() => {
      this.due = 0;
      const l = this.last;
      if (l) this.update(l.cam, l.frustum, l.reach, l.keep, l.to, l.horizon);
    }, 16);
  }
  private put(batch: Pick<THREE.BatchedMesh, 'unusedVertexCount' | 'unusedIndexCount' | 'geometry' | 'setGeometrySize' | 'addGeometry'>, g: THREE.BufferGeometry): number {
    const [n, k] = [g.getAttribute('position').count, g.index!.count];
    if (batch.unusedVertexCount < n || batch.unusedIndexCount < k) batch.setGeometrySize(Math.ceil((batch.geometry.getAttribute('position')?.count ?? 0) * 1.3 + n), Math.ceil((batch.geometry.index?.count ?? 0) * 1.3 + k));
    const id = batch.addGeometry(g);
    g.dispose();
    return id;
  }
  private build(kind: CarKind, level: Level, model: CarModel): void {
    this.models.set(kind + level, model);
    this.ids.set(kind + level, this.put(this.bodies, whole(kind, level, model)));
    if (model.glass) this.panes.set(kind + level, this.put(this.glass, join([[model.glass, null]])));
  }

  /**
   * Once per frame. `reach` scales the distances with the quality, `keep`: this close they stay behind the camera too, for
   * their shadows. The same arguments as `Instances.update`.
   */
  update(cam: THREE.Vector3, frustum: THREE.Frustum, reach: number, keep: number, to = 380, horizon?: Hider): void {
    this.last ??= { cam: new THREE.Vector3(), frustum: new THREE.Frustum(), reach, keep, to, horizon };
    this.last.cam.copy(cam);
    this.last.frustum.copy(frustum);
    Object.assign(this.last, { reach, keep, to, horizon });
    const next = this.arrived.shift();
    if (next) this.build(...next);
    if (this.arrived.length) this.soon();
    const k = Math.min(1, reach);
    if (this.since > 0 && performance.now() - this.since > REST_MS) {
      this.since = -1;
      if (!TEL.on) for (const kind of new Set(this.all.map((o) => o.kind))) this.want(kind, 2);
    }
    this.bodies.swaps.length = 0;
    this.close.length = 0;
    const far = to * reach;
    // Once all of them, so that those left behind are taken away.
    const anew = far !== this.far || cam.distanceTo(this.from) > SLACK;
    const list = anew ? this.all : this.near;
    for (const o of list) {
      const d = (o.d = Math.hypot(o.x - cam.x, o.y - cam.y, o.z - cam.z));
      const s = this.sphere;
      s.center.set(o.x, o.y + 1, o.z);
      s.radius = o.r;
      o.seen = d < to * reach && (d < keep || (frustum.intersectsSphere(s) && !horizon?.hidesAt(o.x, o.z, o.r, o.y + 2.2)));
      o.level = o.seen && d - o.r < MID * k ? 1 : 0;
      if (o.level && d - o.r < NEAR * k) this.close.push(o);
    }
    this.close.sort((a, b) => a.d - a.r - b.d + b.r);
    this.close.length = Math.min(this.close.length, NEAR_MOST);
    this.close.forEach((o, i) => (o.level = k === 1 && i < 2 && o.d - o.r < BEST ? 3 : 2));
    if (anew) (this.far = far), this.from.copy(cam), (this.near = this.all.filter((o) => o.d <= far + SLACK));
    for (const o of list) {
      const { d, seen } = o;
      if (this.bodies.getVisibleAt(o.body) !== seen) this.bodies.setVisibleAt(o.body, seen);
      let { level } = o;
      if (level && !this.ids.has(o.kind + level)) this.want(o.kind, level, d - o.r);
      while (level && !this.ids.has(o.kind + level)) level--;
      const pane = seen ? this.panes.get(o.kind + level) ?? -1 : -1;
      if (pane >= 0 && o.glass < 0) (o.glass = this.glass.addInstance(pane)), this.glass.setMatrixAt(o.glass, o.m), this.glass.setColorAt(o.glass, WHITE);
      else if (pane < 0 && o.glass >= 0) this.glass.deleteInstance(o.glass), (o.glass = -1);
      else if (pane >= 0 && this.glass.getGeometryIdAt(o.glass) !== pane) this.glass.setGeometryIdAt(o.glass, pane);
      if (!seen) continue;
      const low = this.ids.get(o.kind + 0)!;
      const id = this.ids.get(!level && d > FAR * k ? o.kind + (d > FARTHER * k ? 'farther' : 'far') : o.kind + level)!;
      if (this.bodies.getGeometryIdAt(o.body) !== id) this.bodies.setGeometryIdAt(o.body, id);
      const shade = level > 1 ? this.ids.get(o.kind + 1)! : d < SHADE ? low : -1;
      if (shade !== id) this.bodies.swaps.push({ id: o.body, seen: id, shade });
      if (d < 70 * k) this.shade.put(o.m, SPECS[o.kind]);
      if (level > 1) for (const sign of this.models.get(o.kind + level)!.signs) this.signs.put(o.m, sign, o.name, 0, parkedVariant(o.body));
    }
    this.glass.visible = this.glass.instanceCount > 0;
    this.signs.flush();
    this.shade.flush();
  }
  /** All models in place, for pictures and tests. */
  async finish(): Promise<void> {
    for (const o of this.all) this.want(o.kind, 3);
    await Promise.all([...new Set(this.all.map((o) => o.kind))].flatMap((kind) => ([1, 2, 3] as const).map((l) => order(kind, l))));
    await new Promise((r) => setTimeout(r));
    for (const a of this.arrived.splice(0)) this.build(...a);
  }
  setShadows(on: boolean): void {
    this.bodies.castShadow = on;
  }
  dispose(): void {
    clearTimeout(this.due);
    this.last = null;
    for (const b of [this.bodies, this.glass]) {
      b.dispose();
      (b.material as THREE.Material).dispose();
    }
    this.signs.dispose();
    this.shade.dispose();
    this.group.removeFromParent();
  }
}
