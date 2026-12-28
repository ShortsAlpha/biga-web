import type { Kind } from '@shared/protocol';
import { random } from './math';
import { SIT_DROP, randomLook, type Look } from './models/human';
import { SPECS } from './specs';

/**
 * Whoever drives in the traffic can be seen at the wheel. They are drawn with the passers-by (crowd.ts), in the same draw call: a seat costs one
 * more figure, and only where one can look in. On a scooter that is always; in cars, vans and buses only the models close by have clear
 * windows, further away the panes are dark (`glass` in models/vehicles).
 */
export type AtWheel = 'binek' | 'sur';
export const atWheel = (kind: Kind, through: boolean): AtWheel | null => SPECS[kind].rider ?? (through ? 'sur' : null);

/** Always the same person in the same car. Nobody taller than the roof of a small car allows. */
export function driverLook(kind: Kind, id: string): Look {
  const l = randomLook(random(Number(id.replace(/\D/g, '')) * 7919 + 5));
  return SPECS[kind].rider ? l : { ...l, size: Math.min(l.size, 0.97) };
}

/** Where the feet of a figure would be whose hips are on the driver's seat. */
export function seated(kind: Kind, at: { x: number; y: number; z: number; yaw: number; pitch: number }, size: number): { x: number; y: number; z: number } {
  const [side, up, back] = SPECS[kind].seats[0]!;
  const [s, c] = [Math.sin(at.yaw), Math.cos(at.yaw)];
  return { x: at.x + c * side + s * back, y: at.y + up - SIT_DROP * size - at.pitch * back, z: at.z - s * side + c * back };
}
