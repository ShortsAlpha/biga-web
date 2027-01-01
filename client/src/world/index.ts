import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import type { Baked } from './bake';
import { footed } from './bodies'; import type { Kati } from './buildings/builder';
import type { Interiors } from './interiors';
import { SHRUBS } from './kavsak';
import { Junctions, type Signals } from './signals';
import { Collision, type Footing, type Hit } from './collision';
import { shopsAs } from './interiors/open';
import { bbox, Grid, hash2, inPoly, segDist } from './geo';
import { BOARDS } from './isiklar';
import { parkZemini } from './parklar';
import { FORECOURTS, GRAVEL_LOTS, PLACED_TREES, ROAD_SIGNS, PARK_YOLLARI } from './places';
import { AMFI_SEATS, inAmfi } from './amfi';
import { inMemorial } from './sehitlik'; import { inMezarlik, onLane } from './mezarlik';
import { bare, BARRIERS, inGrounds, OPEN_STANDS } from './stadyum';
import { adaLawn } from './adapark';
import { BED_BUSHES, bedAt } from './merdiven';
import { mahalleLawn } from './sehitlikmah';
import { farGeometry, groundMaterial, meshGeometry, noiseTexture, orderPainters, satellite, squareTexture, stainMesh } from './ground';
import { Instances } from './instances';
import { CARS, SPECIES, STRIDE, TREE_STRIDE, type Kind, type Layout, type Species } from './layout';
import type { MeshData } from './layers';
import { files } from '../files';
import { part as fetchPart, take, whole } from '../yukle';
import { TEL } from '../telefon/butce';
import { agBirak, bosalt, gidince, hepsiniBirak, resimBirak } from '../telefon/bellek';
import { programsOf } from '../render/programs';
import { pbrAfter, pbrWorkers } from './pbr';
import { took, timed, work } from './olcum';
import { groundSet } from './materials';
import { buildTrees, flagModel, kitGeometry, lampHalos, latticeMaterial, letterSigns, propMaterial, propModels, roadSigns, smallGeometry, wallPicture, type PlacedSign } from './models';
import type { PartFile } from './yer';
import { DIKIM_AGAC, DIKIM_CALI, DIKIM_CIM, DIKIM_ZEMIN } from './dikim';
import { FLOORS } from './dogankent'; import { inHead, onZigzag, YARDS } from './kibris';
import { kerbLine } from './kerbline';
import { parkingOf, type Parking } from './parking';
import { dataKey, print, SOURCES, swell, thaw, unpack, type TileFile } from './pack';
import { Horizon } from './ufuk';
import { choosePaint, chooseSquares, painted, squares, type Painted, type Squares } from './karo';
import { Pool } from './pool';
import { U } from './shared';
import { Sky } from './sky';
import type { Pier, Structure, Wall } from './structures';
import { CHUNK, Surface, type Shape } from './surface';
import { TILES, type Tiles } from './textures';
import type { Quality } from './types';
import { Water, waterMaterial } from './water';

export type { Quality } from './types';
export interface World {
  data: WorldData;
  /** Height of the ground; with `y` a bridge deck counts only for someone who is on it, not below it. */
  groundAt(x: number, z: number, y?: number): number;
  collide(x: number, z: number, r: number, y: number): Hit;
  kerb(x: number, z: number, y?: number): number;
  clearance(from: THREE.Vector3, to: THREE.Vector3): number;
  roadNameAt(x: number, z: number): string | null;
  update(dt: number, camera: THREE.Camera, hour: number): void;
  setQuality(q: Quality): void;
  dispose(): void;
  /** Traffic lights: which lamps belong to which arm, and their colour. */
  signals?: Signals; late?(tick: () => Promise<void> | undefined): Promise<void>;
  /** Free places in the village bus yard for buses the players can drive. */
  slots: { kind: 'otobus' | 'ikikapili'; x: number; z: number; yaw: number }[];
  /** Where other vehicles may stand. */
  parking: Parking;
  /** Benches, bus shelters, taxi stands and town minibus stops (`minibus`) where people can sit or wait; yaw as for vehicles, the front is -z. */
  fittings: { kind: 'bank' | 'durak' | 'taksi' | 'minibus'; x: number; z: number; yaw: number }[];
  /** What animals sit on and under (game/hayvan/yerler.ts): cars parked for good (six numbers each), trees, garden walls and coops. */
  stand: { cars: { hatch?: Float32Array; suv?: Float32Array }; trees: readonly TreeItem[]; yards?: Yards['plan'] };
  /** Shops one can walk into, their seats, and whether a place is indoors. */
  rooms: Interiors | null;
  seats: Interiors['seats'];
  indoors(x: number, z: number): boolean;
  /** 0 by day .. 1 at night, for lamps and post-processing. */
  night(): number;
  /** True once everything near the camera is built (screenshots, tests). */
  settled(): boolean;
  /** True once the ground under and around the camera and the houses beside it are there: what somebody sees who arrives. */
  here(): boolean;
  /** Besides the camera's surroundings: a place that shall be ready in detail, because one is about to come down there. */
  aim(p: { x: number; z: number } | null): void;
  there(x: number, z: number): boolean;
  /** The camera is high over a place (the map): shadows then belong to the quarter below, not to what is beside the camera. */
  above(p: { x: number; z: number; h: number } | null): void;
  /** What the houses hide from the camera: whoever draws many things may ask `horizon.hidesAt(x, z, radius, height of the top)` and leave them out. */
  horizon: Horizon;
  /** The river; it runs by the clock the game gives it. */
  stream: Water;
}

interface Buildings { horizon?: Horizon; above?(on: boolean): void; aim?(p: { x: number; z: number } | null): void; there?(x: number, z: number): boolean; settled?(): boolean; group: THREE.Group; colliders: Kati[]; update(dt: number, camera: THREE.Camera, night: number, hour?: number): void; setQuality(q: Quality): void; dispose(): void }
/** Textures and shaders of the buildings, begun before the town's data is there. */
interface EarlyBuildings { seeds: Promise<THREE.Object3D> }
type CreateBuildings = (o: { early?: EarlyBuildings | undefined; data: WorldData; renderer: THREE.WebGLRenderer; quality: Quality; heightAt: (x: number, z: number) => number; onProgress?: (p: number) => void }) => Promise<Buildings>;
interface Yards { plan?: { tur: string[]; esya: string[]; duvar: number[]; nesne: number[] }; group: THREE.Group; colliders: { p: number[]; h?: number }[]; trees: number[]; update(dt: number, camera: THREE.Camera, night: number, horizon?: Horizon): void; setQuality(q: Quality): void; dispose(): void }
type CreateYards = (o: { renderer?: THREE.WebGLRenderer; data: WorldData; quality: Quality; heightAt: (x: number, z: number) => number; onProgress?: (p: number) => void }) => Promise<Yards>;
const foundYards = import.meta.glob<{ createYards: CreateYards; startYards?(): void }>('./yards/index.ts')['./yards/index.ts'];
/** Trees and undergrowth from the tree agent; this file only says where which tree stands. */
export interface TreeItem { kind: Species; x: number; y: number; z: number; h: number; r: number; kirec?: boolean; seed: number; egim?: readonly [number, number] }
interface Layer { group: THREE.Group; update(dt: number, camera: THREE.Camera, night: number, wind: number, horizon?: Horizon): void; setQuality(q: Quality): void; dispose(): void }
interface TreeModule { trunkRadius?(t: TreeItem): number; startTrees?(o: { quality: Quality; trees: Species[]; greens: GreenItem['kind'][] }): void; orderTreeTools?(r: THREE.WebGLRenderer): Promise<void>; seedTrees?(o: { renderer: THREE.WebGLRenderer; quality: Quality }): Promise<THREE.Object3D>; createTrees(o: { renderer: THREE.WebGLRenderer; quality: Quality; items: TreeItem[] }): Promise<Layer>; createGreens?(o: { renderer: THREE.WebGLRenderer; quality: Quality; heightAt: (x: number, z: number) => number; greenAt: (x: number, z: number) => 'cim' | 'ot' | 'saz' | 'cali' | null; items?: GreenItem[] }): Promise<Layer> }
interface GreenItem { kind: 'cit' | 'top' | 'sarmal' | 'bulut' | 'cicek' | 'cali'; x: number; y: number; z: number; h?: number; r?: number; seed: number; yaw?: number }
/** Clipped shrubs and flowers the tree module draws in place of the simple ones here. */
const CLIPPED: Partial<Record<Kind, GreenItem['kind']>> = { cit: 'cit', top: 'top', sarmal: 'sarmal', katmer: 'bulut' };
const foundTrees = import.meta.glob<TreeModule>('./trees/index.ts')['./trees/index.ts'];
interface Parked { group: THREE.Object3D; update(pos: THREE.Vector3, view: THREE.Frustum, reach: number, keep: number, to?: number, horizon?: Horizon): void; setShadows(on: boolean): void; dispose(): void; grow?(tick: () => Promise<void> | undefined): Promise<void> }
const foundParked = import.meta.glob<{ ParkedCars: new (items: Record<string, Float32Array | number[]>, later?: boolean) => Parked }>('../game/models/vehicles/parked.ts')['../game/models/vehicles/parked.ts'];
const PARKED = ['sedan', 'hatch', 'suv', 'kamyonet', 'midibus', 'minibus', 'moto'] as const;
/** Old simple shapes, used only while the tree module is missing. */
const STAND_IN: Record<Species, string> = { cinar: 'cinar', fistikcami: 'cam', cam: 'cam', sedir: 'cam', ladin: 'selvi', servi: 'selvi', palmiye: 'palmiye', akcaagac: 'yuvarlak', ihlamur: 'yuvarlak', kavak: 'kavak', sogut: 'cinar', akasya: 'yuvarlak', zeytin: 'yuvarlak', meyve: 'yuvarlak', fidan: 'fidan' };
const found = import.meta.glob<{ createBuildings: CreateBuildings; startBuildings?(o: { renderer: THREE.WebGLRenderer; quality: Quality }): EarlyBuildings }>('./buildings/index.ts');

