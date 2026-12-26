import * as THREE from 'three';
import { STUFF, type Stuff } from '../shell';
import { SPECS, type CarKind } from '../../specs';
import { GRILLE, HOLE, MIRROR, buildBody, mirrors, seat, steeringWheel, type Body, type Level, type Shape } from './body';
import { openness } from './open';
import { badge, free, word } from './marks';
import type { CarModel, SignAt } from './model';
import type { WheelStyle } from './wheels';

const { black, clear, red, orange, stop, seal, gloss, chrome, steel, paint, dark } = STUFF;
const h = (z: number, y: number, stuff: Stuff = paint) => ({ z, y, stuff });
/** Side of a car of today: tucked in at the sill, hollow above it, a crease below the window line. */
const SOFT: Shape['side'] = [[0, 0.075], [0.06, 0.036], [0.16, 0.018], [0.3, 0.014], [0.5, 0.003], [0.62, 0], [0.76, 0.005], [0.9, 0.022], [1, 0.048]];
const BOXY: Shape['side'] = [[0, 0.05], [0.08, 0.012], [0.45, 0], [0.74, 0.004], [0.77, 0.013], [1, 0.034]];
/** Variants, as bits for `Shell.only`. */
const V = { a: 1, b: 2, c: 4, d: 8 };

