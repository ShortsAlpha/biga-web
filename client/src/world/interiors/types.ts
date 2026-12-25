import type { Kit } from './kit';

/** A shop one can walk into is one `Room` record; everything else in this folder is general. Lengths in metres, places in world x, z. */
export type P2 = readonly [number, number];

/** Part of a front between two places on the building's side: a door that stands open, a window, or a solid pier. `s` runs along the side from its first corner. */
export interface Bay { kind: 'kapi' | 'cam' | 'ayak'; s0: number; s1: number; /** Bottom of the glass over the floor. */ sill?: number; /** Hinge side and opening angle (degrees) of the leaves, inwards. */ leaves?: { at: 's0' | 's1'; deg: number; w: number }[] }
export interface Front {
  /** Side of `Building.p`. */
  edge: number;
  bays: Bay[];
  /** Top of doors and glass over the floor at the door. */
  head: number;
  /** Colour of the frames, and how thick they are. */
  frame: string; post: number;
  /** Sign band, awning, giant picture and goods on the pavement; drawn in the frame of the front: u along it, y over the floor, d outwards. */
  outside(k: Kit, f: Side): void;
}
/** Coordinates of a wall: `u` along it, `d` away from it (into the street for fronts, into the room for walls). */
export interface Side { len: number; yaw: number; at(u: number, d: number): P2; u0: number; u1: number }

/** Level floor over the highest ground below it, or a ramp between two places at street level. */
export type Floor = { p: number[]; mat: 'fayans' | 'ahsap' | 'mozaik'; color: string } & ({ flat: P2[] } | { ramp: [P2, P2] });
export interface Lamp { x: number; z: number; /** Over the floor. */ y: number; k: number; tube?: number }
export interface Seat {
  id: string; room: string; x: number; z: number; yaw: number; kind: 'sandalye' | 'tabure';
  /** Where one stands after getting up. */
  out: P2;
  /** Middle of the table, for the cup, and its height. */
  table?: readonly [number, number, number];
}
export interface Room {
  id: string; name: string; building: string;
  /** Inner faces of the walls, in the order of the building's corners. */
  p: number[];
  /** Ceiling, and how high the camera may go below it (hanging goods). */
  ceil: number; camera: number;
  floors: Floor[]; fronts: Front[]; lamps: Lamp[];
  light: { color: string; k: number; /** Share that stays on when the shop is closed. */ night: number };
  open: [number, number];
  wall: { color: string; low?: { h: number; color: string } }; ceiling: string;
  seats: Omit<Seat, 'room'>[];
  furnish(k: Kit): void;
  /** Anything outside that belongs to no front. */
  extra?(k: Kit): void;
}
/** Height range over the ground of something solid. `cam`: stops the camera, `walk`: stops people. */
export interface Solid { p: number[]; y0: number; y1: number; cam: boolean; walk: boolean }