const BASE = files('world');
/** Trees in gardens, by chance; large ones are planes and limes. */
const GARDEN: Species[] = ['meyve', 'meyve', 'ihlamur', 'zeytin', 'akasya', 'servi'];
const LEVEL = { dusuk: { tiles: 200, reach: 0.45, lights: 0, shadow: 0 }, orta: { tiles: 320, reach: 0.75, lights: 2, shadow: 45 }, yuksek: { tiles: 320, reach: 1, lights: 3, shadow: 42 } } as const;
const LEANS = new Set<Kind>([...CARS, 'midibus', 'minibus', 'moto']);
const SOLID: Partial<Record<Kind, number>> = { ulucinar: 1.75, anitcesme: 1.6, heykel: 2.2, fici: 0.5, sebil: 1.55, cesme: 1, taksi: 1.4, servili: 0.35, sarmal: 0.3, top: 0.4 };
const foundRooms = import.meta.glob<{ createInteriors(o: { data: WorldData; renderer: THREE.WebGLRenderer; quality: Quality; heightAt: (x: number, z: number) => number; lean?: boolean }): Promise<Interiors> }>('./interiors/index.ts')['./interiors/index.ts'];
const need = async (r: Response) => { if (!r.ok) throw new Error(`Dünya dosyası okunamadı: ${r.url} (${r.status})`); return r; };
/** Small phones build no rooms (interiors/), but the ground storey of those two houses is drawn there and nowhere else. */
const thinShops = shopsAs(TEL) === 'cephe', byShops = (p?: { x: number; z: number } | null) => !!p && Math.hypot(p.x + 26, p.z - 55) < 170;
const pause = () => new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); });

