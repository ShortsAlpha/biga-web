// Kendi yüzey katmanlarımız → fotoğraftan malzemeler (client/src/world/pbr.ts). İki aday varsa bina duvar renginden biri seçilir.
// Malzeme yoksa ya da henüz inmediyse kendi çizdiğimiz doku kalır.
import * as THREE from 'three';
import { loadPbr, PBR, pbrGlsl, pbrUniforms, type PbrSet } from '../pbr';
import type { Quality } from '../types';
import { LAYER, SIZE, SURFACE_COUNT, type LayerName } from './layers';

const WANT: Partial<Record<LayerName, [string, string?]>> = {
  PLASTER: ['siva_serpme', 'siva'], PLASTER_OLD: ['siva_eski', 'siva_dokuk'], BRICK: ['tugla'], BLOCK: ['tugla_delikli'], RAW: ['beton_ham'], ASHLAR: ['kesme_tas'], RUBBLE: ['moloz'], WOOD: ['ahsap'], TILE: ['kiremit', 'kiremit_eski'], METAL: ['oluklu', 'sac'],
  FLAT: ['beton', 'beton_ham'], LEAD: ['kursun'], PANEL: ['panel'], MARBLE: ['mermer'], SHUTTER: ['kepenk'], MEMBRANE: ['membran'], SIDING: ['siding'], MOSAIC: ['mozaik'], AWNING: ['tente'],
};
/** İkinci adayın payı (0..1). */
const SHARE: Partial<Record<LayerName, number>> = { PLASTER: 0.45, PLASTER_OLD: 0, TILE: 0.4, METAL: 0.35, FLAT: 0.5 };
/** Fotoğraf malzemesini gerçeğe göre sıklaştırma: yatay kaplama tahtası 12 cm. */
const DENSE: Partial<Record<LayerName, number>> = { SIDING: 1.65 };
export interface PbrBind { set: PbrSet; glsl: string; uniforms: Record<string, { value: unknown }> }

export async function bindPbr(renderer: THREE.WebGLRenderer, q: Quality): Promise<PbrBind | null> {
  const map = Array.from({ length: SURFACE_COUNT }, () => new THREE.Vector4(-1, 1, -1, 0)), names: string[] = [];
  for (const [k, v] of Object.entries(WANT) as [LayerName, [string, string?]][]) for (const n of v) if (n && PBR[n] && !names.includes(n) && k !== 'AWNING') names.push(n);
  if (!names.length) return null;
  const set = await loadPbr(names, { res: q === 'yuksek' ? 1024 : 512, renderer });
  for (const [k, v] of Object.entries(WANT) as [LayerName, [string, string?]][]) {
    const have = v.filter((n): n is string => !!n && set.layer[n] !== undefined); if (!have.length) continue;
    const a = set.layer[have[0]!]!, b = set.layer[have[1] ?? have[0]!]!; map[LAYER[k]]!.set(a, (SIZE[k] ?? 1) * (DENSE[k] ?? 1), b, (PBR[have[0]!]!.free ? 1 : 0) + (PBR[have[1] ?? have[0]!]!.free ? 2 : 0) + 4 * Math.round(16 * (SHARE[k] ?? 0.5)));
  }
  return { set, glsl: pbrGlsl(set.layer), uniforms: { ...pbrUniforms(set), uPbrMap: { value: map } } };
}
