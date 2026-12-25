import * as THREE from 'three';
import { MORPHS, type HeadMesh, type Sheet } from './head';
import type { HeadParts } from './head.worker';
import { litInside } from './light';

/** Head of one person on the bone of a body: near and far shape, expressions, blinking. */
export interface Face { near: THREE.Mesh; far: THREE.Mesh; set(k: (typeof MORPHS)[number], v: number): void; triangles: number; /** Soft edges need several samples a pixel; without them (low quality) hair is cut out hard and stays opaque. */ soft(on: boolean): void; dispose(): void }
/** The line of the eyes (a little lower than on the shared body, whose neck is long) and the joint of the head in the resting body, m. */
const EYES = 1.641, JOINT = [1.49, 0.005] as const;

/** Half a turn and millimetres to metres: the sculptor looks at the face, the body looks along -z. */
const turn = (a: Float32Array, k: number, at: boolean) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { o[i] = -a[i]! * k; o[i + 1] = a[i + 1]! * k + (at ? EYES - JOINT[0] : 0); o[i + 2] = -a[i + 2]! * k - (at ? JOINT[1] - 0.002 : 0); } return new THREE.BufferAttribute(o, 3); };
function plain(h: Sheet): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute('position', turn(h.pos, 0.001, true)); g.setAttribute('normal', turn(h.nor, 1, false)); g.setAttribute('uv', new THREE.BufferAttribute(h.uv, 2)); g.setIndex(h.pos.length / 3 > 65535 ? new THREE.BufferAttribute(h.idx, 1) : new THREE.BufferAttribute(new Uint16Array(h.idx), 1)); g.computeBoundingSphere(); return g; }
function shape(h: HeadMesh): THREE.BufferGeometry {
  const g = plain(h);
  g.morphAttributes.position = h.morphs.map((m) => turn(m.pos, 0.001, false)); g.morphAttributes.normal = h.morphs.map((m) => turn(m.nor, 1, false)); g.morphTargetsRelative = true; return g;
}
export function makeFace(p: HeadParts, aniso: number): Face {
  const map = new THREE.DataTexture(p.sheet as Uint8Array<ArrayBuffer>, p.size, p.size, THREE.RGBAFormat); map.colorSpace = THREE.SRGBColorSpace; map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter; map.generateMipmaps = true; map.anisotropy = aniso; map.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide }); m.name = 'yuz'; m.shadowSide = THREE.BackSide;
  // Alpha of the sheet is the roughness
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 sheet=texture2D(map,vMapUv); diffuseColor.rgb*=sheet.rgb;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=sheet.a;'); }; m.customProgramCacheKey = () => 'yuz'; litInside(m);
  // Light comes through thin skin: the edges glow a little redder than the rest
  const before = m.onBeforeCompile, key = m.customProgramCacheKey(); m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', '{ float rim=1.-abs(dot(normal,normalize(vViewPosition))); float skin=smoothstep(.12,.3,diffuseColor.r); outgoingLight*=mix(vec3(1.),vec3(1.1,.98,.94),skin*(.35+rim*rim)); }\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => `${key}|deri`;
  // Hair: soft-edged cards, matte; light runs a little round the strands
  const strands = new THREE.DataTexture(p.strands as Uint8Array<ArrayBuffer>, 512, 512, THREE.RGBAFormat); strands.colorSpace = THREE.SRGBColorSpace; strands.minFilter = THREE.LinearMipmapLinearFilter; strands.magFilter = THREE.LinearFilter; strands.generateMipmaps = true; strands.anisotropy = aniso; strands.needsUpdate = true;
  const h = new THREE.MeshStandardMaterial({ map: strands, side: THREE.DoubleSide, roughness: 1, alphaTest: 0.3, envMapIntensity: 0.4 }); h.name = 'sac'; h.shadowSide = THREE.DoubleSide;
  h.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal); nonPerturbedNormal=normal;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor*=.25; material.specularColorBlended*=.25;'); }; h.customProgramCacheKey = () => 'sac'; litInside(h);
  const near = new THREE.Mesh(shape(p.near), m), far = new THREE.Mesh(shape(p.far), m); far.visible = false; for (const q of [near, far]) { q.updateMorphTargets(); q.receiveShadow = true; q.frustumCulled = false; const c = new THREE.Mesh(plain((q === near ? p.near : p.far).hair), h); c.frustumCulled = false; c.receiveShadow = true; q.add(c); }
  return { near, far, set(k, v) { const i = MORPHS.indexOf(k); for (const q of [near, far]) q.morphTargetInfluences![i] = v; }, soft(on) { if (h.alphaToCoverage === on) return; h.alphaToCoverage = on; h.alphaTest = on ? 0.3 : 0.42; h.needsUpdate = true; }, triangles: (p.near.idx.length + p.near.hair.idx.length) / 3, dispose() { for (const q of [near, far]) q.traverse((o) => (o as THREE.Mesh).geometry.dispose()); m.dispose(); h.dispose(); map.dispose(); strands.dispose(); } };
}