/** `link: false`: the caller waits for the shaders itself, together with those of what it adds to the scene. */
export async function createWorld(o: { scene: THREE.Scene; renderer: THREE.WebGLRenderer; quality: Quality; link?: boolean; onProgress?: (p: number, text?: string) => void; onData?: (d: WorldData) => void; /** Where the player will probably begin; that is built first. */ start?: { x: number; z: number } }): Promise<World> {
  const { scene, renderer } = o; let quality = o.quality, part = 0; const step = (p: number, text?: string) => { part = Math.max(part, p); o.onProgress?.(part, text); }; step(0.02, 'Şehrin haritası iniyor'); // `text`: what comes next
  const root = new THREE.Group(); root.name = 'dunya'; scene.add(root);
  const trash: { dispose(): void }[] = [], keep = <T extends { dispose(): void }>(v: T) => { trash.push(v); return v; };
  if (renderer.toneMapping === THREE.NoToneMapping) renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const sky = keep(new Sky(scene, renderer)); root.add(sky.group); sky.setQuality(quality);
  const lamps = Array.from({ length: LEVEL.yuksek.lights }, () => { const l = new THREE.PointLight(0xffb870, 0, 24, 1.7); l.visible = LEVEL[quality].lights > 0; root.add(l); return l; }); // as many in `orta` as in `yuksek`: their number is part of every shader, and the game changes the level while somebody plays

  // --- what needs no data starts at once, side by side: shaders take longest of all on a first visit. Seeds are never drawn; three shares a finished program between equal materials.
  const grown = foundTrees && fetchPart(foundTrees); grown?.catch(() => {});
  const programs = programsOf(renderer), eyeCam = new THREE.PerspectiveCamera(60, 1.7, 0.2, 5000); eyeCam.updateMatrixWorld(); const air = programs.order(() => sky.update(eyeCam, 14)); sky.renew();
  const small = timed('gölgelendirici: küçükler', Promise.race([Promise.allSettled([air, orderPainters(renderer), grown?.then((m) => m.orderTreeTools?.(renderer)).catch(() => {})]), new Promise((r) => { setTimeout(r, 3000); })])); // first in the driver's queue: pictures and trees wait for them
  // Phones make their programs one at a time: here only the large ones that every street needs, the others follow in the game (game.ts `front`, `follow`)
  const link = (name: string, seeds: Promise<THREE.Object3D | null | undefined>, first = false) => void (!first && TEL.on ? Promise.resolve() : timed(`gölgelendirici: ${name}`, small.then(() => seeds).then((q) => (q ? programs.warm(scene, eyeCam, q, undefined, first) : undefined)))).catch((e: unknown) => console.warn('Gölgelendirici önceden derlenemedi:', name, e));
  link('oyun', Promise.resolve(scene)); let opened: (p: unknown) => void = () => {}; pbrAfter(new Promise((r) => { opened = r; })); let based = () => {}; const base = new Promise<void>((r) => { based = r; });
  const quarry = found['./buildings/index.ts'] && fetchPart(found['./buildings/index.ts']), masons = quarry?.then((m) => m.startBuildings?.({ renderer, quality })).catch((e: unknown) => { console.warn('Binalara erken başlanamadı', e); return undefined; }); if (masons) link('bina', masons.then((m) => m?.seeds), true);
  const matter = timed('zemin dokuları', groundSet(renderer, quality, () => base.then(() => Promise.all(TILES.map((_, k) => crew().run<Tiles>({ t: 'tile', k }, () => -2)))))), far: { mask: THREE.Texture | null } = { mask: null }, sat: Record<'low' | 'high', Awaited<ReturnType<typeof satellite>>> = { low: null, high: null }, nowhere = new THREE.Vector4(0, 0, 1, 1);
  const soil = matter.then((set) => {
    keep(set); const main = () => sat.low ?? sat.high, tex2 = { set, noise: keep(noiseTexture()), get low() { return main()?.rt.texture ?? null; }, get lowBox() { return main()?.box ?? nowhere; }, get high() { return (sat.low && sat.high?.rt.texture) || null; }, get highBox() { return (sat.high ?? main())?.box ?? nowhere; }, square: keep(squareTexture()) }; U.uNoise.value = tex2.noise;
    const m = { ground: keep(groundMaterial(tex2)), paint: keep(groundMaterial(tex2, { paint: true })), farMat: keep(groundMaterial(tex2, { far })), props: keep(propMaterial()), water: keep(waterMaterial(set)) }, copies = keep(propMaterial()); // the same twice: with one for both three would look for its program anew at every change between a single piece and copies, many times in a picture
    const seeds = new THREE.Group(), speck = keep(new THREE.BufferGeometry()); for (const n of ['position', 'normal', 'color']) speck.setAttribute(n, new THREE.Float32BufferAttribute(new Float32Array(9), 3)); // same attributes as the real meshes, else other programs are built
    for (const v of Object.values(m)) { const q = new THREE.Mesh(speck, v); q.castShadow = true; seeds.add(q); } { const q = new THREE.InstancedMesh(speck, copies, 1); q.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3); q.castShadow = true; seeds.add(q); }
    link('zemin', Promise.resolve(seeds), true); return { ...m, copies };
  }); soil.catch(() => {});

  // --- data, workers and the shape of the ground
  const ready = timed('zemin.bin', prepared()), yarder = TEL.bahce ? foundYards && fetchPart(foundYards) : undefined, roomer = !thinShops || byShops(o.start) ? foundRooms && fetchPart(foundRooms) : undefined, grove = grown?.catch((e: unknown) => { console.error('Ağaç modülü yüklenemedi', e); return null; }) ?? Promise.resolve(null), garage = (foundParked && fetchPart(foundParked).catch(() => null)) ?? Promise.resolve(null); // asked for early, used later
  // Growing takes longest and needs only the kinds: it begins with the first file
  void Promise.all([ready, grove]).then(([b, m]) => { if (!b) return; const kinds = new Set<Species>([...GARDEN, 'cinar']), t = b.layout.trees; for (let k = 0; k < t.length; k += TREE_STRIDE) kinds.add(SPECIES[t[k]!]!); m?.startTrees?.({ quality, trees: [...kinds], greens: [...(Object.entries(CLIPPED) as [Kind, GreenItem['kind']][]).filter(([k]) => b.layout.items[k]?.length).map(([, q]) => q), ...(b.layout.items.saksi?.length ? ['cicek' as const] : [])] }); }).catch(() => {});
  link('ağaç', grove.then((m) => m?.seedTrees?.({ renderer, quality })), TEL.on); for (const p of [quarry, yarder, roomer]) p?.catch(() => {}); void yarder?.then((m) => m.startYards?.());
  const json = await timed('world.json', whole(BASE + 'world.json', (r) => r.text())), data = work('world.json çözme', () => JSON.parse(json) as WorldData); o.onData?.(data); step(0.1, 'Tepeler ve çay yatağı kuruluyor');
  const points = data.terrain.cols * data.terrain.rows, done = await ready.then((b) => (b && b.key === dataKey(json, points) ? b : null)); step(0.15); // the raw heights are in the prepared file already; only without it they are fetched
  const raw = done ? new Int16Array(0) : new Int16Array((await fetch(BASE + data.terrain.file).then(need).then((r) => r.arrayBuffer())) as ArrayBuffer); if (!done) console.info('Hazır zemin dosyası yok ya da eski; zemin tarayıcıda kuruluyor (node client/src/world/tools/bake.mjs)');
  // Workers are only needed for what is not ready in a file
  let staff: Pool | null = null; const full = Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) - 1));
  if (!done) staff = keep(new Pool(full)); const shape = done ? thaw(done, TEL.on) : await staff!.direct<Shape>(0, { t: 'init', json, from: raw }), surface = new Surface(data, shape); if (staff) for (let i = 1; i < staff.size; i++) void staff.direct(i, { t: 'init', json, from: shape });
  const crew = () => { if (!staff) { staff = keep(new Pool(1)); void staff.direct(0, { t: 'init', json, from: shape }); } return staff; }; step(0.25, 'Sokaklar döşeniyor');
  const heightAt = (x: number, z: number) => surface.groundAt(x, z, surface.h(x, z) + 0.4);

  based();
  const jobs = done ? { layout: Promise.resolve(done.layout), frame: Promise.resolve(done.frame) } : { layout: crew().run<Layout>({ t: 'layout' }, () => -9), frame: crew().run<{ parts: Structure[]; walls: Wall[]; piers: Pier[] }>({ t: 'structures' }, () => -8) };
  const tex = TEL.on ? TEL.uydu : quality === 'dusuk' ? 2048 : 4096, picture = async (k: 'low' | 'high') => { const p = await satellite(renderer, data, BASE, k, tex); if (p) { sat[k] = p; keep(p.rt); } }, pictures = timed('uydu', TEL.on ? picture('low').then(() => (sat.low ? undefined : picture('high'))) /* the finer one follows when somebody walks already */ : Promise.all([picture('low'), picture('high')]).then(() => undefined)).then(() => { const main = sat.low ?? sat.high; if (!main) throw new Error('Uydu görüntüsü yok'); return main; }); pictures.catch(() => {});
  const building = quarry ? quarry.then(async (m) => m.createBuildings({ early: await masons, data, renderer, quality, heightAt, onProgress: (p) => step(0.4 + p * 0.45) })).catch((e: unknown) => { console.error('Binalar kurulamadı, düz kutular çiziliyor', e); return plainBuildings(data, heightAt); }) : plainBuildings(data, heightAt); void timed('binalar', building);
  const rooming = roomer ? timed<Interiors | null>('iç mekân', roomer.then((m) => m.createInteriors({ data, renderer, quality, heightAt, lean: thinShops }))).catch((e: unknown) => { console.error('İç mekânlar kurulamadı', e); return null; }) : Promise.resolve(null);
  const yarding = yarder ? yarder.then((m) => m.createYards({ renderer, data, quality, heightAt })).catch((e: unknown) => { console.error('Bahçeler kurulamadı', e); return null; }) : Promise.resolve(null); void timed('bahçeler', yarding);
  const soils = await soil, { props, copies, water, farMat } = soils;


  // --- ground tiles
  const g = surface.grid, nx = Math.round(((g.cols - 1) * 5) / CHUNK), nz = Math.round(((g.rows - 1) * 5) / CHUNK), maskData = new Uint8Array(nx * nz), mask = keep(new THREE.DataTexture(maskData, nx, nz, THREE.RedFormat)); mask.unpackAlignment = 1; mask.needsUpdate = true;
  /** Large pieces that rest while they are completely behind houses; `keep`: this close they stay, for their shadows. */
  const large: { mesh: THREE.Mesh; box: THREE.Box3; keep: number }[] = [], rests = (mesh: THREE.Mesh, keep: number) => { mesh.geometry.computeBoundingBox(); large.push({ mesh, keep, box: mesh.geometry.boundingBox!.clone().translate(mesh.position) }); };
  let { ground, paint }: Record<'ground' | 'paint', THREE.MeshStandardMaterial> = soils; far.mask = mask;
  await pause(); for (const f of await farGeometry(surface, pause)) { const m = new THREE.Mesh(keep(f), farMat); m.name = 'zemin-uzak'; m.receiveShadow = true; root.add(m); rests(m, 0); agBirak(f); }
  const skin = [ground]; interface Tile { state: 'wait' | 'ready'; ground?: THREE.Mesh; paint?: THREE.Mesh; squares?: Squares; marks?: Painted } const live = new Map<number, Tile>(), from = o.start ?? data.spawns[0] ?? { x: 0, z: 0 }, eye = new THREE.Vector3(from.x, 30, from.z); let gone = false, coming = 0, dirty = true; const line = nearestFirst(6);
  let goal: { x: number; z: number } | null = null; const gapTo = (i: number, j: number, p: { x: number; z: number }) => Math.hypot(Math.max(g.minX + i * CHUNK - p.x, 0, p.x - g.minX - (i + 1) * CHUNK), Math.max(g.minZ + j * CHUNK - p.z, 0, p.z - g.minZ - (j + 1) * CHUNK)), gap = (i: number, j: number) => (goal ? Math.min(gapTo(i, j, eye), gapTo(i, j, goal)) : gapTo(i, j, eye));
  const mesh = (d: MeshData, m: THREE.Material | THREE.Material[], x: number, z: number) => { const q = new THREE.Mesh(meshGeometry(d), m); agBirak(q.geometry); q.position.set(x, 0, z); q.matrixAutoUpdate = false; q.updateMatrix(); q.receiveShadow = true; return q; };
  // Tiles come ready from files; one that is missing is built by a worker
  const tileData = async (x: number, z: number, near: () => number): Promise<{ ground: MeshData; paint: MeshData }> => {
    if (done?.tiles) try { const r = await line(near, () => take(`${files('zemin')}k/${done.tiles}/${x}_${z}.bin`, { priority: 'high' })); if (r.ok && r.body && !/html/.test(r.headers.get('content-type') ?? '')) { const t = unpack<{ ground: TileFile; paint: TileFile }>(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); return { ground: swell(t.ground), paint: swell(t.paint) }; } } catch { /* built below */ }
    return crew().run<{ ground: MeshData; paint: MeshData }>({ t: 'chunk', x, z }, near);
  };
  /** Railings and fences: only drawn from close by. */
  const fine: { x: number; z: number; r: number; mesh: THREE.Mesh }[] = [];
  /** A bridge or a stretch of river: its banks, lines, railings. Returns its meshes. */
  const raise = (p: { x: number; z: number; r: number }, s: PartFile | Structure): THREE.Mesh[] => {
    const l: THREE.Mesh[] = [], add = (q: THREE.Mesh, cast: boolean) => { q.position.set(p.x, 0, p.z); q.matrixAutoUpdate = false; q.updateMatrix(); q.castShadow = cast; q.receiveShadow = true; q.name = 'yapi'; root.add(q); rests(q, cast ? 70 : 0); agBirak(q.geometry); l.push(q); };
    add(new THREE.Mesh(meshGeometry(s.ground), ground), true); if (s.paint?.idx.length) add(new THREE.Mesh(meshGeometry(s.paint), paint), false); if (s.kit?.pos.length) { const q = new THREE.Mesh('co' in s.kit ? smallGeometry(s.kit) : kitGeometry(s.kit), props); add(q, true); fine.push({ x: p.x, z: p.z, r: p.r, mesh: q }); }
    if (s.panels) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(s.panels.pos, 3)); q.setAttribute('uv', new THREE.BufferAttribute(s.panels.uv, 2)); q.computeVertexNormals(); add(new THREE.Mesh(q, lattice()), true); }
    dirty = true; return l;
  };
  let bars: THREE.Material | null = null; const lattice = () => (bars ??= keep(latticeMaterial()));
  /** Phones: the prepared file names the structures only; each comes with the first tile it touches and goes with the last one (yer.ts). */
  const apart = done?.apart ? done.frame.parts : null, stand = new Map<number, { tiles: Set<number>; there: Promise<void>; meshes: THREE.Mesh[] | null }>();
  const touching = (k: number) => { const x = g.minX + (k % nx) * CHUNK, z = g.minZ + Math.floor(k / nx) * CHUNK; return (apart ?? []).flatMap((p, i) => (Math.hypot(Math.max(x - p.x, 0, p.x - x - CHUNK), Math.max(z - p.z, 0, p.z - z - CHUNK)) < p.r ? [i] : [])); };
  const structures = (k: number): Promise<unknown> => Promise.all(touching(k).map((i) => {
    let s = stand.get(i); if (s) { s.tiles.add(k); return s.there; } const p = apart![i]!, mine = { tiles: new Set([k]), meshes: null as THREE.Mesh[] | null, there: Promise.resolve() }; stand.set(i, mine);
    mine.there = whole(`${files('hazir')}yer/${i}.bin`, (r) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then((b) => { if (!gone && stand.get(i) === mine) mine.meshes = raise(p, unpack<PartFile>(b)); }, (e: unknown) => { stand.delete(i); console.error('Köprü ya da çay kıyısı gelemedi', i, e); }); return mine.there;
  }));
  const leave = (k: number) => { if (apart) for (const [i, s] of stand) if (s.tiles.delete(k) && !s.tiles.size) { stand.delete(i); for (const m of s.meshes ?? []) { root.remove(m); m.geometry.dispose(); for (const l of [large, fine] as { mesh: THREE.Mesh }[][]) { const at = l.findIndex((q) => q.mesh === m); if (at >= 0) l.splice(at, 1); } } } };
  const wantTiles = (reach: number = TEL.karo || LEVEL[quality].tiles) => {
    const R = reach, started: Promise<unknown>[] = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, d = gap(i, j), have = live.get(k); if (have) { if (d > R + CHUNK && have.state === 'ready') { for (const q of [have.ground, have.paint]) if (q) { root.remove(q); q.geometry.dispose(); } live.delete(k); leave(k); maskData[k] = 0; mask.needsUpdate = true; } continue; } if (d > R) continue;
      const tile: Tile = { state: 'wait' }; live.set(k, tile); const x = g.minX + i * CHUNK, z = g.minZ + j * CHUNK;
      coming++; started.push(Promise.all([tileData(x, z, () => gap(i, j)), structures(k)]).finally(() => { coming--; }).then(([r]) => { if (gone) return; tile.state = 'ready'; const parts = squares(r.ground, CHUNK); tile.ground = mesh(r.ground, skin, x, z); tile.ground.name = 'zemin'; tile.squares = { mesh: tile.ground, ...parts }; dirty = true; tile.ground.geometry.addGroup(0, r.ground.idx.length, 0); root.add(tile.ground); if (r.paint.idx.length) { const parts = painted(r.paint, CHUNK); tile.paint = mesh(r.paint, paint, x, z); tile.paint.name = 'boya'; tile.marks = { mesh: tile.paint, ...parts }; root.add(tile.paint); } gidince([tile.ground.geometry, ...(tile.paint ? [tile.paint.geometry] : [])], [r.ground, r.paint]); maskData[k] = 255; mask.needsUpdate = true; }).catch((e: unknown) => { if (!gone) console.error('Zemin karosu kurulamadı', x, z, e); }));
    } return started;
  };
  // If the graphics card refuses the ground shader the world stays usable in plain colours
  const say = renderer.debug.onShaderError; renderer.debug.onShaderError = (gl, program, vs, fs) => {
    say?.(gl, program, vs, fs); const text = gl.getShaderSource(vs) ?? ''; console.error('Gölgelendirici derlenemedi:', /SHADER_NAME (\S+)/.exec(text)?.[1] ?? '?', gl.isContextLost() ? '(ekran kartı bağlantısı koptu)' : '', gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)); if (gone || !(gl.getShaderSource(fs) ?? '').includes('uSquare')) return;
    queueMicrotask(() => { const dull = keep(new THREE.MeshStandardMaterial({ color: 0x8b8880, roughness: 0.95 })), line = keep(new THREE.MeshStandardMaterial({ color: 0xcfcec8, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); root.traverse((q) => { const m = q as THREE.Mesh; if (m.material === ground) m.material = dull; else if (m.material as unknown === skin) skin[0] = dull; else if (m.material === paint) m.material = line; }); [ground, paint] = [dull, line]; });
  };
  const first = timed('ilk karolar', Promise.all(wantTiles(60))); // the rest follows while the game runs
  pbrWorkers(TEL.on ? TEL.isci : Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 4) >> 1))); opened(Promise.race([Promise.allSettled([pictures, yarding, first]), new Promise((r) => { setTimeout(r, 20_000); })]));
  eyeCam.position.set(from.x, heightAt(from.x, from.z) + 2, from.z); eyeCam.updateMatrixWorld();

  // --- bridges, river, street furniture
  const lean = (x: number, z: number) => { const e = 1.6; return new THREE.Vector3(surface.h(x - e, z) - surface.h(x + e, z), 2 * e, surface.h(x, z - e) - surface.h(x, z + e)).normalize(); }; // parked cars stand with the slope
  const solid = new Collision(surface), many: Instances[] = [];
  const frame = await jobs.frame; step(0.78);
  if (!apart) for (const p of frame.parts) for (const q of raise(p, p)) trash.push(q.geometry);
  const stream = keep(new Water(frame.parts, { water: data.water, decks: surface.decks, piers: frame.piers, surface: water, props: copies })); root.add(stream.group); for (const q of stream.group.children) if (q.name === 'cay-su') rests(q as THREE.Mesh, 0); /* a third of all draws in the market was water behind houses */ hepsiniBirak(stream.group);
  for (const w of frame.walls) solid.wall(w.ax, w.az, w.bx, w.bz, w.y0, w.y1); for (const p of frame.piers) solid.post(p.x, p.z, p.r, p.y0, p.y1);
  await pause(); const layout = await jobs.layout; step(0.4, 'Ağaçlar dikiliyor');
  const lampTex = keep(new THREE.DataTexture(layout.lampMap.data, layout.lampMap.w, layout.lampMap.h, THREE.RedFormat)); lampTex.minFilter = lampTex.magFilter = THREE.LinearFilter; lampTex.unpackAlignment = 1; lampTex.needsUpdate = true; U.uLamp.value = resimBirak(lampTex);
  U.uLampBox.value.set(layout.lampMap.minX, layout.lampMap.minZ, 1 / (layout.lampMap.w * layout.lampMap.cell), 1 / (layout.lampMap.h * layout.lampMap.cell)); if (TEL.on) layout.lampMap = { ...layout.lampMap, data: new Uint8Array(0) }; // the picture has it until it is on the graphics card
  if (layout.bays.idx.length) { const b = mesh(layout.bays, paint, 0, 0); root.add(b); trash.push(b.geometry); }
  const yards = await yarding;
  const items: TreeItem[] = []; for (let k = 0, t = layout.trees; k < t.length; k += TREE_STRIDE) items.push({ kind: SPECIES[t[k]!]!, x: t[k + 1]!, y: t[k + 2]!, z: t[k + 3]!, h: t[k + 4]!, r: t[k + 5]!, kirec: t[k + 6]! > 0, seed: t[k + 7]! });
  for (const q of PLACED_TREES) if (q.egim) { const t = items.find((i) => i.kind === q.kind && Math.hypot(i.x - q.x, i.z - q.z) < 0.05); if (t) t.egim = q.egim; }
  if (yards) { // garden trees join the others
    keep(yards); root.add(yards.group); 
    for (let k = 0; k + 2 < yards.trees.length; k += 3) { const x = yards.trees[k]!, z = yards.trees[k + 1]!, r = yards.trees[k + 2]!; if (surface.near(x, z).c < 0.4 || inGrounds(x, z) || bare(x, z)) continue; const v = hash2(x, z), kind = r > 3.1 ? (v < 0.5 ? 'cinar' : 'ihlamur') : GARDEN[Math.floor(v * GARDEN.length)]!; items.push({ kind, x, y: heightAt(x, z), z, h: kind === 'servi' ? r * 6 : r * (1.9 + v * 0.5), r: kind === 'servi' ? r * 0.55 : r, seed: Math.floor(v * 65536) }); }
  }
  for (const [k, x, z, h, r, kirec] of DIKIM_AGAC) items.push({ kind: k as Species, x, y: heightAt(x, z), z, h, r, kirec: kirec > 0, seed: Math.floor(hash2(x, z) * 65536) }); // gardens of the houses modelled by hand
  const layers: Layer[] = [], forest = await grove; let own = true;
  for (const t of items) solid.post(t.x, t.z, forest?.trunkRadius?.(t) ?? 0.07 + t.h * (t.kind === 'servi' ? 0.012 : 0.018), t.y - 1, t.y + 3);
  const planting = forest?.createTrees ? forest.createTrees({ renderer, quality, items }).then((t) => { layers.push(t); own = false; }).catch((e: unknown) => console.error('Ağaçlar kurulamadı, basit ağaçlar çiziliyor', e)) : null;
  let clipped = false; const shrubs: GreenItem[] = []; for (const [k, kind] of Object.entries(CLIPPED) as [Kind, GreenItem['kind']][]) { const v = layout.items[k]; if (v) for (let q = 0; q < v.length; q += STRIDE) shrubs.push({ kind, x: v[q]!, y: v[q + 1]!, z: v[q + 2]!, yaw: v[q + 3]!, seed: Math.floor(hash2(v[q]!, v[q + 2]!) * 65536) }); }
  { const v = layout.items.saksi; if (v) for (let q = 0; q < v.length; q += STRIDE) shrubs.push({ kind: 'cicek', x: v[q]!, y: v[q + 1]! + 0.5, z: v[q + 2]!, yaw: v[q + 3]!, r: 0.4, h: 0.3, seed: q }); }
  for (const [i, q] of SHRUBS.entries()) shrubs.push({ kind: q.kind, x: q.x, y: surface.groundAt(q.x, q.z), z: q.z, r: q.r, h: q.h, seed: i * 7 + 3 });
  for (const [i, [k, x, z, r, h, yaw]] of DIKIM_CALI.entries()) shrubs.push({ kind: k as GreenItem['kind'], x, y: heightAt(x, z), z, r, h, yaw, seed: i * 13 + 5 });
  for (const [i, [x, z, r]] of BED_BUSHES.entries()) shrubs.push({ kind: 'cali', x, y: bedAt(x, z, heightAt), z, r, h: r * 1.5, yaw: i, seed: i * 17 + 3 });
  const sowing = forest?.createGreens ? pictures.then((main) => greenMap(renderer, main, surface, data)).then((greenAt) => forest.createGreens!({ renderer, quality, heightAt, greenAt, items: shrubs })).then((t) => { layers.push(t); clipped = true; }).catch((e: unknown) => console.error('Çim kurulamadı', e)) : null;
  // Nothing else waits for them; they join when they are grown
  const plants = timed('ağaç ve ot', Promise.all([planting, sowing])).then(() => { for (const q of layers) { keep(q); root.add(q.group); } link('bitkiler', Promise.resolve(root)); });
  link('dükkânlar', rooming.then((q) => q?.group));
  let parked: Parked | null = null; const cars = await garage, standing = () => Object.fromEntries(PARKED.map((k) => [k, layout.items[k] ?? []])), park = (p: Parked) => { parked = p; keep(parked); root.add(parked.group); }; if (cars && !TEL.on) try { park(new cars.ParkedCars(standing())); } catch (e) { console.error('Park hâlindeki araçlar kurulamadı, basit modeller çiziliyor', e); }
  { const q = stainMesh(layout.stains); agBirak(q.geometry); if (TEL.on) layout.stains = { pos: new Float32Array(0), uv: new Float32Array(0) }; root.add(q); trash.push(q.geometry, q.material); }
  const glow = lampHalos(layout.lights); { const q = glow; root.add(q); trash.push(q.geometry, q.material as THREE.Material); }
  await pause(); const models = propModels(); await pause(); const flag = flagModel(); keep(flag.geometry); keep(flag.material); await pause();
  const plainTrees = () => {
    const woods = keep(buildTrees(renderer)), by = new Map<string, number[]>();
    for (const t of items) { const name = STAND_IN[t.kind], m = woods.models[name as keyof typeof woods.models]; if (!m) continue; let a = by.get(name); if (!a) by.set(name, (a = [])); const g = Math.round(205 + ((t.seed % 97) / 97) * 50); a.push(t.x, t.y, t.z, t.seed % 6.28, t.h / m.h, (g << 16) | (g << 8) | Math.round(g * 0.93)); }
    for (const [name, v] of by) { const m = woods.models[name as keyof typeof woods.models]!; many.push(new Instances(new Float32Array(v), [{ geometry: m.near, material: woods.near, to: name === 'fidan' ? 32 : 40, shadow: true, shaded: false }, { geometry: m.far, material: woods.far, to: name === 'fidan' ? 380 : 1700 }], m.h, woods.depth)); }
  };
  if (!planting) plainTrees();
  const place = (m: NonNullable<(typeof models)[Kind]>, items: Float32Array, k: Kind) => { const was = many.length; many.push(new Instances(items, m.far ? [{ geometry: m.near, material: copies, to: m.nearTo, shadow: true }, { geometry: m.far, material: copies, to: m.to }] : [{ geometry: m.near, material: copies, to: m.to, shadow: true }], m.radius, undefined, LEANS.has(k) ? lean : undefined)); for (const [j, q] of many[was]!.meshes.entries()) q.name = `esya:${k}${j ? ':uzak' : ''}`; keep(m.near); if (m.far) keep(m.far); };
  for (const [k, items] of Object.entries(layout.items) as [Kind, Float32Array][]) {
    const m = ((TEL.on ? cars : parked) && (PARKED as readonly string[]).includes(k)) || (sowing && (CLIPPED[k] || k === 'saz')) ? undefined : models[k];
    if (m) place(m, items, k);
    if (k === 'bayrak') many.push(new Instances(items, [{ ...flag, to: 420, shadow: true }], 10));
    for (let i = 0; i < items.length; i += STRIDE) {
      const x = items[i]!, y = items[i + 1]!, z = items[i + 2]!, yaw = items[i + 3]!;
      if (k === 'saz' || k === 'raf' || k === 'izgara' || k === 'ayrac' || k === 'teker') continue; if (k === 'trafikkoni') continue; if (k === 'halatcit') { solid.box(x, z, yaw, 1, 0.07, y - 0.5, y + 0.9); continue; } if (k === 'vezne') { solid.box(x, z, yaw, 0.78, 0.53, y - 0.5, y + 2.5); continue; } if (k === 'kafes' || k === 'moloz') { solid.box(x, z, yaw, 1.05, k === 'moloz' ? 0.2 : 0.08, y - 0.5, y + (k === 'moloz' ? 1.6 : 1.1)); continue; } if (k === 'reklam' || k === 'dolap' || k === 'sarma' || k === 'havuz' || k === 'oymabank' || k === 'misir') { const [a, b, h] = k === 'reklam' ? [0.66, 0.1, 2.5] : k === 'dolap' ? [0.48, 0.22, 1.4] : k === 'sarma' ? [2, 0.76, 1.5] : k === 'havuz' ? [1.3, 2.05, 0.75] : k === 'misir' ? [0.85, 0.5, 2.1] : [1.1, 0.4, 0.9]; solid.box(x, z, yaw, a!, b!, y - 0.5, y + h!); continue; } if (k === 'midibus' || k === 'minibus') solid.box(x, z, yaw, 1.05, k === 'midibus' ? 3.6 : 2.9, y - 0.5, y + 2.6); else if (k === 'kemer') { for (const e of [-4.6, 4.6]) solid.post(x + Math.cos(yaw) * e, z - Math.sin(yaw) * e, 0.5, y - 1, y + 4); } else if (k === 'oyun') solid.post(x, z, 1.1, y - 1, y + 2.5); else if (k === 'parkcit') solid.box(x, z, yaw, 1, 0.14, y - 0.5, y + 1.3); else if (SOLID[k]) solid.post(x, z, SOLID[k]!, y - 1, y + 3); else if (CARS.includes(k)) solid.box(x, z, yaw, 0.9, 2.2, y - 0.5, y + 1.45);
      else if (k === 'mezar') solid.box(x, z, yaw, 0.5, 1.05, y - 0.5, y + 0.6); else if (k === 'mezartas') solid.box(x, z, yaw, 0.36, 0.12, y - 0.5, y + 0.9); else if (k === 'bank') solid.box(x, z, yaw, 0.85, 0.28, y - 0.5, y + 0.85); else if (k === 'moto') solid.box(x, z, yaw, 0.25, 0.85, y - 0.5, y + 1); else if (k === 'bariyer') solid.box(x, z, yaw, 2, 0.12, y - 0.5, y + 0.8); else if (k === 'cit' || k === 'parmaklik') solid.box(x, z, yaw, 0.75, k === 'cit' ? 0.28 : 0.04, y - 0.5, y + 0.7); else if (k === 'saksi') solid.box(x, z, yaw, 0.47, 0.47, y - 0.5, y + 0.8); else if (k === 'ovalsaksi') solid.box(x, z, yaw, 0.98, 0.5, y - 0.5, y + 0.9); else if (k === 'pano') solid.box(x, z, yaw, 0.3, 0.25, y - 0.5, y + 1);
      else if (k === 'firinci' || k === 'duvarresmi' || k === 'basamak' || k === 'rampabasamak' || k === 'uzunbasamak') continue;
      else if (k === 'kitabe') solid.box(x, z, yaw, 1, 0.55, y - 0.5, y + 2.8);
      else if (k === 'caykirmizi' || k === 'caymavi') solid.post(x, z, 0.55, y - 0.5, y + 0.8);
      else if (k === 'golgelik') { const c = Math.cos(yaw), q = Math.sin(yaw); solid.box(x + q * 1.5, z + c * 1.5, yaw, 2.1, 0.38, y - 0.5, y + 1.1); }
      else if (k === 'beyazcit') solid.box(x, z, yaw, 0.98, 0.06, y - 0.5, y + 0.6);
      else if (k === 'lastik') solid.post(x, z, 1.4, y - 0.5, y + 1.3);
      else if (k === 'tascesme') solid.box(x, z, yaw, 2.85, 0.65, y - 0.5, y + 3);
      else if (k === 'ramparay') solid.box(x, z, yaw, 0.56, 0.05, y - 0.6, y + 1.15);
      else if (k === 'tuglaset') solid.box(x + Math.sin(yaw) * 0.7, z + Math.cos(yaw) * 0.7, yaw, 1.01, 0.9, y - 1, y + 3.4);
      else if (k === 'demircit') solid.box(x, z, yaw, 1.02, 0.12, y - 0.5, y + 1.2);
      else if (k === 'tasset') solid.box(x, z, yaw, 1.02, 0.16, y - 0.6, y + 2);
      else if (k === 'tirtiltas') solid.box(x + Math.cos(yaw) * 0.3, z - Math.sin(yaw) * 0.3, yaw, 0.76, 0.32, y - 0.5, y + 2.7);
      else if (k === 'pota') solid.post(x + Math.sin(yaw) * 0.5, z + Math.cos(yaw) * 0.5, 0.08, y - 0.5, y + 3);
      else if (k === 'sporalet') solid.box(x, z, yaw, 1.1, 0.5, y - 0.5, y + 1.4);
      else if (k === 'yesilset') solid.box(x, z, yaw, 1.02, 0.12, y - 0.7, y + 1.6);
      else if (k === 'kemerdurak') { const c = Math.cos(yaw), q = Math.sin(yaw); solid.box(x + q * 0.62, z + c * 0.62, yaw, 2.1, 0.06, y - 0.5, y + 2.4); solid.box(x + c * 2.05, z - q * 2.05, yaw, 0.1, 0.65, y - 0.5, y + 2.4); }
      else if (k === 'camdurak') { const c = Math.cos(yaw), q = Math.sin(yaw); solid.box(x - q * 0.45, z - c * 0.45, yaw, 2.15, 0.1, y - 0.5, y + 2.4); }
      else if (k === 'durak') { const c = Math.cos(yaw), q = Math.sin(yaw); solid.box(x + q * 0.6, z + c * 0.6, yaw, 1.75, 0.08, y - 0.5, y + 2.4); for (const e of [-1.7, 1.7]) solid.box(x + c * e, z - q * e, yaw, 0.08, 0.6, y - 0.5, y + 2.4); }
      else solid.post(x, z, k === 'cop' ? 0.2 : k === 'direk' || k === 'cift' || k === 'yay' ? 0.12 : 0.09, y - 0.5, y + (k === 'baba' ? 0.62 : k === 'cop' ? 1 : 4));
    }
  }
  let signals: Junctions | null = null; const lights = async (tick?: () => Promise<void> | undefined) => { const j = keep(new Junctions(surface, props, !!tick)); if (tick) await j.grow(tick); signals = j; root.add(j.group); for (const q of j.group.children) if ((q as THREE.Mesh).isMesh && !(q as THREE.InstancedMesh).isInstancedMesh) agBirak((q as THREE.Mesh).geometry); for (const [x, z, r] of j.posts) { const y = heightAt(x, z); solid.post(x, z, r, y - 0.5, y + 4); } return j; }; if (!TEL.on) void lights();
  if (layout.items.duvarresmi) { const q = wallPicture(layout.items.duvarresmi); resimBirak((q.material as THREE.MeshStandardMaterial).map!); root.add(new THREE.Mesh(keep(q.geometry), keep(q.material))); }
  const signs = letterSigns(layout.items); if (signs) { resimBirak((signs.material as THREE.MeshStandardMaterial).map!); root.add(new THREE.Mesh(keep(signs.geometry), keep(signs.material))); }
  const board = roadSigns([...placeSigns(surface), ...BOARDS.map((q): PlacedSign => ({ x: q.x, y: surface.groundAt(q.x, q.z), z: q.z, yaw: Math.atan2(-q.dx, -q.dz), sign: { lat: 0, lon: 0, yon: 'guney', w: 0.95, lines: [{ text: q.text, ok: 'sag' }] } }))]); if (board) { resimBirak((board.material as THREE.MeshStandardMaterial).map!); root.add(new THREE.Mesh(keep(board.posts), props), new THREE.Mesh(keep(board.plates), keep(board.material))); }
  for (const i of many) for (const m of i.meshes) root.add(m); trash.push(...many);

  // --- buildings
  link('eşya', Promise.resolve(root)); step(0, 'Binalar ve dükkânlar kuruluyor'); // furniture, parked cars, signs
  const t1 = performance.now(), houses = keep(await building); took('bina bekleme', t1); root.add(houses.group); step(0.9);
  let fronts: Interiors | null = null, fetching = false; const roomed = await rooming, rooms = thinShops ? null : roomed; if (thinShops && roomed) { fronts = keep(roomed); root.add(roomed.group); }
  /** Small phones: the two shops one can enter elsewhere, as they look from outside; the houses leave their ground storey to them. Fetched before one is there. */
  const shopFronts = () => { if (!thinShops || fronts || fetching || !foundRooms || !byShops(pos)) return; fetching = true; void fetchPart(foundRooms).then((m) => m.createInteriors({ data, renderer, quality, heightAt, lean: true })).then(async (q) => { if (gone) return q.dispose(); await programs.warm(scene, eyeCam, q.group); fronts = keep(q); root.add(q.group); }).catch((e: unknown) => { setTimeout(() => { fetching = false; }, 5000); console.error('Dükkân cepheleri kurulamadı', e); }); };
  if (rooms) { keep(rooms); root.add(rooms.group); for (const s of rooms.solids) if (s.walk) solid.poly(s.p, s.y0, s.y1); }
  let turn = 0; const breathe = async () => { if (++turn % 4000 === 0) await pause(); }; // no long blocks while tens of thousands of solids are filed
  for (const q of BARRIERS) { const ya = surface.groundAt(q.a[0], q.a[1]), yb = surface.groundAt(q.b[0], q.b[1]); solid.wall(q.a[0], q.a[1], q.b[0], q.b[1], Math.min(ya, yb) + q.y0 - 0.5, Math.max(ya, yb) + q.y1); }
  const footing: Footing[] = [0, 1, 2, 3, 4, 5, 6, 7].map((fixed) => ({ at: heightAt, fixed })); // how high the ground is under each is asked when somebody comes near (collision.ts)
  for (const [p, y0, y1, fixed] of footed(data.buildings, houses.colliders, (id) => !!rooms?.open.has(id) || OPEN_STANDS.includes(id))) { solid.poly(p, y0, y1, (fixed & 3) === 3 ? null : footing[fixed]!); if (turn % 4000 === 3999) await breathe(); else turn++; }
  if (yards) for (const c of yards.colliders) { solid.poly(c.p, -1, c.h ?? 2, footing[4]!); if (turn % 4000 === 3999) await breathe(); else turn++; }
  await first; await timed('ağaç bekleme', plants);
  { // what could not be grown is drawn simply
    const from = many.length; if (planting && own) plainTrees(); if (sowing && !clipped) for (const k of [...Object.keys(CLIPPED), 'saz'] as Kind[]) if (models[k] && layout.items[k]) place(models[k]!, layout.items[k]!, k);
    for (const q of many.slice(from)) { trash.push(q); for (const m of q.meshes) root.add(m); }
  }
  step(0.95);

  const view = new THREE.Frustum(), m4 = new THREE.Matrix4(), wide = new THREE.PerspectiveCamera(), lastPos = new THREE.Vector3(1e9, 0, 0), lastQ = new THREE.Quaternion(0, 0, 0, 0), pos = new THREE.Vector3(), rot = new THREE.Quaternion(), tilePos = new THREE.Vector3(1e9, 0, 0), size = new THREE.Vector3(); let lampTick = 0; dirty = true;
  const setQuality = (q: Quality) => { quality = q; sky.setQuality(q); stream.setQuality(q); houses.setQuality(q); rooms?.setQuality(q); fronts?.setQuality(q); yards?.setQuality(q); for (const l of layers) l.setQuality(q); parked?.setShadows(q !== 'dusuk'); for (const l of lamps) l.visible = LEVEL[q].lights > 0; dirty = true; tilePos.set(1e9, 0, 0); };
  setQuality(quality);
  const nearestLamps = () => { // real light on walls and cars from the lamps next to the camera
    const n = LEVEL[quality].lights, best: { d: number; i: number }[] = []; if (!n || sky.night <= 0.01) { for (const l of lamps) l.intensity = 0; return; }
    for (let i = 0; i < layout.lights.length; i += 3) { const d = (layout.lights[i]! - pos.x) ** 2 + (layout.lights[i + 2]! - pos.z) ** 2; if (d < 6400) best.push({ d, i }); } best.sort((a, b) => a.d - b.d);
    for (let k = 0; k < lamps.length; k++) { const l = lamps[k]!, b = k < n ? best[k] : undefined; if (!b) { l.intensity = 0; continue; } l.position.set(layout.lights[b.i]!, layout.lights[b.i + 1]! - 0.2, layout.lights[b.i + 2]!); const tall = l.position.y - surface.groundAt(l.position.x, l.position.z, l.position.y); l.distance = tall > 7 ? 42 : 24; l.intensity = (tall > 9 ? 95 : tall > 7 ? 65 : 26) * sky.night * (1 - Math.sqrt(b.d) / 80); } // tall lamps are stronger, as real ones are
  };

  const slots: World['slots'] = Array.from({ length: layout.slots.length / 3 }, (_, i) => ({ kind: 'otobus' as const, x: layout.slots[i * 3]!, z: layout.slots[i * 3 + 1]!, yaw: layout.slots[i * 3 + 2]! })); for (const q of GRAVEL_LOTS) if (q.van) slots.push({ kind: 'ikikapili', ...q.van });
  const fittings = (['bank', 'durak', 'taksi', 'minibus'] as const).flatMap((kind) => { const v = layout.items[kind === 'minibus' ? 'duraklevha' : kind] ?? new Float32Array(0); return Array.from({ length: v.length / STRIDE }, (_, i) => ({ kind, x: v[i * STRIDE]!, z: v[i * STRIDE + 2]!, yaw: v[i * STRIDE + 3]! })); }).concat(Array.from({ length: (layout.items.camdurak?.length ?? 0) / STRIDE }, (_, i) => { const v = layout.items.camdurak!; return { kind: 'durak' as const, x: v[i * STRIDE]!, z: v[i * STRIDE + 2]!, yaw: v[i * STRIDE + 3]! + Math.PI }; }));
  const horizon = houses.horizon ?? new Horizon(new Int16Array(0)); await pause(); const parking = parkingOf(surface, layout.gaps); await pause();
  const world: World = {
    data, slots, horizon, stream, stand: { cars: { ...(layout.items.hatch ? { hatch: layout.items.hatch } : {}), ...(layout.items.suv ? { suv: layout.items.suv } : {}) }, trees: items, yards: yards?.plan }, parking, fittings, rooms, seats: [...(rooms?.seats ?? []), ...AMFI_SEATS.map((q) => ({ ...q, y: surface.groundAt(q.x, q.z) + surface.lift(q.x, q.z) + 0.44 }))], indoors: (x, z) => !!rooms && rooms.inside(x, z) !== null, groundAt: (x, z, y) => rooms?.floorAt(x, z, y) ?? surface.groundAt(x, z, y) + surface.lift(x, z), collide: (x, z, r, y) => solid.collide(x, z, r, y), kerb: kerbLine(surface), clearance: (a, b) => (rooms ? Math.min(solid.clearance(a, b), rooms.clearance(a, b)) : solid.clearance(a, b)), roadNameAt: (x, z) => surface.roadNameAt(x, z),
    night: () => sky.night, here: () => { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (live.get(j * nx + i)?.state === 'wait' && gap(i, j) < 90) return false; if (thinShops && !fronts && byShops(pos)) return false; return houses.settled?.() ?? true; }, settled: () => (staff?.waiting ?? 0) === 0 && coming === 0 && (houses.settled?.() ?? true),
    above(p) { sky.over = p && { ...p, y: surface.groundAt(p.x, p.z) }; houses.above?.(!!p); },
    aim(p) { if (p?.x === goal?.x && p?.z === goal?.z) return; goal = p && { x: p.x, z: p.z }; houses.aim?.(goal); tilePos.set(1e9, 0, 0); },
    there: (x, z) => { const p = { x, z }; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (gapTo(i, j, p) < 70 && live.get(j * nx + i)?.state !== 'ready') return false; return houses.there?.(x, z) ?? true; },
    update(dt, camera, hour) {
      U.uTime.value += dt; camera.updateMatrixWorld(); camera.matrixWorld.decompose(pos, rot, size); eye.copy(pos); horizon.look(pos.x, pos.y, pos.z); sky.update(camera, hour); stream.update(pos);
      if (tilePos.distanceTo(pos) > 40) { tilePos.copy(pos); wantTiles(); }
      if (dirty || lastPos.distanceToSquared(pos) > 0.16 || Math.abs(lastQ.dot(rot)) < 0.9992) { // copies are chosen with a slightly wider view than the camera's
        dirty = false; lastPos.copy(pos); lastQ.copy(rot); const c = camera as THREE.PerspectiveCamera; if (c.isPerspectiveCamera) { wide.fov = Math.min(120, c.fov + 9); wide.aspect = c.aspect; wide.near = c.near; wide.far = 3000; wide.updateProjectionMatrix(); m4.multiplyMatrices(wide.projectionMatrix, c.matrixWorldInverse); } else m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        view.setFromProjectionMatrix(m4); const reach = LEVEL[quality].reach * TEL.pay.uzak; for (const i of many) i.update(pos, view, reach, LEVEL[quality].shadow, horizon); parked?.update(pos, view, reach, LEVEL[quality].shadow, undefined, horizon); for (const t of live.values()) { if (t.squares) chooseSquares(t.squares, view, horizon); if (t.marks) choosePaint(t.marks, view, horizon); } for (const { mesh: m, box: b, keep: k } of large) { m.userData.rests = (!k || b.distanceToPoint(pos) > k) && horizon.hides(b.min.x, b.min.z, b.max.x, b.max.z, b.max.y); m.visible = !m.userData.rests && !m.userData.off; }
      }
      if (lampTick-- <= 0) { lampTick = 12; nearestLamps(); for (const f of fine) { f.mesh.userData.off = Math.hypot(f.x - pos.x, f.z - pos.z) >= f.r + 330 * LEVEL[quality].reach; f.mesh.visible = !f.mesh.userData.off && !f.mesh.userData.rests; } }
      houses.update(dt, camera, sky.night, hour); rooms?.update(dt, camera, sky.night, hour); fronts?.update(dt, camera, sky.night, hour); shopFronts(); yards?.update(dt, camera, sky.night, horizon); signals?.update(); glow.visible = sky.night > 0.01; /* by day its shader throws every point away */ const wind = 0.45 + 0.35 * Math.sin(U.uTime.value * 0.11) * Math.sin(U.uTime.value * 0.037 + 1); for (const l of layers) l.update(dt, camera, sky.night, wind, horizon);
    },
    setQuality,
    dispose() { gone = true; renderer.debug.onShaderError = say; for (const t of live.values()) for (const q of [t.ground, t.paint]) q?.geometry.dispose(); for (const t of stand.values()) for (const q of t.meshes ?? []) q.geometry.dispose(); for (const t of trash) t.dispose(); scene.remove(root); },
  };
  // What never moves says so. Otherwise three builds the place of every piece of the town anew for every picture, and all below it again
  const rest = (q: THREE.Object3D) => { if (q === sky.group || (q as THREE.Light).isLight || !q.matrixAutoUpdate) return; q.updateMatrix(); q.matrixAutoUpdate = false; }, settle = () => { rest(root); for (const q of root.children) rest(q); for (const g of [signals?.group, parked?.group, stream.group]) g?.children.forEach(rest); }; settle();
  if (signals) world.signals = signals;
  if (TEL.on) world.late = async (tick) => {
    delete world.late; if (cars) try { const p = new cars.ParkedCars(standing(), true); await p.grow?.(tick); park(p); (parked as Parked | null)?.setShadows(quality !== 'dusuk'); } catch (e) { console.error('Park hâlindeki araçlar kurulamadı', e); }
    dirty = true; await tick(); world.signals = await lights(tick); settle();
  };
  // Shaders are built in the background now, so that the first frame does not freeze the page
  await timed('uydu bekleme', pictures); await air; work('ilk güncelleme', () => world.update(0, eyeCam, 14)); if (o.link !== false) await timed('gölgelendirici: son', programs.warm(scene, eyeCam)); step(0.98);
  // One hidden picture uploads textures and buffers and builds the shadow shaders while the loading screen is still up
  if (o.link !== false && !renderer.getRenderTarget()) work('gizli kare', () => { renderer.render(scene, eyeCam); renderer.getContext().finish(); }); wantTiles(); step(1); if (TEL.on && !sat.high) setTimeout(() => void picture('high').catch(() => {}), 9000);
  return world;
}

