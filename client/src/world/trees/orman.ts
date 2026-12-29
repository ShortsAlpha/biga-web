import * as THREE from 'three';
import { programsOf } from '../../render/programs';
import { TEL } from '../../telefon/butce';
import { agBirak } from '../../telefon/bellek';
import type { Quality } from '../types';
import { aside, Blit, openSheets, shrinkMaterial } from './doku';
import { bakeMaterial, farDepth, farMaterial, makeUniforms, meshDepth, meshMaterial, SIDES, type Uniforms } from './malzeme';
import { timed } from '../olcum';
import { SAVING, type Horizon } from '../ufuk';
import { LEAF_MEAN } from './ort';
import { LAYER, type Built, type ModelInfo } from './uret';

/** Where a model stands, how large, turned by `yaw`; `egim` leans the whole tree about its foot (four columns of four). */
export const treeMatrix = (t: Pick<Placed, 'x' | 'y' | 'z' | 'egim'>, sx: number, sy: number, yaw: number): number[] => { const c = Math.cos(yaw), s = Math.sin(yaw), [ex, ez] = t.egim ?? [0, 0]; return [c * sx, 0, -s * sx, 0, ex * sy, sy, ez * sy, 0, s * sx, 0, c * sx, 0, t.x, t.y, t.z, 1]; };
/** A forest: near copies are one multi-draw of real meshes, everything else one instanced draw of pictures that light like the mesh. */
export interface Placed { kind: string; x: number; y: number; z: number; h: number; r: number; seed: number; yaw?: number; kirec?: boolean; egim?: readonly [number, number] }
/** Distances in metres for a tree of 9 m; bigger trees keep their detail longer. */
const LEVEL = { dusuk: { full: 6, light: 28, shade: 20, size: 104, keep: 0.75 }, orta: { full: 14, light: 50, shade: 30, size: 128, keep: 1 }, yuksek: { full: SAVING ? 25 : 27, light: 72, shade: 42, size: 176, keep: 1 } } as const;
const CELL = 32;
/** So many trees at most stand within SHADOW metres of the camera; the shadow map reaches no farther (sky.ts: 95 m round a point 52 m ahead). */
const FEW = 6000, SHADOW = 230;

/** three draws an object marked `isBatchedMesh` with WEBGL_multi_draw; the lists are filled here instead of by BatchedMesh, because main view and shadow need different ones. */
class Multi extends THREE.Mesh {
  readonly isBatchedMesh = true; readonly _colorsTexture = null; _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount = 0; readonly _indirectTexture: THREE.DataTexture; private readonly ids: Uint32Array; readonly max = 1024;
  constructor(g: THREE.BufferGeometry, m: THREE.Material, readonly _matricesTexture: THREE.DataTexture) { super(g, m); this.frustumCulled = false; this.matrixAutoUpdate = false; this._multiDrawStarts = new Int32Array(this.max); this._multiDrawCounts = new Int32Array(this.max); this.ids = new Uint32Array(this.max); const t = (this._indirectTexture = new THREE.DataTexture(this.ids, 32, 32, THREE.RedIntegerFormat, THREE.UnsignedIntType)); t.internalFormat = 'R32UI'; t.needsUpdate = true; }
  private n = 0; private changed = false;
  begin() { this.n = 0; this.changed = false; }
  put(id: number, range: readonly [number, number]) { const i = this.n; if (i >= this.max) return; if (this.ids[i] !== id || this._multiDrawStarts[i] !== range[0] * 4) { this.ids[i] = id; this._multiDrawStarts[i] = range[0] * 4; this.changed = true; } this._multiDrawCounts[i] = range[1]; this.n++; }
  end(): number { if (this.changed) this._indirectTexture.needsUpdate = true; return this.n; }
}

