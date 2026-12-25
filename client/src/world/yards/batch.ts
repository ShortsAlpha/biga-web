import * as THREE from 'three';

/** Copies of one shape, chosen per 50 m cell. A cell's numbers are worked out the first time it comes within reach, a few milliseconds per frame. */
const CELL = 50;
interface Cell { x: number; z: number; y: number; src: number[]; data: Float32Array[] | null; n: number }
export interface Slot { name: string; size: number }

export class Batch {
  private readonly cells = new Map<string, Cell>(); private readonly arrays: THREE.InstancedBufferAttribute[] = []; private cap = 256; private shown: Cell[] = [];
  /** `fill` turns the items of a cell into one array per slot and says how high the cell lies. */
  constructor(readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry> | THREE.InstancedMesh, private readonly slots: Slot[], private readonly fill: (src: number[]) => { data: Float32Array[]; n: number; y: number }, private readonly tall: number) { this.mesh.frustumCulled = false; this.mesh.visible = false; this.alloc(); }
  add(x: number, z: number, i: number) { const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL), c = this.cells.get(k); if (c) c.src.push(i); else this.cells.set(k, { x: (Math.floor(x / CELL) + 0.5) * CELL, z: (Math.floor(z / CELL) + 0.5) * CELL, y: 0, src: [i], data: null, n: 0 }); }
  private alloc() {
    const g = this.mesh.geometry as THREE.InstancedBufferGeometry; if (this.arrays.length) g.dispose(); this.arrays.length = 0;
    for (const s of this.slots) { const a = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * s.size), s.size); a.setUsage(THREE.DynamicDrawUsage); this.arrays.push(a); const m = this.mesh as THREE.InstancedMesh; if (s.name === 'matrix') m.instanceMatrix = a; else if (s.name === 'color') m.instanceColor = a; else g.setAttribute(s.name, a); }
  }
  /** Returns true while cells within reach still wait to be worked out. */
  update(cam: THREE.Vector3, view: THREE.Frustum, reach: number, keep: number, until: number): boolean {
    const near: { c: Cell; d: number }[] = []; for (const c of this.cells.values()) { const d = Math.max(0, Math.hypot(c.x - cam.x, c.z - cam.z) - CELL * 0.7); if (d < reach) near.push({ c, d }); } near.sort((a, b) => a.d - b.d);
    let wait = false; const show: Cell[] = [], ball = new THREE.Sphere();
    for (const { c, d } of near) {
      if (!c.data) { if (performance.now() > until) { wait = true; continue; } const f = this.fill(c.src); c.data = f.data; c.n = f.n; c.y = f.y; }
      ball.center.set(c.x, c.y + this.tall / 2, c.z); ball.radius = CELL * 0.85 + this.tall / 2; if (c.n && (d < keep || view.intersectsSphere(ball))) show.push(c);
    }
    if (show.length === this.shown.length && show.every((c, i) => c === this.shown[i])) return wait; this.shown = show;
    let n = 0; for (const c of show) n += c.n; if (n > this.cap) { this.cap = Math.ceil(n * 1.3); this.alloc(); }
    this.slots.forEach((s, k) => { const a = this.arrays[k]!, t = a.array as Float32Array; let o = 0; for (const c of show) { t.set(c.data![k]!, o); o += c.n * s.size; } a.clearUpdateRanges(); a.addUpdateRange(0, o); a.needsUpdate = true; });
    if (this.mesh instanceof THREE.InstancedMesh) this.mesh.count = n; else this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0; return wait;
  }
  dispose() { this.mesh.geometry.dispose(); if (this.mesh instanceof THREE.InstancedMesh) this.mesh.dispose(); }
}