/** At most `n` downloads at a time, the nearest place first. */
function nearestFirst(n: number) {
  let busy = 0; const wait: { near: () => number; go: () => void }[] = [], next = () => { while (busy < n && wait.length) { let b = 0; for (let i = 1; i < wait.length; i++) if (wait[i]!.near() < wait[b]!.near()) b = i; busy++; wait.splice(b, 1)[0]!.go(); } };
  return <T>(near: () => number, f: () => Promise<T>) => new Promise<T>((ok, no) => { wait.push({ near, go: () => { f().then(ok, no).finally(() => { busy--; next(); }); } }); next(); });
}

/** The file made by tools/bake.mjs, or null when it is missing, broken or (while developing) older than the code. */
async function prepared(): Promise<Baked | null> {
  try {
    const open = (r: Response) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), url = files('zemin') + 'zemin.bin'; let raw: ArrayBuffer | null = null, apart = false;
    // Phones: the small file of the build (yer.ts); without it the large one, a phone cannot work the ground out itself
    if (TEL.on) { if (import.meta.env.PROD) { raw = await take(`${files('hazir')}yer/bas.bin`).then((r) => (r.ok && r.body ? open(r) : null)).catch(() => null); apart = !!raw; } raw ??= await whole(url, open); } else { const r = await take(url); if (!r.ok || !r.body) return null; raw = await open(r); }
    const b = unpack<Baked>(raw, TEL.on); bosalt(raw); /* on phones every array has a copy of its own by now */ if (apart) b.apart = true;
    if (import.meta.env.DEV) { const all = import.meta.glob<string>('./*.ts', { query: '?raw', import: 'default' }); let h: number | undefined; for (const t of await Promise.all(SOURCES.map((f) => all[`./${f}.ts`]!()))) h = print(t.replace(/\r\n/g, '\n'), h); if (h !== b.src) return null; }
    return b;
  } catch (e) { if (TEL.on) throw e; return null; }
}