const sedan: Shape = {
  belt: [[-2.12, 0.725], [-2.08, 0.76], [-1.95, 0.8], [-1.6, 0.865], [-1.05, 0.935], [0, 0.955], [1.2, 0.985], [1.6, 1.03], [2.02, 1.045], [2.12, 1.03]],
  sill: 0.19, round: 0.06, side: SOFT, crease: [0.79, 0.012], folds: [0.44, 0.012], flare: 0.012,
  front: {
    r: 0.3, bow: 0.075, taper: [0.95, 0.06], bumper: [0.19, 0.5, 0.03], rake: 0.3,
    patches: [[0, 0.56, 0.23, 0.36, GRILLE], [0, 0.33, 0.53, 0.665, GRILLE], [0.35, 1, 0.545, 0.675, clear]],
    wrap: [[0.44, 0.565, 0.675, clear]],
  },
  rear: {
    r: 0.22, bow: 0.05, taper: [0.8, 0.05], bumper: [0.22, 0.56, 0.03], rake: 0.12,
    patches: [[0, 0.6, 0.22, 0.33, black], [0.38, 1, 0.77, 0.915, red], [0, 0.3, 0.63, 0.77, STUFF.shade]],
    wrap: [[0.32, 0.77, 0.915, red]],
  },
  glass: [-1.06, -0.2, 0.92, 1.64], bend: [0.13, 0.1], roof: 1.45, top: { x: 0.615, crown: 0.03, r: 0.07 },
  windows: [[-0.86, -0.12, 0.3, 0.3], [0.39, 0.39, 1.34, 0.86]], pillar: 'seal', trim: 0.24, arch: null,
  doors: [[-0.92, 0.345], [0.345, 1.33]], handles: [h(0.17, 0.835), h(1.13, 0.85)], fuel: [1.72, 0.76], bonnet: true, boot: 'bagaj',
};
const SHAPES: Partial<Record<CarKind, Shape>> = {
  sedan,
  taksi: sedan,
  hatchback: {
    belt: [[-1.87, 0.76], [-1.83, 0.795], [-1.7, 0.84], [-1.4, 0.9], [-0.95, 0.95], [0, 0.965], [1.0, 1.02], [1.5, 1.06], [1.9, 1.06]],
    sill: 0.2, round: 0.06, side: SOFT, crease: [0.8, 0.012], folds: [0.4, 0.012], flare: 0.013,
    front: {
      r: 0.3, bow: 0.075, taper: [0.9, 0.06], bumper: [0.2, 0.52, 0.03], rake: 0.28,
      patches: [[0, 0.46, 0.24, 0.42, GRILLE], [0, 0.3, 0.56, 0.655, GRILLE], [0.3, 1, 0.56, 0.71, clear]], wrap: [[0.46, 0.575, 0.71, clear]],
    },
    rear: {
      r: 0.2, bow: 0.05, taper: [0.7, 0.06], bumper: [0.22, 0.58, 0.035], rake: 0.1,
      patches: [[0, 0.6, 0.22, 0.36, black], [0.45, 1, 0.76, 0.985, red], [0, 0.3, 0.65, 0.8, STUFF.shade]],
      wrap: [[0.22, 0.76, 0.985, red]],
    },
    glass: [-1.04, -0.24, 1.42, 1.78], bend: [0.13, 0.08], roof: 1.48, top: { x: 0.605, crown: 0.03, r: 0.07 },
    windows: [[-0.85, -0.16, 0.22, 0.22], [0.31, 0.31, 1.06, 1.0], [1.13, 1.07, 1.5, 1.3]], pillar: 'seal', trim: 0.26, arch: null,
    doors: [[-0.9, 0.265], [0.265, 1.1]], handles: [h(0.09, 0.85), h(1.0, 0.93, black)], fuel: [1.62, 0.84], bonnet: true, boot: 'kapak', bootX: 0.43,
  },
  suv: {
    belt: [[-2.14, 0.925], [-2.1, 0.97], [-1.95, 1.01], [-1.6, 1.055], [-1.1, 1.095], [0, 1.1], [1.4, 1.14], [2.17, 1.15]],
    sill: 0.3, round: 0.06, side: SOFT, crease: [0.93, 0.012], folds: [0.48, 0.018], flare: 0.008,
    front: {
      r: 0.26, bow: 0.06, taper: [0.9, 0.05], bumper: [0.32, 0.66, 0.045], rake: 0.12,
      patches: [[0, 0.62, 0.34, 0.5, GRILLE], [0, 0.42, 0.69, 0.86, GRILLE], [0.42, 1, 0.7, 0.87, clear]], wrap: [[0.3, 0.7, 0.87, clear]],
    },
    rear: {
      r: 0.18, bow: 0.04, taper: [0.7, 0.05], bumper: [0.32, 0.7, 0.04], rake: 0.08,
      patches: [[0, 0.8, 0.3, 0.52, black], [0.62, 1, 0.8, 1.07, red], [0, 0.3, 0.74, 0.89, STUFF.shade]],
      wrap: [[0.12, 0.8, 1.07, red]],
    },
    glass: [-1.1, -0.38, 1.78, 2.06], bend: [0.13, 0.07], roof: 1.7, top: { x: 0.68, crown: 0.03, r: 0.08 },
    windows: [[-0.9, -0.3, 0.26, 0.26], [0.35, 0.35, 1.22, 1.22], [1.3, 1.3, 1.86, 1.66]], pillar: 'seal', trim: 0.46, arch: black, archGap: 0.06,
    doors: [[-0.96, 0.305], [0.305, 1.26]], handles: [h(0.13, 0.98), h(1.08, 0.995)], fuel: [1.75, 0.95], bonnet: true, boot: 'kapak', bootX: 0.48,
  },
  ticari: {
    belt: [[-2.08, 0.92], [-2.05, 0.955], [-1.95, 0.99], [-1.65, 1.05], [-1.28, 1.1], [0, 1.11], [1.5, 1.12], [2.11, 1.12]],
    sill: 0.21, round: 0.045, side: BOXY, folds: [0.45, 0.014], flare: 0.008,
    front: {
      r: 0.22, bow: 0.06, taper: [0.6, 0.05], bumper: [0.21, 0.6, 0.04], rake: 0.16,
      patches: [[0, 0.95, 0.21, 0.6, black], [0, 0.46, 0.27, 0.42, GRILLE], [0, 0.4, 0.66, 0.76, GRILLE], [0.43, 1, 0.66, 0.875, clear]], wrap: [[0.36, 0.66, 0.875, clear], [0.3, 0.21, 0.6, black]],
    },
    rear: {
      r: 0.08, bow: 0.02, taper: [0.5, 0.03], bumper: [0.21, 0.56, 0.05], rake: 0.02,
      patches: [[0, 0.95, 0.21, 0.56, black], [0.7, 1, 0.68, 1.06, red], [0.7, 1, 0.8, 0.88, orange], [0.7, 1, 0.71, 0.78, clear], [0.02, 0.3, 0.62, 0.77, STUFF.shade]],
      wrap: [[0.1, 0.68, 1.06, red], [0.3, 0.21, 0.56, black]],
    },
    glass: [-1.34, -0.72, 2.0, 2.1], bend: [0.14, 0.02], roof: 1.83, top: { x: 0.74, crown: 0.03, r: 0.07 }, bulge: 0.012,
    windows: [[-1.1, -0.62, -0.12, -0.12], [0.02, 0.02, 0.94, 0.94], [1.1, 1.1, 1.92, 1.9]], pillar: 'paint', trim: 0.3, arch: black,
    bands: [[-0.75, 1.0, 0.5, 0.58, black]], doors: [[-1.16, -0.05], [-0.05, 1.02]], handles: [h(-0.24, 0.86, black), h(0.14, 0.86, black)], fuel: [-1.08, 0.62], bonnet: true, boot: 'kapak', bootX: 0.685,
  },
  // Flat panels meeting at sharp edges, black bumpers on brackets, rectangular lamps.
  eski: {
    belt: [[-2.03, 0.765], [-2.0, 0.805], [-1.9, 0.83], [-0.82, 0.885], [0, 0.89], [1.3, 0.9], [1.98, 0.905], [2.04, 0.89]],
    sill: 0.21, round: 0.024, side: BOXY, crease: [0.79, 0.006], folds: [0.3, 0.011], flare: 0.004,
    front: {
      r: 0.06, bow: 0.02, taper: [0.6, 0.02], bumper: [0.33, 0.47, 0.075], rake: 0.1,
      patches: [[0, 0.95, 0.33, 0.47, black], [0, 0.42, 0.545, 0.72, GRILLE], [0.42, 0.7, 0.545, 0.72, clear], [0.7, 1, 0.545, 0.72, orange]],
      wrap: [[0.1, 0.545, 0.72, orange], [0.42, 0.33, 0.47, black]],
    },
    rear: {
      r: 0.05, bow: 0.015, taper: [0.6, 0.02], bumper: [0.33, 0.47, 0.075], rake: 0.06,
      patches: [[0, 0.95, 0.33, 0.47, black], [0.42, 1, 0.58, 0.78, red], [0.42, 0.51, 0.58, 0.78, clear], [0.65, 1, 0.58, 0.78, orange]],
      wrap: [[0.07, 0.58, 0.78, orange], [0.42, 0.33, 0.47, black]],
    },
    glass: [-0.84, -0.32, 0.86, 1.34], bend: [0.07, 0.05], roof: 1.41, top: { x: 0.595, crown: 0.025, r: 0.04 }, bulge: 0.008,
    windows: [[-0.66, -0.2, 0.2, 0.2], [0.33, 0.33, 0.96, 0.76]], pillar: 'paint', trim: 0.25, arch: null, archGap: 0.05,
    bands: [[-1.95, 1.95, 0.5, 0.545, black]], doors: [[-0.76, 0.265], [0.265, 1.02]], handles: [h(0.08, 0.745, chrome), h(0.84, 0.75, chrome)], fuel: [1.66, 0.72], bonnet: true, boot: 'bagaj', bootX: 0.405,
  },
  pikap: {
    belt: [[-2.38, 0.9], [-2.34, 0.94], [-2.2, 0.97], [-1.8, 1.0], [-1.16, 1.035], [0, 1.04], [2.4, 1.04]],
    sill: 0.36, round: 0.03, side: BOXY, crease: [0.9, 0.008], folds: [0.42, 0.018], flare: 0.008,
    front: {
      r: 0.2, bow: 0.05, taper: [0.8, 0.04], bumper: [0.34, 0.6, 0.075], rake: 0.08,
      patches: [[0, 0.95, 0.34, 0.6, black], [0, 0.46, 0.64, 0.84, GRILLE], [0.48, 1, 0.64, 0.84, clear]], wrap: [[0.24, 0.64, 0.84, clear], [0.1, 0.64, 0.84, orange], [0.42, 0.34, 0.6, black]],
    },
    rear: {
      r: 0.05, bow: 0.01, taper: [0.4, 0.01], bumper: [0.4, 0.58, 0.09], rake: 0,
      patches: [[0, 0.95, 0.4, 0.58, chrome], [0.74, 1, 0.66, 0.98, red], [0.74, 1, 0.78, 0.86, orange], [0.74, 1, 0.68, 0.76, clear]], wrap: [[0.1, 0.66, 0.98, red]],
    },
    glass: [-1.2, -0.62, 0.28, 0.42], bend: [0.11, 0.03], roof: 1.72, top: { x: 0.68, crown: 0.03, r: 0.06 }, bulge: 0.012,
    windows: [[-1.0, -0.52, 0.14, 0.14]], pillar: 'paint', trim: 0.42, arch: black, archGap: 0.07, bed: [0.56, 2.34],
    doors: [[-1.08, 0.24]], handles: [h(0.06, 0.88, black)], fuel: [0.86, 0.86], bonnet: true, boot: 'bagaj', bootX: 0.715,
  },
  minibus: {
    belt: [[-2.83, 0.945], [-2.8, 0.99], [-2.68, 1.05], [-2.44, 1.13], [-2.2, 1.2], [-1.8, 1.24], [0, 1.25], [2.89, 1.25]],
    sill: 0.27, round: 0.04, side: BOXY, folds: [0.5, 0.014], flare: 0.008,
    front: {
      r: 0.24, bow: 0.07, taper: [0.6, 0.05], bumper: [0.27, 0.62, 0.045], rake: 0.14,
      patches: [[0, 1, 0.27, 0.5, black], [0, 0.44, 0.3, 0.44, GRILLE], [0, 0.5, 0.66, 0.84, GRILLE], [0.54, 1, 0.68, 0.9, clear]], wrap: [[0.36, 0.68, 0.9, clear], [0.34, 0.27, 0.5, black]],
    },
    rear: {
      r: 0.09, bow: 0.02, taper: [0.5, 0.03], bumper: [0.27, 0.56, 0.04], rake: 0.01,
      patches: [[0, 1, 0.27, 0.56, black], [0.78, 1.1, 0.74, 1.16, red], [0.78, 1.1, 0.9, 0.98, orange], [0.78, 1.1, 0.76, 0.84, clear], [0, 0.3, 0.64, 0.79, STUFF.shade]],
      wrap: [[0.1, 0.74, 1.16, red], [0.36, 0.27, 0.56, black]],
    },
    glass: [-2.42, -1.76, 2.78, 2.88], bend: [0.16, 0.02], roof: 2.5, top: { x: 0.86, crown: 0.045, r: 0.1 }, bulge: 0.012,
    windows: [[-2.14, -1.64, -1.06, -1.06], [-0.88, -0.88, 0.24, 0.24], [0.36, 0.36, 1.48, 1.48], [1.6, 1.6, 2.7, 2.7]], pillar: 'seal', trim: 0.36, arch: black,
    bands: [[-2.35, 2.86, 0.98, 1.1, STUFF.trim]], doors: [[-2.2, -0.97], [-0.97, 0.3]], handles: [h(-1.16, 0.86, black), h(-0.76, 0.86, black)], fuel: [2.35, 0.72], bonnet: true, boot: 'kapak', bootX: 0.765,
  },
  // Long, tall and closed: a short nose, big swept lamps, dark plastic all round the foot.
  ikikapili: {
    belt: [[-2.86, 1.08], [-2.83, 1.12], [-2.72, 1.18], [-2.5, 1.25], [-2.3, 1.28], [-2.0, 1.25], [-1.7, 1.2], [2.95, 1.2]],
    sill: 0.3, round: 0.035, side: BOXY, folds: [0.5, 0.016], flare: 0.012,
    front: {
      r: 0.26, bow: 0.08, taper: [0.6, 0.06], bumper: [0.3, 0.7, 0.045], rake: 0.12,
      patches: [[0, 1.2, 0.3, 0.6, black], [0, 0.55, 0.36, 0.52, GRILLE], [0, 0.5, 0.74, 1.0, GRILLE], [0.5, 1.2, 0.8, 1.04, clear]],
      wrap: [[0.56, 0.86, 1.04, clear], [0.38, 0.3, 0.6, black]],
    },
    rear: {
      r: 0.06, bow: 0.015, taper: [0.5, 0.02], bumper: [0.3, 0.58, 0.06], rake: 0,
      patches: [[0, 1.2, 0.3, 0.58, black], [0, 0.86, 0.6, 1.3, HOLE], [0.87, 1.1, 0.74, 1.16, red], [0.87, 1.1, 0.88, 0.96, orange], [0.87, 1.1, 0.76, 0.84, clear]],
      wrap: [[0.07, 0.74, 1.16, red], [0.36, 0.3, 0.58, black]],
    },
    glass: [-2.3, -1.52, 2.86, 2.9], bend: [0.17, 0.015], roof: 2.5, top: { x: 0.9, crown: 0.05, r: 0.12 }, bulge: 0.012, back: HOLE,
    windows: [[-2.0, -1.42, -0.98, -0.98]], pillar: 'paint', trim: 0.42, arch: black, archGap: 0.06,
    bands: [[-1.0, 1.2, 0.56, 0.66, black]], doors: [], handles: [h(-1.12, 1.03, black)], fuel: [-1.42, 0.72], bonnet: true,
  },
};
const HUB: Partial<Record<CarKind, WheelStyle>> = { eski: 'sac', pikap: 'sac', minibus: 'sac', ticari: 'kapak', taksi: 'kapak', ikikapili: 'kapak' };
const WIDE: Partial<Record<CarKind, number>> = { suv: 0.24, minibus: 0.22, eski: 0.17, pikap: 0.25, hatchback: 0.195, ikikapili: 0.225 };

