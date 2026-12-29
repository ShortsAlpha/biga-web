import * as THREE from 'three';
import { TEL } from '../telefon/butce';
import { toward } from './math';
import { buildCar, buildWheel, type CarModel } from './models/carbody';
import { CLOCK, shellMaterial } from './models/shell';
import type { Level } from './models/vehicles/body';
import { Shade } from './models/vehicles/shade';
import { hurry, order } from './models/vehicles/shop';
import { Signs, lookOf, trimOf } from './models/vehicles/signs';
import { WHEEL_STYLES, disc, styleOf, type WheelStyle } from './models/vehicles/wheels';
import { CAR_KINDS, SPECS, type CarKind } from './specs';

export interface Drawn {
  kind: CarKind;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  /** Lean and lift of the body on its springs. */
  leanP?: number;
  leanR?: number;
  heave?: number;
  /** Turn of the wheels in radians, and front wheel angle. */
  spin: number;
  steer: number;
  /** Headlights, tail and brake lights, reversing light: 0..1 */
  far: number;
  stop: number;
  back: number;
  /** Which vehicle it is: decides its plate, village and stripe, and lets its door open and its ornaments nod. */
  id?: string;
  /** Somebody sits in it: keeps clear windows further away than an empty one. */
  busy?: boolean;
  /** Folding door 0..1; without it `door()` below decides. */
  door?: number;
  /** Card behind the windscreen of a `belediye`: index into `LINES` in models/vehicles/signs.ts. Without it the id decides. */
  line?: number;
  /** Words on its plates, instead of the made-up ones. */
  plate?: string;
}

/** Per instance: headlights, tail, reversing light; second colour, variant + dirt; door, nod, swing, steering. */
const PER = [['aLamp', 3], ['aTrim', 4], ['aAnim', 4]] as const;
type Anim = readonly [number, number, number, number];
const STILL: Anim = [0, 0, 0, 0];

/** One pool per shape: a body, maybe its glass, and all wheels of one style together. */
class Pool {
  readonly mesh: THREE.InstancedMesh;
  private readonly per: THREE.InstancedBufferAttribute[];
  n = 0;
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, readonly max: number, shadow: boolean) {
    this.per = PER.map(([name, size]) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = shadow;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    const simple = geo.userData.shadow as [number, number] | undefined;
    if (simple) {
      const { start, count } = geo.drawRange;
      this.mesh.onBeforeShadow = () => geo.setDrawRange(...simple);
      this.mesh.onAfterShadow = () => geo.setDrawRange(start, count);
    }
  }
  put(m: THREE.Matrix4, c: THREE.Color, trim: THREE.Color, look: number, far: number, stop: number, back: number, anim: Anim): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.mesh.setMatrixAt(i, m);
    this.mesh.instanceColor!.setXYZ(i, c.r, c.g, c.b);
    this.per[0]!.setXYZ(i, far, stop, back);
    this.per[1]!.setXYZW(i, trim.r, trim.g, trim.b, look);
    this.per[2]!.setXYZW(i, ...anim);
  }
  flush(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n)
      for (const a of [this.mesh.instanceMatrix, this.mesh.instanceColor!, ...this.per]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.n * a.itemSize);
        a.needsUpdate = true;
      }
    this.n = 0;
  }
}

const tris = (g?: THREE.BufferGeometry | null) => (g?.index ? (g.userData.shadow ? g.drawRange.count : g.index.count) / 3 : 0);
/**
 * Shadows do not need the seats and door handles: the simple body travels behind the full one in the same buffers, and only
 * it is drawn into the shadow map.
 */
function shadowed(full: THREE.BufferGeometry, simple: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const at = full.getAttribute('position').count;
  for (const name of ['position', 'normal', 'aCol', 'aStuff', 'aMove']) {
    const [a, b] = [full.getAttribute(name) as THREE.BufferAttribute, simple.getAttribute(name) as THREE.BufferAttribute];
    const array = new (a.array.constructor as Float32ArrayConstructor)(a.array.length + b.array.length);
    array.set(a.array);
    array.set(b.array, a.array.length);
    g.setAttribute(name, new THREE.BufferAttribute(array, a.itemSize, a.normalized));
  }
  const [i, j] = [full.index!, simple.index!];
  const index = new Uint32Array(i.count + j.count);
  index.set(i.array);
  for (let k = 0; k < j.count; k++) index[i.count + k] = j.getX(k) + at;
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.setDrawRange(0, i.count);
  g.userData.shadow = [i.count, j.count];
  return g;
}

/** The name one reads on the screen: like `label`, only that one body went by two names, and each car says at its back which. */
export const nameOf = (kind: CarKind, id: string): string => (kind === 'eski' && lookOf(id).variant % 2 ? 'Tofaş Doğan' : SPECS[kind].label);

