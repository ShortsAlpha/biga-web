import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import { clamp, ease, lerpAngle, random, wrap } from '../../game/math';
import { applyPose, mixPose, newPose } from '../../game/models/human';
import { loadPbr } from '../pbr';
import type { Quality } from '../types';
import { agBirak, resimBirak } from '../../telefon/bellek';
import { innerAtlas, outerAtlas, PHOTOS } from './atlas';
import { ROOMS } from './dukkanlar';
import { makeFace, type Face } from './face';
import { MORPHS } from './head';
import { cupMesh, dropLabel, holdCup, label, makeFigure, PART, type Figure } from './figure';
import { shellOf } from './front';
import { Kit, LAYERS, type Buf } from './kit';
import type { HeadParts } from './head.worker';
import { bakeInput, geometry, glassMaterial, insideMaterial, litInside, outsideMaterial, roomLight, setSlots, type RoomLight } from './light';
import { OPEN } from './open';
import { PEOPLE, whereIs, type Occasion, type Person } from './people';
import { greet, look, pose, shout, sip, SITS, talk, type Act } from './poses';
import { clearance, Shell } from './solids';
import type { Seat, Solid } from './types';

export type { Seat, Solid } from './types';
export { litInside } from './light';
export { seatPose, sip } from './poses';
export { PHOTOS } from './atlas';

export interface Visitor { id: number | string; x: number; z: number }
export interface Said { text: string; /** Seconds. */ sure: number }
export interface Interiors {
  group: THREE.Group;
  /** Buildings whose outline must not go into the collision grid; `solids` stand in for it. */
  open: ReadonlySet<string>; solids: readonly Solid[];
  /** Floor of a shop at a place, else null. `y`: height of whoever asks, so that a roof above is not taken for the floor. */
  floorAt(x: number, z: number, y?: number): number | null;
  /** As `World.clearance`; take the smaller one of both. */
  clearance(a: THREE.Vector3, b: THREE.Vector3): number;
  /** Id of the shop at a place, else null. */
  inside(x: number, z: number): string | null;
  /** Chairs and stools players may take (those of the friends are left out); y = top of the seat, as `World.seats` wants it. */
  seats: readonly (Seat & { y: number })[];
  /** Players on foot, own one included: friends greet them, wake up and look at them. */
  visitors(list: readonly Visitor[]): void;
  /** Somebody honks here. */
  honk(x: number, z: number): void;
  /** The friends as obstacles and for the sound layer. */
  people(): { id: string; x: number; y: number; z: number; vx: number; vz: number; r: number; asleep: boolean }[];
  /** Plays a line at somebody: bubble, mouth and head for `sure` seconds. */
  say(who: string, line: Said): boolean;
  /** Asked before somebody speaks: a recorded line, null for silence, undefined for the written stand-in. */
  onOccasion: ((who: string, why: Occasion, at: { x: number; y: number; z: number }, seed: number) => Said | null | undefined) | null;
  /** Server clock in ms; everybody must use the same. */
  clock: () => number;
  /** Name tags by id (`sahip`, `dost`), from the protected address like the pictures; without them nobody has a tag. */
  names(list: Record<string, string>): void;
  /** Puts the private pictures into the frames; `get` is `photo` of net/photos.ts, which asks the protected address. */
  photos(get: (name: string) => Promise<ImageBitmap | null>): Promise<void>;
  /** Makes a figure's material take the light of the shop it stands in. */
  litInside(m: THREE.Material): void;
  update(dt: number, camera: THREE.Camera, night: number, hour: number): void;
  setQuality(q: Quality): void;
  /** True when nothing is left to build for the present place of the camera. */
  settled(): boolean;
  stats(): { triangles: number; calls: number; parts: Record<string, number>; took: Record<string, number> };
  dispose(): void;
}
const NEAR = 60, BUILD = 115, FAR = 280; // metres: inside drawn, inside prepared, fronts drawn

