import * as THREE from 'three';
import { TILE, TILE_M, TILES, type Tiles } from './textures';
import type { Quality } from './types';
import { part } from '../yukle';

/** The ground's materials as three texture arrays. Photo sets from pbr.ts where there are any, else the generated tiles in the same form. */
export const SLOTS = ['asfalt', 'asfalt_catlak', 'asfalt_yama', 'parke', 'parke_duz', 'plaka_gri', 'plaka_koyu', 'plaka_kirmizi', 'plaka_sari', 'beton', 'bordur', 'cakil', 'toprak', 'cim', 'kuru_ot', 'dere_beton', 'cakil_dere', 'moloz'] as const;
export type Slot = (typeof SLOTS)[number];
export interface GroundSet { color: THREE.Texture; normal: THREE.Texture; orh: THREE.Texture; index: number[]; metres: number[]; avg: THREE.Vector3[]; photo: boolean; dispose(): void }

// Which generated tile stands in for a slot
const PLAIN: Record<Slot, (typeof TILES)[number]> = { asfalt: 'asphalt', asfalt_catlak: 'asphalt', asfalt_yama: 'asphalt', parke: 'blocks', parke_duz: 'blocks', plaka_gri: 'slabs', plaka_koyu: 'slabs', plaka_kirmizi: 'slabs', plaka_sari: 'concrete', beton: 'concrete', bordur: 'concrete', cakil: 'soil', toprak: 'soil', cim: 'grass', kuru_ot: 'grass', dere_beton: 'concrete', cakil_dere: 'soil', moloz: 'stone' };
interface PbrModule { PBR: Record<string, { m: number; avg: [number, number, number] }>; loadPbr(names: string[], o: { res: 512 | 1024; renderer: THREE.WebGLRenderer }): Promise<{ color: THREE.Texture; normal: THREE.Texture; orh: THREE.Texture; layer: Record<string, number>; dispose(): void }> }
const photo = import.meta.glob<PbrModule>('./pbr.ts')['./pbr.ts'];
/** The nearest photo set for one that is not there. */
const NEXT: Partial<Record<Slot, Slot>> = { kuru_ot: 'cim', dere_beton: 'beton', cakil_dere: 'cakil', plaka_sari: 'bordur', asfalt_yama: 'asfalt', parke_duz: 'parke' };

export async function groundSet(renderer: THREE.WebGLRenderer, quality: Quality, tiles: () => Promise<Tiles[]>): Promise<GroundSet> {
  if (photo) try {
    const m = await part(photo), pick = SLOTS.map((s) => (m.PBR[s] ? s : m.PBR[NEXT[s] ?? ''] ? NEXT[s] : undefined)); // slots carry the names of the photo sets
    if (pick.every((n) => n && m.PBR[n])) { const names = [...new Set(pick as string[])], t = await m.loadPbr(names, { res: quality === 'yuksek' ? 1024 : 512, renderer }); return { ...t, index: pick.map((n) => t.layer[n!]!), metres: pick.map((n) => m.PBR[n!]!.m), avg: pick.map((n) => new THREE.Vector3(...m.PBR[n!]!.avg)), photo: true, dispose: () => t.dispose() }; }
    console.info('Fotoğraf dokularında eksik ad var, üretilen dokular kullanılıyor', SLOTS.filter((_, i) => !pick[i]));
  } catch (e) { console.error('Fotoğraf dokuları yüklenemedi, üretilenler kullanılıyor', e); }
  return generated(await tiles(), Math.min(8, renderer.capabilities.getMaxAnisotropy()));
}

function generated(tiles: Tiles[], aniso: number): GroundSet {
  const px = TILE * TILE, n = tiles.length, color = new Uint8Array(px * 4 * n), normal = new Uint8Array(px * 4 * n), orh = new Uint8Array(px * 4 * n), lin = new Float32Array(256), mean = tiles.map(() => [0, 0, 0]);
  for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }
  tiles.forEach((t, k) => {
    color.set(t.color, k * px * 4); const s = mean[k]!;
    for (let i = 0; i < px; i++) { const a = i * 4, o = (k * px + i) * 4, h = t.color[a + 3]!; for (let c = 0; c < 3; c++) s[c]! += lin[t.color[a + c]!]! / px; normal[o] = Math.max(0, Math.min(255, 128 + (t.slope[a]! - 128) * 1.1)); normal[o + 1] = Math.max(0, Math.min(255, 128 + (t.slope[a + 1]! - 128) * 1.1)); normal[o + 2] = 230; normal[o + 3] = 255; orh[o] = 150 + h * 0.41; orh[o + 1] = 235 - h * 0.12; orh[o + 2] = h; orh[o + 3] = 255; }
  });
  const make = (d: Uint8Array, srgb: boolean) => { const t = new THREE.DataArrayTexture(d, TILE, TILE, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const c = make(color, true), m = make(normal, false), o = make(orh, false), ix = SLOTS.map((s) => TILES.indexOf(PLAIN[s]));
  return { color: c, normal: m, orh: o, index: ix, metres: ix.map((i) => TILE_M[i]!), avg: ix.map((i) => new THREE.Vector3(...(mean[i] as [number, number, number]))), photo: false, dispose() { c.dispose(); m.dispose(); o.dispose(); } };
}
