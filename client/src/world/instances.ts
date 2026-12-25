import * as THREE from 'three';
import { STRIDE } from './layout';

/** One draw call per kind and detail step: only copies near the camera and in view are written to the GPU buffer. */
export interface Lod { geometry: THREE.BufferGeometry; material: THREE.Material; to: number; shadow?: boolean; shaded?: boolean }
const CELL = 50;

export class Instances {
  readonly meshes: THREE.InstancedMesh[] = [];
  private readonly mats: Float32Array; private readonly cols: Float32Array; private readonly pos: Float32Array;
  private readonly cells: { x: number; z: number; y: number; from: number; to: number }[] = [];
  readonly count: number;
  constructor(items: Float32Array, private readonly lods: Lod[], private readonly radius: number, depth?: THREE.Material, slope?: (x: number, z: number) => THREE.Vector3) {
    const n = (this.count = items.length / STRIDE), by = new Map<string, number[]>();
    for (let i = 0; i < n; i++) { const k = Math.floor(items[i * STRIDE]! / CELL) + ',' + Math.floor(items[i * STRIDE + 2]! / CELL), a = by.get(k); if (a) a.push(i); else by.set(k, [i]); }
    this.mats = new Float32Array(n * 16); this.cols = new Float32Array(n * 3); this.pos = new Float32Array(n * 3);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), lean = new THREE.Quaternion(), c = new THREE.Color(), v = new THREE.Vector3(), s = new THREE.Vector3(); let o = 0;
    for (const list of by.values()) {
      let x = 0, y = 0, z = 0; const from = o;
      for (const i of list) { const p = i * STRIDE; v.set(items[p]!, items[p + 1]!, items[p + 2]!); x += v.x; y += v.y; z += v.z; s.setScalar(items[p + 4]!); q.setFromAxisAngle(up, items[p + 3]!); if (slope) q.premultiply(lean.setFromUnitVectors(up, slope(v.x, v.z))); m.compose(v, q, s).toArray(this.mats, o * 16); c.setHex(items[p + 5]!).toArray(this.cols, o * 3); v.toArray(this.pos, o * 3); o++; }
      this.cells.push({ x: x / list.length, y: y / list.length, z: z / list.length, from, to: o });
    }
    for (const l of lods) {
      const g = new THREE.InstancedMesh(l.geometry, l.material, Math.min(n, 64)); g.count = 0; g.frustumCulled = false; g.castShadow = !!l.shadow; g.receiveShadow = !!l.shadow && l.shaded !== false; if (depth) g.customDepthMaterial = depth; g.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.min(n, 64) * 3), 3); this.meshes.push(g);
    }
  }
  /** `reach` scales all distances (quality); `keep` = copies this close stay even behind the camera, for their shadows. */
  update(cam: THREE.Vector3, frustum: THREE.Frustum, reach: number, keep: number) {
    const count = this.lods.map(() => 0), last = this.lods[this.lods.length - 1]!.to * reach, sp = new THREE.Sphere(), pick: number[][] = this.lods.map(() => []);
    for (const c of this.cells) {
      const d = Math.hypot(c.x - cam.x, c.z - cam.z); if (d > last + CELL) continue; sp.center.set(c.x, c.y, c.z); sp.radius = CELL * 0.75 + this.radius; if (d > keep + CELL && !frustum.intersectsSphere(sp)) continue;
      for (let i = c.from; i < c.to; i++) { const e = Math.hypot(this.pos[i * 3]! - cam.x, this.pos[i * 3 + 1]! - cam.y, this.pos[i * 3 + 2]! - cam.z); let k = 0; while (k < this.lods.length && e > this.lods[k]!.to * (k === this.lods.length - 1 ? reach : Math.min(1, reach))) k++; if (k < this.lods.length) { pick[k]!.push(i); count[k]!++; } }
    }
    this.meshes.forEach((g, k) => {
      const n = count[k]!; if (n > g.instanceMatrix.count) { const cap = Math.min(this.count, Math.ceil(n * 1.4)); g.dispose(); g.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(cap * 16), 16); g.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); g.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.instanceColor.setUsage(THREE.DynamicDrawUsage); }
      const M = g.instanceMatrix.array as Float32Array, C = g.instanceColor!.array as Float32Array; pick[k]!.forEach((i, j) => { M.set(this.mats.subarray(i * 16, i * 16 + 16), j * 16); C.set(this.cols.subarray(i * 3, i * 3 + 3), j * 3); });
      g.count = n; g.visible = n > 0; g.instanceMatrix.clearUpdateRanges(); g.instanceMatrix.addUpdateRange(0, n * 16); g.instanceMatrix.needsUpdate = true; g.instanceColor!.clearUpdateRanges(); g.instanceColor!.addUpdateRange(0, n * 3); g.instanceColor!.needsUpdate = true;
    });
  }
  dispose() { for (const g of this.meshes) g.dispose(); }
}