export function car(kind: Exclude<CarKind, 'traktor' | 'motor' | 'otobus' | 'belediye' | 'golf8' | 'temsa' | 'otokar'>, level: Level): CarModel {
  const spec = SPECS[kind];
  const shape = SHAPES[kind]!;
  const b = buildBody(spec, shape, level);
  const signs: SignAt[] = [];
  lamps(b, kind);
  plates(b, signs, kind);
  if (level) {
    const mz = shape.windows[0]![0] + (kind === 'minibus' ? 0.12 : 0.14);
    if (kind === 'minibus') mirrors(b, mz, { w: 0.2, h: 0.32, stuff: black, arm: 0.08 });
    else if (kind === 'ikikapili') mirrors(b, -1.72, { w: 0.21, h: 0.34, stuff: black, arm: 0.09 });
    else if (kind === 'eski') mirrors(b, mz, { w: 0.15, h: 0.1, stuff: black, arm: 0.03 });
    else if (kind === 'pikap' || kind === 'ticari') mirrors(b, mz, { w: 0.18, h: 0.19, stuff: black });
    else mirrors(b, mz, { w: 0.16, h: 0.11 });
  }
  EXTRAS[kind]?.(b, signs);
  marks(b, signs, kind);
  stickers(b, signs, kind);
  if (level >= 2) {
    b.s.room = kind === 'minibus' || kind === 'taksi' ? 'oda' : 'kapali';
    inside(b, kind);
    b.s.room = false;
    wipers(b, kind === 'minibus' || kind === 'ikikapili' ? 0.62 : 0.5);
    if (kind !== 'pikap') {
      const [x, y, z] = [-spec.width * 0.27, shape.sill + 0.03, spec.length / 2 - 0.09];
      b.s.rod(x, y, z, 0.028, 0.18, 'z', chrome, level > 2 ? 18 : 8);
      b.s.rod(x, y, z + 0.0915, 0.023, 0.002, 'z', dark, level > 2 ? 18 : 8);
    }
  }
  return {
    body: b.s.build(level ? openness([b.s], [spec.width / 2, spec.height, spec.length / 2]) : undefined), glass: level >= 2 && !b.glass.empty ? b.glass.build() : null, signs,
    wheels: [-spec.a, spec.b].flatMap((z) => [-1, 1].map((m) => ({ x: (m * spec.track) / 2, z, r: spec.wheel, w: WIDE[kind] ?? 0.205, front: z < 0, style: HUB[kind] ?? 'jant' }))),
  };
}

/** What stands behind the clear covers: reflector bowls, bulbs, day lights, and the lit strips in the tail lamps. Grille bars. */
function lamps(b: Body, kind: CarKind): void {
  const { s, level, shape } = b;
  const L = shape.front.patches.find((p) => p[4] === clear);
  if (!L) return;
  const y = (L[2] + L[3]) / 2;
  const tall = L[3] - L[2];
  const boxy = kind === 'eski' || kind === 'pikap';
  const hero = level > 2;
  // The flat face ends where the corner begins; further out the lamp turns with it.
  const flat = b.x(-10, y);
  const end = Math.min(L[1], flat);
  /** How far the round corner lies behind the flat front. */
  const corner = (over: number) => shape.front.r - Math.sqrt(Math.max(0, shape.front.r ** 2 - over * over)) + over * 0.12;
  for (const m of [1, -1]) {
    if (!level) {
      const w = Math.max(0.2, flat - L[0] + 0.12);
      s.box(m * (L[0] + w / 2), y, b.zf(L[0], y) + 0.02, w, tall, 0.06, STUFF.far);
    } else if (boxy) {
      // A mirror box with fluted glass in front and one bulb.
      const x = (L[0] + end) / 2;
      const z = b.zf(x, y);
      if (level < 2) s.box(m * x, y, z - 0.004, end - L[0] - 0.03, tall - 0.035, 0.014, STUFF.far);
      else {
        bowl(b, m * x, y, z + 0.042, (end - L[0]) / 2 - 0.012, tall / 2 - 0.012, 0.03, hero ? 20 : 10);
        s.ball(m * x, y, z + 0.034, 0.024, 0.024, 0.014, STUFF.far, hero ? 14 : 8);
        if (hero) for (let i = 1; i < 9; i++) s.box(m * (L[0] + ((end - L[0]) * i) / 9), y, z + 0.006, 0.003, tall - 0.03, 0.004, STUFF.lens);
      }
    } else {
      const r = Math.min(tall * 0.41, 0.075);
      const at = [L[0] + r + 0.02, L[0] + r * 3 + 0.045];
      for (const x of at) {
        // The second one sits round the corner, further back.
        const over = Math.max(0, x + r * 0.5 - flat);
        const z = b.zf(Math.min(x, flat), y) + corner(over);
        if (over > shape.front.r * 0.75) continue;
        if (level < 2) {
          s.rod(m * x, y, z - 0.004, r * 0.9, 0.03, 'z', STUFF.far, 8);
          break;
        }
        bowl(b, m * x, y, z + 0.052, r, r, 0.034, hero ? 26 : 12);
        s.ball(m * x, y, z + 0.044, r * 0.56, r * 0.56, 0.018, STUFF.far, hero ? 18 : 9);
        if (hero) s.add(new THREE.TorusGeometry(r * 0.62, 0.005, 6, 26), chrome, move(m * x, y, z + 0.03));
      }
      if (level > 1) {
        // Day light: a thin tube along the lower edge, round the corner.
        const pts = Array.from({ length: hero ? 12 : 6 }, (_, i, ): [number, number, number] => {
          const x = L[0] + 0.02 + (flat - L[0] + 0.04) * (i / (hero ? 11 : 5));
          const over = Math.max(0, x - flat);
          return [m * x, L[2] + 0.016, b.zf(Math.min(x, flat), L[2]) + 0.022 + corner(over)];
        });
        s.pipe(pts, 0.0065, STUFF.far, hero ? 6 : 4);
      }
      const F = shape.front.patches.find((p) => p[0] === 0 && p[2] < 0.4);
      if (F && level > 1) {
        const fx = Math.min(F[1] + 0.12, flat - 0.02);
        const fy = shape.sill + 0.125;
        const fz = b.zf(fx, fy);
        s.rod(m * fx, fy, fz + 0.0, 0.043, 0.02, 'z', black, hero ? 22 : 10);
        s.rod(m * fx, fy, fz - 0.008, 0.033, 0.01, 'z', STUFF.far, hero ? 20 : 10);
        s.add(new THREE.TorusGeometry(0.036, 0.004, 5, hero ? 22 : 10), chrome, move(m * fx, fy, fz - 0.011));
      }
    }
    // Tail: rows of lit strips on the red ground, bulbs behind the clear and orange parts.
    if (level < 2) continue;
    const w = shape.rear.wrap?.find((q) => q[3] === red || q[3] === orange);
    for (const p of shape.rear.patches) {
      if (p[4] !== red && p[4] !== orange && p[4] !== clear) continue;
      const fx = b.x(10, (p[2] + p[3]) / 2);
      const x1 = Math.min(p[1], fx) - 0.012;
      const x0 = p[0] + 0.012;
      if (x1 - x0 < 0.03) continue;
      const cx = (x0 + x1) / 2;
      const cy = (p[2] + p[3]) / 2;
      const cz = b.zr(cx, cy) - 0.04;
      if (p[4] === red) {
        const n = Math.max(2, Math.round((p[3] - p[2]) / 0.045));
        for (let i = 0; i < n; i++) {
          const ry = p[2] + ((p[3] - p[2]) * (i + 0.5)) / n;
          s.box(m * cx, ry, b.zr(cx, ry) - 0.036, x1 - x0, 0.016, 0.014, stop, hero ? { round: 0.006 } : {});
          if (w && w[3] === red && w[0] > 0.15) {
            // On round the corner, just under the glass.
            const E = b.spec.length / 2 - shape.rear.bow - (shape.rear.bumper?.[2] ?? 0);
            s.pipe([0.12, 0.35, 0.6, 0.9].map((k): [number, number, number] => [m * (b.x(E - w[0] * k, ry) - 0.036), ry, E - w[0] * k]), 0.007, stop, hero ? 5 : 3);
          }
        }
      } else if (p[4] === orange) s.ball(m * cx, cy, cz, Math.min(0.03, (x1 - x0) / 2.4), 0.024, 0.02, STUFF.amber, hero ? 12 : 7);
      else s.ball(m * cx, cy, cz, Math.min(0.03, (x1 - x0) / 2.4), 0.026, 0.02, STUFF.geri, hero ? 12 : 7);
    }
    if (!shape.rear.patches.some((p) => p[4] === clear)) {
      // Reversing lamp inside the red one.
      const p = shape.rear.patches.find((q) => q[4] === red)!;
      s.box(m * (p[0] + 0.06), (p[2] + p[3]) / 2, b.zr(p[0] + 0.06, (p[2] + p[3]) / 2) - 0.02, 0.075, 0.03, 0.02, STUFF.geri, { round: 0.008 });
    }
  }
  if (level < 2) return;
  // Bars of the grilles, over the open patches.
  for (const p of shape.front.patches) {
    if (p[4] !== GRILLE) continue;
    const upper = p[2] >= (shape.front.bumper?.[1] ?? 0) || kind === 'eski';
    const step = kind === 'eski' ? 0.022 : upper ? 0.034 : 0.03;
    const n = Math.max(2, Math.round((p[3] - p[2]) / step));
    for (let i = 1; i < n; i++) bar(b, p[1] - 0.006, p[2] + ((p[3] - p[2]) * i) / n, upper && kind !== 'ticari' && kind !== 'eski' ? chrome : black, upper ? 0.0065 : 0.007, 0.014);
    if (hero) {
      const cols = Math.round((p[1] * 2) / (upper ? 0.12 : 0.055));
      for (let i = 1; i < cols; i++) {
        const x = -p[1] + (2 * p[1] * i) / cols;
        s.box(x, (p[2] + p[3]) / 2, b.zf(x, (p[2] + p[3]) / 2) + 0.03, 0.005, p[3] - p[2], 0.012, black);
      }
    }
    if (upper) {
      bar(b, p[1], p[3], chrome, 0.009, 0);
      if (kind !== 'eski') bar(b, p[1], p[2], chrome, 0.006, 0);
    }
  }
}
/** The mirrored hollow behind a lamp's glass, open towards -z. */
export function bowl({ s }: Body, x: number, y: number, z: number, rx: number, ry: number, deep: number, sides: number): void {
  const rows = [1, 0.86, 0.6, 0.3, 0.02].map((q) => Array.from({ length: sides + 1 }, (_, i): [number, number, number] => {
    const a = (i / sides) * Math.PI * 2;
    // Nearly rectangular ones stay so.
    const e = Math.abs(rx - ry) > 0.02 ? 0.45 : 1;
    const [c, k] = [Math.cos(a), Math.sin(a)];
    return [x + Math.sign(c) * Math.abs(c) ** e * rx * q, y + Math.sign(k) * Math.abs(k) ** e * ry * q, z - deep * q * q];
  }));
  s.sheet(rows, () => STUFF.bowl, undefined, { flip: true });
}
/** A horizontal bar across the bent front. */
function bar(b: Body, half: number, y: number, stuff: Stuff, r: number, back: number): void {
  const n = b.level > 2 ? 14 : 6;
  b.s.pipe(Array.from({ length: n + 1 }, (_, i): [number, number, number] => {
    const x = -half + (2 * half * i) / n;
    return [x, y, b.zf(x, y) - r * 0.4 + back];
  }), r, stuff, b.level > 2 ? 6 : 4);
}

