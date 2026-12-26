import * as THREE from 'three';
import { U } from '../shared';
import type { Quality } from '../types';
import { FRAG_HEAD, FRAG_MAP, FRAG_NORMAL, VERT_BODY, VERT_FAR, VERT_HEAD } from './glsl';
import type { PbrBind } from './pbrMap';
import { LAYER, LAYER_NAMES, ROOM_COUNT, SIZE, SURFACE_COUNT } from './layers';

type Uni<T> = { value: T };
export interface Shared {
  uTex: Uni<THREE.DataArrayTexture | null>; uRel: Uni<THREE.DataArrayTexture | null>; uSdf: Uni<THREE.Texture | null>;
  uNight: Uni<number>; uDusk: Uni<number>; uLitFrac: Uni<number>; uClock: Uni<number>; uSky: Uni<THREE.Color>; uHorizon: Uni<THREE.Color>; uNearMask: Uni<THREE.DataTexture | null>;
}
export type Kind = 'near' | 'far' | 'cut' | 'text';

export function makeMaterial(kind: Kind, q: Quality, sh: Shared, bind: PbrBind | null): THREE.Material {
  const pbr = !!bind && kind !== 'text', defs: Record<string, string | number> = { CURTAIN_LAYER: `${LAYER.CURTAIN}.0`, NET_LAYER: `${LAYER.NET}.0`, PLASTER_LAYER: LAYER.PLASTER, PLASTER_OLD_LAYER: LAYER.PLASTER_OLD, DECAL2_LAYER: `${LAYER.DECAL2}.0`, WIN_FIRST: `${LAYER.WIN_PVC}.0`, WIN_LAST: `${LAYER.WIN_ARCH}.0`, ROOMS: `${ROOM_COUNT}.0`, SURFACES: SURFACE_COUNT, LAYER_M: `float[${SURFACE_COUNT}](${LAYER_NAMES.slice(0, SURFACE_COUNT).map((n) => (SIZE[n] ?? 1).toFixed(3)).join(', ')})` };
  if (kind === 'far') defs.FAR = ''; if (kind === 'cut') defs.CUT = ''; if (kind === 'text') defs.TEXT = ''; if (pbr) defs.HAS_PBR = ''; if (q === 'dusuk') defs.PBR_LITE = '';
  const o = { side: kind === 'cut' ? THREE.DoubleSide : THREE.FrontSide } as const;
  const m = q !== 'dusuk' && kind !== 'text' ? new THREE.MeshStandardMaterial({ ...o, roughness: 1, metalness: 0 }) : new THREE.MeshLambertMaterial(o);
  m.defines = { ...m.defines, ...defs };
  if (kind === 'cut') m.alphaTest = 0.42;
  if (kind === 'text') { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, sh, { uLamp: U.uLamp, uLampBox: U.uLampBox, uLampColor: U.uLampColor }, pbr ? bind!.uniforms : {});
    s.vertexShader = VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY).replace('#include <fog_vertex>', '#include <fog_vertex>\n' + VERT_FAR);
    s.fragmentShader = (pbr ? bind!.glsl : '') + FRAG_HEAD + s.fragmentShader.replace('#include <map_fragment>', FRAG_MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEmis;');
  };
  m.customProgramCacheKey = () => `bina-${kind}-${m.type}-${pbr ? bind!.glsl.length : 0}-${q === 'dusuk'}`;
  return m;
}
