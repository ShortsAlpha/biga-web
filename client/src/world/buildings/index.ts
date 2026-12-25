// Bina katmanının tek girişi. Uzak düzey bir kez kurulur; yakın hücreler kamera yaklaştıkça işçide üretilir.
import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import type { Quality } from '../types';
import type { HeightMap } from './builder';
import type { RawGeo } from './geo';
import sdfUrl from './font/sdf.png?url';
import { LAYER_COUNT, SURFACE_COUNT } from './layers';
import { makeMaterial, type Kind, type Shared } from './material';
import { bindPbr, type PbrBind } from './pbrMap';
import { Photos } from './photos';
import type { Req, Res } from './worker';

const CELL = 64, FAR = 512; // m: yakın ayrıntı hücresi, uzak parça
const RANGE: Record<Quality, { l0: number; l1: number; tex: number; shadow: boolean }> = {
  dusuk: { l0: 34, l1: 110, tex: 256, shadow: false }, orta: { l0: 58, l1: 190, tex: 512, shadow: true }, yuksek: { l0: 68, l1: 250, tex: 512, shadow: true },
};
const KEEP = 72; // bellekte tutulan yakın hücre sayısı
type GeoRes = Extract<Res, { t: 'geo' }>;
interface Level { group: THREE.Group | null; pending: boolean; used: number; fresh: boolean } // fresh: henüz ekran kartına gitmedi
interface Cell { x: number; z: number; list: number[]; lv: [Level, Level]; shown: number; mask: number }

export interface BuildingsOptions { data: WorldData; renderer: THREE.WebGLRenderer; quality: Quality; heightAt: (x: number, z: number) => number; onProgress?: (p: number) => void }
export interface BuildingsHandle {
  group: THREE.Group; colliders: { p: number[] }[];
  /** hour verilmezse dijital saat gerçek Biga saatini (UTC+3) gösterir. */
  update(dt: number, camera: THREE.Camera, night: number, hour?: number): void; setQuality(q: Quality): void; dispose(): void;
}

