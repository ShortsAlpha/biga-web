import * as THREE from 'three';
import { BONES, MAP_GLSL, ROUGH_GLSL, applyPose, lampOnPeople, newPose, painted, poseOf, skeleton, type Look, type Move } from './models/human';
import { wardrobe } from './models/body/crowd';

/** Poses baked into a texture: one row per moment, three texels (a 3×4 matrix) per bone. */
const CLIPS = { yuru: 32, kos: 28, dur: 24, konus: 32, otur: 8, binek: 2, sur: 2 } as const;
export type Clip = keyof typeof CLIPS;
const START = {} as Record<Clip, number>;

function bake(): THREE.DataTexture {
  const rows = Object.values(CLIPS).reduce((a, b) => a + b, 0);
  const width = BONES.length * 3;
  const data = new Float32Array(width * rows * 4);
  const { bones, skeleton: sk } = skeleton();
  const pose = newPose();
  let row = 0;
  for (const [clip, n] of Object.entries(CLIPS) as [Clip, number][]) {
    START[clip] = row;
    for (let i = 0; i < n; i++, row++) {
      // Steps repeat after a full turn; the others are cut to a length at which their waves nearly close.
      const f = clip === 'yuru' || clip === 'kos' ? (i / n) * Math.PI * 2 : (i / n) * (Math.PI * 2) / 0.6;
      applyPose(bones, poseOf(clip as Move, f, pose));
      bones[0]!.updateMatrixWorld(true);
      sk.update();
      for (let b = 0; b < BONES.length; b++) {
        const m = sk.boneMatrices!.subarray(b * 16, b * 16 + 16);
        for (let r = 0; r < 3; r++) data.set([m[r]!, m[4 + r]!, m[8 + r]!, m[12 + r]!], (row * width + b * 3 + r) * 4);
      }
    }
  }
  const t = new THREE.DataTexture(data, width, rows, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}

const HEAD = `
attribute vec2 aSlot; attribute vec3 aBone; attribute vec4 aVar; attribute vec3 aFem; attribute vec3 aFat;
attribute vec4 iAnim; attribute vec4 iCol; attribute vec4 iBody; attribute vec4 iVar;
uniform sampler2D uBones; varying vec3 vPed; varying float vRough;
vec3 unpackRgb(float c) { float r = floor(c / 65536.0), g = floor((c - r * 65536.0) / 256.0); return pow(vec3(r, g, c - r * 65536.0 - g * 256.0) / 255.0, vec3(2.2)); }
mat4 boneAt(float b, float row) {
  int x = int(b + 0.5) * 3; int y = int(row + 0.5);
  vec4 a = texelFetch(uBones, ivec2(x, y), 0), c = texelFetch(uBones, ivec2(x + 1, y), 0), d = texelFetch(uBones, ivec2(x + 2, y), 0);
  return transpose(mat4(a, c, d, vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 pedPose() {
  float f = fract(iAnim.z) * iAnim.y, i = floor(f), t = f - i;
  float r0 = iAnim.x + i, r1 = iAnim.x + mod(i + 1.0, iAnim.y);
  return (boneAt(aBone.x, r0) * (1.0 - t) + boneAt(aBone.x, r1) * t) * (1.0 - aBone.z) + (boneAt(aBone.y, r0) * (1.0 - t) + boneAt(aBone.y, r1) * t) * aBone.z;
}
// Garments, hair and faces somebody does not wear.
bool pedHidden() {
  if (aSlot.y > -0.5 && abs(aSlot.y - iAnim.w) > 0.5) return true;
  int need = int(aVar.x + 0.5);
  if (need == 0) return false;
  int channel = need >> 8;
  float worn = channel == 1 ? iVar.x : channel == 2 ? iVar.y : iVar.z;
  return ((need >> int(worn + 0.5)) & 1) == 0;
}
vec3 pedShape() { return position + aFem * iBody.x + aFat * iBody.y + normal * aVar.z * iBody.z; }`;

/** Up to `max` people in one draw call. */
export class CrowdMesh {
  readonly mesh: THREE.InstancedMesh;
  private readonly attr: Record<'iAnim' | 'iCol' | 'iBody' | 'iVar', THREE.InstancedBufferAttribute>;
  private n = 0;
  private readonly colours = new Map<string, number>();
  private readonly m = new THREE.Matrix4();
  private readonly e = new THREE.Euler();
  private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private static bones: THREE.DataTexture | null = null;

  constructor(private readonly max: number, detail: boolean, shape?: THREE.BufferGeometry) {
    const bones = (CrowdMesh.bones ??= bake());
    const g = shape ?? wardrobe(detail ? 1 : 0);
    const make = (size: number) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.attr = { iAnim: make(4), iCol: make(4), iBody: make(4), iVar: make(4) };
    for (const [k, a] of Object.entries(this.attr)) g.setAttribute(k, a);
    const mat = painted(new THREE.MeshStandardMaterial());
    const patch = (depth: boolean) => (s: THREE.WebGLProgramParametersWithUniforms) => {
      s.uniforms.uBones = { value: bones };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', `
        ${depth ? 'mat4 pedM = pedPose();' : ''}
        vec3 transformed = pedHidden() ? vec3(0.0, 1.0, 0.0) : (pedM * vec4(pedShape(), 1.0)).xyz;`);
      if (depth) return;
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 pedM = pedPose();\nvec3 objectNormal = mat3(pedM) * normal;').replace('#include <uv_vertex>', `#include <uv_vertex>
        vMapUv.x += aVar.y * (aSlot.x < 0.5 ? iVar.w : aSlot.x < 1.5 ? iVar.x : iVar.y);
        vNormalMapUv = vMapUv;
        vRough = aVar.w;
        vPed = aSlot.x < 0.5 ? unpackRgb(iCol.z) : aSlot.x < 1.5 ? unpackRgb(iCol.x) : aSlot.x < 2.5 ? unpackRgb(iCol.y) : aSlot.x < 3.5 ? unpackRgb(iBody.w) : aSlot.x < 4.5 ? unpackRgb(iCol.w) : aSlot.x < 7.5 ? vec3(0.008, 0.005, 0.004) : aSlot.x < 8.5 ? vec3(0.88, 0.85, 0.79) : vec3(0.02);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPed; varying float vRough;')
        .replace('#include <map_fragment>', `diffuseColor.rgb = vPed; ${MAP_GLSL}`).replace('#include <roughnessmap_fragment>', ROUGH_GLSL);
      lampOnPeople(s);
    };
    mat.onBeforeCompile = patch(false);
    mat.customProgramCacheKey = () => 'kalabalik';
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = patch(true);
    depth.customProgramCacheKey = () => 'kalabalik-golge';
    this.mesh = new THREE.InstancedMesh(g, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false;
    this.mesh.count = 0;
  }

  begin(): void {
    this.n = 0;
  }
  /** `f` is the share of the clip that has passed, any real number. */
  add(x: number, y: number, z: number, yaw: number, look: Look, clip: Clip, f: number): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.mesh.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(0, yaw, 0)), this.s.setScalar(look.size)));
    this.attr.iAnim.setXYZW(i, START[clip], CLIPS[clip], f - Math.floor(f), look.style);
    this.attr.iCol.setXYZW(i, this.colour(look.top), this.colour(look.bottom), this.colour(look.skin), this.colour(look.hair));
    this.attr.iBody.setXYZW(i, look.shape.fem, look.shape.fat, look.shape.cut, this.colour(look.shoe));
    this.attr.iVar.setXYZW(i, look.wear.top, look.wear.bottom, look.wear.cut, look.wear.face);
  }
  end(): void {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    for (const a of [this.mesh.instanceMatrix, ...Object.values(this.attr)]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }
  private colour(hex: string): number {
    let c = this.colours.get(hex);
    if (c === undefined) this.colours.set(hex, (c = parseInt(hex.slice(1), 16)));
    return c;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