/** Tells where grass, weeds, reeds and scrub may grow: from the satellite picture, the green areas and everything that is paved. */
async function greenMap(renderer: THREE.WebGLRenderer, sat: { rt: THREE.WebGLRenderTarget; box: THREE.Vector4 }, s: Surface, data: WorldData) {
  const N = TEL.on ? 1024 : 2048, rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false }), m = new THREE.MeshBasicMaterial({ map: sat.rt.texture, toneMapped: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(), px = new Uint8Array(N * N * 4); sc.add(q);
  const old = renderer.getRenderTarget(); const put = () => { renderer.setRenderTarget(rt); renderer.render(sc, new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1)); renderer.setRenderTarget(old); }; await programsOf(renderer).order(put); put(); await renderer.readRenderTargetPixelsAsync(rt, 0, 0, N, N, px); rt.dispose(); m.dispose(); q.geometry.dispose();
  const tone = new Uint8Array(N * N); for (let o = 0, i = 0; i < tone.length; i++, o += 4) { const r = px[o]!, g = px[o + 1]!, b = px[o + 2]!, green = (g - Math.max(r, b)) / (g + 4); tone[i] = green < 0.02 ? 0 : green > 0.2 ? 2 : 1; } bosalt(px.buffer); // all that is asked of the picture
  const areas = data.areas.map((a) => ({ k: a.kind, p: a.p, b: bbox(a.p) })), hard = new Set(['parking', 'plaza']), lawn = new Set(['park', 'grass', 'pitch', 'cemetery']);
  const walks = new Grid(20), walk: number[] = []; for (const r of data.roads) if (!r.car) for (let i = 2; i < r.p.length; i += 2) { const m = r.w / 2 + 0.2, a = r.p[i - 2]!, b = r.p[i - 1]!, c = r.p[i]!, d = r.p[i + 1]!; walks.add(Math.min(a, c) - m, Math.min(b, d) - m, Math.max(a, c) + m, Math.max(b, d) + m, walk.push(a, b, c, d, m) / 5 - 1); }
  return (x: number, z: number): 'cim' | 'ot' | 'saz' | 'cali' | null => {
    for (const k of walks.at(x, z)) if (segDist(x, z, walk[k * 5]!, walk[k * 5 + 1]!, walk[k * 5 + 2]!, walk[k * 5 + 3]!) < walk[k * 5 + 4]!) return null; // nothing grows on footpaths
    const n = s.near(x, z); if (n.s < 0.05 || n.c < 0.25 || n.pl < 0.1) return null; const c = s.inChannel(x, z); if (c) { const k = c.c.prof[c.i]!; return k === 'canal' || k === 'walled' || s.inWater(x, z, 0.1) ? null : k === 'reed' ? (hash2(x, z) < 0.4 ? 'saz' : 'ot') : 'ot'; }
    if (inMezarlik(x, z)) return onLane(x, z) || hash2(x * 0.7, z * 0.7) > 0.3 ? null : 'ot'; // needles and bare earth under the pines
    if (parkZemini(x, z)) return null;
    if (x > 215 && x < 283 && z > 96 && z < 160 && PARK_YOLLARI.some((p) => inPoly(x, z, p))) return null;
    if (bare(x, z) || inMemorial(x, z, 0.3) || inAmfi(x, z, 0.2) || FORECOURTS.some((p) => inPoly(x, z, p))) return null; const own = adaLawn(x, z) ?? mahalleLawn(x, z); if (own !== undefined) return own && s.wallAt(x, z, 0.4) >= 0.4 ? 'cim' : null; let soft = false; for (const a of areas) if (x > a.b[0] && x < a.b[2] && z > a.b[1] && z < a.b[3] && inPoly(x, z, a.p)) { if (hard.has(a.k)) return null; if (a.k === 'pitch') return null; if (lawn.has(a.k)) soft = true; } if (inHead(x, z) && (onZigzag(x, z) || s.medianH(x, z, 0.1) || YARDS.some((q) => q.c !== 26 && inPoly(x, z, q.p)))) return null; if (x > 1240 && x < 1712 && z < -840 && z > -1540 && (FLOORS.some((q) => q.c !== 26 && inPoly(x, z, q.p)) || DIKIM_ZEMIN.some((q) => inPoly(x, z, q.p)))) return null; const garden = x > 1240 && x < 1712 && z < -840 && z > -1540 && DIKIM_CIM.some((p) => inPoly(x, z, p));
    if (s.wallAt(x, z, 0.4) < 0.4 || s.decksAt(x, z).some((d) => s.onDeck(d, x, z, 0.3))) return null; if (soft || garden) return 'cim';
    const u = (x - sat.box.x) * sat.box.z, v = (z - sat.box.y) * sat.box.w, green = tone[Math.min(N - 1, Math.max(0, Math.floor(v * N))) * N + Math.min(N - 1, Math.max(0, Math.floor(u * N)))]!; if (!green) return null;
    if (s.zoneAt(x, z) > 0 && (n.s < 8 || n.pl < 9 || s.density(x, z) > 0.28 || s.wallAt(x, z, 11) < 11)) return null; return green > 1 && hash2(x * 0.31, z * 0.31) > 0.985 ? 'cali' : 'ot';
  };
}