export async function createBuildings(o: BuildingsOptions): Promise<BuildingsHandle> {
  const { data, renderer, heightAt } = o, B = data.meta.bounds;
  let quality = o.quality, dead = false;
  const group = new THREE.Group(); group.name = 'binalar'; group.matrixAutoUpdate = false;
  const photos = await Photos.load(import.meta.env.BASE_URL), buildings = photos.apply(data.buildings);

  const sh: Shared = { uTex: { value: null }, uRel: { value: null }, uSdf: { value: null }, uNight: { value: 0 }, uLitFrac: { value: 0 }, uClock: { value: 765 }, uSky: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() }, uNearMask: { value: null } };
  const spawn = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const aniso = () => Math.min(quality === 'dusuk' ? 2 : 8, renderer.capabilities.getMaxAnisotropy());

  // Dokular ayrı işçide çizilir
  const paintTextures = (size: number, onP: (p: number) => void) => new Promise<[THREE.DataArrayTexture, THREE.DataArrayTexture]>((res, rej) => {
    const ws = [spawn(), spawn()], n = LAYER_COUNT, stop = () => { for (const w of ws) w.terminate(); }, buf = new Uint8Array(size * size * 4 * n), rel = new Uint8Array(size * size * 2 * SURFACE_COUNT); let got = 0;
    for (const w of ws) w.onerror = (e) => { stop(); rej(new Error(`doku işçisi: ${e.message}`)); };
    for (const w of ws) w.onmessage = (e: MessageEvent<Res>) => {
      const m = e.data; if (m.t !== 'tex') return; buf.set(m.data, m.i * size * size * 4); if (m.relief) rel.set(m.relief, m.i * size * size * 2); onP(++got / n); if (got < n) return; stop();
      const arr = (a: Uint8Array<ArrayBuffer>, k: number, f: THREE.PixelFormat, cs: string) => { const t = new THREE.DataArrayTexture(a, size, size, k); t.format = f; t.type = THREE.UnsignedByteType; t.colorSpace = cs; t.unpackAlignment = 1; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso(); t.needsUpdate = true; return t; };
      res([arr(buf, n, THREE.RGBAFormat, THREE.SRGBColorSpace), arr(rel, SURFACE_COUNT, THREE.RGFormat, THREE.NoColorSpace)]);
    };
    ws.forEach((w, from) => w.postMessage({ t: 'tex', size, from, step: ws.length } satisfies Req));
  });
  let pt = 0, pg = 0; const prog = () => o.onProgress?.(pt * 0.5 + pg * 0.5), texP = paintTextures(RANGE[quality].tex, (p) => { pt = p; prog(); }), sdfP = new THREE.TextureLoader().loadAsync(sdfUrl); texP.catch(() => {}); // boyama, zemin örneklenirken sürer

  // Zemin yükseklikleri işçiye hazır gider; ana iş parçacığı dilim dilim çalışır
  let t0 = performance.now();
  const breathe = async () => { if (performance.now() - t0 > 12) { await new Promise<void>((r) => setTimeout(r)); t0 = performance.now(); } };
  const gl: number[] = []; for (const b of buildings) { for (let i = 0; i < b.p.length; i += 2) gl.push(heightAt(b.p[i]!, b.p[i + 1]!)); await breathe(); }
  const step = 4, cols = Math.ceil((B.maxX - B.minX) / step) + 2, rows = Math.ceil((B.maxZ - B.minZ) / step) + 2, hm: HeightMap = { minX: B.minX, minZ: B.minZ, step, cols, rows, h: new Float32Array(cols * rows) };
  for (let j = 0; j < rows; j++) { for (let i = 0; i < cols; i++) hm.h[j * cols + i] = heightAt(B.minX + i * step, B.minZ + j * step); if (j % 8 === 0) await breathe(); }
  const sdf = await sdfP; sdf.format = THREE.RedFormat; sdf.flipY = false; sdf.minFilter = THREE.LinearMipmapLinearFilter; sdf.anisotropy = aniso(); sh.uSdf.value = sdf;

  // Hücreler
  const nx = Math.ceil((B.maxX - B.minX) / CELL) + 1, nz = Math.ceil((B.maxZ - B.minZ) / CELL) + 1, mask = new Uint8Array(nx * nz), maskTex = new THREE.DataTexture(mask, nx, nz, THREE.RedFormat, THREE.UnsignedByteType);
  maskTex.unpackAlignment = 1; maskTex.needsUpdate = true; sh.uNearMask.value = maskTex;
  const cells = new Map<number, Cell>(), farLists = new Map<number, number[]>();
  buildings.forEach((b, i) => {
    let x = 0, z = 0; const n = b.p.length / 2; for (let k = 0; k < n; k++) { x += b.p[k * 2]! / n; z += b.p[k * 2 + 1]! / n; }
    const cx = Math.max(0, Math.min(nx - 1, Math.floor((x - B.minX) / CELL))), cz = Math.max(0, Math.min(nz - 1, Math.floor((z - B.minZ) / CELL))), k = cz * nx + cx, lv = (): Level => ({ group: null, pending: false, used: 0, fresh: true });
    let c = cells.get(k); if (!c) cells.set(k, c = { x: B.minX + cx * CELL, z: B.minZ + cz * CELL, list: [], lv: [lv(), lv()], shown: 2, mask: k }); c.list.push(i);
    const f = Math.floor((z - B.minZ) / FAR) * 1000 + Math.floor((x - B.minX) / FAR), a = farLists.get(f); if (a) a.push(i); else farLists.set(f, [i]);
  });

  const worker = spawn(), jobs = new Map<number, (r: GeoRes) => void>(); let jobId = 0;
  const ready = new Promise<number[][]>((res, rej) => {
    worker.onerror = (e) => { console.error('bina işçisi:', e.message); rej(new Error(`bina işçisi: ${e.message}`)); };
    worker.onmessage = (e: MessageEvent<Res>) => { const m = e.data; if (m.t === 'ready') res(m.colliders); else if (m.t === 'geo') { const f = jobs.get(m.id); jobs.delete(m.id); f?.(m); } };
  });
  const ask = (q: { t: 'far'; list: number[] } | { t: 'cell'; list: number[]; lod: number }) => new Promise<GeoRes>((res) => { const id = ++jobId; jobs.set(id, res); worker.postMessage({ ...q, id } satisfies Req); });

  let pbr: PbrBind | null = null; try { pbr = await bindPbr(renderer, quality); } catch (e) { console.warn('Fotoğraf dokuları yüklenemedi, çizilmiş dokular kullanılıyor', e); }
  const make = (q: Quality): Record<Kind, THREE.Material> => ({ near: makeMaterial('near', q, sh, pbr), far: makeMaterial('far', q, sh, pbr), cut: makeMaterial('cut', q, sh, pbr), text: makeMaterial('text', q, sh, pbr) });
  let mats = make(quality); const made = new Set<THREE.Mesh>();
  function release(this: THREE.BufferAttribute): void { this.array = new Uint8Array(0) as never; } // GPU'ya yüklendikten sonra kopya tutulmaz
  const mesh = (r: RawGeo, kind: Kind): THREE.Mesh => {
    const g = new THREE.BufferGeometry(), at = (n: string, a: THREE.TypedArray, k: number, norm = false) => g.setAttribute(n, new THREE.BufferAttribute(a, k, norm));
    at('position', r.position, 3); g.computeBoundingSphere(); g.computeBoundingBox(); at('normal', r.normal, 4, true); at('uv', r.uv, 2); at('aColor', r.aColor, 4, true); at('aData', r.aData, 4); at('aFac', r.aFac, 4, true); if (r.aCell) at('aCell', r.aCell, 2);
    for (const a of Object.values(g.attributes)) (a as THREE.BufferAttribute).onUpload(release);
    g.setIndex(new THREE.BufferAttribute(r.position.length / 3 > 65535 ? r.index : new Uint16Array(r.index), 1));
    const m = new THREE.Mesh(g, mats[kind]); m.userData.kind = kind; m.matrixAutoUpdate = false; m.receiveShadow = kind !== 'text'; m.castShadow = kind === 'near' && RANGE[quality].shadow; m.renderOrder = kind === 'text' ? 5 : 0; m.raycast = () => {}; made.add(m); return m;
  };
  const drop = (g: THREE.Group) => { for (const m of g.children) { (m as THREE.Mesh).geometry.dispose(); made.delete(m as THREE.Mesh); } g.removeFromParent(); };

  worker.postMessage({ t: 'init', buildings, places: data.places, roads: data.roads, areas: data.areas, ground: new Float32Array(gl), hm, photos: photos.edges, cell: CELL } satisfies Req);
  const colliders = (await ready).map((p) => ({ p }));
  // Uzak parçalar merkezden dışa kurulur; giriş yalnız merkezdekileri bekler, kalanı oyun açıkken gelir
  const parts = [...farLists].map(([k, list]) => ({ list, d: Math.hypot(((k % 1000) + 0.5) * FAR + B.minX, (Math.floor(k / 1000) + 0.5) * FAR + B.minZ) })).sort((p, q) => p.d - q.d), first = Math.max(1, parts.filter((p) => p.d < 1000).length); let next = 0, done = 0;
  await new Promise<void>((res) => {
    const run = async (): Promise<void> => { while (next < parts.length && !dead) { const p = parts[next++]!, r = await ask({ t: 'far', list: p.list }); if (dead) return; if (r.solid.index.length) group.add(mesh(r.solid, 'far')); if (++done <= first) { pg = done / first; prog(); } if (done >= first) res(); } res(); };
    void run(); void run(); // işçide en çok iki parça bekler, yakın hücre istekleri araya girebilir
  });
  [sh.uTex.value, sh.uRel.value] = await texP; renderer.initTexture(sh.uTex.value); renderer.initTexture(sh.uRel.value); renderer.initTexture(sdf);
  // Boş ağlar: sahne sahibi compileAsync çağırdığında yakın düzey gölgelendiricileri de önceden derlenir
  for (const k of ['near', 'cut', 'text'] as const) { const g = new THREE.BufferGeometry(); for (const [n, s] of [['position', 3], ['normal', 3], ['uv', 2], ['aColor', 4], ['aData', 4], ['aFac', 4]] as const) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(s * 3), s)); const m = new THREE.Mesh(g, mats[k]); m.userData.kind = k; m.frustumCulled = false; m.receiveShadow = k !== 'text'; m.castShadow = k === 'near' && RANGE[quality].shadow; g.setDrawRange(0, 0); made.add(m); group.add(m); }
  photos.build(buildings, heightAt, sh.uNight); group.add(photos.group);

  const eye = new THREE.Vector3(), lru: { c: Cell; l: 0 | 1 }[] = []; let clock = 0, active = 0, uploads = 0;
  const request = async (c: Cell, l: 0 | 1) => {
    const L = c.lv[l]; if (L.group || L.pending) return; L.pending = true; active++;
    const r = await ask({ t: 'cell', list: c.list, lod: l }); active--; L.pending = false; if (dead) return;
    const g = new THREE.Group(); g.matrixAutoUpdate = false; if (r.solid.index.length) g.add(mesh(r.solid, 'near')); if (r.cut) g.add(mesh(r.cut, 'cut')); if (r.text) g.add(mesh(r.text, 'text'));
    g.visible = false; L.group = g; L.fresh = true; L.used = clock; group.add(g); lru.push({ c, l });
  };
  const show = (c: Cell, want: number) => { // hazır olan en iyi düzey; değilse kaba olan kalır
    const v = want === 2 ? 2 : c.lv[want as 0 | 1].group ? want : c.lv[want === 0 ? 1 : 0].group ? 1 - want : 2;
    if (v < 2) c.lv[v as 0 | 1].used = clock; if (v === c.shown) return;
    if (v < 2 && c.lv[v as 0 | 1].fresh) { if (uploads > 0) return; uploads++; c.lv[v as 0 | 1].fresh = false; } c.shown = v; // karede en çok bir yeni hücre yüklenir
    for (const l of [0, 1] as const) { const g = c.lv[l].group; if (g) g.visible = v === l; } mask[c.mask] = v < 2 ? 255 : 0; maskTex.needsUpdate = true;
  };
  return {
    group, colliders,
    update(_dt, camera, night, hour) {
      if (hour !== undefined) sh.uClock.value = Math.floor(hour * 60 + 1e-6); else if (clock % 60 === 0) sh.uClock.value = (Math.floor(Date.now() / 60000) + 180) % 1440;
      clock++; uploads = 0; const d = 1 - night; sh.uNight.value = night; sh.uLitFrac.value = 0.44 * Math.min(1, night * 1.4);
      sh.uSky.value.setRGB(0.02 + 0.28 * d, 0.03 + 0.45 * d, 0.06 + 0.68 * d); sh.uHorizon.value.setRGB(0.05 + 0.65 * d, 0.05 + 0.73 * d, 0.07 + 0.79 * d);
      camera.getWorldPosition(eye); const R = RANGE[quality], want: { c: Cell; l: 0 | 1; d: number }[] = [], up = Math.max(0, eye.y - heightAt(Math.max(B.minX, Math.min(B.maxX, eye.x)), Math.max(B.minZ, Math.min(B.maxZ, eye.z))) - 12);
      for (const c of cells.values()) {
        const dx = Math.max(c.x - eye.x, 0, eye.x - c.x - CELL), dz = Math.max(c.z - eye.z, 0, eye.z - c.z - CELL), D = Math.hypot(dx, dz, up);
        const w = D < R.l0 + (c.shown === 0 ? 10 : 0) ? 0 : D < R.l1 + (c.shown < 2 ? 14 : 0) ? 1 : 2; if (w < 2 && !c.lv[w as 0 | 1].group) want.push({ c, l: w as 0 | 1, d: D }); show(c, w);
      }
      if (active < 3 && want.length) { want.sort((a, b) => a.d - b.d); for (const q of want) { if (active >= 3) break; void request(q.c, q.l); } }
      if (clock % 60 === 0 && lru.length > KEEP + 30) { lru.sort((a, b) => a.c.lv[a.l].used - b.c.lv[b.l].used); while (lru.length > KEEP) { const L = lru[0]!.c.lv[lru[0]!.l]; if (L.used > clock - 120) break; if (L.group) drop(L.group); L.group = null; lru.shift(); } }
      photos.update(eye);
    },
    setQuality(q) {
      if (q === quality) return; const old = mats, size = RANGE[quality].tex; quality = q; mats = make(q);
      for (const m of made) { const k = m.userData.kind as Kind; m.material = mats[k]; m.castShadow = k === 'near' && RANGE[q].shadow; } for (const m of Object.values(old)) m.dispose();
      if (RANGE[q].tex !== size) void paintTextures(RANGE[q].tex, () => {}).then(([t, n]) => { if (dead) { t.dispose(); n.dispose(); return; } sh.uTex.value?.dispose(); sh.uRel.value?.dispose(); sh.uTex.value = t; sh.uRel.value = n; });
    },
    dispose() { dead = true; worker.terminate(); jobs.clear(); for (const m of made) m.geometry.dispose(); made.clear(); for (const m of Object.values(mats)) m.dispose(); sh.uTex.value?.dispose(); sh.uRel.value?.dispose(); pbr?.set.dispose(); sdf.dispose(); maskTex.dispose(); photos.dispose(); group.removeFromParent(); },
  };
}
