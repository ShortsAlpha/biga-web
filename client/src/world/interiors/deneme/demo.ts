import * as THREE from 'three';
import { Avatar } from '../../../game/avatar';
import { Rig, type Followed } from '../../../game/camera';
import type { Input } from '../../../game/input';
import type { World as GameWorld } from '../../../game/worldApi';
import { makeWalker, stepWalker } from '../../../game/walker';
import { applyPose, newPose } from '../../../game/models/human';
import { createView } from '../../../render/index';
import type { Quality } from '../../types';
import type { Interiors } from '..';
import { miniWorld } from './mini';
import { script, SPOTS, walkPath } from '../people';
import { seatPose, sip } from '../poses';

/** The town around the shops with the game's own walker, camera and figures; driven by shots.mjs through `window.__i`. */
const q = new URLSearchParams(location.search), quality = (q.get('quality') ?? 'orta') as Quality, renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); document.body.appendChild(renderer.domElement); renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 6000); camera.rotation.order = 'YXZ'; renderer.setSize(innerWidth, innerHeight, false);
const view = createView({ renderer, scene, camera, quality }); view.setSize(innerWidth, innerHeight, 1);
const options = { scene, renderer, quality, onProgress: (p: number) => { document.title = `%${Math.round(p * 100)}`; } }, world = q.has('tam') ? ((await (await import('../../index')).createWorld(options)) as unknown as Awaited<ReturnType<typeof miniWorld>>) : await miniWorld(options), rooms: Interiors = world.rooms;
let hour = 13, ms = 0, live = false, calm = 0, frames = 0, last = performance.now(), cpu = 0; rooms.clock = () => ms; rooms.names({ sahip: 'Sahip', dost: 'Dost' });
const rig = new Rig(camera), me = makeWalker(-20, 0, 56, 0), people: Avatar[] = [], input = { mouseX: 0, mouseY: 0, wheel: 0 } as unknown as Input; me.y = world.groundAt(me.x, me.z); let walking = false;
const followed = (): Followed => ({ x: me.x, y: me.y, z: me.z, yaw: me.yaw, vx: me.vx, vz: me.vz, car: null });
const sitters: { a: Avatar; pose: ReturnType<typeof newPose>; cup: number; bones: THREE.Bone[]; tall: boolean }[] = [];
const frame = (dt: number) => {
  if (live) ms += dt * 1000; if (walking) { rig.update(dt, followed(), input, world as unknown as GameWorld); people[0]?.group.position.set(me.x, me.y, me.z); people[0]?.group.rotation.set(0, me.yaw, 0); people[0]?.update(dt, Math.hypot(me.vx, me.vz) > 0.3 ? 'yuru' : 'dur', Math.hypot(me.vx, me.vz)); people[0]?.body(!rig.tight); }
  for (const s of sitters) { seatPose(s.pose, frames / 60, sip(frames / 60 + s.cup, 9), s.tall); applyPose(s.bones, s.pose); }
  const t = performance.now(); world.update(dt, camera, hour); const own = performance.now() - t; cpu += (own - cpu) * 0.1; renderer.info.reset(); view.render(dt, { hour, night: world.night() }); frames++; if (performance.now() - t > 400) console.warn(`süre: dünya ${Math.round(own)}, çizim ${Math.round(performance.now() - t - own)}`); calm = world.settled() && rooms.settled() ? calm + 1 : 0;
};
renderer.setAnimationLoop(() => { const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; frame(dt); const took = performance.now() - now; if (took > 700 || frames < 3) console.warn(`süre kare ${frames}: ${Math.round(took)} (${Math.round(now)})`); });
const api = {
  /** Server second at which somebody is `into` seconds into an act. */
  moment(who: 'sahip' | 'dost', act: string, into = 8): number { for (let k = 100; k < 200; k++) for (const l of script(k)[who]) if (l.act === act && l.t1 - l.t0 > into) return k * 900 + l.t0 + into; return 0; },
  world, rooms, scene, camera, renderer, me, SPOTS, script, walkPath, get calm() { return calm; }, get frames() { return frames; }, time(t: number, run = false) { ms = t * 1000; live = run; }, hour(h: number) { hour = h; },
  look(x: number, y: number, z: number, tx: number, ty: number, tz: number, fov = 62) { walking = false; camera.fov = fov; camera.updateProjectionMatrix(); const f = world.groundAt(x, z); camera.position.set(x, f + y, z); camera.lookAt(tx, world.groundAt(tx, tz) + ty, tz); calm = 0; },
  /** Walks the given way like a player and tells where he got stuck and what the camera did on the way. */
  walk(way: number[], run = false) {
    const out = { ok: true, stuck: null as null | number[], seconds: 0, least: 9, in: [] as string[], camIn: 0, camBad: 0, steps: 0 }; walking = true; me.x = way[0]!; me.z = way[1]!; me.y = world.groundAt(me.x, me.z); me.vx = me.vz = 0; rig.cut(Math.atan2(-(way[2]! - way[0]!), -(way[3]! - way[1]!)));
    for (let i = 2; i < way.length; i += 2) { let n = 0; for (; Math.hypot(way[i]! - me.x, way[i + 1]! - me.z) > 0.25; n++) {
      if (n > 60 * 14) { out.ok = false; out.stuck = [me.x, me.z, way[i]!, way[i + 1]!].map((v) => +v.toFixed(2)); return out; } const dx = way[i]! - me.x, dz = way[i + 1]! - me.z, l = Math.hypot(dx, dz); stepWalker(me, { dx: dx / l, dz: dz / l, run, jump: false }, world as unknown as GameWorld, [], null, 1 / 60);
      const want = Math.atan2(-dx, -dz); rig.yaw += Math.atan2(Math.sin(want - rig.yaw), Math.cos(want - rig.yaw)) * 0.06; rig.update(1 / 60, followed(), input, world as unknown as GameWorld); out.seconds += 1 / 60; out.steps++; const c = camera.position, r = rooms.inside(me.x, me.z), d = Math.hypot(c.x - me.x, c.z - me.z); if (r && out.in.at(-1) !== r) out.in.push(r); if (r) { out.least = Math.min(out.least, d); if (rooms.inside(c.x, c.z) === r) out.camIn++; else if (rooms.floorAt(c.x, c.z) === null && !doorway(c)) out.camBad++; }
    } } return out;
  },
  /** Where the friends' ways touch something solid, over all scenes. */
  route() { const hits: string[] = [], seen = new Set<string>(); for (let k = 100; k < 112; k++) for (const who of ['sahip', 'dost'] as const) for (const l of script(k)[who]) { if (!l.path) continue; const p = l.path; for (let i = 6; i + 9 < p.length; i += 2) { const L = Math.hypot(p[i + 2]! - p[i]!, p[i + 3]! - p[i + 1]!); for (let d = 0; d < L; d += 0.15) { const x = p[i]! + ((p[i + 2]! - p[i]!) * d) / L, z = p[i + 1]! + ((p[i + 3]! - p[i + 1]!) * d) / L, c = world.collide(x, z, 0.22, world.groundAt(x, z)), key = `${x.toFixed(1)},${z.toFixed(1)}`; if (c.hit && Math.hypot(c.x - x, c.z - z) > 0.03 && !seen.has(key)) { seen.add(key); hits.push(`${key}:${Math.hypot(c.x - x, c.z - z).toFixed(2)}`); } } } } return hits; },
  stand(x: number, z: number, yaw: number, pitch = -0.12) { walking = true; me.x = x; me.z = z; me.y = world.groundAt(x, z); me.yaw = yaw; me.vx = me.vz = 0; rig.cut(yaw); rig.pitch = pitch; calm = 0; },
  person(name: string, color: string) { const a = new Avatar(name, color); a.group.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !(o as THREE.Sprite).isSprite) rooms.litInside(m); }); scene.add(a.group); people.push(a); return people.length - 1; },
  sit(i: number, id: string, cup = 0) { const s = rooms.seats.find((v) => v.id === id)!, a = people[i]!; a.group.position.set(s.x, world.groundAt(s.x, s.z), s.z); a.group.rotation.set(0, s.yaw, 0); a.tag.position.y = 1.5; a.tag.scale.setScalar(0.12).x *= a.tag.userData.ratio as number; sitters.push({ a, pose: newPose(), cup, bones: (a as unknown as { bones: THREE.Bone[] }).bones, tall: s.kind === 'tabure' }); },
  /** Pictures of what the room looks like without everything else, for its price. */
  cost() { const all = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; return { all, own: rooms.stats(), cpu: +cpu.toFixed(2) }; },
};
/** Is the camera in the opening of a door? Then it may stand outside. */
function doorway(c: THREE.Vector3): boolean { return rooms.solids.every((s) => !s.cam || !(c.y > s.y0 && c.y < s.y1) || !within(s.p, c.x, c.z)); }
function within(p: number[], x: number, z: number) { let c = false; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) if (p[i + 1]! > z !== p[j + 1]! > z && x < ((p[j]! - p[i]!) * (z - p[i + 1]!)) / (p[j + 1]! - p[i + 1]!) + p[i]!) c = !c; return c; }
export type Api = typeof api;
(window as unknown as { __i: Api }).__i = api;