/** Turkish plates: white with the blue strip, in a black frame. The writing comes from the sign atlas. */
function plates(b: Body, signs: SignAt[], kind: CarKind): void {
  const { s, shape } = b;
  const F = shape.front.bumper!;
  const yf = kind === 'eski' ? 0.4 : (F[0] + F[1]) / 2 + (kind === 'suv' ? 0.07 : 0.04);
  const shade = shape.rear.patches.find((p) => p[4] === STUFF.shade);
  const yr = shade ? (shade[2] + shade[3]) / 2 : kind === 'eski' ? 0.66 : kind === 'pikap' ? 0.49 : kind === 'ikikapili' ? 0.44 : 0.6;
  for (const f of [-1, 1]) plate(s, signs, f < 0 ? yf : yr, (f < 0 ? b.zf(0, yf) : b.zr(0, yr)) + f * 0.01, f, b.level);
}
export function plate(s: Body['s'], signs: SignAt[], y: number, z: number, f: number, level: Level, text?: string): void {
  s.box(0, y, z, 0.52, 0.115, 0.012, STUFF.plate);
  if (level > 1) {
    s.box(0, y, z - f * 0.002, 0.545, 0.14, 0.012, black, { round: 0.004 });
    for (const m of [1, -1]) s.rod(m * 0.2, y + 0.043, z + f * 0.007, 0.006, 0.004, 'z', steel, 8);
  }
  signs.push({ what: 'plaka', x: 0, y, z: z + f * 0.0075, ry: f < 0 ? Math.PI : 0, w: 0.51, h: 0.107, ...(text ? { text } : {}) });
}
/** What people stick on their cars; every variant has something else. */
function stickers(b: Body, signs: SignAt[], kind: CarKind): void {
  if (kind === 'minibus' || kind === 'pikap' || kind === 'taksi' || kind === 'ikikapili') return;
  const [, , g2, g3] = b.shape.glass;
  const y0 = b.belt(g3);
  const y1 = b.shape.roof - 0.1;
  const rx = Math.atan2(g3 - g2, y1 - y0) * -1;
  const at = (v: number): [number, number] => [y0 + (y1 - y0) * v, g3 + (g2 - g3) * v + b.shape.bend[1] * (1 - v * 0.8) * 0.96 + 0.014];
  const [ya, za] = at(0.74);
  signs.push({ what: 'soz', x: 0, y: ya, z: za, ry: 0, rx, w: 0.86, h: 0.1075, only: kind === 'eski' ? V.b | V.d : V.c });
  const [yb, zb] = at(0.2);
  signs.push({ what: 'cikartma', x: -0.36, y: yb, z: zb - 0.03, ry: 0, rx, w: 0.17, h: 0.17, only: V.b | V.d });
  // Out of the way of lamps and lettering.
  const [xc, yc] = [kind === 'eski' ? 0.28 : b.shape.boot === 'bagaj' ? 0.25 : 0.36, b.belt(b.spec.length / 2) - (kind === 'ticari' ? 0.3 : 0.09)];
  signs.push({ what: 'cikartma', x: xc, y: yc, z: b.zr(xc, yc) + 0.004, ry: 0, w: 0.1, h: 0.1, only: V.d });
}