/** Puts the direction signs beside (or over) the nearest carriageway that runs their way. */
function placeSigns(s: Surface): PlacedSign[] {
  const HEAD = { dogu: [1, 0], bati: [-1, 0], kuzey: [0, -1], guney: [0, 1] } as const, out: PlacedSign[] = [];
  for (const sign of ROAD_SIGNS) {
    const x = (sign.lon - 27.2428) * 85111, z = -(sign.lat - 40.227) * 111039, h = HEAD[sign.yon]; let best = 45, at: PlacedSign | null = null;
    for (const r of s.data.roads) if (r.car && !r.bridge && r.w > 5) for (let k = 2; k < r.p.length; k += 2) {
      const ax = r.p[k - 2]!, az = r.p[k - 1]!, bx = r.p[k]!, bz = r.p[k + 1]!, d = segDist(x, z, ax, az, bx, bz), g = r.oneway || (((bx - ax) * h[0] + (bz - az) * h[1]) > 0 ? 1 : -1), l = Math.hypot(bx - ax, bz - az) || 1, dx = ((bx - ax) / l) * g, dz = ((bz - az) / l) * g; if (d >= best || dx * h[0] + dz * h[1] < 0.3) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / (l * l))), o = sign.over ? r.w / 2 - 1.2 : sign.tak ? sign.kay ?? 0 : r.w / 2 + 2.4 + (sign.w ?? 3) / 2, px = ax + (bx - ax) * t - dz * o, pz = az + (bz - az) * t + dx * o; best = d; at = { x: px, y: s.h(px, pz), z: pz, yaw: Math.atan2(-dx, -dz), sign };
    }
    if (at) out.push(at);
  } return out;
}