const WHITE = new THREE.Color(1, 1, 1);
const DOOR_OPEN_S = 2.1;
interface Built { model: CarModel; body: Pool; glass: Pool | null }
/** How many of a kind there may be at each level. */
const MOST = [160, 60, 24, 6];
/** Working vehicles are dirtier. */
const DIRT: Partial<Record<CarKind, [number, number]>> = { traktor: [0.55, 0.45], pikap: [0.35, 0.5], ticari: [0.2, 0.5], otobus: [0.25, 0.4], temsa: [0.03, 0.14], otokar: [0.05, 0.2], motor: [0.1, 0.5], taksi: [0, 0.25], golf8: [0.02, 0.06] };
/** What moves on one near vehicle: door, and ornaments that nod (p) and swing (r). */
interface Life { open: number; until: number; p: number; r: number; vp: number; vr: number; was: [number, number, number, number]; seen: number }

/** Draws every vehicle there is, own, friends', parked and traffic, with a handful of draw calls. */
export class VehicleMesh {
  readonly group = new THREE.Group();
  private readonly mat = shellMaterial();
  private readonly glassMat = shellMaterial({ glass: true });
  /** By kind: level 0 to 3. The better ones come from a worker and are put in place one by one. */
  private readonly built_ = new Map<CarKind, (Built | undefined)[]>();
  private readonly arrived: [CarKind, Level, CarModel][] = [];
  private readonly asked = new Set<string>();
  private readonly wheels = new Map<string, Pool>();
  private readonly drum = buildWheel(0);
  private readonly wheelMid: Pool;
  private readonly wheelFar: Pool;
  private readonly signs = new Signs();
  private readonly shade = new Shade(260);
  private readonly beams: THREE.InstancedMesh;
  private beamCount = 0;
  private readonly colours = new Map<string, THREE.Color>();
  private readonly looks = new Map<string, { trim: THREE.Color; variant: number; look: number }>();
  private readonly lives = new Map<string, Life>();
  /** Everything of this frame, drawn at its end: only then it is known which are the closest. */
  private readonly list: { v: Drawn; d: number }[] = [];
  /** Ids of the vehicles that were drawn with clear windows in the last picture: whoever sits in them can be seen. */
  readonly clear = new Set<string>();
  private readonly base = new THREE.Matrix4();
  private readonly lean = new THREE.Matrix4();
  private readonly m = new THREE.Matrix4();
  private readonly w = new THREE.Matrix4();
  private readonly e = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly s = new THREE.Vector3();
  private shadows = true;
  private now = performance.now() / 1000;
  private dt = 0;
  /** Beyond this only the simplest bodies; the good ones within about a third of it, the best for the closest two. */
  detailRange = 55;
  /** Turns off the best level, for weak graphics cards. */
  best = true;

