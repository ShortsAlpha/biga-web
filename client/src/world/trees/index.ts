import type * as THREE from 'three';
import type { Quality } from '../types';
import { makeGrass, type Green } from './cim';
import { Forest, type Placed } from './orman';

/** Trees and greenery. Positions and kinds come from the ground code; everything about their looks lives in this folder. */
export type TreeKind = 'cinar' | 'fistikcami' | 'cam' | 'sedir' | 'ladin' | 'servi' | 'palmiye' | 'akcaagac' | 'ihlamur' | 'kavak' | 'sogut' | 'akasya' | 'zeytin' | 'meyve' | 'fidan';
export interface TreeItem { kind: TreeKind; x: number; y: number; z: number; h: number; r: number; kirec?: boolean; seed: number; yaw?: number }
export interface Layer { group: THREE.Group; update(dt: number, camera: THREE.Camera, night: number, wind: number): void; setQuality(q: Quality): void; dispose(): void }

export { greenItems, treeItems, trunkRadius, type Place } from './yerlestir';

export async function createTrees(o: { renderer: THREE.WebGLRenderer; quality: Quality; items: TreeItem[] }): Promise<Layer> {
  const f = await Forest.make({ renderer: o.renderer, quality: o.quality, items: o.items as Placed[], set: 'agac' });
  return { group: f.group, update: (dt, camera, _night, wind) => f.update(dt, camera, wind), setQuality: (q) => f.setQuality(q), dispose: () => f.dispose() };
}

/** Clipped and planted things with a fixed place: hedge piece of 1.5 m along x, ball, spiral and tiered cypress, flower bed, bush. */
export type GreenKind = 'cit' | 'top' | 'sarmal' | 'bulut' | 'cicek' | 'cali';
export interface GreenItem { kind: GreenKind; x: number; y: number; z: number; h?: number; r?: number; seed: number; yaw?: number }
export async function createGreens(o: { renderer: THREE.WebGLRenderer; quality: Quality; heightAt: (x: number, z: number) => number; greenAt: (x: number, z: number) => Green; items?: GreenItem[] }): Promise<Layer> {
  const [g, f] = await Promise.all([makeGrass(o), o.items?.length ? Forest.make({ renderer: o.renderer, quality: o.quality, items: o.items.map((t) => ({ ...t, h: t.h ?? 0, r: t.r ?? 0 })), set: 'cali' }) : null]); if (f) g.group.add(f.group);
  return { group: g.group, update(dt, camera, _night, wind) { g.update(dt, camera, wind); f?.update(dt, camera, wind); }, setQuality(q) { g.setQuality(q); f?.setQuality(q); }, dispose() { g.dispose(); f?.dispose(); } };
}
