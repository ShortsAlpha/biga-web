import { describe, expect, it } from 'vitest';
import { STEP, forward, makeCar, stepCar, type Car, type CarInput } from '../client/src/game/car';
import { still, sway, type Swaying } from '../client/src/game/models/vehicles/sway';
import { MARKS, markAt } from '../client/src/game/models/vehicles/marks';
import { nameOf } from '../client/src/game/vehicleMesh';
import { CAR_KINDS, SPECS, type CarKind } from '../client/src/game/specs';
import type { Ground } from '../client/src/game/worldApi';

const flat: Ground = { groundAt: () => 0, collide: (x, z) => ({ x, z, hit: false, nx: 0, nz: 0 }) };
const kmh = (c: Car) => Math.hypot(c.vx, c.vz) * 3.6;
interface Ride { c: Car; lean: number; tip: number; slip: number }
/** Drives in frames, as the game does, and keeps the largest lean, tip and slide. */
function drive(kind: CarKind, seconds: number, input: (t: number, c: Car) => CarInput, ground = flat, fps = 60): Ride {
  const c = makeCar(SPECS[kind], 0, 0, 0, 0);
  const o: Ride = { c, lean: 0, tip: 0, slip: 0 };
  let left = 0;
  let n = 0;
  for (let f = 0; f < seconds * fps; f++) {
    left += 1 / fps;
    while (left >= STEP - 1e-9) {
      stepCar(c, input(n++ * STEP, c), ground);
      left -= STEP;
      o.lean = Math.max(o.lean, Math.abs(c.leanR));
      o.tip = Math.max(o.tip, Math.abs(c.tip));
      if (forward(c) > 5) o.slip = Math.max(o.slip, Math.abs(Math.atan2(c.vx * Math.cos(c.yaw) - c.vz * Math.sin(c.yaw), forward(c))));
    }
  }
  return o;
}
const deg = (r: number) => r * 57.3;
/** Full speed ahead, then the wheel from side to side in the rhythm of the springs. */
const slalom = (beat: number) => (t: number): CarInput => (t < 14 ? { throttle: 1, steer: 0, hand: false } : { throttle: 0.5, steer: Math.sin((t - 14) * beat * Math.PI * 2) > 0 ? 1 : -1, hand: false });

describe('village bus', () => {
  it('has a seat for everybody', () => expect(SPECS.otobus.seats.length).toBeGreaterThanOrEqual(8));

  it('is slow to get going and leans more than a car', () => {
    const go = () => ({ throttle: 1, steer: 0, hand: false });
    const [bus, car] = [drive('otobus', 6, go).c, drive('sedan', 6, go).c];
    expect(kmh(bus)).toBeLessThan(kmh(car) * 0.55);
    const bend = (t: number): CarInput => ({ throttle: t < 12 ? 1 : 0.4, steer: t < 12 ? 0 : 1, hand: false });
    const [a, b] = [drive('otobus', 16, bend), drive('sedan', 16, bend)];
    expect(deg(a.lean)).toBeGreaterThan(5);
    expect(a.lean).toBeGreaterThan(b.lean * 1.4);
  });

  it.each([30, 60, 144])('keeps its wheels down in the hardest steady bend at %i fps', (fps) => {
    const r = drive('otobus', 25, (t) => ({ throttle: t < 16 ? 1 : 0.6, steer: t < 16 ? 0 : 1, hand: false }), flat, fps);
    expect(deg(r.tip)).toBeLessThan(5);
    expect(deg(r.slip)).toBeLessThan(14);
  });

  it('lifts its inner wheels in a well-timed slalom, but never falls over', () => {
    const tips = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.85, 1.1].map((beat) => deg(drive('otobus', 34, slalom(beat)).tip));
    expect(Math.max(...tips)).toBeGreaterThan(6);
    expect(Math.max(...tips)).toBeLessThan(24);
  });

  it('comes back onto four wheels and to rest after it', () => {
    const r = drive('otobus', 40, (t) => (t < 28 ? slalom(0.5)(t) : { throttle: forwardStop(t), steer: 0, hand: false }));
    expect(r.c.tip).toBe(0);
    expect(Math.abs(r.c.leanR)).toBeLessThan(0.01);
    expect(Math.abs(r.c.heave)).toBeLessThan(0.01);
  });
  const forwardStop = (t: number) => (t < 33 ? -1 : 0);

  it('bounces over kerbs without taking off', () => {
    const kerbs: Ground = { ...flat, groundAt: (_, z) => (Math.floor(z / 9) % 2 ? 0.13 : 0) };
    let high = 0;
    let bob = 0;
    drive('otobus', 14, (_, c) => {
      high = Math.max(high, c.y);
      bob = Math.max(bob, Math.abs(c.heave));
      return { throttle: 1, steer: 0, hand: false };
    }, kerbs);
    expect(bob).toBeGreaterThan(0.02);
    expect(high).toBeLessThan(0.4);
  });
});

describe('springs', () => {
  it.each(CAR_KINDS)('%s stays within its limits whatever the wheel does', (kind) => {
    for (const beat of [0.35, 0.7, 1.3, 2.2]) {
      const r = drive(kind, 22, (t) => ({ ...slalom(beat)(t), hand: t % 5 > 4.6 }));
      expect(deg(r.tip)).toBeLessThan(26);
      expect(r.lean).toBeLessThan(0.8);
      expect(Number.isFinite(r.c.heave + r.c.leanP)).toBe(true);
    }
  });
  it('only the tall ones ever tip', () => {
    for (const kind of ['sedan', 'hatchback', 'suv', 'eski', 'taksi'] as const)
      for (const beat of [0.4, 0.7, 1, 1.5]) expect(drive(kind, 22, slalom(beat)).tip).toBe(0);
  });
  it('a scooter leans into the bend', () => {
    const r = drive('motor', 8, (t) => ({ throttle: 0.6, steer: t < 5 ? 0 : 0.6, hand: false }));
    // To the left: positive roll, and well over.
    expect(r.c.leanR).toBeGreaterThan(0.2);
    expect(deg(r.slip)).toBeLessThan(14);
  });
  it('give the same result however long the car stood before', () => {
    const o: Swaying = { spec: SPECS.otobus, ax: 0, ay: 0, leanP: 0, leanR: 0, heave: 0, ...still() };
    for (let i = 0; i < 5000; i++) sway(o, 0, STEP);
    expect([o.leanP, o.leanR, o.heave, o.tip]).toEqual([0, 0, 0, 0]);
  });
});

describe('makes', () => {
  it('names every vehicle by make and model', () => {
    const makes = /Renault|Fiat|Dacia|Ford|Massey Ferguson|Isuzu|Karsan|Volkswagen|Tofaş|Mondial|Temsa|Otokar/;
    for (const kind of CAR_KINDS) expect(SPECS[kind].label).toMatch(makes);
  });
  it('the boxy one is called on the screen what it says at its back', () => {
    const names = new Set(Array.from({ length: 40 }, (_, i) => nameOf('eski', `p${i}`)));
    expect([...names].sort()).toEqual(['Tofaş Doğan', 'Tofaş Şahin']);
    expect(nameOf('sedan', 'p1')).toBe('Fiat Egea');
  });
  it('every badge and word has a place of its own in the picture', () => {
    const at = MARKS.map((t) => markAt(t));
    at.forEach(([x, y, w, h], i) => {
      expect(x + w).toBeLessThanOrEqual(2048);
      expect(y + h).toBeLessThanOrEqual(2560);
      at.slice(i + 1).forEach(([a, b, c, d]) => expect(x < a + c && a < x + w && y < b + d && b < y + h).toBe(false));
    });
  });
});
