import { KINDS, type Kind } from '@shared/protocol';

/** Every type there is a model for. The ones the protocol does not list yet cannot be met in the game. */
export type CarKind = Kind | 'belediye' | 'ikikapili' | 'golf8';
export const CAR_KINDS: readonly CarKind[] = [...new Set<CarKind>([...KINDS, 'belediye', 'ikikapili', 'golf8'])];

type Seat = [number, number, number];
/** Sizes in metres, forces per kilogram, so that the mass falls out of every formula. */
export interface CarSpec {
  /** Make and model, as shown on the screen. */
  label: string;
  length: number;
  width: number;
  height: number;
  /** Centre of gravity to front and rear axle. */
  a: number;
  b: number;
  /** Left to right wheel. */
  track: number;
  wheel: number;
  /** Height of the centre of gravity. */
  cg: number;
  /** Kilograms; what it does to others in a crash. */
  mass: number;
  /** Strongest acceleration, m/s², and engine power, W/kg. */
  accel: number;
  power: number;
  top: number;
  brake: number;
  /** Friction of front and rear tyres. */
  front: number;
  rear: number;
  /** Largest wheel angle, radians. */
  steer: number;
  drive: 'on' | 'arka' | 'dort';
  /** How far the body leans, radians per m/s². */
  soft: number;
  /** Springs of the body: swings per second and damping, 1 = none left over. See models/vehicles/sway.ts. */
  spring: { hz: number; damp: number };
  /** A two-wheeler leans into the bend, wheels and all. */
  leans?: boolean;
  /** How the driver sits: 'binek' as on a scooter, feet below the knees. */
  rider?: 'binek';
  /** Seats: driver first, then the best ones; x to the right, y up from the ground, z backwards. */
  seats: Seat[];
  /** Where one gets off when it is one door for all: x, z. */
  door?: [number, number];
  /** Idle and top engine note, Hz. */
  tone: [number, number];
}

/** Height of the seats in the town's minibus. */
export const CITY_SEAT = 0.9;
const car = (y: number, front: number, rear: number, x = 0.36): Seat[] => [[-x, y, front], [x, y, front], [-x, y, rear], [x, y, rear]];

const sedan: CarSpec = {
  label: 'Fiat Egea', length: 4.45, width: 1.76, height: 1.45, a: 1.25, b: 1.38, track: 1.5, wheel: 0.315, cg: 0.5, mass: 1250,
  accel: 5.2, power: 88, top: 47, brake: 9.5, front: 1.0, rear: 1.1, steer: 0.62, drive: 'arka', soft: 0.0085, spring: { hz: 1.5, damp: 0.6 },
  seats: car(0.5, 0.2, 1.05), tone: [26, 170],
};
/** Rows of the village bus behind the driver: two on the left, one on the right of the aisle. */
const busRows = [-1.25, -0.42, 0.41, 1.24, 2.07];
export const BUS_SEAT = { y: 1.24, x: [-0.82, -0.38, 0.8], rows: busRows, back: 2.94 };

/** Inside the midibuses of Biga Birlik: height of floor and cushions, places across and along. The bench at the back stands `back` before the tail. */
const coachRows = [-1.62, -0.82, -0.02, 0.78, 1.58, 2.38];
export const COACH = { floor: 0.98, seat: 1.4, x: [-0.82, -0.38, 0.8], rows: coachRows, back: 0.76 };
/** Higher and quicker than the village bus, better springs; still a bus. */
const coach: CarSpec = {
  label: 'Biga Birlik (Temsa Prestij)', length: 7.7, width: 2.28, height: 3.06, a: 2.05, b: 1.85, track: 1.88, wheel: 0.42, cg: 1.2, mass: 6400,
  accel: 1.95, power: 22, top: 27.5, brake: 6.9, front: 0.76, rear: 0.88, steer: 0.68, drive: 'arka', soft: 0.0128, spring: { hz: 0.9, damp: 0.2 },
  seats: [
    [-0.6, 1.42, -2.72], ...coachRows.slice(0, 4).flatMap((z): Seat[] => [[COACH.x[2]!, COACH.seat, z], [COACH.x[1]!, COACH.seat, z], [COACH.x[0]!, COACH.seat, z]]),
  ],
  door: [1.65, -3.0], tone: [12, 64],
};

