// Bina katmanının tek girişi. Uzak düzey bir kez kurulur; yakın hücreler kamera yaklaştıkça işçide üretilir.
import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import type { Quality } from '../types';
import type { HeightMap, Kati } from './builder';
import { GROUPS, ROW, type RawGeo } from './geo';
import sdfUrl from './font/sdf.png?url';
import { LAYER_COUNT, SURFACE_COUNT } from './layers';
import { makeMaterial, type Kind, type Shared } from './material';
import { files, filesFrom } from '../../files';
import { Missing, take } from '../../yukle';
import { Pieces } from '../parcali';
import { Horizon } from '../ufuk';
import { CELL, frameOf } from './hazir';
import { bindPbr, type PbrBind } from './pbrMap';
import { Photos } from './photos';
import type { Req, Res } from './worker';
import { timed, took } from '../olcum';
import { TEL } from '../../telefon/butce';

const FAR = 512; // m: uzak parça
const RANGE: Record<Quality, { l0: number; l1: number; tex: number; shadow: boolean }> = {
  dusuk: { l0: 34, l1: 110, tex: 256, shadow: false }, orta: { l0: 58, l1: 190, tex: 512, shadow: true }, yuksek: { l0: 68, l1: 250, tex: 512, shadow: true },
};
const INCE = 45; // m: bundan ötede pencere pervazı, mal, kol gibi ince iş çizilmez (yalnız en yakın düzeyde vardır)
const INCE_UZAK = 300; // m: uzak evlerin ince işi bundan ötede bir pikselden incedir
const INCE_GOLGE = 16; // m: ince işin gölgesi yalnız bu kadar yakında düşer
const KEEP = 72, most = TEL.on ? TEL.hucre : KEEP; // bellekte tutulan yakın hücre sayısı
type GeoRes = Extract<Res, { t: 'geo' }>;
interface Level { group: THREE.Group | null; body: Pieces | null; rows: Float32Array; pending: boolean; used: number; fresh: boolean } // fresh: henüz ekran kartına gitmedi
interface Cell { x: number; z: number; list: number[]; lv: [Level, Level]; shown: number; mask: number }

