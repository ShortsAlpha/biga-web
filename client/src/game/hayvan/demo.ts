import * as THREE from 'three';
import { U } from '../../world/shared';
import { AnimalMesh, BoneSheet, type Coat } from './cizim';
import { stand, strideOf, type Is, type Mood } from './durus';
import { BIRDS, FOURS, openBodies, type Bodies, type Cins } from './govde';
import file from './govde.bin?url';
import { STANCE, TEXELS } from './kemik';
import { birdOf, calm, KTEXELS, pose, type Kanatli, type Wing } from './kuslar';
import { coatOf } from './renkler';
import { turOf, type Dortayak } from './turler';

/** Inspection page for the animals alone, without the town: /src/game/hayvan/demo.html. show() puts animals on a plain floor. */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa9c0d0);
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.05, 200);
const sun = new THREE.DirectionalLight(0xfff1dc, 3);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(4096);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.004;
Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, far: 60 });
sun.position.set(-8, 14, -9);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8f8a82 }));
floor.receiveShadow = true;
scene.add(sun, floor, new THREE.HemisphereLight(0xdfe9f2, 0x8a8172, 1.5));
const lamp = new THREE.DataTexture(new Uint8Array([160]), 1, 1, THREE.RedFormat);
lamp.needsUpdate = true;
U.uLamp.value = lamp;

interface One { cins: Cins; x: number; z?: number; yaw?: number; seed?: number; lod?: number; is?: Is; t?: number; v?: number; coat?: Partial<Coat>; wing?: Partial<Wing>; y?: number }
const bodies: Bodies = openBodies(await (await fetch(file)).arrayBuffer());
const sheet = new BoneSheet();
const meshes = new Map<string, AnimalMesh>();
for (const k of [...FOURS, ...BIRDS]) bodies[k]!.forEach((b, i) => {
  const m = new AnimalMesh(k, b, 40, sheet.texture);
  m.mesh.castShadow = true;
  meshes.set(k + i, m);
  scene.add(m.mesh);
});
const o = new Float32Array(STANCE);
const m4 = new THREE.Matrix4();
let list: One[] = [];
let clock = 0;
let run = true;
function draw(): void {
  sheet.begin();
  for (const m of meshes.values()) m.begin();
  for (const a of list) {
    const four = (FOURS as readonly string[]).includes(a.cins);
    const at = sheet.take(four ? TEXELS : KTEXELS);
    const seed = a.seed ?? 0.3;
    let eye = 1;
    if (four) {
      const k = a.cins as Dortayak;
      const v = a.v ?? 0;
      const mood: Mood = { t: a.t ?? clock, clock, v, way: a.t !== undefined ? a.t * strideOf(k, v) : clock * v, seed: (seed * 7919) % 1 };
      stand(k, a.is ?? 'dur', mood, o);
      eye = o[21]!;
      turOf(k).bones.solve(o, sheet.data, at * 4);
    } else pose(birdOf(a.cins as Kanatli), { ...calm(), ...a.wing }, sheet.data, at * 4);
    m4.makeRotationY(a.yaw ?? 0).setPosition(a.x, a.y ?? 0, a.z ?? 0);
    meshes.get(a.cins + (a.lod ?? 0))!.add(m4, at, eye, { ...coatOf(a.cins, seed), ...a.coat });
  }
  sheet.end();
  for (const m of meshes.values()) m.end();
  renderer.render(scene, camera);
}
const hook = {
  show(l: One[], cam: [number, number, number], to: [number, number, number], fov = 40) {
    list = l;
    camera.position.set(...cam);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    camera.lookAt(...to);
    draw();
  },
  time(t: number) { clock = t; run = false; draw(); },
  night(on: boolean) { U.uNight.value = on ? 1 : 0; sun.intensity = on ? 0.15 : 3; },
  errors: () => { const gl = renderer.getContext(); return (renderer.info.programs ?? []).flatMap((p) => (gl.getProgramParameter(p.program as WebGLProgram, gl.LINK_STATUS) ? [] : [gl.getProgramInfoLog(p.program as WebGLProgram), gl.getShaderInfoLog(p.fragmentShader as WebGLShader), gl.getShaderInfoLog(p.vertexShader as WebGLShader)])); },
};
(window as unknown as { __hayvan: typeof hook }).__hayvan = hook;
let last = performance.now();
renderer.setAnimationLoop(() => {
  const now = performance.now();
  if (run) (clock += (now - last) / 1000), draw();
  last = now;
});