export const SPECS: Record<CarKind, CarSpec> = {
  hatchback: {
    label: 'Renault Clio', length: 3.95, width: 1.7, height: 1.48, a: 1.12, b: 1.36, track: 1.46, wheel: 0.3, cg: 0.5, mass: 1050,
    accel: 4.9, power: 72, top: 43, brake: 9.4, front: 1.0, rear: 1.12, steer: 0.64, drive: 'on', soft: 0.009, spring: { hz: 1.7, damp: 0.6 },
    seats: car(0.52, 0.12, 0.92), tone: [28, 185],
  },
  sedan,
  taksi: { ...sedan, label: 'Fiat Egea Taksi', power: 80, top: 45, soft: 0.011, spring: { hz: 1.35, damp: 0.5 } },
  suv: {
    label: 'Dacia Duster', length: 4.55, width: 1.88, height: 1.74, a: 1.3, b: 1.4, track: 1.6, wheel: 0.37, cg: 0.64, mass: 1650,
    accel: 5, power: 82, top: 45, brake: 9.2, front: 0.97, rear: 1.06, steer: 0.6, drive: 'dort', soft: 0.0125, spring: { hz: 1.35, damp: 0.5 },
    seats: car(0.74, 0.18, 1.05, 0.4), tone: [23, 150],
  },
  ticari: {
    label: 'Fiat Doblo', length: 4.4, width: 1.82, height: 1.86, a: 1.25, b: 1.5, track: 1.54, wheel: 0.32, cg: 0.66, mass: 1400,
    accel: 4, power: 54, top: 38, brake: 8.8, front: 0.94, rear: 1.03, steer: 0.62, drive: 'on', soft: 0.013, spring: { hz: 1.4, damp: 0.48 },
    seats: car(0.7, -0.05, 0.85, 0.4), tone: [21, 135],
  },
  minibus: {
    label: 'Ford Transit', length: 5.9, width: 2.02, height: 2.6, a: 1.75, b: 1.85, track: 1.72, wheel: 0.35, cg: 0.85, mass: 2700,
    accel: 3.2, power: 42, top: 34, brake: 8, front: 0.88, rear: 0.98, steer: 0.6, drive: 'arka', soft: 0.016, spring: { hz: 1.2, damp: 0.4 },
    seats: [[-0.55, 0.95, -1.05], [0.55, 0.95, -1.05], [-0.6, 1.02, 0.1], [0.6, 1.02, 0.1], [-0.6, 1.02, 1.0], [0.6, 1.02, 1.0], [-0.6, 1.02, 1.9], [0.6, 1.02, 1.9]],
    tone: [18, 115],
  },
  traktor: {
    label: 'Massey Ferguson', length: 3.7, width: 1.95, height: 2.45, a: 1.15, b: 0.95, track: 1.5, wheel: 0.72, cg: 0.8, mass: 2600,
    accel: 3, power: 24, top: 11.5, brake: 6.5, front: 0.9, rear: 1.1, steer: 0.8, drive: 'arka', soft: 0.004, spring: { hz: 2.2, damp: 0.25 },
    seats: [[0, 1.12, 0.72], [-0.68, 1.22, 0.95], [0.68, 1.22, 0.95], [0, 1.0, 1.42]], tone: [13, 62],
  },
  // Heavy and soft: slow to get going, wallows, and with the right rhythm of the wheel its inner wheels leave the road.
  otobus: {
    label: 'Isuzu köy otobüsü', length: 7.4, width: 2.24, height: 2.95, a: 1.95, b: 1.95, track: 1.84, wheel: 0.42, cg: 1.23, mass: 5600,
    accel: 1.75, power: 19, top: 26, brake: 6.6, front: 0.74, rear: 0.86, steer: 0.68, drive: 'arka', soft: 0.0145, spring: { hz: 0.8, damp: 0.15 },
    seats: [
      [-0.62, 1.3, -2.42], [BUS_SEAT.x[2]!, BUS_SEAT.y, busRows[0]!], [BUS_SEAT.x[1]!, BUS_SEAT.y, busRows[0]!], [BUS_SEAT.x[0]!, BUS_SEAT.y, busRows[0]!],
      ...busRows.slice(1, 4).flatMap((z): Seat[] => [[BUS_SEAT.x[2]!, BUS_SEAT.y, z], [BUS_SEAT.x[1]!, BUS_SEAT.y, z], [BUS_SEAT.x[0]!, BUS_SEAT.y, z]]),
    ],
    door: [1.65, -2.95], tone: [11, 58],
  },
  temsa: coach,
  otokar: { ...coach, label: 'Biga Birlik (Otokar)', length: 8, a: 2.08, b: 1.9, mass: 6900, accel: 1.85, power: 21, tone: [11, 60] },
  // The town's own minibus: low, lighter on its feet than the village bus, still no car.
  belediye: {
    label: 'Karsan Jest', length: 5.8, width: 2.06, height: 2.75, a: 1.9, b: 1.8, track: 1.74, wheel: 0.335, cg: 0.9, mass: 3400,
    accel: 2.5, power: 31, top: 29, brake: 7.6, front: 0.84, rear: 0.96, steer: 0.66, drive: 'on', soft: 0.0155, spring: { hz: 1.05, damp: 0.3 },
    seats: [
      [-0.52, 0.98, -1.72], [-0.24, CITY_SEAT, -0.85], [-0.65, CITY_SEAT, -0.85], [0.67, CITY_SEAT, 0.3], [-0.24, CITY_SEAT, -0.05], [-0.65, CITY_SEAT, -0.05],
      [0.67, CITY_SEAT, 1.02], [-0.24, CITY_SEAT, 0.75], [-0.65, CITY_SEAT, 0.75], [-0.63, CITY_SEAT + 0.1, 2.12], [-0.21, CITY_SEAT + 0.1, 2.12], [0.21, CITY_SEAT + 0.1, 2.12], [0.63, CITY_SEAT + 0.1, 2.12],
    ],
    door: [1.5, -0.89], tone: [15, 92],
  },
  // The spice shop's delivery van: long and tall, quick when empty, tail-happy never.
  ikikapili: {
    label: 'İkikapılı Ford Transit', length: 5.98, width: 2.06, height: 2.55, a: 1.98, b: 1.77, track: 1.75, wheel: 0.345, cg: 0.84, mass: 2300,
    accel: 3.5, power: 47, top: 37, brake: 8.3, front: 0.9, rear: 0.99, steer: 0.62, drive: 'on', soft: 0.0145, spring: { hz: 1.25, damp: 0.38 },
    seats: [[-0.56, 1.0, -1.34], [0.58, 1.0, -1.34], [0.1, 1.0, -1.34]], tone: [19, 124],
  },
  // A friend's car, one of its kind: the hatchback's manners, a little keener.
  golf8: {
    label: 'Volkswagen Golf 8 eTSI', length: 4.28, width: 1.79, height: 1.46, a: 1.27, b: 1.37, track: 1.54, wheel: 0.316, cg: 0.5, mass: 1380,
    accel: 5.1, power: 80, top: 45, brake: 9.6, front: 1.03, rear: 1.15, steer: 0.64, drive: 'on', soft: 0.0085, spring: { hz: 1.7, damp: 0.62 },
    seats: [[-0.36, 0.4, 0.07], [0.36, 0.4, 0.07], [-0.36, 0.44, 0.86], [0.36, 0.44, 0.86], [0, 0.45, 0.88]], tone: [28, 185],
  },
  // The boxy one of the eighties: light, narrow tyres, a loose tail.
  eski: {
    label: 'Tofaş Şahin', length: 4.26, width: 1.62, height: 1.42, a: 1.14, b: 1.26, track: 1.36, wheel: 0.295, cg: 0.52, mass: 970,
    accel: 4.6, power: 62, top: 41, brake: 8, front: 0.9, rear: 0.93, steer: 0.66, drive: 'arka', soft: 0.0145, spring: { hz: 1.25, damp: 0.33 },
    seats: car(0.52, 0.12, 0.94, 0.33), tone: [24, 160],
  },
  pikap: {
    label: 'Isuzu D-Max', length: 5.05, width: 1.82, height: 1.76, a: 1.45, b: 1.6, track: 1.54, wheel: 0.36, cg: 0.68, mass: 1750,
    accel: 4.2, power: 58, top: 40, brake: 8.4, front: 0.94, rear: 0.97, steer: 0.6, drive: 'arka', soft: 0.0135, spring: { hz: 1.5, damp: 0.38 },
    seats: [[-0.38, 0.76, -0.28], [0.38, 0.76, -0.28], [-0.36, 0.62, 1.05], [0.36, 0.62, 1.05]], tone: [19, 120],
  },
  motor: {
    label: 'Mondial', length: 1.86, width: 0.72, height: 1.16, a: 0.62, b: 0.66, track: 0.4, wheel: 0.235, cg: 0.55, mass: 200,
    accel: 4.4, power: 46, top: 26, brake: 7.8, front: 1.02, rear: 1.12, steer: 0.6, drive: 'arka', soft: 0.058, spring: { hz: 1.9, damp: 0.75 },
    leans: true, rider: 'binek', seats: [[0, 0.835, 0.2], [0, 0.865, 0.56]], tone: [36, 230],
  },
};