/** Veri gelmeden başlayan işler: dokular boyanır, fotoğraf malzemeleri iner, gölgelendiriciler derlenir. */
export interface EarlyBuildings {
  sh: Shared; tex: Promise<[THREE.DataArrayTexture, THREE.DataArrayTexture]>; sdf: Promise<THREE.Texture>; pbr: Promise<PbrBind | null>; mats: Promise<Record<Kind, THREE.Material>>;
  /** Her gölgelendirici için bir boş ağ; sahne sahibi bunları derletir, hiç çizilmez. */
  seeds: Promise<THREE.Object3D>; photos: Promise<Photos>;
  /** İkincisi yalnız uzak parçalara yardım eder. */
  workers: [Worker, Worker];
  /** Katı parçalar, hazırlık dosyadan okunduysa; yoksa null: işçi `init` bekler. */
  ready: Promise<Hazir | null>; onTex: (p: number) => void;
}
interface Hazir { colliders: Kati[]; walls: Int16Array | null }
const spawn = () => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
/** Dokular ayrı işçilerde çizilir. */
function paintTextures(renderer: THREE.WebGLRenderer, quality: Quality, onP: (p: number) => void) {
  const size = TEL.on ? TEL.bina : RANGE[quality].tex, aniso = Math.min(quality === 'dusuk' ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
  return new Promise<[THREE.DataArrayTexture, THREE.DataArrayTexture]>((res, rej) => {
    const ws = Array.from({ length: TEL.on ? TEL.isci : Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) >> 1)) }, spawn), n = LAYER_COUNT, stop = () => { for (const w of ws) w.terminate(); }, buf = new Uint8Array(size * size * 4 * n), rel = new Uint8Array(size * size * 2 * SURFACE_COUNT); let got = 0;
    for (const w of ws) w.onerror = (e) => { stop(); rej(new Error(`doku işçisi: ${e.message}`)); };
    for (const w of ws) w.onmessage = (e: MessageEvent<Res>) => {
      const m = e.data; if (m.t !== 'tex') return; buf.set(m.data, m.i * size * size * 4); if (m.relief) rel.set(m.relief, m.i * size * size * 2); onP(++got / n); if (got < n) return; stop();
      const arr = (a: Uint8Array<ArrayBuffer>, k: number, f: THREE.PixelFormat, cs: string) => { const t = new THREE.DataArrayTexture(a, size, size, k); t.format = f; t.type = THREE.UnsignedByteType; t.colorSpace = cs; t.unpackAlignment = 1; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; if (TEL.on) t.onUpdate = () => { t.image = { data: null, width: size, height: size, depth: k } as unknown as typeof t.image; t.onUpdate = null; }; return t; }; // telefon: ekran kartına gidince buradaki kopya bırakılır
      res([arr(buf, n, THREE.RGBAFormat, THREE.SRGBColorSpace), arr(rel, SURFACE_COUNT, THREE.RGFormat, THREE.NoColorSpace)]);
    };
    ws.forEach((w, from) => w.postMessage({ t: 'tex', size, from, step: ws.length } satisfies Req));
  });
}
const makeAll = (q: Quality, sh: Shared, pbr: PbrBind | null): Record<Kind, THREE.Material> => ({ near: makeMaterial('near', q, sh, pbr), far: makeMaterial('far', q, sh, pbr), cut: makeMaterial('cut', q, sh, pbr), text: makeMaterial('text', q, sh, pbr) });
export function startBuildings(o: { renderer: THREE.WebGLRenderer; quality: Quality }): EarlyBuildings {
  const { renderer, quality } = o;
  const sh: Shared = { uTex: { value: null }, uRel: { value: null }, uSdf: { value: null }, uNight: { value: 0 }, uDusk: { value: 0 }, uLitFrac: { value: 0 }, uClock: { value: 765 }, uSky: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() } };
  const pbr = timed('bina malzemeleri', bindPbr(renderer, quality)).catch((e: unknown) => { console.warn('Fotoğraf dokuları yüklenemedi, çizilmiş dokular kullanılıyor', e); return null; }), mats = pbr.then((p) => makeAll(quality, sh, p));
  const seeds = mats.then((all) => { const g = new THREE.BufferGeometry(), group = new THREE.Group(); for (const n of ['position', 'normal']) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(9), 3)); for (const k of ['far', 'near', 'cut', 'text'] as const) { const m = k === 'far' || k === 'near' ? new Pieces(g, all[k]) : new THREE.Mesh(g, all[k]); m.castShadow = k === 'near' && RANGE[quality].shadow; group.add(m); } return group; });
  const photos = Photos.load(files('facades')), workers: [Worker, Worker] = [spawn(), spawn()];
  const answer = (w: Worker) => new Promise<Hazir | null>((ok) => { w.onmessage = (m: MessageEvent<Res>) => ok(m.data.t === 'ready' ? m.data : null); w.onerror = () => ok(null); w.postMessage({ t: 'hazir', file: `${filesFrom('hazir')}bina.bin`, world: `${filesFrom('world')}world.json`, thin: TEL.on } satisfies Req); });
  // Geliştirirken kaynak her an değişir, orada hep hesaplanır; cephe fotoğrafı kat sayısını değiştirir, dosya onu bilmez
  const ready = import.meta.env.PROD ? timed('bina hazırlığı', photos.then(async (p) => { if (p.any) return null; if (TEL.on) return answer(workers[0]); const [a, b] = await Promise.all(workers.map(answer)); return a && b ? a : null; })) : Promise.resolve(null);
  const e: EarlyBuildings = { sh, sdf: take(sdfUrl).then((r) => { if (!r.ok) throw new Missing(sdfUrl); return r.blob(); }).then(async (b) => { const u = URL.createObjectURL(b); try { return await new THREE.TextureLoader().loadAsync(u); } finally { URL.revokeObjectURL(u); } }), pbr, mats, seeds, photos, workers, ready, onTex: () => {}, tex: timed('bina dokuları', paintTextures(renderer, quality, (p) => e.onTex(p))) };
  for (const p of [e.tex, e.sdf, e.seeds]) p.catch(() => {}); return e;
}

