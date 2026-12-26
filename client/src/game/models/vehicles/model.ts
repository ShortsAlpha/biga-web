import type * as THREE from 'three';
import type { Arrays } from '../shell';
import type { WheelStyle } from './wheels';

/** Writing and pictures on a near vehicle: plates, boards, stickers. `what` picks it, see signs.ts; `only` as in `Shell`. */
export interface SignAt {
  what: 'plaka' | 'plaka2' | 'hedef' | 'taksi' | 'soz' | 'koop' | 'ucret' | 'bayrak' | 'belediye' | 'arma' | 'hat' | 'sehir' | 'engelli' | 'cikartma' | 'ikikapili' | 'rozet' | 'yazi' | 'sefer';
  x: number; y: number; z: number; ry: number; rx?: number; w: number; h: number; only?: number;
  /** Words of a plate that belongs to this very model; a vehicle's own `plate` goes before it. Or which badge, which lettering (marks.ts). */
  text?: string;
  /** Seen from further away than the rest. */
  far?: boolean;
}
export interface CarModel {
  body: THREE.BufferGeometry;
  /** See-through windows, only for near cars; the simple bodies have dark ones built in. */
  glass: THREE.BufferGeometry | null;
  wheels: { x: number; z: number; r: number; w: number; front: boolean; style: WheelStyle }[];
  signs: SignAt[];
}
/** The same without three's objects, for the way out of the worker. */
export interface Parcel { body: Arrays; glass: Arrays | null; wheels: CarModel['wheels']; signs: SignAt[] }
