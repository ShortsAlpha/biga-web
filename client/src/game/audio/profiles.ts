import { clamp, ease, lerp } from '../math';
import { SPECS, type CarSpec } from '../specs';

/** Recorded engines: revs at which idle, middle and high were taken (judged from the measured pitch), and the highest they turn. */
export const ENGINES = {
  benzin: { at: [800, 1500, 4300], max: 5600 },
  eski: { at: [800, 1400, 4350], max: 5000 },
  dizel: { at: [800, 1900, 3600], max: 4200 },
  otobus: { at: [600, 850, 1960], max: 2300 },
  traktor: { at: [630, 1440, 2680], max: 2700 },
  motor: { at: [1500, 4000, 8200], max: 9000 },
} as const;

export interface Profile {
  engine: keyof typeof ENGINES;
  /** The same recording a little higher or lower makes another car. */
  pitch: number;
  /** Highest speed of every gear as a share of the top speed. */
  gears: number[];
  /** Seconds without drive while changing gear. */
  shift: number;
  /** How fast the revs follow, 1/s. */
  spin: number;
  loud: number;
  /** Upper edge of the sound without and with load, Hz. */
  bright: [number, number];
  /** Strength of the turbo's whistle. */
  turbo: number;
  /** Compressed air for brakes and doors. */
  air: boolean;
  /** Opens its doors at every stop, with a warning tone. */
  stops?: boolean;
  /** No cabin: the driver hears everything. */
  open: boolean;
  /** Recording, speed at which it is played, and whether it is a tune rather than a held tone. */
  horn: { sound: string; rate: number; tune?: boolean };
  /** Below 1 for big vehicles: deeper doors, wheels and bumps. */
  size: number;
}

const small: Profile = {
  engine: 'benzin', pitch: 1, gears: [0.16, 0.31, 0.5, 0.74, 1.05], shift: 0.2, spin: 7, loud: 0.8, bright: [1800, 9000], turbo: 0, air: false, open: false,
  horn: { sound: 'korna-araba', rate: 1.04 }, size: 1,
};
const van: Profile = {
  ...small, engine: 'dizel', gears: [0.17, 0.33, 0.54, 0.78, 1.05], shift: 0.28, spin: 5, loud: 0.9, bright: [2200, 8000], turbo: 0.35, horn: { sound: 'korna-araba', rate: 0.92 }, size: 0.92,
};
const BY_KIND: Record<string, Profile> = {
  hatchback: small,
  sedan: { ...small, pitch: 0.95, horn: { sound: 'korna-araba', rate: 1 }, size: 0.97 },
  taksi: { ...van, pitch: 1.05, loud: 0.82, turbo: 0.2, horn: { sound: 'korna-araba', rate: 1.1 }, size: 0.97 },
  suv: { ...small, pitch: 0.88, shift: 0.24, spin: 6, loud: 0.85, horn: { sound: 'korna-araba', rate: 0.88 }, size: 0.88 },
  ticari: van,
  minibus: { ...van, pitch: 0.87, shift: 0.38, spin: 4, loud: 1, turbo: 0.6, horn: { sound: 'korna-minibus', rate: 0.8 }, size: 0.8 },
  belediye: { ...van, pitch: 0.92, shift: 0.34, spin: 4.4, loud: 0.95, turbo: 0.5, air: true, stops: true, horn: { sound: 'korna-minibus', rate: 0.86 }, size: 0.82 },
  pikap: { ...van, pitch: 0.94, loud: 0.95, turbo: 0.45, horn: { sound: 'korna-araba', rate: 0.86 }, size: 0.85 },
  eski: { ...small, engine: 'eski', shift: 0.32, spin: 5.5, loud: 0.95, horn: { sound: 'korna-araba', rate: 1.16 }, size: 1.05 },
  motor: { ...small, engine: 'motor', gears: [0.2, 0.36, 0.55, 0.78, 1.05], shift: 0.16, spin: 9, loud: 0.8, open: true, horn: { sound: 'korna-motor', rate: 1 }, size: 1.35 },
  traktor: { ...van, engine: 'traktor', gears: [0.34, 0.66, 1.05], shift: 0.5, spin: 3.2, loud: 1.1, bright: [2600, 8000], turbo: 0, open: true, horn: { sound: 'korna-traktor', rate: 1 }, size: 0.75 },
  otobus: { ...van, engine: 'otobus', gears: [0.13, 0.24, 0.38, 0.56, 0.78, 1.05], shift: 0.6, spin: 2.8, loud: 1.1, bright: [1700, 7000], turbo: 1, air: true, horn: { sound: 'korna-otobus', rate: 1, tune: true }, size: 0.65 },
};
// The coaches: the same engine as the village bus, a little livelier, a plain horn and two doors that hiss.
BY_KIND.temsa = { ...BY_KIND.otobus!, pitch: 1.07, shift: 0.5, spin: 3.2, loud: 1, turbo: 0.8, horn: { sound: 'korna-otobus', rate: 1.06, tune: true }, size: 0.68 };
BY_KIND.otokar = { ...BY_KIND.temsa, pitch: 1.02, horn: { sound: 'korna-otobus', rate: 0.95, tune: true }, size: 0.66 };
const known = new Map<CarSpec, Profile>();
/** By name; a vehicle nobody has described here sounds like the one closest in size. */
export function profileOf(spec: CarSpec): Profile {
  let p = known.get(spec);
  if (!p) {
    const kind = Object.entries(SPECS).find(([, s]) => s === spec)?.[0] ?? '';
    p = BY_KIND[kind] ?? BY_KIND[spec.length < 2.6 ? 'motor' : spec.top < 16 ? 'traktor' : spec.length > 6.6 ? 'otobus' : spec.length > 5.3 ? 'minibus' : spec.power < 60 ? 'ticari' : 'hatchback']!;
    known.set(spec, p);
  }
  return p;
}