/** Meshes on their way: started before it is known where the trees stand. Taken once, the arrays go to the graphics card. */
const growing = new Map<string, Promise<Built>>();
const nameOf = (set: string, light: number, only: string[]) => `${set}/${light}/${[...new Set(only)].sort().join()}`;
export function startGrowing(set: 'agac' | 'cali', q: Quality, only: string[]): void { const k = nameOf(set, LEVEL[q].keep, only); if (!only.length || growing.has(k)) return; const p = timed(`ağaç büyütme ${set}`, raise(set, LEVEL[q].keep, only)); p.catch(() => {}); growing.set(k, p); }
const grow = (set: 'agac' | 'cali', light: number, only: string[]): Promise<Built> => { const k = nameOf(set, light, only), p = growing.get(k); growing.delete(k); return p ?? raise(set, light, only); };
const raise = (set: 'agac' | 'cali', light: number, only: string[]) => new Promise<Built>((ok, no) => { const w = new Worker(new URL('./isci.ts', import.meta.url), { type: 'module' }); w.onmessage = (e: MessageEvent<Built>) => { w.terminate(); ok(e.data); }; w.onerror = (e) => { w.terminate(); no(new Error('Ağaçlar üretilemedi: ' + e.message)); }; w.postMessage({ set, light, only }); });

export class Forest {
  readonly group = new THREE.Group(); readonly u: Uniforms; readonly models: ModelInfo[]; readonly count: number;
  private readonly trash: { dispose(): void }[] = []; private readonly main: Multi; private readonly shade: Multi;
  private atlas: THREE.WebGLRenderTarget | null = null; private quality: Quality; private readonly P: Float32Array; private readonly M: Uint8Array; private readonly rad: Float32Array;
  private readonly cells = new Map<string, number[]>(); private near: { i: number; d: number }[] = []; private readonly at = new THREE.Vector3(1e9, 0, 0); private readonly f = new THREE.Frustum(); private readonly m4 = new THREE.Matrix4(); private readonly ball = new THREE.Sphere(); private readonly eye = new THREE.Vector3(); private shadeCount = 0; private few: { a: THREE.InstancedBufferAttribute; from: Float32Array }[] = []; private fewCount = 0; private readonly fewAt = new THREE.Vector3(1e9, 0, 0);

  static async make(o: { renderer: THREE.WebGLRenderer; quality: Quality; items: Placed[]; set: 'agac' | 'cali' }) { const [sheets, built] = await Promise.all([openSheets(o.renderer, o.quality), grow(o.set, LEVEL[o.quality].keep, [...new Set(o.items.map((t) => t.kind))])]); await new Promise((r) => { setTimeout(r); }); const f = new Forest(o.renderer, o.quality, o.items, sheets, built, o.set === 'cali' ? 0.8 : 1); await programsOf(o.renderer).order(() => f.setQuality(o.quality)); f.atlas?.dispose(); f.atlas = null; f.u.uGrid.value.z = 0; f.setQuality(o.quality); return f; }

