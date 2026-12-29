import * as THREE from 'three';
import type { MeshData } from './layers';
import { SAVING, type Horizon } from './ufuk';
import { bosalt } from '../telefon/bellek';

/** A ground tile in squares of 50 m: only those in view and not behind houses are drawn, as a few runs of the index (groups of one material). */
const N = 5;
export interface Squares { mesh: THREE.Mesh; box: Float32Array; from: Uint32Array }
const E = 6;

/** Sorts the triangles of a tile by square; `size` is the length of its side. */
export function squares(d: MeshData, size: number): { box: Float32Array; from: Uint32Array } {
  if (!SAVING) { const box = new Float32Array(N * N * E), from = new Uint32Array(N * N + 1).fill(d.idx.length); from[0] = 0; return { box, from }; } // one piece, as it came
  const { idx, pos } = d, n = idx.length / 3, at = new Uint8Array(n), from = new Uint32Array(N * N + 1), box = new Float32Array(N * N * E), k = N / size; for (let c = 0; c < N * N; c++) box.set([1e9, 1e9, -1e9, -1e9, -1e9, 1e9], c * E);
  for (let i = 0; i < n; i++) {
    const a = idx[i * 3]! * 3, b = idx[i * 3 + 1]! * 3, e = idx[i * 3 + 2]! * 3, ax = pos[a]!, bx = pos[b]!, ex = pos[e]!, az = pos[a + 2]!, bz = pos[b + 2]!, ez = pos[e + 2]!, x = Math.min(N - 1, Math.max(0, Math.floor(((ax + bx + ex) / 3) * k))), z = Math.min(N - 1, Math.max(0, Math.floor(((az + bz + ez) / 3) * k))), c = z * N + (z & 1 ? N - 1 - x : x), o = c * E; // there and back, so that neighbours stay neighbours
    at[i] = c; from[c + 1]! += 3; box[o] = Math.min(box[o]!, ax, bx, ex); box[o + 1] = Math.min(box[o + 1]!, az, bz, ez); box[o + 2] = Math.max(box[o + 2]!, ax, bx, ex); box[o + 3] = Math.max(box[o + 3]!, az, bz, ez); box[o + 4] = Math.max(box[o + 4]!, pos[a + 1]!, pos[b + 1]!, pos[e + 1]!); box[o + 5] = Math.min(box[o + 5]!, pos[a + 1]!, pos[b + 1]!, pos[e + 1]!);
  }
  for (let c = 0; c < N * N; c++) from[c + 1]! += from[c]!; const to = from.slice(), old = idx.slice(); for (let i = 0; i < n; i++) { const c = at[i]!, t = to[c]!; idx[t] = old[i * 3]!; idx[t + 1] = old[i * 3 + 1]!; idx[t + 2] = old[i * 3 + 2]!; to[c] = t + 3; } bosalt(old.buffer);
  return { box, from };
}

const b3 = new THREE.Box3();
/** Road paint: drawn as a whole, or not at all when every square of it is out of view or behind houses. Its triangles keep their order, they lie on top of each other. */
export interface Painted { mesh: THREE.Mesh; box: Float32Array; from: Uint32Array }
export const painted = (d: MeshData, size: number) => squares({ ...d, idx: d.idx.slice() }, size);
export function choosePaint(t: Painted, view: THREE.Frustum, horizon: Horizon): void {
  const { x, z } = t.mesh.position; let any = !horizon.on;
  for (let c = 0; c < N * N && !any; c++) {
    if (t.from[c + 1] === t.from[c]) continue; const o = c * E, x0 = x + t.box[o]!, z0 = z + t.box[o + 1]!, x1 = x + t.box[o + 2]!, z1 = z + t.box[o + 3]!, top = t.box[o + 4]!;
    b3.min.set(x0, t.box[o + 5]!, z0); b3.max.set(x1, top, z1); any = view.intersectsBox(b3) && !horizon.hides(x0, z0, x1, z1, top + 0.2);
  }
  t.mesh.visible = any;
}
/** Chooses the squares. `gap`: so many corners between two runs are drawn along instead of starting another draw. */
export function chooseSquares(t: Squares, view: THREE.Frustum, horizon: Horizon, gap = 3600): void {
  const { x, z } = t.mesh.position, g = t.mesh.geometry.groups; let k = 0, end = -1e9;
  for (let c = 0; c < N * N; c++) {
    const a = t.from[c]!, n = t.from[c + 1]! - a, o = c * E; if (!n) continue; const x0 = x + t.box[o]!, z0 = z + t.box[o + 1]!, x1 = x + t.box[o + 2]!, z1 = z + t.box[o + 3]!, top = t.box[o + 4]!;
    if (horizon.on) { b3.min.set(x0, t.box[o + 5]!, z0); b3.max.set(x1, top, z1); if (!view.intersectsBox(b3) || horizon.hides(x0, z0, x1, z1, top + 0.2)) continue; }
    if (k && a - end <= gap) g[k - 1]!.count += a + n - end; else { const q = (g[k] ??= { start: 0, count: 0, materialIndex: 0 }); q.start = a; q.count = n; k++; } end = a + n;
  }
  g.length = k; t.mesh.visible = k > 0;
}