export interface BuildingsOptions { early?: EarlyBuildings | undefined; data: WorldData; renderer: THREE.WebGLRenderer; quality: Quality; heightAt: (x: number, z: number) => number; onProgress?: (p: number) => void }
export interface BuildingsHandle {
  group: THREE.Group; colliders: Kati[];
  /** Evlerin gözden sakladıkları; hazırlık dosyadan gelmediyse hiçbir şey saklamaz. `update` onu göze göre kurar. */
  horizon: Horizon;
  /** hour verilmezse dijital saat gerçek Biga saatini (UTC+3) gösterir. */
  update(dt: number, camera: THREE.Camera, night: number, hour?: number): void; setQuality(q: Quality): void; dispose(): void;
  /** Son bakılan yerin bütün yakın hücreleri kuruldu ve çizildi. */
  settled(): boolean;
  /** Kameradan başka, yakın hâliyle hazır dursun istenen yer (haritadan inilecek sokak); null: yok. */
  aim(p: { x: number; z: number } | null): void;
  /** Yukarıdan bakılırken uzak parçalar da gölge düşürür. */
  above(on: boolean): void;
  /** O noktanın çevresindeki binaların en yakın hâli kuruldu mu? */
  there(x: number, z: number): boolean;
}

export async function createBuildings(o: BuildingsOptions): Promise<BuildingsHandle> {
  const { data, renderer, heightAt } = o, B = data.meta.bounds;
  let quality = o.quality, dead = false;
  const group = new THREE.Group(); group.name = 'binalar'; group.matrixAutoUpdate = false;
  const photos = await (o.early?.photos ?? Photos.load(files('facades'))), buildings = photos.apply(data.buildings);

  const early = o.early ?? startBuildings({ renderer, quality }), { sh } = early, aniso = () => Math.min(quality === 'dusuk' ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
  let pt = 0, pg = 0; const prog = () => o.onProgress?.(pt * 0.5 + pg * 0.5), texP = early.tex, sdfP = early.sdf; early.onTex = (p) => { pt = p; prog(); }; // boyama, zemin örneklenirken sürer

  // Zemin yükseklikleri işçiye hazır gider; ana iş parçacığı dilim dilim çalışır
  const pre = await early.ready; // hazırlık dosyadan geldiyse bu hesaplar atlanır
  let t0 = performance.now(); const t0start = t0;
  const breathe = async () => { if (performance.now() - t0 > 12) { await new Promise<void>((r) => setTimeout(r)); t0 = performance.now(); } };
  const gl: number[] = []; if (!pre) for (const b of buildings) { for (let i = 0; i < b.p.length; i += 2) gl.push(heightAt(b.p[i]!, b.p[i + 1]!)); await breathe(); }
  const frame = frameOf(B), { cols, rows, step } = frame, hm: HeightMap = { ...frame, h: new Float32Array(pre ? 0 : cols * rows) };
  if (!pre) for (let j = 0; j < rows; j++) { for (let i = 0; i < cols; i++) hm.h[j * cols + i] = heightAt(B.minX + i * step, B.minZ + j * step); if (j % 8 === 0) await breathe(); }
  took('bina yükseklikleri', t0start); const sdf = await sdfP; sdf.format = THREE.RedFormat; sdf.flipY = false; sdf.minFilter = THREE.LinearMipmapLinearFilter; sdf.anisotropy = aniso(); sh.uSdf.value = sdf;

  // Hücreler
  const nx = Math.ceil((B.maxX - B.minX) / CELL) + 1, nz = Math.ceil((B.maxZ - B.minZ) / CELL) + 1, horizon = new Horizon(pre?.walls ?? new Int16Array(0));
  const cells = new Map<number, Cell>(), farLists = new Map<number, number[]>();
  buildings.forEach((b, i) => {
    let x = 0, z = 0; const n = b.p.length / 2; for (let k = 0; k < n; k++) { x += b.p[k * 2]! / n; z += b.p[k * 2 + 1]! / n; }
    const cx = Math.max(0, Math.min(nx - 1, Math.floor((x - B.minX) / CELL))), cz = Math.max(0, Math.min(nz - 1, Math.floor((z - B.minZ) / CELL))), k = cz * nx + cx, lv = (): Level => ({ group: null, body: null, rows: new Float32Array(0), pending: false, used: 0, fresh: true });
    let c = cells.get(k); if (!c) cells.set(k, c = { x: B.minX + cx * CELL, z: B.minZ + cz * CELL, list: [], lv: [lv(), lv()], shown: 2, mask: k }); c.list.push(i);
    const f = Math.floor((z - B.minZ) / FAR) * 1000 + Math.floor((x - B.minX) / FAR), a = farLists.get(f); if (a) a.push(i); else farLists.set(f, [i]);
  });

  const [worker, second] = early.workers, helper = { on: !!pre && !TEL.on /* şehrin ikinci kopyası telefona ağır */, busy: 0 }, retire = () => { helper.on = false; if (!helper.busy) second.terminate(); }; if (!helper.on) retire(); // işi bitince kapanır
  const jobs = new Map<number, (r: GeoRes) => void>(); let jobId = 0;
  const ready = new Promise<Hazir>((res, rej) => {
    worker.onerror = (e) => { console.error('bina işçisi:', e.message); rej(new Error(`bina işçisi: ${e.message}`)); };
    worker.onmessage = (e: MessageEvent<Res>) => { const m = e.data; if (m.t === 'ready') res(m); else if (m.t === 'geo') { const f = jobs.get(m.id); jobs.delete(m.id); f?.(m); } };
    const got = worker.onmessage; second.onmessage = (e: MessageEvent<Res>) => { helper.busy--; got.call(second, e); if (!helper.on) retire(); };
    second.onerror = worker.onerror; if (pre) res(pre);
  });
  const ask = (q: { t: 'far'; list: number[] } | { t: 'cell'; list: number[]; lod: number }) => new Promise<GeoRes>((res) => { const id = ++jobId; jobs.set(id, res); const two = helper.on && id % 2 === 1; if (two) helper.busy++; (two ? second : worker).postMessage({ ...q, id } satisfies Req); });

  const pbr = await early.pbr, make = (q: Quality) => makeAll(q, sh, pbr);
  let mats = await early.mats; const made = new Set<THREE.Mesh>();
  function release(this: THREE.BufferAttribute): void { this.array = new Uint8Array(0) as never; } // GPU'ya yüklendikten sonra kopya tutulmaz
  const mesh = (r: RawGeo, kind: Kind): THREE.Mesh => {
    const g = new THREE.BufferGeometry(), at = (n: string, a: THREE.TypedArray, k: number, norm = false) => g.setAttribute(n, new THREE.BufferAttribute(a, k, norm));
    at('position', r.position, 3); g.computeBoundingSphere(); g.computeBoundingBox(); at('normal', r.normal, 4, true); at('uv', r.uv, 2); at('aColor', r.aColor, 4, true); at('aData', r.aData, 4); at('aFac', r.aFac, 4, true); 
    for (const a of Object.values(g.attributes)) (a as THREE.BufferAttribute).onUpload(release);
    g.setIndex(new THREE.BufferAttribute(r.position.length / 3 > 65535 ? r.index : new Uint16Array(r.index), 1)); if (TEL.on) g.index!.onUpload(release);
    const m = kind === 'near' || kind === 'far' ? new Pieces(g, mats[kind], Math.min(4096, ((r.rows?.length ?? 0) / ROW + 1) * (kind === 'near' ? 10 : 8)), kind === 'near' ? 48 : 180) : new THREE.Mesh(g, mats[kind]); m.userData.kind = kind; m.matrixAutoUpdate = false; m.receiveShadow = kind !== 'text'; m.castShadow = kind === 'near' && RANGE[quality].shadow; m.renderOrder = kind === 'text' ? 5 : 0; m.raycast = () => {}; made.add(m); return m;
  };
  const drop = (g: THREE.Group) => { for (const m of g.children) { (m as THREE.Mesh).geometry.dispose(); made.delete(m as THREE.Mesh); } g.removeFromParent(); };

  if (!pre) worker.postMessage({ t: 'init', buildings, places: data.places, roads: data.roads, areas: data.areas, ground: new Float32Array(gl), hm, photos: photos.edges, cell: CELL, thin: TEL.on } satisfies Req);
  const { colliders } = await timed('bina işçisi kurulumu', ready), tFar = performance.now();
  // --- hangi evin hangi yüzleri çizilir
  const fars: { m: Pieces; rows: Float32Array }[] = [], FAR_ROW = ROW + 2, BOX = 1 + GROUPS * 2, view = new THREE.Frustum(), vp = new THREE.Matrix4(), inv = new THREE.Matrix4(), box = new THREE.Box3(), lastRot = new Float64Array(18); let stale = true, turned = -1, ex = 0, ez = 0;
  /** Kutunun hiçbir yerinden göze bakmayan yönler atılır; `s` satırın başı, dönen: 8 yönün bitleri. */
  const facing = (R: Float32Array, s: number): number => {
    const x0 = R[s + BOX]!, z0 = R[s + BOX + 1]!, x1 = R[s + BOX + 2]!, z1 = R[s + BOX + 3]!; if (!horizon.on || (ex > x0 && ex < x1 && ez > z0 && ez < z1)) return 255; let bits = 0;
    for (let c = 0; c < 4; c++) { const a = (Math.atan2(ez - (c & 1 ? z1 : z0), ex - (c & 2 ? x1 : x0)) / Math.PI) * 4; for (let g = 0; g < 8; g++) { let d = Math.abs(a - g) % 8; if (d > 4) d = 8 - d; if (d < 2.6) bits |= 1 << g; } } // 2,6 · 45°: öbeğin yarım açıklığı ve hafif eğik yüzler için pay
    return bits;
  };
  const inView = (R: Float32Array, s: number, y0: number): boolean => { if (!horizon.on) return true; box.min.set(R[s + BOX]!, y0, R[s + BOX + 1]!); box.max.set(R[s + BOX + 2]!, R[s + BOX + 4]!, R[s + BOX + 3]!); return view.intersectsBox(box); };
  const put = (p: Pieces['main'], R: Float32Array, s: number, bits: number, from: number, to: number): void => { let at = R[s]!; for (let g = 0; g < to; g++) { const n = R[s + 1 + g]!; if (g >= from && (g % GROUPS === GROUPS - 1 || (bits >> g % GROUPS) & 1)) p.put(at, n); at += n; } };
  const gapTo = (R: Float32Array, s: number): number => Math.hypot(Math.max(R[s + BOX]! - ex, 0, ex - R[s + BOX + 2]!), Math.max(R[s + BOX + 1]! - ez, 0, ez - R[s + BOX + 3]!));
  const pickNear = (c: Cell, l: 0 | 1): boolean => {
    const L = c.lv[l], m = L.body, R = L.rows; if (!m) return true; m.main.begin(); let any = false;
    for (let s = 0; s < R.length; s += ROW) { const top = R[s + BOX + 4]!; if (horizon.hides(R[s + BOX]!, R[s + BOX + 1]!, R[s + BOX + 2]!, R[s + BOX + 3]!, top)) continue; any = true; if (!inView(R, s, top - 60)) continue; put(m.main, R, s, facing(R, s), 0, l === 0 && horizon.fine && gapTo(R, s) > INCE ? GROUPS : GROUPS * 2); }
    return any;
  };
  const pickFar = (m: Pieces, R: Float32Array, sun = false): void => {
    const p = sun ? m.shade : m.main; p.begin();
    for (let s = 0; s < R.length; s += FAR_ROW) { const c = cells.get(R[s + ROW + 1]! * nx + R[s + ROW]!); if (c && c.shown < 2) { p.cut(); continue; } if (sun) { put(p, R, s, 255, 0, GROUPS * 2); continue; } if (!inView(R, s, R[s + BOX + 4]! - 90) || horizon.hides(R[s + BOX]!, R[s + BOX + 1]!, R[s + BOX + 2]!, R[s + BOX + 3]!, R[s + BOX + 4]!)) continue; put(p, R, s, facing(R, s), 0, horizon.fine && gapTo(R, s) > INCE_UZAK ? GROUPS : GROUPS * 2); }
  };
  /** Gölge haritasına arka yüzler çizilir: güneşe bakan yönler atılır, haritanın dışında kalan evler de. */
  const pickSun = (m: Pieces, R: Float32Array, light: THREE.Camera, l: 0 | 1): void => {
    const e = light.matrixWorld.elements, lx = e[8]!, ly = e[9]!, lz = e[10]!, flat = Math.hypot(lx, lz), a = (Math.atan2(lz, lx) / Math.PI) * 4, o = light as THREE.OrthographicCamera, v = light.matrixWorldInverse.elements; let bits = 0; m.shade.begin();
    for (let g = 0; g < 8; g++) { let d = Math.abs(a - g) % 8; if (d > 4) d = 8 - d; if (Math.cos(Math.min(4, d + 0.5) * (Math.PI / 4)) * flat <= 0.05 * ly + 0.01 || !horizon.on) bits |= 1 << g; }
    for (let s = 0; s < R.length; s += ROW) {
      const x = (R[s + BOX]! + R[s + BOX + 2]!) / 2, z = (R[s + BOX + 1]! + R[s + BOX + 3]!) / 2, y = R[s + BOX + 4]! - 12, r = Math.hypot(R[s + BOX + 2]! - x, R[s + BOX + 3]! - z) + 14, u = v[0]! * x + v[4]! * y + v[8]! * z + v[12]!, w = v[1]! * x + v[5]! * y + v[9]! * z + v[13]!; if (horizon.on && (u < o.left - r || u > o.right + r || w < o.bottom - r || w > o.top + r)) continue;
      put(m.shade, R, s, bits, 0, !horizon.fine || (l === 0 && gapTo(R, s) < INCE_GOLGE) ? GROUPS * 2 : GROUPS);
    }
  };
  interface Part { list: number[]; d: number; x: number; z: number; /** 0 yok, 1 geliyor, 2 yerinde. */ state: number; m: Pieces | null }
  const bring = async (p: Part): Promise<void> => {
    const r = await ask({ t: 'far', list: p.list }); if (dead) return; p.state = 2; if (!r.solid.index.length) return;
    const m = mesh(r.solid, 'far') as Pieces, rows = r.solid.rows!; m.name = 'bina-uzak'; m.sun = () => pickFar(m, rows, true); p.m = m; fars.push({ m, rows }); group.add(m); stale = true;
  };
  /** Telefon: yalnız göze yakın uzak parçalar durur, geride kalan bırakılır; haritada hepsi gelir. */
  const follow = (): void => {
    const gap = (p: Part) => { const to = (q: { x: number; z: number }) => Math.hypot(Math.max(p.x - q.x, 0, q.x - p.x - FAR), Math.max(p.z - q.z, 0, q.z - p.z - FAR)); return goal ? Math.min(to(eye), to(goal)) : to(eye); };
    const reach = TEL.uzakBina, /* never the whole town, from the air either */ coming = parts.filter((p) => p.state === 1).length, wait = parts.filter((p) => !p.state && gap(p) < reach).sort((a, b) => gap(a) - gap(b))[0];
    if (wait && coming < 2) { wait.state = 1; void bring(wait); }
    for (const p of parts) if (p.state === 2 && gap(p) > reach * 1.35) { p.state = 0; if (!p.m) continue; const i = fars.findIndex((f) => f.m === p.m); if (i >= 0) fars.splice(i, 1); p.m.geometry.dispose(); made.delete(p.m); p.m.removeFromParent(); p.m = null; stale = true; }
  };
  // Uzak parçalar merkezden dışa kurulur; giriş yalnız merkezdekileri bekler, kalanı oyun açıkken gelir
  const parts = [...farLists].map(([k, list]): Part => ({ list, state: 0, m: null, x: (k % 1000) * FAR + B.minX, z: Math.floor(k / 1000) * FAR + B.minZ, d: Math.hypot(((k % 1000) + 0.5) * FAR + B.minX, (Math.floor(k / 1000) + 0.5) * FAR + B.minZ) })).sort((p, q) => p.d - q.d), first = Math.max(1, parts.filter((p) => p.d < (TEL.on ? 600 : 1000)).length); let next = 0, done = 0;
  await new Promise<void>((res) => {
    const run = async (): Promise<void> => { while (next < (TEL.on ? first : parts.length) && !dead) { const p = parts[next++]!; p.state = 1; await bring(p); if (dead) return; if (++done <= first) { pg = done / first; prog(); } if (done >= first) res(); } res(); };
    void run(); void run(); if (helper.on) { void run(); void run(); } // bir işçide en çok iki parça bekler, yakın hücre istekleri araya girebilir
  });
  took('uzak binalar', tFar); retire(); [sh.uTex.value, sh.uRel.value] = await texP; renderer.initTexture(sh.uTex.value); renderer.initTexture(sh.uRel.value); renderer.initTexture(sdf);
  // Boş ağlar: sahne sahibi compileAsync çağırdığında yakın düzey gölgelendiricileri de önceden derlenir
  for (const k of ['near', 'cut', 'text'] as const) { const g = new THREE.BufferGeometry(); for (const [n, s] of [['position', 3], ['normal', 3], ['uv', 2], ['aColor', 4], ['aData', 4], ['aFac', 4]] as const) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(s * 3), s)); const m = k === 'near' ? new Pieces(g, mats[k]) : new THREE.Mesh(g, mats[k]); m.userData.kind = k; m.frustumCulled = false; m.receiveShadow = k !== 'text'; m.castShadow = k === 'near' && RANGE[quality].shadow; g.setDrawRange(0, 0); made.add(m); group.add(m); }
  photos.build(buildings, heightAt, sh.uNight); group.add(photos.group);

  let goal: { x: number; z: number } | null = null, high = false; const eye = new THREE.Vector3(), lru: { c: Cell; l: 0 | 1 }[] = []; let clock = 0, active = 0, uploads = 0, rest = 1;
  /** Yakın ev düzeyi yalnız bunlarda değişebilir; göz YOL m gidince, hedef ya da uzaklık değişince liste yenilenir ve o karede hepsi bir kez sorulur. Sıra değişmez: karede tek yükleme hakkı listede önce gelenindir. */
  const YOL = 15, son = { x: 1e9, z: 0, l1: -1, gx: NaN, gz: NaN }; let civar: Cell[] = [];
  const cevre = (l1: number): Iterable<Cell> => {
    const gx = goal?.x ?? NaN, gz = goal?.z ?? NaN; if (l1 === son.l1 && Object.is(gx, son.gx) && Object.is(gz, son.gz) && Math.hypot(eye.x - son.x, eye.z - son.z) <= YOL) return civar;
    Object.assign(son, { x: eye.x, z: eye.z, l1, gx, gz }); const to = (c: Cell, x: number, z: number) => Math.hypot(Math.max(c.x - x, 0, x - c.x - CELL), Math.max(c.z - z, 0, z - c.z - CELL)), far = l1 + 14 + YOL;
    civar = [...cells.values()].filter((c) => to(c, eye.x, eye.z) <= far || (goal && to(c, goal.x, goal.z) <= far)); return cells.values();
  };
  const request = async (c: Cell, l: 0 | 1) => {
    const L = c.lv[l]; if (L.group || L.pending) return; L.pending = true; active++;
    const r = await ask({ t: 'cell', list: c.list, lod: l }); active--; L.pending = false; if (dead) return;
    const g = new THREE.Group(); g.matrixAutoUpdate = false; if (r.solid.index.length) { const m = mesh(r.solid, 'near') as Pieces, rows = r.solid.rows!; m.name = 'bina-yakin'; m.sun = (light) => pickSun(m, rows, light, l); L.body = m; L.rows = rows; g.add(m); } if (r.cut) g.add(mesh(r.cut, 'cut')); if (r.text) g.add(mesh(r.text, 'text'));
    g.visible = false; L.group = g; L.fresh = true; L.used = clock; group.add(g); lru.push({ c, l });
  };
  const show = (c: Cell, want: number) => { // hazır olan en iyi düzey; değilse kaba olan kalır
    const v = want === 2 ? 2 : c.lv[want as 0 | 1].group ? want : c.lv[want === 0 ? 1 : 0].group ? 1 - want : 2;
    if (v < 2) c.lv[v as 0 | 1].used = clock; if (v === c.shown) return;
    if (v < 2 && c.lv[v as 0 | 1].fresh) { if (uploads > 0) return; uploads++; c.lv[v as 0 | 1].fresh = false; } c.shown = v; // karede en çok bir yeni hücre yüklenir
    for (const l of [0, 1] as const) { const g = c.lv[l].group; if (g) g.visible = v === l; } stale = true;
  };
  return {
    group, colliders, horizon, settled: () => rest === 0 && active === 0, aim(p) { goal = p; }, above(on) { if (on === high) return; high = on; for (const m of made) if (m.userData.kind === 'far') m.castShadow = on && RANGE[quality].shadow; },
    there(x, z) { for (const c of cells.values()) if (Math.hypot(Math.max(c.x - x, 0, x - c.x - CELL), Math.max(c.z - z, 0, z - c.z - CELL)) < Math.min(40, RANGE[quality].l0 * TEL.pay.bina) && !c.lv[0].group) return false; return true; },
    update(_dt, camera, night, hour) {
      if (hour !== undefined) sh.uClock.value = Math.floor(hour * 60 + 1e-6); else if (clock % 60 === 0) sh.uClock.value = (Math.floor(Date.now() / 60000) + 180) % 1440;
      clock++; uploads = 0; const d = 1 - night; sh.uNight.value = night; sh.uDusk.value = Math.min(1, night * 5); sh.uLitFrac.value = 0.44 * Math.min(1, night * 1.4);
      sh.uSky.value.setRGB(0.02 + 0.28 * d, 0.03 + 0.45 * d, 0.06 + 0.68 * d); sh.uHorizon.value.setRGB(0.05 + 0.65 * d, 0.05 + 0.73 * d, 0.07 + 0.79 * d);
      camera.getWorldPosition(eye); const R = TEL.on ? { l0: RANGE[quality].l0 * TEL.pay.bina, l1: RANGE[quality].l1 * TEL.pay.bina } : RANGE[quality], want: { c: Cell; l: 0 | 1; d: number }[] = [], up = Math.max(0, eye.y - heightAt(Math.max(B.minX, Math.min(B.maxX, eye.x)), Math.max(B.minZ, Math.min(B.maxZ, eye.z))) - 12);
      for (const c of cevre(R.l1)) {
        const dx = Math.max(c.x - eye.x, 0, eye.x - c.x - CELL), dz = Math.max(c.z - eye.z, 0, eye.z - c.z - CELL), far = Math.hypot(dx, dz, up), D = goal ? Math.min(far, Math.hypot(Math.max(c.x - goal.x, 0, goal.x - c.x - CELL), Math.max(c.z - goal.z, 0, goal.z - c.z - CELL))) : far;
        const w = D < R.l0 + (c.shown === 0 ? 10 : 0) ? 0 : D < R.l1 + (c.shown < 2 ? 14 : 0) ? 1 : 2; if (w < 2 && !c.lv[w as 0 | 1].group) want.push({ c, l: w as 0 | 1, d: D }); show(c, w);
      }
      if (TEL.on && clock % 12 === 0) follow();
      rest = want.length + uploads; if (active < 3 && want.length) { want.sort((a, b) => a.d - b.d); for (const q of want) { if (active >= 3) break; void request(q.c, q.l); } }
      if (clock % 60 === 0 && lru.length > most + (TEL.on ? 8 : 30)) { lru.sort((a, b) => a.c.lv[a.l].used - b.c.lv[b.l].used); while (lru.length > most) { const L = lru[0]!.c.lv[lru[0]!.l]; if (L.used > clock - 120) break; if (L.group) drop(L.group); L.group = null; L.body = null; lru.shift(); } }
      ex = eye.x; ez = eye.z; horizon.look(ex, eye.y, ez); const E = camera.matrixWorld.elements, F = camera.projectionMatrix.elements; let same = !stale && turned === horizon.turn; for (let i = 0; i < 18; i++) { const v = i < 16 ? E[i]! : F[i === 16 ? 0 : 5]!; if (Math.abs(v - lastRot[i]!) > 1e-5) { same = false; lastRot[i] = v; } }
      if (!same) {
        stale = false; turned = horizon.turn; view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, inv.copy(camera.matrixWorld).invert()));
        for (const c of civar) if (c.shown < 2) { const seen = pickNear(c, c.shown as 0 | 1), g = c.lv[c.shown as 0 | 1].group; if (g) for (const q of g.children) if (q !== c.lv[c.shown as 0 | 1].body) q.visible = seen; }
        for (const f of fars) pickFar(f.m, f.rows);
      }
      photos.update(eye);
    },
    setQuality(q) {
      if (q === quality) return; const old = mats, size = RANGE[quality].tex, same = (q === 'dusuk') === (quality === 'dusuk'); quality = q; if (!same) mats = make(q); // malzeme yalnız düşük kalitede başkadır; boşuna değiştirmek bütün binaları yeniden derletir
      for (const m of made) { const k = m.userData.kind as Kind; m.material = mats[k]; m.castShadow = k === 'near' && RANGE[q].shadow; } if (!same) for (const m of Object.values(old)) m.dispose();
      if (RANGE[q].tex !== size) void paintTextures(renderer, q, () => {}).then(([t, n]) => { if (dead) { t.dispose(); n.dispose(); return; } sh.uTex.value?.dispose(); sh.uRel.value?.dispose(); sh.uTex.value = t; sh.uRel.value = n; });
    },
    dispose() { dead = true; worker.terminate(); second.terminate(); jobs.clear(); for (const m of made) m.geometry.dispose(); made.clear(); for (const m of Object.values(mats)) m.dispose(); sh.uTex.value?.dispose(); sh.uRel.value?.dispose(); pbr?.set.dispose(); sdf.dispose(); photos.dispose(); group.removeFromParent(); },
  };
}