  constructor(private readonly kinds: readonly CarKind[] = CAR_KINDS) {
    // Phones: with the first cars (`models`), a second of work that stood before the start page.
    if (!TEL.on) for (const kind of kinds) this.place(kind, 0, buildCar(kind, 0));
    this.wheelMid = new Pool(this.drum, this.mat, 400, false);
    this.wheelFar = new Pool(disc(), this.mat, 1200, false);
    this.beams = makeBeams(160);
    this.group.matrixAutoUpdate = false;
    this.group.add(this.wheelMid.mesh, this.wheelFar.mesh, this.signs.mesh, this.shade.mesh, this.beams);
    // The better models with their windows arrive late; the shader of the glass is translated with the others.
    this.group.add(new Pool(new THREE.BufferGeometry().copy(this.drum), this.glassMat, 1, false).mesh);
  }
  /** The simplest body of every kind; without it a vehicle is not drawn. */
  async models(tick: () => Promise<void> | undefined): Promise<void> {
    for (const kind of this.kinds) {
      if (!this.built_.has(kind)) this.place(kind, 0, buildCar(kind, 0));
      await tick();
    }
  }
  /** Asks for a better model the first time one is needed; the middle one always comes first, it casts the shadows of the others. */
  private want(kind: CarKind, level: Level, near = 1000): void {
    level = Math.min(level, TEL.arac) as Level;
    for (let l = 1; l <= level; l++) {
      const key = kind + l;
      if (this.asked.has(key)) {
        hurry(kind, l as Level, near);
        continue;
      }
      this.asked.add(key);
      void order(kind, l as Level, near).then((m) => this.arrived.push([kind, l as Level, m]));
    }
  }
  private wheel(style: WheelStyle, level: 1 | 2): Pool {
    const key = style + level;
    let p = this.wheels.get(key);
    if (!p) {
      this.wheels.set(key, (p = new Pool(shadowed(buildWheel(level, style), this.drum), this.mat, level > 1 ? 24 : style === 'traktor' ? 60 : 140, this.shadows)));
      this.group.add(p.mesh);
    }
    return p;
  }
  private place(kind: CarKind, level: Level, model: CarModel): void {
    const list = this.built_.get(kind) ?? [];
    // Geometries are shared with the parked cars, and a pool adds its own attributes: hence copies.
    const simple = list[1]?.model.body ?? model.body;
    const own = (g: THREE.BufferGeometry) => {
      const c = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(g.attributes)) c.setAttribute(name, a);
      return c.setIndex(g.index);
    };
    const body = level > 1 ? shadowed(model.body, simple) : own(model.body);
    const b: Built = { model, body: new Pool(body, this.mat, MOST[level]!, level > 0 && this.shadows), glass: model.glass ? new Pool(own(model.glass), this.glassMat, MOST[level]!, false) : null };
    if (b.glass) b.glass.mesh.renderOrder = 1;
    list[level] = b;
    this.built_.set(kind, list);
    this.group.add(b.body.mesh, ...(b.glass ? [b.glass.mesh] : []));
  }
  /** All models in place, for pictures and tests. */
  async finish(): Promise<void> {
    for (const kind of this.kinds) this.want(kind, 3);
    await Promise.all(this.kinds.flatMap((kind) => ([1, 2, 3] as const).map((l) => order(kind, l))));
    await new Promise((r) => setTimeout(r));
    for (const a of this.arrived.splice(0)) this.place(...a);
    for (const style of WHEEL_STYLES) for (const l of [1, 2] as const) this.wheel(style, l);
  }
  /** Somebody gets in or out: the folding door opens and closes by itself. */
  door(id: string): void {
    this.life(id).until = performance.now() / 1000 + DOOR_OPEN_S;
  }
  private life(id: string): Life {
    let l = this.lives.get(id);
    if (!l) this.lives.set(id, (l = { open: 0, until: 0, p: 0, r: 0, vp: 0, vr: 0, was: [0, 0, 0, 0], seen: this.now }));
    return l;
  }
  private animate(v: Drawn): Anim {
    if (!v.id) return [v.door ?? 0, 0, 0, v.steer];
    const l = this.life(v.id);
    const dt = this.dt;
    const [lp, lr, lh, ls] = l.was;
    const [p, r, h] = [v.leanP ?? 0, v.leanR ?? 0, v.heave ?? 0];
    // Drawn again after a while: its springs start from rest.
    if (dt > 0 && this.now - l.seen < 0.3) {
      const roll = Math.min(1, Math.abs(v.spin - ls) / dt / 8);
      const shake = v.busy ? 0.35 + roll : roll;
      const k = 15.5;
      l.vp += (p - lp) * 9 + (h - lh) * 11 + (-k * k * l.p - 2.4 * l.vp + Math.sin(this.now * 14.6) * 7 * shake) * dt;
      l.vr += (r - lr) * 9 + (-50 * (l.r - r) - 1.1 * l.vr + Math.sin(this.now * 6.7) * 0.9 * shake) * dt;
      l.p = THREE.MathUtils.clamp(l.p + l.vp * dt, -0.32, 0.32);
      l.r = THREE.MathUtils.clamp(l.r + l.vr * dt, -0.6, 0.6);
      l.open = toward(l.open, this.now < l.until ? 1 : 0, dt * 2);
    }
    l.was = [p, r, h, v.spin];
    l.seen = this.now;
    const o = v.door ?? l.open;
    return [o * o * (3 - 2 * o), l.p, l.r, v.steer];
  }

  add(v: Drawn, distance: number): void {
    this.list.push({ v, d: distance });
  }
  private draw(v: Drawn, distance: number, hero: boolean): void {
    const levels = this.built_.get(v.kind);
    if (!levels) return;
    let level: Level = hero ? 3 : distance < this.detailRange * (v.busy ? 0.7 : 0.3) ? 2 : distance < this.detailRange * 0.75 ? 1 : 0;
    if (level && !levels[level]) this.want(v.kind, level, distance);
    while (level > 0 && !levels[level]) level--;
    const pool = levels[level]!;
    let c = this.colours.get(v.color);
    if (!c) this.colours.set(v.color, (c = new THREE.Color(v.color)));
    const key = v.id ?? v.color;
    let l = this.looks.get(key);
    if (!l) {
      const { variant, dirt } = lookOf(key);
      const [least, more] = DIRT[v.kind] ?? [0.05, 0.4];
      this.looks.set(key, (l = { trim: new THREE.Color(trimOf(key)), variant, look: variant + Math.min(0.98, least + more * dirt) }));
    }
    this.e.set(v.pitch, v.yaw, v.roll);
    this.base.makeRotationFromEuler(this.e).setPosition(v.x, v.y, v.z);
    this.lean.makeRotationFromEuler(this.e.set(v.leanP ?? 0, 0, v.leanR ?? 0)).setPosition(0, v.heave ?? 0, 0);
    this.lean.premultiply(this.base);
    const anim = level > 0 ? this.animate(v) : STILL;
    const spec = SPECS[v.kind];
    pool.body.put(this.lean, c, l.trim, l.look, v.far, v.stop, v.back, anim);
    pool.glass?.put(this.lean, WHITE, l.trim, l.look, v.far, 0, 0, anim);
    if (pool.glass && v.id) this.clear.add(v.id);
    if (level) this.shade.put(this.base, spec);
    if (level > 0) for (const sign of pool.model.signs) if (level > 1 || sign.far || sign.what === 'hedef') this.signs.put(this.lean, sign, key, v.far, l.variant, v.line, v.plate);
    const frame = spec.leans ? this.lean : this.base;
    for (const w of pool.model.wheels) {
      const left = w.x < 0;
      this.e.set(0, (w.front ? v.steer : 0) + (left ? Math.PI : 0), 0);
      this.w.makeRotationFromEuler(this.e).setPosition(w.x, w.r, w.z);
      this.m.multiplyMatrices(frame, this.w);
      this.w.makeRotationX(((left ? 1 : -1) * v.spin) / w.r).scale(this.s.set(w.w, w.r, w.r));
      this.m.multiply(this.w);
      (level > 1 ? this.wheel(styleOf(w.style, l.variant), level > 2 ? 2 : 1) : level ? this.wheelMid : this.wheelFar).put(this.m, WHITE, WHITE, l.variant + (l.look % 1) * 0.35, 0, 0, 0, STILL);
    }
    if (v.far > 0.4 && distance > 12 && this.beamCount < 160) this.beams.setMatrixAt(this.beamCount++, this.base);
  }
  flush(): void {
    const next = this.arrived.shift();
    if (next) this.place(...next);
    // The one we sit in and the two nearest get the best model.
    const near = this.best ? this.list.filter((o) => o.d < 9).sort((a, b) => a.d - b.d).slice(0, 3) : [];
    this.clear.clear();
    for (const o of this.list) this.draw(o.v, o.d, near.includes(o));
    this.list.length = 0;
    for (const k of this.built_.values()) for (const b of k) (b?.body.flush(), b?.glass?.flush());
    for (const w of this.wheels.values()) w.flush();
    this.wheelMid.flush();
    this.wheelFar.flush();
    this.signs.flush();
    this.shade.flush();
    this.beams.count = this.beamCount;
    this.beams.visible = this.beamCount > 0;
    if (this.beamCount) this.beams.instanceMatrix.needsUpdate = true;
    this.beamCount = 0;
    const now = performance.now() / 1000;
    this.dt = Math.min(0.05, now - this.now);
    this.now = now;
    CLOCK.value = now % 3600;
    if (this.lives.size > 200) for (const [id, l] of this.lives) if (now - l.seen > 5) this.lives.delete(id);
  }
  setShadows(on: boolean): void {
    this.shadows = on;
    for (const k of this.built_.values()) for (const level of [1, 2, 3]) if (k[level]) k[level]!.body.mesh.castShadow = on;
    for (const w of this.wheels.values()) w.mesh.castShadow = on;
  }
  /** Triangles of every kind and level: body, glass, wheels. */
  counts(): Record<string, [number, number, number, number]> {
    return Object.fromEntries(this.kinds.map((kind) => [kind, [0, 1, 2, 3].map((l) => {
      const b = this.built_.get(kind)?.[l];
      return b ? tris(b.model.body) + tris(b.model.glass) + b.model.wheels.reduce((a, w) => a + tris(l > 1 ? this.wheel(w.style, l > 2 ? 2 : 1).mesh.geometry : (l ? this.wheelMid : this.wheelFar).mesh.geometry), 0) : 0;
    }) as [number, number, number, number]]));
  }
  dispose(): void {
    this.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) {
        o.geometry.dispose();
        o.dispose();
      }
    });
    this.signs.dispose();
    this.shade.dispose();
    this.mat.dispose();
    this.glassMat.dispose();
  }
}

/** Light on the road in front of other cars; real spotlights for all of them would cost far too much. */
function makeBeams(max: number): THREE.InstancedMesh {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d')!;
  for (const x of [22, 42]) {
    const r = g.createRadialGradient(x, 118, 2, x, 74, 60);
    r.addColorStop(0, 'rgba(255,236,200,0.55)');
    r.addColorStop(1, 'rgba(255,236,200,0)');
    g.fillStyle = r;
    g.globalCompositeOperation = 'lighter';
    g.fillRect(0, 0, 64, 124);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(6, 14).rotateX(-Math.PI / 2).translate(0, 0.07, -8.8);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), max);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.renderOrder = 2;
  return mesh;
}