  private constructor(private readonly renderer: THREE.WebGLRenderer, quality: Quality, items: Placed[], sheets: Awaited<ReturnType<typeof openSheets>>, b: Built, private readonly reach: number) {
    this.quality = quality; this.models = b.models; this.u = makeUniforms(sheets); this.baking = bakeMaterial(this.u); this.trash.push({ dispose: () => sheets.close() });
    const g = new THREE.BufferGeometry(), at = (g2: THREE.BufferGeometry) => { g2.setAttribute('position', pos); g2.setAttribute('normal', nrm); g2.setAttribute('uv', uv); g2.setAttribute('dat', dat); g2.setIndex(idx); g2.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); }, pos = new THREE.BufferAttribute(b.pos, 3), nrm = new THREE.BufferAttribute(b.nrm, 4, true), uv = new THREE.BufferAttribute(b.uv, 2), dat = new THREE.BufferAttribute(b.dat, 4), idx = new THREE.BufferAttribute(b.idx, 1); at(g); agBirak(g); this.trash.push(g);
    // --- which model, how large
    const n = (this.count = items.length), by = new Map<string, number[]>(); this.models.forEach((m, i) => { const l = by.get(m.name); if (l) l.push(i); else by.set(m.name, [i]); }); const rows = Math.max(1, Math.ceil(n / 64)), inst = new Float32Array(128 * rows * 4), S = Math.max(4, Math.ceil(Math.sqrt(n * 4) / 4) * 4), mats = new Float32Array(S * S * 4), A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 4); this.P = new Float32Array(n * 4); this.M = new Uint8Array(n); this.rad = new Float32Array(n);
    items.forEach((t, i) => {
      const list = by.get(t.kind) ?? by.get('akcaagac') ?? [0], sd = Number.isInteger(t.seed) ? (t.seed * 0.6180339887) % 1 : t.seed - Math.floor(t.seed); let best = list[0]!, cost = 1e9;
      list.forEach((k, q) => { const m = this.models[k]!, h = t.h || m.h, a = h / m.h, c = Math.abs(Math.log(a)) + Math.abs(Math.log((t.r || m.r * a) / (m.r * a))) * 0.6 + ((sd * 17 + q * 0.61) % 1) * 0.3; if (c < cost) { cost = c; best = k; } });
      const m = this.models[best]!, sy = (t.h || m.h) / m.h, sx = Math.min(sy * 1.35, Math.max(sy * 0.72, (t.r || m.r * sy) / m.r)), yaw = t.yaw ?? sd * 61.7, k = Math.min(SAVING ? 1.7 : 2.1, Math.max(0.36, Math.max(m.h * sy, m.r * sx * 2) / 9)) * this.reach, q = i * 16;
      mats.set(treeMatrix(t, sx, sy, yaw), q); const j = Math.floor(i / 64) * 512 + (i % 64) * 8; inst.set([t.x, t.y, t.z, k, sd, t.kirec ? 1 : 0, sy, yaw], j);
      A.set([t.x, t.y, t.z, yaw], i * 4); B.set([sd, k, t.kirec ? 1 : 0, best], i * 4); C.set([m.box[0] * sx, m.box[1] * sy, m.box[2] * sy, m.r * sx], i * 4); this.P.set([t.x, t.y, t.z, k], i * 4); this.M[i] = best; this.rad[i] = Math.max(m.box[0] * sx, m.box[1] * sy) * 1.1; const key = Math.floor(t.x / CELL) + ',' + Math.floor(t.z / CELL), l = this.cells.get(key); if (l) l.push(i); else this.cells.set(key, [i]);
    });
    const it = new THREE.DataTexture(inst, 128, rows, THREE.RGBAFormat, THREE.FloatType); it.needsUpdate = true; this.u.uInst.value = it; const mt = new THREE.DataTexture(mats, S, S, THREE.RGBAFormat, THREE.FloatType); mt.needsUpdate = true;
    const mean = new Float32Array(this.models.length * 8); this.models.forEach((m, i) => { mean.set([...LEAF_MEAN[m.leaf]!, m.leaf === LAYER.fistikcami ? 0.3 : m.leaf >= LAYER.cam && m.leaf <= LAYER.servi ? 0.6 : 0.75], i * 4); /* last: light let through */ mean.set([...LEAF_MEAN[m.bark]!, 1], (this.models.length + i) * 4); }); const me = new THREE.DataTexture(mean, this.models.length, 2, THREE.RGBAFormat, THREE.FloatType); me.needsUpdate = true; this.u.uMean.value = me; this.trash.push(it, mt, me);
    // --- near meshes and the shadows they throw
    const mat = meshMaterial(this.u), depth = meshDepth(this.u); this.trash.push(mat, depth); this.main = new Multi(g, mat, mt); this.main.receiveShadow = true; this.main.renderOrder = 2; this.main.name = 'agac-yakin';
    this.shade = new Multi(g, mat, mt); this.shade.castShadow = true; this.shade.customDepthMaterial = depth; this.shade.onBeforeShadow = () => { this.shade._multiDrawCount = this.shadeCount; }; this.shade.onAfterShadow = () => { this.shade._multiDrawCount = 0; }; this.shade.name = 'agac-golge'; this.trash.push(this.main._indirectTexture, this.shade._indirectTexture);
    // --- far pictures
    const fg = new THREE.InstancedBufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); fg.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); fg.setIndex([0, 1, 2, 0, 2, 3]); fg.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); fg.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); fg.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 4)); fg.instanceCount = n; fg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const fm = farMaterial(this.u), fd = farDepth(this.u); this.trash.push(fg, fm, fd); this.leafy = [mat, fm]; const F = new THREE.Mesh(fg, fm); F.frustumCulled = false; F.matrixAutoUpdate = false; F.receiveShadow = true; F.renderOrder = 3; F.name = 'agac-uzak';
    // Only the trees around the camera can throw a shadow into the picture: they have a list of their own, the picture leaves it out
    const most = Math.min(n, FEW), sg = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal']) sg.setAttribute(k, fg.getAttribute(k)); sg.setIndex(fg.index); this.few = ([['iA', A], ['iB', B], ['iC', C]] as const).map(([k, from]) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4); a.setUsage(THREE.DynamicDrawUsage); sg.setAttribute(k, a); return { a, from }; }); sg.instanceCount = 0; sg.boundingSphere = fg.boundingSphere; this.trash.push(sg);
    const T = new THREE.Mesh(sg, fm); T.frustumCulled = false; T.matrixAutoUpdate = false; T.castShadow = T.receiveShadow = true; T.customDepthMaterial = fd; T.name = 'agac-uzak-golge'; T.onBeforeRender = () => { sg.instanceCount = 0; }; T.onBeforeShadow = (_r, _o, _c, light) => { sg.instanceCount = this.fewCount; const e = (light as THREE.Camera).matrixWorld.elements; this.u.uSun.value.set(e[8]!, e[9]!, e[10]!).normalize(); };
    this.group.name = 'agaclar'; this.group.add(this.main, this.shade, F); if (SAVING) this.group.add(T); else { F.castShadow = true; F.customDepthMaterial = fd; F.onBeforeShadow = (_r, _o, _c, light) => { const e = (light as THREE.Camera).matrixWorld.elements; this.u.uSun.value.set(e[8]!, e[9]!, e[10]!).normalize(); }; } this.bakeGeometry = new THREE.InstancedBufferGeometry(); at(this.bakeGeometry); this.bakeGeometry.instanceCount = SIDES * 3; this.trash.push(this.bakeGeometry, { dispose: () => { this.baking.dispose(); this.shrink.dispose(); } });
  }
  private readonly bakeGeometry: THREE.InstancedBufferGeometry; private leafy: THREE.Material[] = [];

  /** Kept, so that another size of the pictures needs no new programs. */
  private readonly baking: THREE.ShaderMaterial;
  private readonly shrink = new Blit(shrinkMaterial());
  /** Takes the pictures of all models, twice as large as needed, and shrinks them into one sheet; one model at a step. The old sheet stays until the last one. */
  private *bake(size: number): Generator<void, void> {
    const cols = Math.max(1, Math.min(3, this.models.length)), rows = Math.ceil(this.models.length / cols), w = SIDES * size, h = 3 * size, big = new THREE.WebGLRenderTarget(w * 2, h * 2, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), rt = new THREE.WebGLRenderTarget(w * cols, h * rows, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }), mat = this.baking, mesh = new THREE.Mesh(this.bakeGeometry, mat), scene = new THREE.Scene(), cam = new THREE.Camera(); mesh.frustumCulled = false; scene.add(mesh);
    const small = this.shrink, lum = (c: readonly number[]) => c[0]! * 0.25 + c[1]! * 0.65 + c[2]! * 0.1;
    let whole = false;
    try {
      aside(this.renderer, () => { this.renderer.setRenderTarget(rt); this.renderer.clear(); });
      for (const [i, m] of this.models.entries()) {
        aside(this.renderer, () => {
          (mat.uniforms.box!.value as THREE.Vector3).set(...m.box); (mat.uniforms.lum!.value as THREE.Vector2).set(lum(LEAF_MEAN[m.leaf]!), lum(LEAF_MEAN[m.bark]!)); this.bakeGeometry.setDrawRange(...m.near); this.renderer.setRenderTarget(big); this.renderer.clear(); this.renderer.render(scene, cam);
          small.material.uniforms.t!.value = big.texture; rt.viewport.set((i % cols) * w, Math.floor(i / cols) * h, w, h); if (i === this.models.length - 1) rt.texture.generateMipmaps = true; this.renderer.setRenderTarget(rt); small.draw(this.renderer);
        });
        if (i < this.models.length - 1) yield;
      }
      rt.viewport.set(0, 0, w * cols, h * rows); whole = true; this.atlas?.dispose(); this.atlas = rt; this.u.uAtlas.value = rt.texture; this.u.uGrid.value.set(cols, rows, size, 0);
    } finally { big.dispose(); if (!whole) rt.dispose(); }
  }
  /** Pictures of another size, made while the game runs: one model in a frame. */
  private job: Generator<void, void> | null = null;
  private level(q: Quality) { const l = LEVEL[q], k = TEL.pay.uzak; return { ...l, full: l.full * k, light: l.light * k, size: TEL.on ? TEL.agac : l.size }; }
  setQuality(q: Quality) { const l = this.level(q); this.quality = q; this.u.uLod.value.set(l.full, l.light, l.shade); for (const m of this.leafy) if (m.alphaToCoverage !== (q !== 'dusuk')) { m.alphaToCoverage = q !== 'dusuk'; m.needsUpdate = true; } // `dusuk` draws without multisampling
    this.job?.return(); this.job = null; if (this.u.uGrid.value.z !== l.size && this.models.length) { const job = this.bake(l.size); if (this.atlas) this.job = job; else while (!job.next().done); } this.at.set(1e9, 0, 0); }

  update(dt: number, camera: THREE.Camera, wind: number, horizon?: Horizon) {
    if (this.job?.next().done) this.job = null;
    const l = this.level(this.quality), P = this.P, e = this.eye.setFromMatrixPosition(camera.matrixWorld); this.u.uT.value += dt; this.u.uWind.value += (wind - this.u.uWind.value) * Math.min(1, dt); this.u.uCam.value.copy(e);
    if (this.at.distanceToSquared(e) > 6) { // candidates and their order change slowly
      this.at.copy(e); this.near.length = 0; const R = l.light * 2.1 * this.reach + 6, c0 = Math.floor((e.x - R) / CELL), c1 = Math.floor((e.x + R) / CELL), z0 = Math.floor((e.z - R) / CELL), z1 = Math.floor((e.z + R) / CELL);
      for (let a = c0; a <= c1; a++) for (let b = z0; b <= z1; b++) { const c = this.cells.get(a + ',' + b); if (c) for (const i of c) { const k = P[i * 4 + 3]!, d = Math.hypot(P[i * 4]! - e.x, P[i * 4 + 1]! + 4 * k - e.y, P[i * 4 + 2]! - e.z); if (d < l.light * k + 4) this.near.push({ i, d }); } } this.near.sort((a, b) => a.d - b.d);
    }
    if (Math.hypot(this.fewAt.x - e.x, this.fewAt.z - e.z) > 12) {
      this.fewAt.copy(e); let n = 0; const R = SHADOW + 12, most = this.few[0]?.a.count ?? 0; for (let a = Math.floor((e.x - R) / CELL); a <= Math.floor((e.x + R) / CELL); a++) for (let b = Math.floor((e.z - R) / CELL); b <= Math.floor((e.z + R) / CELL); b++) for (const i of this.cells.get(a + ',' + b) ?? []) if (n < most) { for (const q of this.few) { const to = q.a.array as Float32Array; for (let k = 0; k < 4; k++) to[n * 4 + k] = q.from[i * 4 + k]!; } n++; }
      this.fewCount = n; for (const q of this.few) { q.a.clearUpdateRanges(); q.a.addUpdateRange(0, n * 4); q.a.needsUpdate = true; }
    }
    this.f.setFromProjectionMatrix(this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); this.main.begin(); this.shade.begin();
    for (const { i } of this.near) {
      const k = P[i * 4 + 3]!, x = P[i * 4]!, y = P[i * 4 + 1]!, z = P[i * 4 + 2]!, d = Math.hypot(x - e.x, y + 4 * k - e.y, z - e.z) / k, m = this.models[this.M[i]!]!; if (d < l.shade) this.shade.put(i, m.mid); if (d >= l.light) continue; const r = this.rad[i]!; this.ball.center.set(x, y + r * 0.8, z); this.ball.radius = r; if (!this.f.intersectsSphere(this.ball) || horizon?.hidesAt(x, z, r * 0.8, y + r * 2.2)) continue;
      const full = SAVING ? l.full / Math.max(1, k * 0.85) : l.full; // a tall tree keeps its middle detail longer, its finest one no farther than the others: that alone is up to 30 000 triangles
      if (d < full) this.main.put(i, m.near); if (d > full * 0.8) this.main.put(i, m.mid);
    }
    this.main._multiDrawCount = this.main.end(); this.shadeCount = this.shade.end();
  }
  dispose() { this.job?.return(); for (const t of this.trash) t.dispose(); this.atlas?.dispose(); this.group.clear(); }
}