/** Plain extruded boxes: stands in while the real buildings are missing. */
async function plainBuildings(data: WorldData, heightAt: (x: number, z: number) => number): Promise<Buildings> {
  const group = new THREE.Group(), by = new Map<string, [number[], number[]]>(), col = new THREE.Color(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  for (const b of data.buildings) {
    const k = Math.floor(b.p[0]! / 300) + ',' + Math.floor(b.p[1]! / 300); let q = by.get(k); if (!q) by.set(k, (q = [[], []])); const [pos, cs] = q, y0 = heightAt(b.p[0]!, b.p[1]!) - 1, y1 = y0 + 1 + b.h, n = b.p.length;
    const tri = (v: number[], c: string) => { pos.push(...v); col.set(c); for (let i = 0; i < 3; i++) cs.push(col.r, col.g, col.b); };
    for (let i = 0; i < n; i += 2) { const ax = b.p[i]!, az = b.p[i + 1]!, bx = b.p[(i + 2) % n]!, bz = b.p[(i + 3) % n]!; tri([ax, y0, az, bx, y0, bz, bx, y1, bz], b.wc); tri([ax, y0, az, bx, y1, bz, ax, y1, az], b.wc); }
    const c = []; for (let i = 0; i < n; i += 2) c.push(new THREE.Vector2(b.p[i]!, -b.p[i + 1]!)); for (const f of THREE.ShapeUtils.triangulateShape(c, [])) tri(f.flatMap((i) => [b.p[i * 2]!, y1, b.p[i * 2 + 1]!]), b.rc);
  }
  for (const [pos, cs] of by.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; group.add(m); }
  return { group, colliders: [], update() {}, setQuality() {}, dispose() { mat.dispose(); group.traverse((m) => (m as THREE.Mesh).geometry?.dispose()); } };
}
