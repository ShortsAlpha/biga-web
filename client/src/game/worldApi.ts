import type { LampHeads } from './lamps';
import type * as THREE from 'three';
import type { WorldData } from '@shared/world';
import type { Interiors } from '../world/interiors';
import type { Parking } from '../world/parking';
import type { Fitting } from './npc/place';

/** The contract between game and world (docs/sozlesme.md, "Dünya arayüzü"). client/src/world/index.ts fulfils it, and so does the stub. */
export type Quality = 'dusuk' | 'orta' | 'yuksek';
export interface World {
  data: WorldData;
  groundAt(x: number, z: number, y?: number): number;
  collide(x: number, z: number, r: number, y: number): Push;
  /** Metres to the edge of the nearest carriageway, negative on it; `y` tells a bridge from the street below. */
  kerb?(x: number, z: number, y?: number): number;
  clearance(from: THREE.Vector3, to: THREE.Vector3): number;
  roadNameAt(x: number, z: number): string | null;
  update(dt: number, camera: THREE.Camera, hour: number): void;
  setQuality(q: Quality): void;
  dispose(): void;
  /** Traffic lights: the game switches them. */
  signals?: LampHeads;
  /** Phones: what nobody misses in the first second, parked cars and traffic lights; called once, when somebody walks already. */
  late?(tick: () => Promise<void> | undefined): Promise<void>;
  /** Ground and houses around the camera are there: what somebody sees who arrives. */
  here?(): boolean;
  /** A place that shall be ready in detail although the camera is far above it, and whether it is. */
  aim?(p: { x: number; z: number } | null): void;
  there?(x: number, z: number): boolean;
  above?(p: { x: number; z: number; h: number } | null): void;
  /** 0 by day, 1 at night, from the height of the sun. */
  night?(): number;
  /** Places kept free for vehicles that players may take. */
  slots?: Slot[];
  /** Free bays, and whether a vehicle may be left somewhere. */
  parking?: Parking;
  /** Chairs, stools and benches players may sit on; y is the height of the seat, yaw where one looks. */
  seats?: readonly Chair[];
  /** Shops one can walk into and the friends who spend their day there. */
  rooms?: Interiors | null;
  /** Inside a building one can walk into; the camera comes closer there. */
  indoors?(x: number, z: number, y: number): boolean;
  /** What animals sit on and under: cars parked for good, trees, garden walls and coops. */
  stand?: { cars: { hatch?: Float32Array; suv?: Float32Array }; trees: readonly { x: number; y: number; z: number; h: number; r: number }[]; yards?: { tur: string[]; esya: string[]; duvar: number[]; nesne: number[] } | undefined };
  /** Running water; by the server's clock everybody sees the same leaf at the same place. */
  stream?: { clock: () => number };
  /** Street furniture people sit on or stand at. */
  fittings?: Fitting[];
}
export interface Chair { x: number; y: number; z: number; yaw: number; /** Where one stands after getting up; else where one came from. */ out?: readonly [number, number]; kind?: string }
export interface Slot { kind: string; x: number; z: number; yaw: number }
export interface Push { x: number; z: number; hit: boolean; nx: number; nz: number }
export interface WorldOptions { scene: THREE.Scene; renderer: THREE.WebGLRenderer; quality: Quality; /** false: shaders are waited for by the caller (Game.load). */ link?: boolean; onProgress?: (p: number, text?: string) => void; /** As soon as the town's data is there, long before the town itself. */ onData?: (d: WorldData) => void; /** Where the player will probably begin: built first, and nothing else beside it. Without it the first spawn of the map. */ start?: { x: number; z: number } }
export type CreateWorld = (o: WorldOptions) => Promise<World>;

/** What physics needs of it. */
export type Ground = Pick<World, 'groundAt' | 'collide'>;