interface Body { p: Person; fig: Figure; cup: THREE.Mesh | null; face: Face | null; mood: number[]; finish: (() => Promise<void>) | null; group: THREE.Group; tag: THREE.Sprite | null; bubble: THREE.Sprite | null; until: number; since: number; ready: boolean; now: ReturnType<typeof newPose>; want: ReturnType<typeof newPose>; yaw: number; head: [number, number, number]; leg: string; fresh: boolean; wake: number; woke: string; greet: number; shout: number; act: Act; vx: number; vz: number }

/** `lean`: for small phones, the shops as one sees them from further off: fronts, signs, awnings, goods on the pavement and closed windows. No room, nobody in it, nothing one can enter. */
export async function createInteriors(o: { data: WorldData; renderer: THREE.WebGLRenderer; quality: Quality; heightAt: (x: number, z: number) => number; lean?: boolean }): Promise<Interiors> {
  const lean = !!o.lean;
  const { data, renderer, heightAt } = o, group = new THREE.Group(); group.name = 'dukkanlar'; group.matrixAutoUpdate = false; let quality = o.quality, gone = false;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()), inner = innerAtlas(aniso), outer = outerAtlas(aniso), set = await loadPbr([...LAYERS], { res: quality === 'yuksek' ? 1024 : 512, renderer });
  const night = { value: 0 }, veil = { value: 0 }, glow = { value: new THREE.Color() }, clock = { value: 0 }, trash: { dispose(): void }[] = [set, inner, outer];

  if (lean) (inner.texture.image as HTMLCanvasElement).width = (inner.texture.image as HTMLCanvasElement).height = 1; // only its cells are asked for
  // --- shapes: known at once, because feet and cameras need them
  const shops = ROOMS.flatMap((room, i) => {
    const b = data.buildings.find((q) => q.id === room.building); if (!b || !OPEN[room.building]) { console.warn('Dükkânın binası yok:', room.building); return []; }
    const shell = new Shell(room, b, heightAt), kit = new Kit(shell, inner.cells, outer.cells, random(97 + i * 131)); shellOf(kit, shell); room.furnish(kit); room.extra?.(kit); return [{ room, shell, kit, light: roomLight(shell), meshes: [] as THREE.Mesh[], state: 0 as 0 | 1 | 2, baked: null as Uint8Array[] | null }];
  });
  type Shop = (typeof shops)[number]; const shells = shops.map((s) => s.shell), parts: Record<string, number> = {};
  const reserved = new Set(['kahve-1-bati', 'kahve-1-dogu', 'kahve-bar-3']), seats = shops.flatMap((s) => s.room.seats.filter((q) => !reserved.has(q.id)).map((q) => ({ ...q, room: s.room.id, y: q.kind === 'tabure' ? heightAt(q.x, q.z) + 0.76 : s.shell.near(q.x, q.z) + 0.46 })));

  // --- fronts, giant pictures, goods on the pavement
  const merge = (list: Buf[]): Buf => { const [a, ...rest] = list as [Buf, ...Buf[]]; for (const b of rest) { const n = a.pos.length / 3; for (const k of ['pos', 'nor', 'uv', 'col', 'lay', 'item'] as const) for (const v of b[k]) a[k].push(v); for (const v of b.idx) a.idx.push(v + n); } return a; };
  while (!outer.step(8)) await new Promise<void>((r) => { setTimeout(r, 0); }); // signs are there from the first picture on
  let outMat = outsideMaterial(set, outer.texture, night, quality === 'dusuk'); const pane = glassMaterial(veil, glow); trash.push(pane);
  const mesh = (b: Buf, m: THREE.Material, name: string, order = 0, baked?: Uint8Array) => { const q = new THREE.Mesh(geometry(b, baked), m); q.name = name; q.matrixAutoUpdate = false; q.renderOrder = order; parts[name] = b.tris; trash.push(q.geometry); return q; };
  const far = mesh(merge(shops.map((s) => s.kit.far)), outMat, 'cephe'), street = mesh(merge(shops.map((s) => s.kit.out)), outMat, 'kaldirim'), windows = mesh(merge(shops.map((s) => s.kit.glass)), pane, 'cam', 3);
  far.castShadow = far.receiveShadow = street.castShadow = street.receiveShadow = true; group.add(far, street, windows);
  if (lean) { for (const q of [far, street, windows]) agBirak(q.geometry); resimBirak(outer.texture); for (const s of shops) for (const b of [s.kit.far, s.kit.out, s.kit.glass, s.kit.solid, s.kit.clear]) for (const q of [b.pos, b.nor, b.uv, b.col, b.lay, b.item, b.idx]) q.length = 0; }
  // Never drawn: the rooms are built when somebody comes near, their shaders are translated with the town's
  if (shops[0] && !lean) for (const thin of [false, true]) { const q = new THREE.Mesh(far.geometry, insideMaterial(set, inner.texture, shops[0].light, quality === 'dusuk', thin)); q.visible = false; q.name = 'prova'; group.add(q); trash.push(q.material as THREE.Material); }

  // --- steam over cups and stove, dust in the light of the doors
  const steam = (() => {
    const at: number[] = [], kind: number[] = [], r = random(5); const put = (x: number, y: number, z: number, n: number, k: number) => { if (!k) n *= 2; for (let i = 0; i < n; i++) { at.push(x + (k ? (r() - 0.5) * 4.6 : (r() - 0.5) * 0.02), y + (k ? r() * 1.9 : 0), z + (k ? (r() - 0.5) * 1.3 : (r() - 0.5) * 0.02), r()); kind.push(k); } };
    const h = (x: number, z: number) => shells.find((s) => s.contains(x, z))?.near(x, z) ?? heightAt(x, z); for (const [x, z, y, n] of [[-24.79, 52.93, 1.24, 9], [-24.6, 53.05, 1.26, 9], [-24.44, 52.92, 1.22, 9], [-26.62, 52.1, 0.8, 7], [-24.62, 55.14, 0.8, 7]] as const) put(x, h(x, z) + y, z, n, 0); put(-27.2, h(-27.2, 58.3) + 0.3, 58.3, 60, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at.filter((_, i) => i % 4 < 3), 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(at.filter((_, i) => i % 4 === 3), 1)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
    const m = new THREE.ShaderMaterial({ name: 'buhar', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: clock, uSize: { value: 400 }, uK: { value: 1 } },
      vertexShader: 'attribute float aSeed,aKind; uniform float uTime,uSize; varying float vA; varying float vK; void main(){ vec3 p=position; vK=aKind; float t0=fract(uTime*.28+aSeed); if(aKind<.5){ float t=fract(uTime*.28+aSeed); p.y+=t*.34; p.x+=sin(uTime*1.1+aSeed*6.3+t*4.)*.03*t; p.z+=cos(uTime*.9+aSeed*9.)*.02*t; vA=t*(1.-t)*.5; } else { p+=.12*sin(uTime*.21*vec3(1.,.7,1.3)+aSeed*vec3(17.,31.,53.)); vA=.25+.25*sin(uTime*.6+aSeed*40.); } vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; gl_PointSize=(aKind<.5?.2*(.35+t0*1.3):.006)*uSize/max(.3,-v.z); }',
      fragmentShader: 'uniform float uK; varying float vA,vK; void main(){ float d=length(gl_PointCoord-.5)*2.; float a=vA*smoothstep(1.,0.,d)*(vK<.5?.075:.8); gl_FragColor=vec4(vec3(1.,.97,.92)*a*uK,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const q = new THREE.Points(g, m); q.matrixAutoUpdate = false; q.frustumCulled = false; q.renderOrder = 4; trash.push(g, m); return q;
  })(); if (!lean) group.add(steam);

  // --- people
  let names: Record<string, string> = {}; const nameTag = (t: string) => label(t.slice(0, 24), { size: 44, back: 'rgba(12,18,26,0.62)', color: '#ffffff' }), bodies: Body[] = []; let visitors: readonly Visitor[] = []; const where = new Map<number | string, string | null>();
  let sculptor: Worker | null = null; const waiting = new Map<string, (h: HeadParts) => void>();
  const sculpt = (id: string) => new Promise<HeadParts>((done) => { waiting.set(id, done); sculptor ??= new Worker(new URL('./head.worker.ts', import.meta.url), { type: 'module' }); sculptor.onmessage = ({ data: m }: MessageEvent<{ id: string; parts: HeadParts }>) => { waiting.get(m.id)?.(m.parts); waiting.delete(m.id); if (!waiting.size) { sculptor?.terminate(); sculptor = null; } }; sculptor.postMessage({ id, size: quality === 'dusuk' ? 512 : 704 }); });
  const make = (p: Person) => {
    const fig = makeFigure(p.looks, p.level), g = new THREE.Group(); g.scale.setScalar(p.size); g.add(fig.mesh); parts[p.id] = fig.triangles; let tag: THREE.Sprite | null = null;
    if (names[p.id]) { tag = nameTag(names[p.id]!); g.add(tag); } group.add(g); fig.mesh.userData.kisi = p.id;
    const cup = p.post ? null : cupMesh(); if (cup) g.add(cup); bodies.push({ p, fig, cup, face: null, mood: [0, 0, 0, 0, 0], finish: null, group: g, tag, bubble: null, until: 0, since: 0, ready: false, now: newPose(), want: newPose(), yaw: p.post?.yaw ?? 0, head: [0, 0, 0], leg: '', fresh: true, wake: 0, woke: '', greet: 9, shout: 9, act: 'dur', vx: 0, vz: 0 }); const b = bodies.at(-1)!; g.visible = false; b.finish = async () => { // his own head follows from the worker; nobody is shown without one
      if (p.looks.own) { const f = makeFace(await sculpt(p.id), aniso); if (gone) { f.dispose(); return; } b.face = f; f.soft(quality !== 'dusuk'); fig.bones[2]!.add(f.near, f.far); parts[p.id] = fig.triangles + f.triangles; }
      await ready([fig.mesh, ...(cup ? [cup] : []), ...(b.face ? [b.face.near, b.face.far] : [])]); b.ready = true; };
  };
  const self: Interiors = {
    group, seats: lean ? [] : seats, open: new Set(lean ? [] : shops.map((s) => s.room.building)), solids: lean ? [] : shells.flatMap((s) => s.solids), onOccasion: null, clock: () => Date.now(), litInside,
    floorAt(x, z, y) { if (lean) return null; for (const s of shells) { const f = s.floor(x, z); if (f !== null && (y === undefined || (y > f - 1.2 && y < s.ceil + 0.3))) return f; } return null; },
    clearance: (a, b) => (lean ? 1 : clearance(shells, a, b)),
    inside: (x, z) => (lean ? null : shells.find((s) => s.contains(x, z))?.room.id ?? null),
    visitors(list) { visitors = list; },
    honk(x, z) { for (const b of bodies) if (!b.p.post && b.shout > 7 && Math.hypot(b.group.position.x - x, b.group.position.z - z) < 13) { b.shout = b.act === 'uyu' ? -0.7 : 0; if (b.act === 'uyu') b.wake = 14; occasion(b, 'korna'); } },
    people: () => bodies.map((b) => ({ id: b.p.id, x: b.group.position.x, y: b.group.position.y, z: b.group.position.z, vx: b.vx, vz: b.vz, r: 0.28, asleep: b.act === 'uyu' && b.wake <= 0 })),
    say(who, line) {
      const b = bodies.find((q) => q.p.id === who); if (!b || !line.text) return false; if (b.bubble) dropLabel(b.bubble);
      b.bubble = label(line.text, { size: 34, back: 'rgba(250,247,238,0.94)', color: '#2a1c12', wrap: 420 }); b.group.add(b.bubble); b.since = 0; b.until = Math.max(1, line.sure); return true;
    },
    names(list) { names = { ...list }; for (const b of bodies) { if (b.tag) dropLabel(b.tag); b.tag = names[b.p.id] ? nameTag(names[b.p.id]!) : null; if (b.tag) b.group.add(b.tag); } },
    async photos(get) {
      await Promise.all(Object.values(PHOTOS).map(async ({ cell }) => { const image = await get(cell).catch(() => null); if (!image || gone) return; pictures.push(() => inner.put(cell, image)); if (painted) pictures.splice(0).forEach((f) => f()); }));
    },
    update(dt, camera, n, hour) {
      camera.getWorldPosition(eye); clock.value += dt; night.value = n; let near = 1e9;
      for (const s of shops) { const b = s.shell.box, d = Math.hypot(Math.max(b[0] - eye.x, 0, eye.x - b[2]), Math.max(b[1] - eye.z, 0, eye.z - b[3])); near = Math.min(near, d); light(s, n, hour); }
      const up = Math.max(0, eye.y - shells[0]!.top - 10), D = Math.hypot(near, up); group.visible = D < FAR; if (!group.visible) return; build(D);
      const open = D < NEAR && shops.every((s) => s.state === 2); veil.value = open ? clamp((D - NEAR + 14) / 12, 0, 1) : 1; glow.value.setRGB(0.05, 0.04, 0.03).multiplyScalar(1 - n).add(warm.setRGB(0.9, 0.62, 0.36).multiplyScalar(0.4 * n)); street.visible = steam.visible = D < NEAR;
      const here = self.inside(eye.x, eye.z); for (const s of shops) for (const m of s.meshes) m.visible = open && (!here || here === s.room.id); // walls hide the other shop (steam.material as THREE.ShaderMaterial).uniforms.uSize!.value = renderer.domElement.height / (2 * Math.tan((((camera as THREE.PerspectiveCamera).fov ?? 60) * Math.PI) / 360)); (steam.material as THREE.ShaderMaterial).uniforms.uK!.value = 0.5 - 0.36 * n;
      for (const b of bodies) live(b, dt, D);
    },
    setQuality(q) {
      if (q === quality) return; const lite = q === 'dusuk', was = quality === 'dusuk'; quality = q; for (const b of bodies) b.face?.soft(!lite); if (lite === was) return; const m = outsideMaterial(set, outer.texture, night, lite); far.material = street.material = m; outMat.dispose(); outMat = m;
      for (const s of shops) for (const e of s.meshes) { const old = e.material as THREE.ShaderMaterial; e.material = insideMaterial(set, inner.texture, s.light, lite, old.transparent); old.dispose(); }
    },
    settled: () => !busy && bodies.every((b) => b.ready),
    stats() { let triangles = 0, calls = 0; group.traverseVisible((q) => { const m = q as THREE.Mesh; if (!m.geometry || !m.material) return; calls++; const g = m.geometry; triangles += (m as unknown as THREE.Sprite).isSprite ? 2 : (m as unknown as THREE.Points).isPoints ? 0 : (g.index?.count ?? g.getAttribute('position').count) / 3; }); return { triangles, calls, parts, took }; },
    dispose() { gone = true; worker?.terminate(); sculptor?.terminate(); for (const b of bodies) { b.fig.dispose(); b.cup?.geometry.dispose(); b.face?.dispose(); (b.cup?.material as THREE.Material | undefined)?.dispose(); if (b.tag) dropLabel(b.tag); if (b.bubble) dropLabel(b.bubble); } for (const s of shops) for (const m of s.meshes) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } outMat.dispose(); for (const t of trash) t.dispose(); group.removeFromParent(); },
  };
  const eye = new THREE.Vector3(), warm = new THREE.Color(), pictures: (() => void)[] = []; let painted = false, busy = true, worker: Worker | null = null;

  /** Light of a room by the hour: daylight through the fronts, lamps while the shop is open and dimly after that. */
  function light(s: Shop, n: number, hour: number) {
    const { light: q } = s.room, [a, b] = s.room.open, on = hour >= a && hour < b ? 1 - 0.3 * (1 - n) * (s.room.id === 'kahve' ? 1 : 0.4) : q.night, L: RoomLight = s.light, day = 1 - n;
    L.lamp.set(q.color).multiplyScalar(q.k * on); L.win.setRGB(1, 1.02, 1.05).multiplyScalar(0.05 + 1.9 * day); L.amb.set(q.color).multiplyScalar(0.3 * q.k * on).add(warm.setRGB(0.9, 0.95, 1.05).multiplyScalar(0.02 + 0.17 * day));
  }
  /** Longest time one piece of work has kept the page, ms, by name. */
  const took: Record<string, number> = {}, timed = <T>(name: string, f: () => T): T => { const t = performance.now(), v = f(); took[name] = Math.max(took[name] ?? 0, Math.round(performance.now() - t)); return v; };
  /** Lets the graphics driver translate the shaders in the background; until then a thing stays hidden, instead of stopping the picture. */
  async function ready(list: THREE.Object3D[]): Promise<void> { let scene: THREE.Object3D = group; while (scene.parent) scene = scene.parent; const c = new THREE.PerspectiveCamera(), was = list.map((q) => q.visible); list.forEach((q) => { q.visible = true; }); const all = list.map((q) => renderer.compileAsync(q, c, scene as THREE.Scene)); list.forEach((q, i) => { q.visible = was[i]!; }); await Promise.all(all).catch(() => undefined); }
  /** Builds the rooms bit by bit when somebody comes near. */
  function build(D: number) {
    busy = false; if (D > BUILD || lean) return;
    if (!painted) { busy = true; if (!timed('iç atlas', () => inner.step(5))) return; painted = true; pictures.splice(0).forEach((f) => f()); return; }
    for (const s of shops) {
      if (s.state === 2) continue; busy = true;
      if (s.state === 0) { s.state = 1; const q = timed('ışık girdisi', () => bakeInput(s.kit, s.shell)); worker ??= new Worker(new URL('./bake.worker.ts', import.meta.url), { type: 'module' }); worker.onmessage = ({ data: m }: MessageEvent<{ id: number; out: Uint8Array[] }>) => { shops[m.id]!.baked = m.out; if (shops.every((v) => v.baked || v.state === 2)) { worker?.terminate(); worker = null; } }; worker.postMessage({ id: shops.indexOf(s), q }, [q.items.buffer, ...q.meshes.flatMap((v) => [v.pos.buffer, v.nor.buffer, v.item.buffer])]); return; }
      if (!s.baked) continue; // under way
      ([[s.kit.solid, false], [s.kit.clear, true]] as const).forEach(([b, thin], k) => { const m = timed(`${s.room.id} ağı`, () => mesh(b, insideMaterial(set, inner.texture, s.light, quality === 'dusuk', thin), `${s.room.id}${thin ? '-ince' : ''}`, thin ? 2 : 0, s.baked![k])); trash.pop(); m.visible = false; s.meshes.push(m); group.add(m); for (const q of [b.pos, b.nor, b.uv, b.col, b.lay, b.item, b.idx]) q.length = 0; });
      s.baked = null; void ready(s.meshes).then(() => { s.state = 2; }); return;
    }
    if (shops.every((s) => s.state === 2)) for (const b of bodies) if (b.finish) { void b.finish(); b.finish = null; busy = true; return; } // rooms first, then the heads
  }
  /** Somebody has something to say; the recorded line wins over the written one. */
  function occasion(b: Body, why: Occasion) {
    const p = b.group.position; if (!visitors.some((v) => Math.hypot(v.x - p.x, v.z - p.z) < 10)) return; const seed = Math.floor(self.clock() / 1000), line = self.onOccasion?.(b.p.id, why, { x: p.x, y: p.y + 1.6, z: p.z }, seed); if (line === null) return;
    if (line) { self.say(b.p.id, line); return; } const list = b.p.lines[why]; if (list?.length) { const text = list[Math.floor(random(seed ^ b.p.id.length)() * list.length)]!; self.say(b.p.id, { text, sure: 1.2 + text.length * 0.055 }); }
  }
  function live(b: Body, dt: number, D: number) {
    const post = b.p.post, g = b.group, here = self.inside(eye.x, eye.z), shown = post ? D < 34 && shops.every((s) => s.state === 2) && (!here || here === post.room) : D < 95 && (!here || (self.inside(g.position.x, g.position.z) ?? here) === here); g.visible = shown && b.ready; if (!g.visible && post) { b.fresh = true; return; }
    const ms = self.clock(), n = post ? null : whereIs(b.p.id as 'sahip' | 'dost', ms), x = n?.x ?? post!.x, z = n?.z ?? post!.z, y = self.floorAt(x, z) ?? heightAt(x, z); let act = n?.act ?? post!.act; const t = n?.t ?? (ms / 1000) % 3600;
    b.vx = n && n.speed && !b.fresh ? (x - g.position.x) / Math.max(dt, 1e-3) : 0; b.vz = n && n.speed && !b.fresh ? (z - g.position.z) / Math.max(dt, 1e-3) : 0; if (Math.hypot(b.vx, b.vz) > 3) b.vx = b.vz = 0;
    const yaw = n?.yaw ?? post!.yaw; b.yaw = b.fresh ? yaw : lerpAngle(b.yaw, yaw, ease(7, dt)); g.position.set(x, b.fresh ? y : g.position.y + (y - g.position.y) * ease(14, dt), z); g.rotation.set(0, b.yaw, 0);
    // The nearest player, seen from the body
    let near = 1e9, vx = 0, vz = 0; for (const v of visitors) { const d = Math.hypot(v.x - x, v.z - z); if (d < near) (near = d), (vx = v.x), (vz = v.z); }
    b.greet += dt; b.shout += dt; if (b.wake > 0) b.wake -= dt; const leg = n?.leg ?? ''; if (leg !== b.leg) { b.leg = leg; if (n?.say && act !== 'uyu') occasion(b, n.say); }
    let stand = false; if (act === 'uyu') { if (near < 2.4 && b.woke !== leg) { b.woke = leg; b.wake = 16; occasion(b, 'uyandi'); } if (b.wake > 0) { stand = b.wake > 12.5; act = stand ? 'dur' : 'otur'; } } b.act = act;
    const seated = !stand && (SITS.has(act) && !!n?.sit); pose({ act, t, phase: ((n?.dist ?? 0) / 1.233) * Math.PI * 2, speed: n?.speed ?? 0, seated, tall: n?.sit === 'tabure' }, b.want);
    // Looks at whoever comes close; waves at those who come in
    const awake = act !== 'uyu', to = wrap(Math.atan2(-(vx - x), -(vz - z)) - b.yaw), see = awake && near < 4.5 && Math.abs(to) < 1.9 && act !== 'ciddi' && act !== 'pazu' ? clamp((4.5 - near) / 1.5, 0, 1) : 0; b.head[2] += ((act === 'telefon' || act === 'raf' ? see * 0.4 : see) - b.head[2]) * ease(4, dt); if (see > 0) { b.head[0] = lerpAngle(b.head[0], to, ease(6, dt)); b.head[1] = 0.02; } if (b.head[2] > 0.01) look(b.want, b.head[0], b.head[1], b.head[2]);
    if (b.greet < 1.7) greet(b.want, b.greet, Math.min(1, b.greet * 5, (1.7 - b.greet) * 4)); if (b.shout > 0 && b.shout < 2.2) shout(b.want, b.shout, Math.min(1, b.shout * 6, (2.2 - b.shout) * 3));
    let speak = false; if (b.bubble) { b.since += dt; speak = b.since < b.until; if (b.since > b.until + 0.4) { dropLabel(b.bubble); b.bubble = null; } } if (speak) talk(b.want, b.since, 1);
    mixPose(b.now, b.want, b.fresh ? 1 : ease(act === 'yuru' ? 14 : b.wake > 15 ? 16 : 6, dt)); applyPose(b.fig.bones, b.now); b.fresh = false;
    const open = speak ? Math.sin(b.since * 17) + Math.sin(b.since * 11.3) > 0.15 : act === 'uyu' || (b.shout > 0 && b.shout < 1.8) || (act === 'gul' && Math.sin(t * 9) > -0.4), cupUp = act === 'kahve' || act === 'otur' && !stand && b.p.id === 'sahip' && b.wake <= 0;
    if (b.cup) { b.cup.visible = cupUp; if (cupUp) { g.updateMatrixWorld(true); holdCup(b.cup, b.fig.bones, g, act === 'kahve' ? sip(t) : 0); } }
    if (b.face) { // expression: mouth, smile, gravity, lids
      const shut = act === 'uyu' ? 1 : (ms / 1000 + b.p.id.length * 0.7) % 4.3 < 0.13 ? 1 : act === 'telefon' ? 0.45 : 0, angry = b.shout > 0 && b.shout < 2, want = [ // jaw, smile, grin, gravity, lids
        speak ? 0.1 + 0.38 * Math.max(0, Math.sin(b.since * 17) + Math.sin(b.since * 11.3)) * 0.7 : act === 'uyu' ? 0.8 : angry ? 0.9 : 0, act === 'gul' ? 0 : b.greet < 2.5 ? 0.9 : act === 'anlat' || act === 'dinle' ? 0.3 : act === 'uyu' ? 0 : 0.1,
        act === 'gul' ? (b.p.id === 'sahip' ? 1 : 0.7) * (0.88 + 0.12 * Math.sin(t * 3)) : act === 'pazu' ? 0.55 : angry ? 0.35 : 0, act === 'ciddi' || act === 'omuz' ? 1 : angry ? 0.9 : 0, shut];
      want.forEach((v, i) => { b.mood[i] = b.mood[i]! + (v - b.mood[i]!) * ease(i === 4 ? 38 : i ? 6 : 20, dt); b.face!.set(MORPHS[i]!, b.mood[i]!); }); const close = Math.hypot(eye.x - x, eye.z - z) < 7.5; b.face.near.visible = close; b.face.far.visible = !close; b.face.near.castShadow = b.face.far.castShadow = !self.inside(x, z) && D < 45;
    }
    b.fig.show.value = (act === 'telefon' ? 1 << PART.telefon : 0) | (n?.shoes ? 1 << PART.galos : 0) | (n?.buds && (act === 'telefon' || act === 'raf' || act === 'yuru') ? 1 << PART.kulaklik : 0) | (act === 'omuz' || act === 'goster' ? 1 << PART.isaret : 1 << PART.el) | (act === 'uyu' || (ms / 1000 + b.p.id.length * 0.7) % 4.3 < 0.12 ? 1 << PART.gozkapak : 0) | (open ? 1 << PART.agiz : 0);
    b.fig.mesh.castShadow = !self.inside(x, z) && D < 45; const dist = Math.hypot(eye.x - x, eye.z - z), top = seated && n?.sit === 'sandalye' ? 1.5 : 1.9; if (b.tag) { b.tag.visible = dist < 45; const s = clamp(dist * 0.036, 0.11, 0.8) / b.p.size; b.tag.scale.set(s * (b.tag.userData.ratio as number), s, 1); b.tag.position.y = top; }
    if (b.bubble) { const s = (clamp(dist * 0.04, 0.12, 0.6) * (b.bubble.userData.lines as number)) / b.p.size; b.bubble.scale.set(s * (b.bubble.userData.ratio as number), s, 1); b.bubble.position.y = top + (b.tag ? b.tag.scale.y + 0.03 : 0); }
  }
  const step = self.update; self.update = (dt, camera, n, hour) => { // who has come in since the last frame?
    for (const v of visitors) { const now = self.inside(v.x, v.z), was = where.get(v.id); if (was !== undefined && now && now !== was) { const b = bodies.filter((q) => !q.p.post && q.act !== 'uyu' && q.act !== 'ciddi' && q.act !== 'omuz' && q.greet > 8 && self.inside(q.group.position.x, q.group.position.z) === now)[0]; if (b) { b.greet = 0; occasion(b, 'selam'); } } where.set(v.id, now); }
    const own = shops.map((s) => ({ s, d: Math.hypot((s.shell.box[0] + s.shell.box[2]) / 2 - eye.x, (s.shell.box[1] + s.shell.box[3]) / 2 - eye.z) })).sort((a, b) => a.d - b.d); step(dt, camera, n, hour); setSlots(own.map((q) => q.s.light));
  };
  // Bodies are put together behind the loading screen, one at a time, so that walking up to the shops costs nothing
  if (!lean) for (const p of PEOPLE) { await new Promise<void>((r) => { setTimeout(r, 0); }); timed(p.id, () => make(p)); }
  return self;
}