/** Badges and names of the makes, where the real ones carry them. */
function marks(b: Body, signs: SignAt[], kind: CarKind): void {
  const { s, level } = b;
  if (level < 2) return;
  if (kind === 'sedan' || kind === 'taksi') {
    badge(b, signs, -1, 'fiat', 0, 0.605, 0.105, 0.02);
    badge(b, signs, 1, 'fiat', 0, 0.875, 0.09);
    word(b, signs, 1, 'EGEA', 0.45, 0.705, 0.034);
    // Chrome bar over the plate.
    s.pipe([-0.3, -0.15, 0, 0.15, 0.3].map((x): [number, number, number] => [x, 0.782, b.zr(x, 0.782) + 0.006]), 0.009, chrome, level > 2 ? 8 : 5);
  } else if (kind === 'hatchback') {
    badge(b, signs, -1, 'renault', 0, 0.62, 0.17, 0.022);
    badge(b, signs, 1, 'renault', 0, 0.93, 0.135);
    word(b, signs, 1, 'CLIO', 0, 0.83, 0.03);
  } else if (kind === 'suv') {
    badge(b, signs, -1, 'dacia', 0, 0.775, 0.2, 0.022);
    badge(b, signs, 1, 'dacia', 0, 0.975, 0.16);
    word(b, signs, 1, 'DUSTER', -0.44, 0.93, 0.038);
  } else if (kind === 'ticari') {
    badge(b, signs, -1, 'fiat', 0, 0.8, 0.12, 0.014);
    badge(b, signs, 1, 'fiat', -0.36, 0.98, 0.1);
    word(b, signs, 1, 'Doblò', 0.42, 0.98, 0.048);
  } else if (kind === 'minibus') {
    badge(b, signs, -1, 'ford', 0, 0.75, 0.24, 0.022);
    badge(b, signs, 1, 'ford', -0.4, 1.1, 0.19);
    word(b, signs, 1, 'TRANSIT', 0.42, 1.1, 0.046);
  } else if (kind === 'ikikapili') {
    badge(b, signs, -1, 'ford', 0, 0.87, 0.26, 0.022);
    // On the doors, which stand a little behind the frame.
    signs.push({ what: 'rozet', text: 'ford', x: -0.44, y: 1.07, z: b.zr(0.44, 1.07) + 0.011, ry: 0, w: 0.19, h: 0.19 }, free('TRANSIT', 0.44, 1.07, b.zr(0.44, 1.07) + 0.011, 0, 0.046));
  } else if (kind === 'eski') {
    badge(b, signs, -1, 'tofas', 0, 0.632, 0.09, 0.02);
    word(b, signs, 1, 'TOFAŞ', -0.5, 0.832, 0.032);
    word(b, signs, 1, 'ŞAHİN', 0.52, 0.832, 0.032, { only: V.a | V.c });
    word(b, signs, 1, 'DOĞAN', 0.52, 0.832, 0.032, { only: V.b | V.d });
  } else if (kind === 'pikap') {
    word(b, signs, -1, 'ISUZU', 0, 0.74, 0.056, { off: 0.024 });
    word(b, signs, 1, 'ISUZU', 0, 0.7, 0.05);
    word(b, signs, 1, 'D-MAX', 0.5, 0.95, 0.038);
  }
}

/** Rails and cross bars on the roof, with something on them for some. */
function rack(b: Body, z0: number, z1: number, x: number, load?: 'kutu' | 'bavul'): void {
  const { s, level, roofY } = b;
  const soft = (r: number) => (level > 1 ? { round: r } : {});
  for (const z of [z0, z1]) {
    s.box(0, roofY(z) + 0.055, z, x * 2 + 0.06, 0.028, 0.055, black, soft(0.012));
    for (const m of [1, -1]) s.box(m * x, roofY(z) - 0.002, z, 0.05, 0.11, 0.075, black, soft(0.015));
  }
  const [c, l] = [(z0 + z1) / 2, z1 - z0 + 0.7];
  if (load === 'kutu') {
    s.box(0.1, roofY(c) + 0.24, c, 0.78, 0.32, l, { color: '#1d1f22', rough: 0.3 }, soft(0.1));
    s.box(0.1, roofY(c) + 0.2, c, 0.8, 0.02, l * 0.94, steel, soft(0.008));
  }
  if (load === 'bavul') {
    s.box(-0.26, roofY(c) + 0.17, c - 0.1, 0.5, 0.2, 0.74, { color: '#5a3a24', rough: 0.7 }, soft(0.03));
    s.box(0.28, roofY(c) + 0.19, c + 0.05, 0.46, 0.24, 0.6, { color: '#37536b', rough: 0.85 }, soft(0.05));
    s.box(-0.24, roofY(c) + 0.31, c + 0.06, 0.46, 0.09, 0.62, { color: '#8a2f2f', rough: 0.95 }, soft(0.04));
    if (level > 1) for (const z of [c - 0.25, c + 0.25]) s.pipe([[-0.54, roofY(c) + 0.06, z], [-0.5, roofY(c) + 0.37, z], [0, roofY(c) + 0.37, z], [0.5, roofY(c) + 0.33, z], [0.55, roofY(c) + 0.06, z]], 0.008, { color: '#d8c23a', rough: 0.9 }, 4);
  }
}
/** Chrome strip under the side windows. */
function brightwork(b: Body): void {
  for (const m of [1, -1]) {
    const w = b.shape.windows;
    const [z0, z1] = [w[0]![0] - 0.03, w.at(-1)![2] + 0.03];
    b.s.pipe(Array.from({ length: 14 }, (_, i): [number, number, number] => {
      const z = z0 + ((z1 - z0) * i) / 13;
      return [m * (b.wall(z, b.belt(z) + 0.012) + 0.004), b.belt(z) + 0.012, z];
    }), 0.0065, chrome, b.level > 2 ? 6 : 4);
  }
}

