import type { Horizon } from '../ufuk';
import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three';
import type * as THREE from 'three';
import type { Quality } from '../types';
import { grassMaterials, makeGrass, type Green } from './cim';
import { openSheets, orderSmall } from './doku';
import { bakeMaterial, farDepth, farMaterial, makeUniforms, meshDepth, meshMaterial } from './malzeme';
import { Forest, startGrowing, type Placed } from './orman';

/** Trees and greenery. Positions and kinds come from the ground code; everything about their looks lives in this folder. */
export type TreeKind = 'cinar' | 'fistikcami' | 'cam' | 'sedir' | 'ladin' | 'servi' | 'palmiye' | 'akcaagac' | 'ihlamur' | 'kavak' | 'sogut' | 'akasya' | 'zeytin' | 'meyve' | 'fidan';
export interface TreeItem { kind: TreeKind; x: number; y: number; z: number; h: number; r: number; kirec?: boolean; seed: number; yaw?: number; /** Lean of the whole tree: metres sideways (x, z) per metre of height. */ egim?: readonly [number, number] }
export interface Layer { group: THREE.Group; update(dt: number, camera: THREE.Camera, night: number, wind: number, horizon?: Horizon): void; setQuality(q: Quality): void; dispose(): void }

export { greenItems, treeItems, trunkRadius, type Place } from './yerlestir';

export async function createTrees(o: { renderer: THREE.WebGLRenderer; quality: Quality; items: TreeItem[] }): Promise<Layer> {
  const f = await Forest.make({ renderer: o.renderer, quality: o.quality, items: o.items as Placed[], set: 'agac' });
  return { group: f.group, update: (dt, camera, _night, wind, horizon) => f.update(dt, camera, wind, horizon), setQuality: (q) => f.setQuality(q), dispose: () => f.dispose() };
}

/** Begins to grow the meshes of these kinds while the rest of the town is still loading. */
export function startTrees(o: { quality: Quality; trees: string[]; greens: string[] }): void { startGrowing('agac', o.quality, o.trees); startGrowing('cali', o.quality, o.greens); }
/** The programs that prepare sheets and tree pictures. */
export const orderTreeTools = (renderer: THREE.WebGLRenderer): Promise<void> => orderSmall(renderer, [bakeMaterial(makeUniforms({ leaf: null as never, slope: null as never }))]);
/** One mesh per shader of trees and greenery, for translating them while the town's data is still on its way. Never drawn. */
export async function seedTrees(o: { renderer: THREE.WebGLRenderer; quality: Quality }): Promise<THREE.Object3D> {
  const sheets = await openSheets(o.renderer, o.quality), u = makeUniforms(sheets), group = new Group(), g = new BufferGeometry(), smooth = o.quality !== 'dusuk'; for (const n of ['position', 'normal']) g.setAttribute(n, new BufferAttribute(new Float32Array(9), 3));
  const near = Object.assign(new Mesh(g, meshMaterial(u)), { isBatchedMesh: true, _colorsTexture: null }), far = new Mesh(g, farMaterial(u)); near.customDepthMaterial = meshDepth(u); far.customDepthMaterial = farDepth(u); near.castShadow = far.castShadow = true;
  for (const m of [near, far]) (m.material as THREE.Material).alphaToCoverage = smooth; group.add(near, far, ...grassMaterials(u).map((m) => new Mesh(g, m))); return group;
}

/** Clipped and planted things with a fixed place: hedge piece of 1.5 m along x, ball, spiral and tiered cypress, flower bed, bush. */
export type GreenKind = 'cit' | 'top' | 'sarmal' | 'bulut' | 'cicek' | 'cali';
export interface GreenItem { kind: GreenKind; x: number; y: number; z: number; h?: number; r?: number; seed: number; yaw?: number }
export async function createGreens(o: { renderer: THREE.WebGLRenderer; quality: Quality; heightAt: (x: number, z: number) => number; greenAt: (x: number, z: number) => Green; items?: GreenItem[] }): Promise<Layer> {
  const [g, f] = await Promise.all([makeGrass(o), o.items?.length ? Forest.make({ renderer: o.renderer, quality: o.quality, items: o.items.map((t) => ({ ...t, h: t.h ?? 0, r: t.r ?? 0 })), set: 'cali' }) : null]); if (f) g.group.add(f.group);
  return { group: g.group, update(dt, camera, _night, wind, horizon) { g.update(dt, camera, wind); f?.update(dt, camera, wind, horizon); }, setQuality(q) { g.setQuality(q); f?.setQuality(q); }, dispose() { g.dispose(); f?.dispose(); } };
}
