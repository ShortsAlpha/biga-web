import * as THREE from 'three';
import { FACE, HIGH, STEP, WIDE } from '../models/body/paint';
import { MAP_GLSL, lampOnPeople, painted } from '../models/human';
import { B, NPC_SHAPES, type Body, type NpcShape } from './cloth';
import { bake, CLIPS, type Clip } from './poses';

export { PART, type Body } from './cloth';

const HEAD = `
attribute vec4 aSlot; attribute vec3 aBone; attribute vec4 iAnim; attribute vec4 iCol; attribute vec4 iMore;
uniform sampler2D uBones; uniform float uWoman; varying vec3 vNpc;
vec3 unpackRgb(float c) { float r = floor(c / 65536.0), g = floor((c - r * 65536.0) / 256.0); return pow(vec3(r, g, c - r * 65536.0 - g * 256.0) / 255.0, vec3(2.2)); }
mat4 boneAt(float b, float row) {
  int x = int(b + 0.5) * 3; int y = int(row + 0.5);
  vec4 a = texelFetch(uBones, ivec2(x, y), 0), c = texelFetch(uBones, ivec2(x + 1, y), 0), d = texelFetch(uBones, ivec2(x + 2, y), 0);
  return transpose(mat4(a, c, d, vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 npcPose() {
  float f = fract(iAnim.z) * iAnim.y, i = floor(f), t = f - i;
  float r0 = iAnim.x + i, r1 = iAnim.x + mod(i + 1.0, iAnim.y);
  return (boneAt(aBone.x, r0) * (1.0 - t) + boneAt(aBone.x, r1) * t) * (1.0 - aBone.z) + (boneAt(aBone.y, r0) * (1.0 - t) + boneAt(aBone.y, r1) * t) * aBone.z;
}
// Children have larger heads for their size; grown-up people are 1.
float npcSmall() {
#ifdef USE_INSTANCING
  return max(0.0, 0.86 - length(instanceMatrix[1].xyz)) * 0.75;
#else
  return 0.0;
#endif
}
// The head looks at somebody: turned about the neck before the pose is applied.
mat3 npcLook() {
  float w = (abs(aBone.x - ${B.head}.0) < 0.5 ? 1.0 - aBone.z : 0.0) + (abs(aBone.y - ${B.head}.0) < 0.5 ? aBone.z : 0.0);
  float a = iMore.z * w, p = iMore.w * w, c = cos(a), s = sin(a), d = cos(p), e = sin(p);
  return (1.0 + w * npcSmall()) * mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c) * mat3(1.0, 0.0, 0.0, 0.0, d, e, 0.0, -e, d);
}
// Head wear in the low three bits, the parts for which the mask has no room above them.
float npcStyle() { return mod(floor(iAnim.w + 0.5), 8.0); }
bool npcHidden() {
  if (aSlot.y > -0.5 && abs(aSlot.y - npcStyle()) > 0.5) return true;
  if (aSlot.z < 0.5) return false;
  int part = int(aSlot.z - 0.5);
  return ((part < 24 ? int(iMore.y + 0.5) >> part : int(iAnim.w + 0.5) >> (part - 21)) & 1) == 0;
}`;
const NECK = 'vec3(0.0, 1.49, 0.005)';

