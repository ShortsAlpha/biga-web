import * as THREE from 'three';
import { createWorld, type World } from '../../world/index';
import { U } from '../../world/shared';
import type { Quality } from '../worldApi';
import { createNpcs, type Car } from './index';

/** Inspection page for the people only: /src/game/npc/demo.html?quality=. No input; look() moves the camera. */
const query = new URLSearchParams(location.search);
const quality = (query.get('quality') ?? 'yuksek') as Quality;
// A light town with all of its people, for busy computers: ?quality=dusuk&npc=yuksek
const crowd = (query.get('npc') ?? quality) as Quality;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.info.autoReset = false;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 6000);
/** ?duz=1: the same people on a plain floor with sun and shadows; ready in seconds. */
async function plain(): Promise<Pick<World, 'data' | 'groundAt' | 'collide' | 'clearance' | 'slots' | 'fittings' | 'settled' | 'update'>> {
  renderer.shadowMap.enabled = true;
  const sun = new THREE.DirectionalLight(0xfff1dc, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, far: 80 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9a958c }));
  floor.receiveShadow = true;
  scene.background = new THREE.Color(0xa9c0d0);
  scene.add(sun, sun.target, floor);
  // After 20 o'clock the sun is gone and a street lamp stands over everybody.
  const lamp = new THREE.DataTexture(new Uint8Array([200]), 1, 1, THREE.RedFormat);
  lamp.needsUpdate = true;
  U.uLamp.value = lamp;
  const sky = new THREE.HemisphereLight(0xdfe9f2, 0x8a8172, 1.6);
  scene.add(sky);
  const data = (await (await fetch('/world/world.json')).json()) as World['data'];
  return {
    data, slots: [], fittings: [], groundAt: () => 0, clearance: () => 1, settled: () => true,
    collide: (x, z) => ({ x, z, hit: false, nx: 0, nz: 0 }),
    update: (_dt, c, h) => { const night = h > 20 ? 1 : 0; U.uNight.value = night; sun.intensity = night ? 0 : 3; sky.intensity = night ? 0.12 : 1.6; sun.target.position.copy(c.position); sun.position.copy(c.position).add(new THREE.Vector3(18, 30, 12)); },
  };
}
const world = query.has('duz') ? await plain() : await createWorld({ scene, renderer, quality, onProgress: (p) => void (document.title = `dünya %${Math.round(p * 100)}`) });

document.title = 'insanlar';
const npcs = createNpcs({ data: world.data, groundAt: world.groundAt, quality: crowd, collide: world.collide, slots: world.slots, fittings: world.fittings });
scene.add(npcs.group);

let hour = 11;
let time = Date.UTC(2026, 5, 1, 8);
let cars: Car[] = [];
let players: { x: number; z: number }[] | undefined = [];
let calm = 0;
let last = performance.now();
let calls = 0;
const costs: number[] = [];
const hook = {
  world, npcs,
  get ready() { return npcs.ready && calm > 25; },
  look(x: number, z: number, tx: number, tz: number, up = 1.7, aim = 1.1) {
    camera.position.set(x, world.groundAt(x, z) + up, z);
    camera.lookAt(tx, world.groundAt(tx, tz) + aim, tz);
    calm = 0;
  },
  setHour(h: number) { hour = h; calm = 0; },
  setTime(ms: number) { time = ms; },
  setCars(c: Car[]) { cars = c; },
  setPlayers(p: { x: number; z: number }[] | undefined) { players = p; },
  /** Shaders the graphics card refused, with the reason. */
  shaders: () => {
    const gl = renderer.getContext();
    return (renderer.info.programs ?? []).flatMap((p) => {
      const q = p.program as WebGLProgram;
      if (gl.getProgramParameter(q, gl.LINK_STATUS)) return [];
      return [{ name: (p as unknown as { name: string }).name, key: p.cacheKey.slice(-80), why: gl.getProgramInfoLog(q), vertex: gl.getShaderInfoLog(p.vertexShader as WebGLShader), fragment: gl.getShaderInfoLog(p.fragmentShader as WebGLShader) }];
    });
  },
  stats: () => ({ ...npcs.stats(), all: calls, worst: Math.max(...costs.slice(-300)), mean: costs.slice(-300).reduce((a, b) => a + b, 0) / Math.min(300, costs.length) }),
};
(window as unknown as { __npc: typeof hook }).__npc = hook;
renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt * 1000;
  for (const c of cars) (c.x += (c.vx ?? 0) * dt), (c.z += (c.vz ?? 0) * dt);
  world.update(dt, camera, hour);
  const t = performance.now();
  npcs.update(dt, time, hour, camera, cars, players);
  costs.push(performance.now() - t);
  renderer.info.reset();
  renderer.render(scene, camera);
  calls = renderer.info.render.calls;
  calm = world.settled() ? calm + 1 : 0;
});