const EXTRAS: Partial<Record<CarKind, (b: Body, signs: SignAt[]) => void>> = {
  taksi(b, signs) {
    const { s, level, roofY, x } = b;
    const y = roofY(0.15) + 0.085;
    s.box(0, y, 0.15, 0.56, 0.15, 0.16, { color: '#ffe9a0', rough: 0.3, light: 'ic' }, level > 1 ? { round: 0.035 } : {});
    s.box(0, y - 0.08, 0.15, 0.62, 0.025, 0.2, black);
    for (const f of [-1, 1]) signs.push({ what: 'taksi', x: 0, y, z: 0.15 + f * 0.0815, ry: f < 0 ? Math.PI : 0, w: 0.46, h: 0.115 });
    if (!level) return;
    // The black and white check along the doors.
    const cy0 = 0.64;
    for (const m of [1, -1])
      for (let i = 0; i < (level > 1 ? 44 : 22); i++) {
        const w = level > 1 ? 0.048 : 0.096;
        const z = -0.84 + i * w;
        if (level < 2 && i % 2) continue;
        for (const row of level > 1 ? [0, 1] : [0]) {
          const cy = cy0 + row * 0.048;
          if (level > 1 && (i + row) % 2) continue;
          s.ribbon([[m * (x(z, cy) + 0.003), cy, z - w / 2], [m * (x(z, cy) + 0.003), cy, z + w / 2]], [m, 0, 0], 0.048, black);
        }
      }
    if (level > 1) s.only = V.b, brightwork(b), (s.only = 0);
  },
  sedan(b) {
    const { s, level, roofY } = b;
    if (level > 1) s.prism([[0.82, roofY(0.85) - 0.005], [0.95, roofY(0.85) + 0.04], [0.98, roofY(0.9) - 0.01]], -0.012, 0.012, black);
    if (!level) return;
    s.only = V.b | V.d;
    brightwork(b);
    s.only = V.c;
    s.box(0, b.belt(2.05) + 0.045, 2.0, 1.2, 0.022, 0.16, paint, { ...(level > 1 ? { round: 0.01 } : {}), rx: -0.16 });
    s.only = V.d;
    rack(b, -0.05, 0.72, 0.52, 'bavul');
    s.only = 0;
  },
  hatchback(b) {
    const { s, level, roofY } = b;
    if (!level) return;
    s.only = V.a | V.b | V.d;
    s.box(0, roofY(1.4) - 0.028, 1.49, 1.0, 0.026, 0.2, paint, { ...(level > 1 ? { round: 0.012 } : {}), rx: 0.16 });
    s.only = V.c;
    rack(b, 0.05, 0.95, 0.5);
    s.only = V.b;
    brightwork(b);
    s.only = 0;
    if (level > 1) s.pipe([[0, roofY(1.3) + 0.0, 1.32], [0, roofY(1.3) + 0.17, 1.47]], 0.004, black, 5);
  },
  suv(b) {
    const { s, level, roofY } = b;
    if (!level) return;
    // Silver plates under nose and tail.
    for (const f of [-1, 1]) s.box(0, 0.335, (f < 0 ? b.zf(0.3, 0.36) : b.zr(0.3, 0.36)) + f * 0.004, 0.86, 0.075, 0.03, steel, { ...(level > 1 ? { round: 0.012 } : {}), rx: f * 0.25 });
    for (const m of [1, -1]) s.pipe([[m * 0.6, roofY(-0.15) - 0.03, -0.18], [m * 0.6, roofY(0) + 0.02, 0.0], [m * 0.6, roofY(1.35) + 0.02, 1.35], [m * 0.6, roofY(1.55) - 0.04, 1.58]], 0.016, steel, level > 1 ? 8 : 4);
    s.box(0, roofY(1.62) - 0.02, 1.76, 1.1, 0.03, 0.2, paint, { ...(level > 1 ? { round: 0.012 } : {}), rx: 0.12 });
    s.only = V.c;
    rack(b, 0.2, 1.2, 0.6, 'kutu');
    s.only = V.b | V.d;
    for (const m of [1, -1]) s.box(m * (b.x(0, 0.34) + 0.03), 0.31, 0.05, 0.13, 0.035, 1.9, steel, level > 1 ? { round: 0.014 } : {});
    if (level > 1) brightwork(b);
    s.only = 0;
  },
  ticari(b) {
    const { s, level, roofY } = b;
    if (!level) return;
    if (level > 1) {
      // Rail of the sliding door, the gap between the two rear doors and the post between their windows, hinges.
      for (const m of [1, -1]) s.ribbon([[m * (b.x(1.05, 0.98) + 0.003), 0.98, 1.04], [m * (b.x(1.95, 0.98) + 0.003), 0.98, 1.96]], [m, 0, 0], 0.022, seal);
      s.ribbon([[0, 0.6, b.zr(0, 0.6) + 0.004], [0, 1.1, b.zr(0, 1.1) + 0.004]], [0, 0, 1], 0.012, dark);
      s.box(0, 1.42, 2.092, 0.05, 0.66, 0.03, paint, { rx: 0.145 });
      for (const m of [1, -1]) for (const y of [0.72, 1.02]) s.box(m * 0.705, y, b.zr(0.7, y) + 0.01, 0.05, 0.07, 0.02, paint, { round: 0.008 });
      s.box(0.06, 0.9, b.zr(0, 0.9) + 0.014, 0.05, 0.12, 0.03, black, { round: 0.01 });
    }
    s.only = V.b | V.c;
    rack(b, -0.2, 1.3, 0.62);
    s.only = V.c;
    // A ladder for the odd jobs.
    for (const x of [-0.05, 0.27]) s.box(x, roofY(0.5) + 0.095, 0.55, 0.03, 0.055, 2.5, { color: '#c9a35a', rough: 0.8 });
    if (level > 1) for (let i = 0; i < 9; i++) s.rod(0.11, roofY(0.5) + 0.095, -0.55 + i * 0.28, 0.012, 0.32, 'x', { color: '#c9a35a', rough: 0.8 }, 6);
    s.only = 0;
  },
  eski(b) {
    const { s, level, roofY } = b;
    if (!level) return;
    // Rain gutters in chrome, mud flaps, an aerial; the woollen lemon in the rear window.
    for (const m of [1, -1]) {
      if (level > 1) s.pipe(Array.from({ length: 12 }, (_, i): [number, number, number] => {
        const z = -0.3 + (1.14 * i) / 11;
        return [m * (b.shape.top.x + 0.004), roofY(z) - 0.064, z];
      }), 0.0065, chrome, 5);
      s.box(m * 0.68, 0.24, 1.6, 0.17, 0.2, 0.012, black);
    }
    if (level > 1) {
      s.pipe([[-0.63, 0.88, -0.95], [-0.7, 1.55, -0.72]], 0.0035, chrome, 5);
      for (const f of [-1, 1]) s.pipe([-0.74, -0.5, -0.25, 0, 0.25, 0.5, 0.74].map((x): [number, number, number] => [x, 0.452, (f < 0 ? b.zf(x, 0.452) : b.zr(x, 0.452)) + f * 0.003]), 0.008, chrome, 5);
      for (const f of [-1, 1]) for (const m of [1, -1]) s.box(m * 0.42, 0.4, (f < 0 ? b.zf(0.42, 0.4) : b.zr(0.42, 0.4)) + f * 0.012, 0.07, 0.13, 0.04, black, { round: 0.012 });
      s.ball(0.0, 1.14, 1.1, 0.035, 0.05, 0.035, { color: '#e8d24a', rough: 0.9, light: 'kapali' }, 8);
      s.only = V.b;
      brightwork(b);
    }
    s.only = V.c;
    rack(b, -0.05, 0.65, 0.5, 'bavul');
    s.only = V.d;
    // Black slats over the rear window and a lip on the boot, as the young ones like them.
    const [, , g2, g3] = b.shape.glass;
    for (let i = 0; i < 6; i++) {
      const v = 0.12 + i * 0.15;
      s.box(0, b.belt(g3) + (1.36 - b.belt(g3)) * v + 0.03, g3 + (g2 - g3) * v + 0.035, 1.02, 0.012, 0.085, black, { rx: 0.25 });
    }
    s.box(0, 0.945, 1.98, 1.3, 0.05, 0.05, black, level > 1 ? { round: 0.018 } : {});
    s.only = 0;
  },
  pikap(b, signs) {
    const { s, level, roofY } = b;
    const inner: Stuff = STUFF.shade;
    const [z0, z1] = [0.56, 2.34];
    const zc = (z0 + z1) / 2;
    const w = b.x(1.4, 0.95) - 0.07;
    s.box(0, 0.58, zc, w * 2, 0.05, z1 - z0, inner);
    for (const m of [1, -1]) {
      s.box(m * w, 0.81, zc, 0.03, 0.46, z1 - z0, inner);
      s.box(m * (w - 0.1), 0.69, b.spec.b, 0.2, 0.2, 0.78, inner);
    }
    s.box(0, 0.81, z0, w * 2, 0.46, 0.03, inner);
    s.box(0, 0.81, z1, w * 2, 0.46, 0.03, inner);
    if (!level) return;
    if (level > 1) for (let i = -8; i <= 8; i++) s.box(i * 0.085, 0.612, zc, 0.04, 0.014, z1 - z0 - 0.05, inner);
    // Hoop behind the cab with two lamps.
    s.only = V.a | V.c | V.d;
    s.pipe([[-w + 0.06, 1.03, 0.72], [-0.62, roofY(0) + 0.06, 0.66], [0.62, roofY(0) + 0.06, 0.66], [w - 0.06, 1.03, 0.72]], 0.028, chrome, level > 2 ? 14 : 7);
    s.only = V.c;
    for (const m of [1, -1]) {
      s.rod(m * 0.4, roofY(0) + 0.14, 0.62, 0.078, 0.07, 'z', black, level > 1 ? 16 : 8);
      s.rod(m * 0.4, roofY(0) + 0.14, 0.582, 0.068, 0.01, 'z', STUFF.far, level > 1 ? 16 : 8);
    }
    s.only = V.a | V.d;
    s.box(-0.42, 0.75, 0.86, 0.5, 0.26, 0.42, { color: '#c9b98d', rough: 0.95 }, { ...(level > 1 ? { round: 0.1 } : {}), ry: 0.15 });
    s.box(0.3, 0.72, 0.84, 0.46, 0.22, 0.4, { color: '#d8d3bf', rough: 0.95 }, { ...(level > 1 ? { round: 0.1 } : {}), ry: -0.2 });
    s.only = V.b;
    // Milk churns on their way to the dairy.
    for (const [x, z] of [[-0.45, 0.85], [-0.12, 0.88], [0.22, 0.84], [0.54, 0.88]] as const) {
      s.rod(x, 0.82, z, 0.14, 0.42, 'y', steel, level > 1 ? 18 : 8);
      s.rod(x, 1.07, z, 0.14, 0.08, 'y', steel, level > 1 ? 18 : 8, 0.08);
      s.rod(x, 1.13, z, 0.085, 0.05, 'y', steel, level > 1 ? 14 : 7);
    }
    s.only = 0;
    signs.push({ what: 'soz', x: 0, y: 0.83, z: b.zr(0, 0.83) + 0.006, ry: 0, w: 1.0, h: 0.125, only: V.a | V.b | V.d });
  },
  minibus(b, signs) {
    const { s, level, roofY } = b;
    const soft = level > 1 ? { round: 0.05 } : {};
    s.box(0, roofY(0.9) + 0.05, 0.9, 0.9, 0.13, 1.1, { color: '#dcdcd8', rough: 0.5 }, soft);
    s.box(0, roofY(-1.5) + 0.07, -1.45, 1.05, 0.17, 0.1, dark);
    signs.push({ what: 'hedef', x: 0, y: roofY(-1.5) + 0.07, z: -1.502, ry: Math.PI, w: 1.0, h: 0.125, far: true });
    if (level > 1) {
      s.ribbon([[0, 0.6, b.zr(0, 0.6) + 0.004], [0, 1.22, b.zr(0, 1.2) + 0.004]], [0, 0, 1], 0.012, dark);
      s.box(0, 1.85, 2.875, 0.05, 1.12, 0.03, paint, { rx: 0.08 });
      for (const m of [1, -1]) s.ribbon([[m * (b.x(0.4, 1.16) + 0.003), 1.17, 0.36], [m * (b.x(2.6, 1.16) + 0.003), 1.17, 2.7]], [m, 0, 0], 0.024, seal);
      s.only = V.b | V.d;
      brightwork(b);
      s.only = 0;
    }
    signs.push({ what: 'soz', x: 0, y: 2.18, z: 2.895, ry: 0, rx: -0.075, w: 1.1, h: 0.1375, only: V.a | V.c | V.d });
  },
};

