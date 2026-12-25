import * as THREE from 'three';
import { MORPHS, type HeadMesh } from './head';
import type { HeadParts } from './head.worker';
import { litInside } from './light';

/** Head of one person on the bone of a body: near and far shape, expressions, blinking. */
export interface Face { near: THREE.Mesh; far: THREE.Mesh; set(k: (typeof MORPHS)[number], v: number): void; triangles: number; dispose(): void }
/** The line of the eyes (a little lower than on the shared body, whose neck is long) and the joint of the head in the resting body, m. */
const EYES = 1.641, JOINT = [1.49, 0.005] as const;

function shape(h: HeadMesh): THREE.BufferGeometry {
  // The sculptor looks at the face, the body looks along -z: half a turn, millimetres to metres
  const turn = (a: Float32Array, k: number, at: boolean) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { o[i] = -a[i]! * k; o[i + 1] = a[i + 1]! * k + (at ? EYES - JOINT[0] : 0); o[i + 2] = -a[i + 2]! * k - (at ? JOINT[1] - 0.002 : 0); } return new THREE.BufferAttribute(o, 3); };
  const g = new THREE.BufferGeometry(); g.setAttribute('position', turn(h.pos, 0.001, true)); g.setAttribute('normal', turn(h.nor, 1, false)); g.setAttribute('uv', new THREE.BufferAttribute(h.uv, 2)); g.setIndex(h.pos.length / 3 > 65535 ? new THREE.BufferAttribute(h.idx, 1) : new THREE.BufferAttribute(new Uint16Array(h.idx), 1));
  g.morphAttributes.position = h.morphs.map((m) => turn(m.pos, 0.001, false)); g.morphAttributes.normal = h.morphs.map((m) => turn(m.nor, 1, false)); g.morphTargetsRelative = true; g.computeBoundingSphere(); return g;
}
export function makeFace(p: HeadParts, aniso: number): Face {
  const map = new THREE.DataTexture(p.sheet as Uint8Array<ArrayBuffer>, p.size, p.size, THREE.RGBAFormat); map.colorSpace = THREE.SRGBColorSpace; map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter; map.generateMipmaps = true; map.anisotropy = aniso; map.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide }); m.name = 'yuz'; m.shadowSide = THREE.BackSide;
  // Alpha of the sheet is the roughness
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 sheet=texture2D(map,vMapUv); diffuseColor.rgb*=sheet.rgb;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sheet.a;'); }; m.customProgramCacheKey = () => 'yuz'; litInside(m);
  // Light comes through thin skin: the edges glow a little redder than the rest
  const before = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '{ float rim=1.-abs(dot(normal,normalize(vViewPosition))); float skin=smoothstep(.12,.3,diffuseColor.r); outgoingLight*=mix(vec3(1.),vec3(1.1,.98,.94),skin*(.35+rim*rim)); }\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => `${key}|deri`;
  const near = new THREE.Mesh(shape(p.near), m), far = new THREE.Mesh(shape(p.far), m); far.visible = false; for (const q of [near, far]) { q.updateMorphTargets(); q.receiveShadow = true; q.frustumCulled = false; }
  return { near, far, set(k, v) { const i = MORPHS.indexOf(k); for (const q of [near, far]) q.morphTargetInfluences![i] = v; }, triangles: p.near.idx.length / 3, dispose() { near.geometry.dispose(); far.geometry.dispose(); m.dispose(); map.dispose(); } };
}