/** Turns speed and pedal into revs and load, one gear after another. */
export class Gearbox {
  gear = 0;
  /** 0 idle .. 1 highest revs. */
  rpm = 0;
  load = 0;
  /** Turbo speed 0..1; it lags behind. */
  spool = 0;
  shifting = 0;
  constructor(private readonly spec: CarSpec, private readonly p: Profile) {}
  /** `pedal` 0..1. Returns true at the moment of a gear change. */
  step(dt: number, speed: number, pedal: number): boolean {
    const { gears } = this.p;
    const { at, max } = ENGINES[this.p.engine];
    const v = Math.abs(speed) / this.spec.top;
    const turn = (g: number) => v / gears[g]!;
    let changed = false;
    this.shifting = Math.max(0, this.shifting - dt);
    if (!this.shifting) {
      const up = lerp(0.56, 0.95, pedal);
      let g = this.gear;
      if (speed < -0.3) g = 0;
      else if (turn(g) > up) while (g < gears.length - 1 && turn(g) > up) g++;
      else while (g > 0 && turn(g) < lerp(0.24, 0.42, pedal)) g--;
      if (g !== this.gear) {
        changed = v > 0.02;
        this.gear = g;
        if (changed) this.shifting = this.p.shift;
      }
    }
    // Below walking pace the clutch slips: revs come from the pedal.
    const slip = pedal * 0.3 * Math.max(0, 1 - turn(0) * 1.6);
    const want = clamp((max * turn(this.gear) - at[0]) / (max - at[0]), 0, 1);
    const pull = this.shifting ? 0 : pedal;
    this.rpm += (Math.max(want, slip) - this.rpm) * ease(this.p.spin * (this.shifting ? 1.3 : 1), dt);
    this.load += (pull - this.load) * ease(pull > this.load ? 9 : 14, dt);
    this.spool += (this.load * (0.25 + 0.75 * this.rpm) - this.spool) * ease(this.load > this.spool ? 1.6 : 3.2, dt);
    return changed;
  }
}