/** Tailgate, sliding door and cargo of the spice shop's van. The rear doors swing open when somebody gets in or out. */
EXTRAS.ikikapili = (b, signs) => {
  const { s, level, wall, zr } = b;
  // The oval: on both sides, above the shoulder, leaning with the wall; a small one behind.
  const [y0, y1] = [1.3, 2.2];
  const lean = Math.atan2(wall(0.8, y0) - wall(0.8, y1), y1 - y0);
  for (const m of [1, -1]) signs.push({ what: 'ikikapili', x: m * (wall(0.8, 1.75) + 0.009), y: 1.75, z: 0.82, ry: (m * Math.PI) / 2, rx: -lean, w: 1.78, h: 0.937, far: true });
  if (!level) return;
  const back = (x: number, y: number) => (y < 1.17 ? zr(x, y) : 2.9 + 0.015 * (1 - (x / 0.86) ** 2) - (0.04 * (y - 1.17)) / 1.13) + 0.004;
  const ys = [0.6, 0.66, 0.9, 1.17, 1.45, 1.8, 2.15, 2.25, 9];
  /** The upper edge follows the curve of the roof. */
  const top = (x: number, y: number) => Math.min(y, x > 0.78 ? 2.34 : 2.392 + 0.05 * (1 - (x / 0.78) ** 2));
  for (const m of [1, -1]) {
    // Sliding door on the right, driver's and passenger's door, the rail behind.
    const door = (za: number, zb: number, top: number) => b.sideGap(m, [[za, top], ...[0.75, 0.5, 0.25].map((u): [number, number] => [za, 0.72 + (top - 0.72) * u]), [za, 0.72], [zb, 0.72], ...[0.25, 0.5, 0.75].map((u): [number, number] => [zb, 0.72 + (top - 0.72) * u]), [zb, top]]);
    if (m > 0) door(-0.9, 0.42, 2.24);
    b.sideGap(m, [[-0.94, 2.2], [-0.94, 1.6], [-0.94, 1.1], [-0.94, 0.8], [-0.98, 0.72], [-1.38, 0.72], [-1.46, 0.79], [-1.64, 0.84]]);
    b.sideGap(m, [[-2.06, 1.18], [-2.06, 1.0], [-2.06, 0.84]]);
    if (level > 1) {
      if (m > 0) s.ribbon([[wall(0.6, 1.24) + 0.004, 1.24, 0.42], [wall(2, 1.24) + 0.004, 1.24, 2.2]], [1, 0, 0], 0.03, seal);
      if (m > 0) s.box(b.x(-0.78, 1.03) + 0.018, 1.03, -0.78, 0.02, 0.03, 0.17, black);
      // Pressed frames that stiffen the panel.
      b.sideGap(m, [[1.95, 1.34], [1.95, 1.7], [1.95, 2.18]]);
    }
    if (level > 1) s.motion = { do: 'kapi', at: [m * 0.86, m, 2.9] };
    const row = (x: number) => ys.map((v): [number, number, number] => [m * x, top(x, v), back(x, top(x, v))]);
    const xs = [0.85, 0.77, 0.6, 0.3, 0.012];
    const rows = ys.map((v) => (m > 0 ? xs : [...xs].reverse()).map((x): [number, number, number] => [m * x, top(x, v), back(x, top(x, v))])).reverse();
    s.sheet(rows, () => paint, undefined, { back: () => STUFF.lining });
    if (level > 1) {
      for (const y of [0.78, 1.5, 2.1]) s.box(m * 0.83, y, back(0.83, y) + 0.012, 0.09, 0.06, 0.02, black, { round: 0.008 });
      s.ribbon(row(0.012).map(([x, y, z]) => [x, y, z + 0.002]), [0, 0, 1], 0.01, dark);
      if (m > 0) s.box(0.09, 1.02, back(0.09, 1.02) + 0.018, 0.05, 0.16, 0.03, black, { round: 0.012 });
    }
    s.motion = null;
  }
  signs.push({ what: 'ikikapili', x: -0.43, y: 1.72, z: back(0.43, 1.72) + 0.006, ry: 0, rx: -0.035, w: 0.62, h: 0.327 });
  if (level < 2) return;
  // Bulkhead, load floor, and today's delivery.
  s.room = 'oda';
  s.box(0, 1.45, -0.72, 1.78, 1.7, 0.04, STUFF.lining);
  s.box(0, 0.62, 1.08, 1.3, 0.05, 3.56, { color: '#8a7350', rough: 0.9 });
  for (const m of [1, -1]) s.box(m * 0.8, 0.62, 0.35, 0.3, 0.05, 2.1, { color: '#8a7350', rough: 0.9 });
  const jute: Stuff = { color: '#b89a63', rough: 1 };
  for (const [x, z, color] of [[-0.5, 2.55, '#b3261a'], [0.02, 2.6, '#d99a16'], [0.52, 2.52, '#6b1f2a'], [-0.28, 2.02, '#5f7a35'], [0.3, 1.98, '#c8501c']] as const) {
    // Open sacks with a heap of spice: pepper, turmeric, sumac, mint, paprika.
    s.rod(x, 0.84, z, 0.2, 0.4, 'y', jute, level > 2 ? 18 : 9, 0.215);
    s.add(new THREE.TorusGeometry(0.205, 0.028, 6, level > 2 ? 18 : 9).rotateX(Math.PI / 2), jute, move(x, 1.045, z));
    s.ball(x, 1.03, z, 0.19, 0.1, 0.19, { color, rough: 1 }, level > 2 ? 14 : 8);
  }
  for (const [x, y, z, w, c] of [[-0.55, 0.85, 1.35, 0.5, '#b98c55'], [0.05, 0.82, 1.3, 0.44, '#a87a46'], [-0.5, 1.28, 1.35, 0.42, '#c49a63'], [0.58, 0.9, 1.35, 0.42, '#d8d3c5']] as const) {
    s.box(x, y, z, w, 0.42, 0.44, { color: c, rough: 0.95 });
    s.box(x, y, z + 0.2215, 0.05, 0.42, 0.003, { color: '#d9c79a', rough: 0.5 });
  }
  s.room = false;
};

export function wipers({ s, belt, shape, level }: Body, len: number): void {
  const [g0, g1] = shape.glass;
  const y = belt(g0);
  const up = Math.atan2(shape.roof - y, g1 - g0);
  for (const x of [-0.42, 0.12]) {
    const z = g0 - 0.06;
    const P = (d: number, side: number, off = 0): [number, number, number] => [x + side, y + 0.055 + Math.sin(up) * d + Math.cos(up) * off, z + Math.cos(up) * d - 0.028 * (1 - d) - Math.sin(up) * off];
    s.pipe([P(0, 0), P(0.07, len * 0.5, 0.012), P(0.1, len, 0.012)], 0.007, black, level > 2 ? 6 : 4);
    s.pipe([P(0.02, len * 0.12), P(0.115, len * 1.16)], 0.006, dark, 4);
    s.rod(x, y + 0.05, z, 0.018, 0.03, 'y', black, 8);
  }
}