/** One draw call for up to `max` people. */
export class NpcMesh {
  readonly mesh: THREE.InstancedMesh;
  readonly triangles: number;
  private readonly attr: Record<'iAnim' | 'iCol' | 'iMore', THREE.InstancedBufferAttribute>;
  private readonly depth: THREE.MeshDepthMaterial;
  private n = 0;
  private readonly m = new THREE.Matrix4();
  constructor(readonly max: number, geometry: THREE.BufferGeometry, bones: THREE.DataTexture, woman = false) {
    const make = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.attr = { iAnim: make(), iCol: make(), iMore: make() };
    for (const [k, a] of Object.entries(this.attr)) geometry.setAttribute(k, a);
    this.triangles = geometry.getAttribute('position').count / 3;
    const patch = (depth: boolean) => (s: THREE.WebGLProgramParametersWithUniforms) => {
      s.uniforms.uBones = { value: bones };
      s.uniforms.uWoman = { value: woman ? 1 : 0 };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', `
        ${depth ? 'mat4 npcM = npcPose(); mat3 npcL = npcLook();' : ''}
        vec3 transformed = (npcM * vec4(npcL * (position - ${NECK}) + ${NECK}, 1.0)).xyz;
        if (npcHidden()) transformed = vec3(0.0, 1.0, 0.0);
        vNpc = aSlot.x < 0.5 ? unpackRgb(iCol.x) : aSlot.x < 1.5 ? unpackRgb(iCol.y) : aSlot.x < 2.5 ? unpackRgb(iCol.z) : aSlot.x < 3.5 ? unpackRgb(iCol.z) * 0.35 : aSlot.x < 4.5 ? unpackRgb(iCol.w) : aSlot.x < 5.5 ? vec3(0.012, 0.008, 0.006) : aSlot.x < 6.5 ? unpackRgb(iMore.x) : unpackRgb(aSlot.w);`);
      if (depth) return;
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 npcM = npcPose(); mat3 npcL = npcLook();\nvec3 objectNormal = mat3(npcM) * (npcL * normal);');
      // The face of a man, a woman or somebody old: neighbours in the picture.
      s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        if (aSlot.x < 0.5 && uv.y > ${(1024 / HIGH).toFixed(6)}) {
          float face = ((int(iMore.y + 0.5) >> 17) & 1) == 1 ? ${FACE.yasli}.0 : (npcStyle() > 0.5 && npcStyle() < 2.5) || npcStyle() > 3.5 ? ${FACE.kadin}.0 : ${FACE.erkek}.0;
          vMapUv.x += (face - (uWoman > 0.5 ? ${FACE.kadin}.0 : ${FACE.erkek}.0)) * ${(STEP.face / WIDE).toFixed(6)};
          vNormalMapUv = vMapUv;
        }
        // Jumper, jacket and jeans are neighbours of shirt and trousers in the picture.
        if (aSlot.x > 0.5 && aSlot.x < 1.5 && uv.y < ${(1024 / HIGH).toFixed(6)}) {
          float worn = float((int(iMore.y + 0.5) >> 18) & 3);
          if (uv.y < ${(512 / HIGH).toFixed(6)} && uv.x < ${(1280 / WIDE).toFixed(6)}) vMapUv.x += worn * ${(STEP.top / WIDE).toFixed(6)};
          else if (uv.x < ${(640 / WIDE).toFixed(6)}) vMapUv.x += worn * ${(STEP.sleeve / WIDE).toFixed(6)};
          vNormalMapUv = vMapUv;
        } else if (aSlot.x > 1.5 && aSlot.x < 2.5 && uv.x < ${(1408 / WIDE).toFixed(6)} && ((int(iMore.y + 0.5) >> 20) & 1) == 1) {
          vMapUv.x -= ${(STEP.leg / WIDE).toFixed(6)};
          vNormalMapUv = vMapUv;
        }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vNpc;').replace('#include <map_fragment>', `diffuseColor.rgb *= vNpc; ${MAP_GLSL}`);
      // Street lamps reach people as they reach the pavement.
      lampOnPeople(s);
    };
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
    // Tests run without a page to draw on.
    if (typeof document !== 'undefined') painted(mat);
    mat.onBeforeCompile = patch(false);
    mat.customProgramCacheKey = () => 'npc';
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    this.depth.onBeforeCompile = patch(true);
    this.depth.customProgramCacheKey = () => 'npc-golge';
    this.mesh = new THREE.InstancedMesh(geometry, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = this.depth;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
  begin(): void {
    this.n = 0;
  }
  add(x: number, y: number, z: number, yaw: number, b: Body, clip: Clip, phase: number, head: number, nod: number): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const w = b.h * b.w;
    this.m.set(c * w, 0, s * w, x, 0, b.h, 0, y, -s * w, 0, c * w, z, 0, 0, 0, 1).toArray(this.mesh.instanceMatrix.array, i * 16);
    const k = CLIPS[clip];
    this.attr.iAnim.setXYZW(i, k.start, k.n, phase - Math.floor(phase), b.style + (b.mask >>> 24) * 8);
    this.attr.iCol.setXYZW(i, b.skin, b.top, b.bottom, b.hair);
    this.attr.iMore.setXYZW(i, b.extra, b.mask & 0xffffff, head, nod);
  }
  end(): number {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n)
      for (const a of [this.mesh.instanceMatrix, this.attr.iAnim, this.attr.iCol, this.attr.iMore]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.n * a.itemSize);
        a.needsUpdate = true;
      }
    return this.n;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.depth.dispose();
    this.mesh.dispose();
  }
}

/** `shapes`, `bones`: made elsewhere already (shapes.ts); otherwise here and now. */
export function buildMeshes(shapes?: Record<NpcShape, THREE.BufferGeometry>, bones: THREE.DataTexture = bake()): Record<NpcShape, NpcMesh> & { bones: THREE.DataTexture } {
  const of = (k: NpcShape) => shapes?.[k] ?? NPC_SHAPES[k]();
  return { bones, men: new NpcMesh(6, of('men'), bones), women: new NpcMesh(6, of('women'), bones, true), mid: new NpcMesh(16, of('mid'), bones), low: new NpcMesh(60, of('low'), bones), far: new NpcMesh(140, of('far'), bones) };
}
