// Binaların hazır hazırlığı: komşuluk çözümlemesi, katı parçalar ve elle modellerin sorduğu yükseklikler. Her oyuncuda aynıdır, saniyeler sürer;
// yayın derlemesi bir kez hesaplar (tools/hazirla.mjs), işçi dosyadan okur. Dosya yoksa ya da başka bir haritaya aitse her şey eskisi gibi tarayıcıda hesaplanır.
import type { Building, WorldData } from '@shared/world';
import type { Baked } from '../bake';
export { STRIDE } from '../layout';
import { dataKey, pack, thaw, unpack } from '../pack';
import { Surface } from '../surface';
import { Builder, type HeightMap, type Kati } from './builder';
import { duvarlar } from './duvar';
import { SAVING } from '../ufuk';
import { newOut } from './geo';
import type { Prep } from './prep';
import { landmarkFor } from './registry';

export const CELL = 64; // m: yakın ayrıntı hücresi
const STEP = 4; // m: yükseklik ızgarası

/** `b` yalnız kenarları çevrilen binada durur; ötekiler haritadakinin aynısıdır. */
type Kept = Omit<Prep, 'b' | 'p'> & { b?: Building };
export interface BinaFile { key: string; prep: Kept[]; colliders: Kati[]; hm: Omit<HeightMap, 'h'>; at: Uint32Array; h: Float32Array; road: Int32Array; walls: Int16Array }
/** Yapıcının hesaplamak yerine aldıkları. `road`: sorulan ve yol çıkan 1,5 m'lik gözler, x ve z sırayla. */
export interface Ready { prep: Prep[]; colliders: Kati[]; hm: HeightMap; road: Int32Array; walls: Int16Array }

export const frameOf = (B: WorldData['meta']['bounds']): Omit<HeightMap, 'h'> => ({ minX: B.minX, minZ: B.minZ, step: STEP, cols: Math.ceil((B.maxX - B.minX) / STEP) + 2, rows: Math.ceil((B.maxZ - B.minZ) / STEP) + 2 });

export function open(f: BinaFile, data: WorldData): Ready {
  const h = new Float32Array(f.hm.cols * f.hm.rows); f.at.forEach((k, i) => { h[k] = f.h[i]!; });
  return { prep: f.prep.map((q, i) => { const b = q.b ?? data.buildings[i]!; return { ...q, b, p: b.p }; }), colliders: f.colliders, hm: { ...f.hm, h }, road: f.road, walls: f.walls };
}
/** Dosya hangi haritanın ve hangi biçimin? Biçim değişince sayı artar; eski dosya okunmaz, tarayıcı kendisi hesaplar. 2: katı parçaların yükseklik aralığı, 3: kapalı duvarlar. */
export const keyOf = (json: string): string => `${json.length}|3`;
export const read = (b: ArrayBuffer): BinaFile => unpack<BinaFile>(b);

/** Hazır zemin bu haritadan mı kuruldu? Yalnız derlemede. */
export const fits = (json: string, ground: ArrayBuffer): boolean => { const k = unpack<Baked>(ground).key; return k === dataKey(json, Number(k.split('|')[2])); };
/** Yalnız derlemede çalışır. Elle modeller her düzeyde bir kez kurulur; sordukları yükseklik ve yol gözleri dosyaya yazılır. */
export function bakeBuildings(json: string, key: string, ground: ArrayBuffer): Uint8Array {
  const data = JSON.parse(json) as WorldData, s = new Surface(data, thaw(unpack<Baked>(ground))), heightAt = (x: number, z: number) => s.groundAt(x, z, s.h(x, z) + 0.4), frame = frameOf(data.meta.bounds), hm: HeightMap = { ...frame, h: new Float32Array(frame.cols * frame.rows) };
  for (let j = 0; j < hm.rows; j++) for (let i = 0; i < hm.cols; i++) hm.h[j * hm.cols + i] = heightAt(hm.minX + i * hm.step, hm.minZ + j * hm.step);
  const first = data.buildings.flatMap((b) => { const o: number[] = []; for (let i = 0; i < b.p.length; i += 2) o.push(heightAt(b.p[i]!, b.p[i + 1]!)); return o; });
  const b = new Builder({ buildings: data.buildings, places: data.places, roads: data.roads, areas: data.areas, ground: new Float32Array(first), hm, photos: {}, cell: CELL }), asked = b.record(), colliders = b.colliders();
  b.prep.forEach((P, k) => { if (landmarkFor(P)) for (const lod of [0, 1, 2]) b.near(newOut(), [k], lod); });
  const walls = SAVING ? duvarlar(b) : new Int16Array(0); // ölçerken sorulan yükseklikler de dosyaya girer
  const at = Uint32Array.from([...asked.h].sort((p, q) => p - q)), prep: Kept[] = b.prep.map(({ b: own, p: _p, ...rest }, i) => (own === data.buildings[i] ? rest : { ...rest, b: own }));
  return pack({ key, prep, colliders, hm: frame, at, h: Float32Array.from(at, (k) => hm.h[k]!), road: Int32Array.from([...asked.road].flat()), walls } satisfies BinaFile);
}