/** Seats, dashboard and wheel as far as one sees them, from the pavement and from the driver's seat. */
export function inside(b: Body, kind: CarKind): void {
  const { s, spec, shape, level } = b;
  const hero = level > 2;
  const [dx, sy, sz] = spec.seats[0]!;
  const old = kind === 'eski';
  const cloth: Stuff = old ? { color: '#7a6850', rough: 0.95 } : kind === 'taksi' ? { color: '#55524c', rough: 0.9 } : { color: '#3c4046', rough: 0.95 };
  const seams: Stuff = { color: old ? '#4b3d2c' : '#8a8f96', rough: 0.9 };
  const van = kind === 'ikikapili';
  const inBed = kind === 'pikap' ? 2 : 99;
  spec.seats.forEach(([x, y, z], i) => i < inBed && i !== 4 && seat(s, x, y, z, { stuff: cloth, head: !(old && i > 1), back: old && i > 1 ? 0.48 : 0.6, ...(hero ? { seams } : {}), plain: level < 3 && i > 1 }));
  if (kind === 'minibus') for (const z of [0.1, 1.0, 1.9]) seat(s, 0.02, 1.02, z, { stuff: cloth, w: 0.42, plain: !hero });
  else if (kind !== 'pikap' && !van) {
    // The bench between the two rear places.
    const [, by, bz] = spec.seats[2]!;
    s.box(0, by - 0.1, bz - 0.02, 0.36, 0.14, 0.5, cloth, hero ? { round: 0.04 } : {});
    s.box(0, by + 0.18, bz + 0.29, 0.36, 0.5, 0.12, cloth, { ...(hero ? { round: 0.04 } : {}), rx: 0.22 });
    // Shelf behind the rear seats.
    const z0 = bz + 0.3;
    const z1 = shape.glass[3] - 0.03;
    s.box(0, b.belt(z1) - 0.05, (z0 + z1) / 2, (Math.min(b.x(z0, b.belt(z0) - 0.1), b.x(z1, b.belt(z1) - 0.1)) - 0.04) * 2, 0.03, z1 - z0, STUFF.dash);
  }
  const floor = Math.max(shape.sill + 0.1, sy - 0.32);
  const zEnd = kind === 'pikap' ? 0.4 : van ? -0.7 : shape.glass[3] - 0.1;
  const carpet: Stuff = { color: old ? '#3a3026' : '#1d1f22', rough: 1 };
  // Narrow between the wheels, wide where the feet are.
  s.box(0, floor, (shape.glass[0] + zEnd) / 2, spec.track - 0.36, 0.04, zEnd - shape.glass[0], carpet);
  if (!van) s.box(0, floor - 0.004, (spec.b - spec.a) / 2, spec.width - 0.2, 0.04, spec.a + spec.b - spec.wheel * 2 - 0.16, carpet);
  // Dashboard: from the foot of the windscreen to in front of the knees.
  const g = shape.glass[0];
  const top = b.belt(g) + 0.02;
  const dz = Math.max(g + 0.3, sz - 0.68);
  const w = b.x(dz, b.belt(dz) - 0.1) - 0.06;
  const face: Stuff = old ? { color: '#4a3d30', rough: 0.75 } : STUFF.dash;
  const light: Stuff = old ? { color: '#6b5a44', rough: 0.8 } : { color: '#5a5d60', rough: 0.7 };
  s.prism([[g + 0.0, top - 0.05], [dz - 0.12, top + 0.012], [dz, top - 0.03], [dz + 0.03, top - 0.14], [dz - 0.06, top - 0.36], [g + 0.02, top - 0.38]], -w, w, face);
  s.box(0, top - 0.115, dz + 0.026, w * 1.98, 0.022, 0.012, old ? { color: '#7a4a22', rough: 0.35 } : STUFF.steel);
  // Hood over the instruments, two dials that glow at night, the radio, vents.
  s.box(dx, top + 0.035, dz - 0.03, 0.36, 0.075, 0.18, face, { round: 0.03 });
  const ring = hero ? 28 : 12;
  for (const m of [-1, 1]) {
    s.rod(dx + m * 0.075, top + 0.02, dz + 0.061, 0.055, 0.006, 'z', { color: '#dfe6ea', rough: 0.4, light: 'ic' }, ring);
    s.rod(dx + m * 0.075, top + 0.02, dz + 0.064, 0.05, 0.006, 'z', dark, ring);
    s.box(dx + m * 0.075 + 0.012, top + 0.032, dz + 0.069, 0.004, 0.04, 0.003, { color: '#e2432a', rough: 0.5, light: 'ic' }, { rz: -0.5 });
    if (hero) for (let i = 0; i < 9; i++) {
      const a = -2.2 + i * 0.55;
      s.box(dx + m * 0.075 + Math.sin(a) * 0.042, top + 0.02 + Math.cos(a) * 0.042, dz + 0.0675, 0.003, 0.009, 0.002, { color: '#eef2f4', rough: 0.5, light: 'ic' }, { rz: -a });
    }
    for (const q of [0, 1]) {
      const vx = m * (0.12 + q * (w - 0.24));
      s.box(vx, top - 0.065, dz + 0.02, 0.14, 0.066, 0.016, light, { rx: 0.2, ...(hero ? { round: 0.008 } : {}) });
      s.box(vx, top - 0.065, dz + 0.028, 0.12, 0.05, 0.008, dark, { rx: 0.2 });
      if (hero) for (let i = -1; i <= 1; i++) s.box(vx, top - 0.065 + i * 0.015, dz + 0.031, 0.116, 0.004, 0.01, face, { rx: 0.5 });
    }
  }
  s.box(0, top - 0.17, dz + 0.02, 0.24, 0.12, 0.02, gloss, { rx: -0.35, ...(hero ? { round: 0.008 } : {}) });
  s.box(0, top - 0.165, dz + 0.031, 0.17, 0.05, 0.012, { color: old ? '#ffb347' : '#6fb6e8', rough: 0.15, light: 'ic' }, { rx: -0.35 });
  if (hero) for (const m of [-1, 1]) s.rod(m * 0.1, top - 0.2, dz + 0.022, 0.014, 0.02, 'z', chrome, 12);
  s.box(0, floor + 0.12, dz + 0.3, 0.2, 0.2, 0.7, face, { round: 0.03 });
  s.pipe([[0, floor + 0.2, dz + 0.28], [0, floor + 0.36, dz + 0.32]], 0.01, chrome, 5);
  s.rod(0, floor + 0.225, dz + 0.285, 0.05, 0.06, 'y', { color: '#191a1c', rough: 0.95 }, 10, 0.015);
  s.ball(0, floor + 0.385, dz + 0.325, 0.026, 0.03, 0.026, black, hero ? 12 : 7);
  steeringWheel(s, dx, sy + 0.36, sz - 0.5, 0.185, kind === 'minibus' ? -0.75 : -0.4, black, hero ? 40 : 18);
  s.pipe([[dx, sy + 0.35, sz - 0.52], [dx, sy + 0.24, dz - 0.05]], 0.03, black, 6);
  for (const m of [1, -1]) s.pipe([[dx, sy + 0.31, sz - 0.56], [dx + m * 0.15, sy + 0.34, sz - 0.55]], 0.007, black, 5);
  // Rear view mirror, with a blue bead against the evil eye.
  const mz = shape.glass[1] + 0.02;
  const my = b.roofY(mz) - 0.13;
  s.box(0, my, mz, 0.22, 0.06, 0.03, black, { round: 0.015 });
  s.box(0, my, mz + 0.017, 0.2, 0.046, 0.004, MIRROR);
  if (hero) for (const m of [1, -1]) s.box(m * 0.33, b.roofY(mz) - 0.07, mz + 0.1, 0.36, 0.02, 0.15, STUFF.lining, { round: 0.008 });
  s.only = V.a | V.b | V.c;
  bead(b, 0, my - 0.03, mz);
  s.only = 0;
  if (!hero) return;
  // Doors from inside: arm rest, handle, window winder or switches, speaker.
  for (const m of [1, -1]) for (const z of kind === 'pikap' || van ? [sz - 0.2] : [sz - 0.2, spec.seats[2]![2] - 0.15]) {
    const X = b.x(z, sy + 0.1) - 0.05;
    s.box(m * (X - 0.02), sy + 0.12, z, 0.05, 0.05, 0.42, face, { round: 0.018 });
    s.box(m * (X - 0.004), sy + 0.24, z - 0.22, 0.02, 0.03, 0.1, chrome, { round: 0.008 });
    if (old) {
      s.pipe([[m * (X - 0.01), sy + 0.02, z + 0.02], [m * (X - 0.04), sy + 0.02, z + 0.02], [m * (X - 0.045), sy + 0.06, z + 0.1], [m * (X - 0.075), sy + 0.06, z + 0.1]], 0.007, chrome, 6);
    } else s.rod(m * (X + 0.0), sy - 0.1, z - 0.12, 0.07, 0.012, 'x', dark, 20);
  }
  // Belts on the middle posts, pedals.
  for (const m of [1, -1]) s.box(m * (b.wall(sz + 0.12, sy + 0.55) - 0.05), sy + 0.35, sz + 0.28, 0.008, 0.62, 0.045, { color: '#1c1d20', rough: 0.9 }, { rz: m * 0.12 });
  for (const x of [-0.1, 0, 0.1]) s.box(dx + x, floor + 0.12, dz + 0.14, 0.05, 0.075, 0.012, black, { rx: -0.6 });
}
/** Nazar boncuğu on a string; swings with the car. */
export function bead({ s, level }: Body, x: number, y: number, z: number, size = 0.026): void {
  s.motion = { do: 'salla', at: [x, y, z] };
  s.pipe([[x, y, z], [x, y - 0.09, z]], 0.002, { color: '#d9d6cc', rough: 0.9 }, 3);
  const c = y - 0.09 - size;
  for (const [r, d, color] of [[1, 0.012, '#123c9c'], [0.68, 0.015, '#f3f6f8'], [0.45, 0.018, '#58b4e6'], [0.2, 0.021, '#10141c']] as const) s.rod(x, c, z, size * r, d, 'z', { color, rough: 0.12 }, level > 2 ? 20 : 10);
  s.motion = null;
}

const move = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
