import { describe, expect, it } from 'vitest';
import type { VehicleInfo } from '@shared/protocol';
import { asTown, placeCounts, readSeats } from '../client/src/game/seats';

const car = (...seats: number[]): VehicleInfo => ({ id: 'p1', kind: 'sedan', color: '#ffffff', p: [5, 0, 0, 0], seats });

describe('lists of the server', () => {
  it('do not pull somebody back into the car he has just left', () => {
    const left = { id: 'p1', until: 3000 };
    // The driver (1) got out first; the list was written before the server heard of me (2).
    const a = readSeats(car(0, 2, 0, 0), 2, left, 1000);
    expect(a.info.seats).toEqual([0, 0, 0, 0]);
    expect(a.left).toBe(left);
    // Confirmed: from now on they count again, for instance when I get back in.
    const b = readSeats(car(0, 0, 0, 0), 2, a.left, 1100);
    expect(b.left).toBeNull();
    expect(readSeats(car(2, 0, 0, 0), 2, b.left, 1200).info.seats).toEqual([2, 0, 0, 0]);
  });
  it('are believed again if the server never answers, and always for other cars and people', () => {
    const left = { id: 'p1', until: 3000 };
    expect(readSeats(car(0, 2, 0, 0), 2, left, 3000)).toMatchObject({ info: { seats: [0, 2, 0, 0] }, left: null });
    expect(readSeats(car(0, 2, 3, 0), 2, left, 1000).info.seats).toEqual([0, 0, 3, 0]);
    expect(readSeats({ ...car(2), id: 'p2' }, 2, left, 1000).info.seats).toEqual([2]);
  });
  it('say where a car is to a newcomer even if its driver is silent, but never move the own one', () => {
    expect(placeCounts(car(4, 0), { all: true, mine: false, driving: false })).toBe(true);
    expect(placeCounts(car(4, 0), { all: false, mine: false, driving: false })).toBe(false);
    expect(placeCounts(car(0, 0), { all: false, mine: false, driving: false })).toBe(true);
    expect(placeCounts(car(2, 0), { all: true, mine: true, driving: true })).toBe(false);
    expect(placeCounts(car(4, 2), { all: true, mine: true, driving: false })).toBe(true);
  });
});

describe('a car the room speaks of', () => {
  const golf = { kind: 'golf8' as const, color: '#f6f7f7', x: 5, z: 0 };
  it('stays the kind and colour the town gave it, whatever a stranger told the room', () => {
    const lie: VehicleInfo = { ...car(3), kind: 'traktor', color: '#b3261e' };
    expect(asTown(lie, golf, true)).toMatchObject({ kind: 'golf8', color: '#f6f7f7', seats: [3, 0, 0, 0, 0] });
  });
  it('starts where it was parked; one that was invented does not exist', () => {
    const far: VehicleInfo = { ...car(3), p: [900, 0, 40, 0] };
    expect(asTown(far, golf, true)).toBeNull();
    // From the full list, or once it has been driven, it may be anywhere.
    expect(asTown(far, golf, false)!.p[0]).toBe(900);
    expect(asTown(car(3), undefined, true)).toBeNull();
  });
  it('from the traffic is taken wherever it is', () => {
    expect(asTown({ ...car(3), id: 't4', p: [700, 0, 0, 0] }, { kind: 'sedan', color: '#ffffff', x: new Float32Array(3), z: new Float32Array(3) }, true)).not.toBeNull();
  });
});
