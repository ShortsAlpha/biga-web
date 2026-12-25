import * as THREE from 'three';
import { lerp } from '../../math';
import { SPECS } from '../../specs';
import { STUFF, type Stuff } from '../shell';
import { GRILLE, MIRROR, buildBody, seat, steeringWheel, type Body, type Level, type P3, type Pane, type Shape } from './body';
import { bead, bowl, plate } from './cars';
import { openness } from './open';
import { badge, word } from './marks';
import type { CarModel, SignAt } from './model';

const { black, clear, red, orange, stop, geri, amber, seal, gloss, chrome, steel, paint, dark, dash, far } = STUFF;
const BLUE: Stuff = { color: '#1c4fa8', rough: 0.3 };
const YELLOW: Stuff = { color: '#f2c314', rough: 0.35 };
const FLAG: Stuff = { color: '#c8101f', rough: 0.4 };
const CLOTH: Stuff = { color: '#2d4f86', rough: 0.95 };
const DOOR = { z0: -1.42, z1: -0.36, y0: 0.3, y1: 2.2 };
const FLOOR = 0.44;
const rear: Pane[] = [[0.1, 0.1, 1.28, 1.28], [1.38, 1.38, 2.56, 2.26]];
const front: Pane = [-2.24, -1.84, -1.55, -1.55];
const SHAPE: Shape = {
  belt: [[-2.78, 0.99], [-2.76, 1.03], [-2.7, 1.12], [-2.62, 1.215], [-2.5, 1.25], [-2.2, 1.26], [2.84, 1.26]],
  sill: 0.24, round: 0.035, side: [[0, 0.045], [0.06, 0.01], [0.4, 0], [0.8, 0.004], [1, 0.02]], flare: 0.012,
  front: {
    r: 0.36, bow: 0.1, taper: [0.55, 0.05], bumper: [0.24, 0.54, 0.02], rake: 0.1,
    patches: [[0, 0.42, 0.3, 0.41, GRILLE], [0, 0.47, 0.59, 0.84, GRILLE], [0.5, 1.2, 0.64, 0.86, clear], [0, 1.2, 0.875, 0.965, BLUE]],
    wrap: [[0.3, 0.68, 0.86, clear], [0.46, 0.885, 0.965, BLUE]],
  },
  rear: {
    r: 0.16, bow: 0.04, taper: [0.5, 0.03], bumper: [0.24, 0.52, 0.025], rake: 0.03,
    patches: [[0, 0.62, 0.98, 1.2, gloss], [0, 0.32, 0.6, 0.76, STUFF.shade], [0.74, 1.2, 0.98, 1.2, BLUE]],
    wrap: [[0.5, 0.98, 1.2, BLUE]],
  },
  glass: [-2.56, -1.94, 2.6, 2.78], bend: [0.24, 0.03], roof: 2.55, top: { x: 0.9, crown: 0.05, r: 0.13 }, bulge: 0.012, lid: gloss, back: FLAG,
  windows: [front, [-1.42, -1.42, 0, 0], ...rear], windowsR: [front, [DOOR.z0, DOOR.z0, DOOR.z1, DOOR.z1], [-0.26, -0.26, 0, 0], ...rear], pillar: 'seal', posts: [paint, paint],
  trim: 0.29, arch: null, archGap: 0.065, hole: [DOOR.z0, DOOR.z1, DOOR.y0], doors: [], handles: [{ z: -1.62, y: 1.02, stuff: black }], fuel: [2.35, 0.72],
};
/** The minibus of Biga's town council: sloping screen over a black panel, three round lamps a side, blue blocks, the flag behind. */
export function city(level: Level): CarModel {
  const spec = SPECS.belediye;
  const b = buildBody(spec, SHAPE, level);
  const { s, zf, zr, roofY, belt } = b;
  const signs: SignAt[] = [];
  const hero = level > 2;
  const soft = (r: number) => (level > 1 ? { round: r } : {});

  livery(b, signs);
  // Black panel under the windscreen with the town's name.
  const [z0, z1] = [-2.76, -2.6];
  const [y0, y1] = [belt(z0), belt(z1)];
  const up = Math.atan2(y1 - y0, z1 - z0);
  signs.push({ what: 'belediye', x: 0, y: (y0 + y1) / 2 + 0.035, z: (z0 + z1) / 2 - 0.075, ry: Math.PI, rx: up - Math.PI / 2, w: 1.3, h: 0.2167, far: true });
  signs.push({ what: 'belediye', x: 0, y: 1.09, z: zr(0, 1.09) + 0.005, ry: 0, w: 1.2, h: 0.2, far: true });
  // The flag over the whole rear window.
  const [yb, yt] = [belt(2.78) + 0.06, 2.55 - 0.05 - 0.13 - 0.045];
  signs.push({ what: 'bayrak', x: 0, y: (yb + yt) / 2, z: 2.745, ry: 0, rx: -Math.atan2(0.18, yt - yb), w: 1.44, h: 0.98, far: true });

  for (const m of [1, -1]) {
    // Three round lamps in a dark housing, stepping up round the corner.
    const at: [number, number, number][] = [[0.575, 0.725, 0.058], [0.705, 0.755, 0.058], [0.82, 0.785, 0.048]];
    const edge = b.x(-10, 0.75);
    for (const [x, y, r] of at) {
      const over = Math.max(0, x + r * 0.4 - edge);
      const z = zf(Math.min(x, edge), y) + 0.36 - Math.sqrt(0.36 * 0.36 - over * over) + over * 0.1;
      if (!level) continue;
      if (level > 1) {
        bowl(b, m * x, y, z + 0.045, r, r, 0.035, hero ? 24 : 12);
        s.ball(m * x, y, z + 0.008, r * 0.62, r * 0.62, 0.02, far, hero ? 20 : 9);
        s.add(new THREE.TorusGeometry(r, 0.006, 6, hero ? 28 : 14), chrome, move(m * x, y, z + 0.012));
      } else s.rod(m * x, y, z - 0.006, r, 0.03, 'z', far, 8);
    }
    // Fog lamps, below them the marks for prams and wheelchairs on the right.
    if (!level) {
      s.box(m * 0.7, 0.75, zf(0.62, 0.75) + 0.02, 0.32, 0.13, 0.08, far);
      s.box(m * 0.82, 0.74, zr(0.82, 0.74), 0.13, 0.3, 0.03, stop);
      continue;
    }
    const fz = zf(0.62, 0.4);
    s.rod(m * 0.62, 0.4, fz + 0.004, 0.047, 0.02, 'z', black, hero ? 22 : 10);
    s.rod(m * 0.62, 0.4, fz - 0.006, 0.036, 0.012, 'z', far, hero ? 20 : 8);
    s.rod(m * 0.51, 0.4, zf(0.51, 0.4) - 0.004, 0.03, 0.012, 'z', amber, hero ? 18 : 7);
    // Rear lamps: two round ones over each other, a small one under them.
    for (const [y, q, back] of [[0.86, red, stop], [0.72, red, stop], [0.6, orange, amber], [0.5, clear, geri]] as const) {
      const r = y > 0.65 ? 0.06 : 0.042;
      const z = zr(0.82, y);
      s.rod(m * 0.82, y, z + 0.002, r + 0.012, 0.012, 'z', black, hero ? 24 : 10);
      s.rod(m * 0.82, y, z + 0.01, r, 0.014, 'z', back, hero ? 24 : 9);
      if (level > 1) b.glass.add(new THREE.SphereGeometry(1, hero ? 20 : 10, hero ? 8 : 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(r, r, 0.022), q, move(m * 0.82, y, z + 0.017));
    }
    s.box(m * 0.6, 2.46, 2.575, 0.12, 0.03, 0.03, stop);
  }
  if (level > 1) badge(b, signs, -1, 'karsan', 0, 0.735, 0.13, 0.03), word(b, signs, 1, 'KARSAN', -0.5, 0.88, 0.042), word(b, signs, 1, 'JEST', 0.52, 0.88, 0.042);
  signs.push({ what: 'engelli', x: 0.76, y: 0.5, z: zf(0.7, 0.5) + 0.028, ry: Math.PI - 0.35, w: 0.3, h: 0.15 });

  if (level > 1) {
    // Broad silver bars over the grille.
    for (const [i, y] of [0.63, 0.7, 0.77, 0.83].entries()) {
      const half = 0.45 - (3 - i) * 0.012;
      s.sheet([y + 0.021, y + 0.008, y - 0.008].map((v, k) => Array.from({ length: hero ? 15 : 7 }, (_, j): P3 => {
        const x = lerp(half, -half, j / (hero ? 14 : 6));
        return [x, v, zf(x, y) - (k === 1 ? 0.014 : 0) + (k ? 0 : 0.012)];
      })).reverse(), () => STUFF.rim, undefined, { back: () => dark });
    }
    for (let i = 1; i < 4; i++) s.box(0, 0.3 + i * 0.027, zf(0, 0.36) + 0.02, 0.8, 0.007, 0.02, black);
    s.ribbon([[-0.42, 0.985, zf(0.42, 0.97) - 0.004], [0, 0.985, zf(0, 0.97) - 0.004], [0.42, 0.985, zf(0.42, 0.97) - 0.004]], [0, 0, -1], 0.006, dark);
  } else if (level) s.box(0, 0.71, zf(0, 0.71) - 0.006, 0.86, 0.02, 0.02, STUFF.rim);
  plate(s, signs, 0.5, zf(0, 0.5) - 0.01, -1, level);
  plate(s, signs, 0.68, zr(0, 0.68) + 0.01, 1, level);

  // Air conditioner on the roof, a hatch; on some the yellow sign at the front.
  const air: Stuff = { color: '#e4e6e4', rough: 0.45 };
  s.box(0, roofY(0.9) + 0.08, 1.05, 1.36, 0.2, 1.5, air, soft(0.07));
  s.box(0, roofY(0.9) + 0.13, 0.2, 1.1, 0.1, 0.5, air, soft(0.05));
  if (level > 1) for (let i = 0; i < 12; i++) for (const m of [1, -1]) s.box(m * 0.32, roofY(0.9) + 0.184, 0.5 + i * 0.1, 0.42, 0.006, 0.03, dash);
  s.only = 2 | 8;
  s.box(0, roofY(-1.75) + 0.05, -1.7, 0.62, 0.15, 0.13, { color: '#f7cf1d', rough: 0.35, light: 'ic' }, soft(0.03));
  s.only = 0;

  if (level) {
    for (const m of [1, -1]) {
      // Mirrors hang from arms at the posts.
      const [x, z] = [1.02, -2.2];
      s.pipe([[m * 0.97, 1.92, z + 0.12], [m * 1.12, 1.93, z - 0.02], [m * 1.17, 1.86, z - 0.04]], 0.017, black, level > 1 ? 7 : 4);
      s.box(m * (x + 0.17), 1.68, z - 0.04, 0.2, 0.38, 0.11, black, soft(0.045));
      if (level > 1) s.box(m * (x + 0.17), 1.7, z + 0.018, 0.165, 0.28, 0.006, MIRROR), s.box(m * (x + 0.17), 1.53, z + 0.018, 0.16, 0.05, 0.006, MIRROR);
      s.ball(m * (b.x(-1.4, 1.1) + 0.004), 1.1, m > 0 ? -1.5 : -1.36, 0.02, 0.03, 0.045, amber, level > 1 ? 12 : 6);
    }
  }
  if (level > 1) {
    s.room = 'oda';
    doors(b);
    inside(b);
    cockpit(b, signs);
    s.room = false;
    // Wipers, parked across the foot of the screen.
    for (const [x, d] of [[-0.62, 1], [0.6, -1]] as const) {
      s.pipe([[x, 1.27, -2.66], [x + d * 0.24, 1.36, -2.73], [x + d * 0.52, 1.42, -2.71]], 0.009, black, 6);
      s.pipe([[x + d * 0.08, 1.33, -2.7], [x + d * 0.74, 1.4, -2.72]], 0.007, dark, 5);
    }
    // Sliding panes above the seats.
    for (const m of [1, -1]) for (const p of m > 0 ? [rear[0]!] : [[-1.42, -1.42, 0, 0] as Pane, rear[0]!]) {
      const X = (y: number) => m * (b.wall(0, y) + 0.004);
      s.ribbon([[X(1.98), 1.98, p[0]], [X(1.98), 1.98, p[2]]], [m, 0, 0], 0.02, seal);
      s.ribbon([[X(1.98), 1.98, (p[0] + p[2]) / 2], [X(2.15), 2.15, (p[0] + p[2]) / 2], [X(2.28), 2.28, (p[0] + p[2]) / 2]], [m, 0, 0], 0.02, seal);
    }
    // Flap of the engine at the side.
    for (const m of [1, -1]) b.sideGap(m, [[-2.3, 1.2], [-2.3, 0.86], [-1.5, 0.86], [-1.5, 1.2]]);
    b.sideGap(-1, [[1.0, 0.42], [1.0, 0.95], [0.2, 0.95], [0.2, 0.42]], true);
    s.rod(-0.6, 0.25, 2.78, 0.035, 0.2, 'z', steel, hero ? 18 : 8);
  }
  return {
    body: s.build(level ? openness([s], [spec.width / 2, spec.height, spec.length / 2]) : undefined), glass: level > 1 ? b.glass.build() : null, signs,
    wheels: [-spec.a, spec.b].flatMap((z) => [-1, 1].map((m) => ({ x: (m * spec.track) / 2, z, r: spec.wheel, w: 0.22, front: z < 0, style: 'kapak' as const }))),
  };
}

/** Blue blocks and slanted stripes along the side, the round emblem, the name of the cooperative. */
function livery(b: Body, signs: SignAt[]): void {
  const { s, level, x } = b;
  /** Corners: bottom front, bottom rear, top front, top rear (z), bottom and top height; the top edge may climb to `y2`. */
  const block = (m: number, a: number, c: number, d: number, e: number, y0: number, y1: number, y2 = y1) => {
    if (!level) {
      if (y1 - y0 > 0.1) s.box(m * (x(0, y0) + 0.001), (y0 + y1) / 2, (a + c) / 2, 0.008, y1 - y0, c - a, BLUE);
      return;
    }
    const [nz, ny] = level > 2 ? [Math.max(2, Math.ceil((c - a) / 0.1)), 6] : level > 1 ? [Math.max(1, Math.ceil((c - a) / 0.35)), 2] : [1, 1];
    // Not over a wheel arch.
    const lift = (z: number, y: number) => {
      const R = b.spec.wheel + 0.1;
      const h = Math.abs(z - b.spec.b) < R ? b.spec.wheel + Math.sqrt(R * R - (z - b.spec.b) ** 2) : 0;
      return Math.max(y, h);
    };
    const rows = Array.from({ length: nz + 1 }, (_, i) => {
      const row = Array.from({ length: ny + 1 }, (_, j): P3 => {
        const [u, v] = [i / nz, j / ny];
        const z = lerp(lerp(a, c, u), lerp(d, e, u), v);
        const y = lift(z, lerp(y0, lerp(y1, y2, u), v));
        return [m * (x(z, y) + 0.0025), y, z];
      });
      return m > 0 ? row : row.reverse();
    });
    s.sheet(rows, () => BLUE);
  };
  for (const m of [1, -1]) {
    // The band from under the windscreen, climbing to the mirror.
    if (level) {
      const rise = Array.from({ length: level > 1 ? 9 : 3 }, (_, i, ): P3[] => {
        const u = i / (level > 1 ? 8 : 2);
        const z = lerp(-2.42, -2.12, u);
        const row = [lerp(0.885, 1.2, u ** 1.6), lerp(0.965, 1.222, u ** 0.7)].map((y): P3 => [m * (x(z, y) + 0.0025), y, z]);
        return m > 0 ? row : row.reverse();
      });
      s.sheet(rise, () => BLUE);
    }
    const start = m > 0 ? -0.3 : -1.22;
    block(m, start, 1.12, start + 0.08, 1.2, 1.02, 1.2);
    block(m, start + 0.02, 0.98, start + 0.02, 1.1, 0.3, m > 0 ? 0.52 : 0.4, 0.62);
    block(m, 0.86, 1.05, 0.93, 1.12, 0.68, 0.95);
    block(m, 1.18, 1.44, 1.3, 1.56, 0.66, 1.2);
    block(m, 1.56, 2.5, 1.68, 2.5, 0.98, 1.2);
    signs.push({ what: 'arma', x: m * (x(0, 0.76) + 0.006), y: 0.79, z: m > 0 ? 0.36 : -0.82, ry: (m * Math.PI) / 2, w: 0.42, h: 0.42, far: true });
    signs.push({ what: 'sehir', x: m * (x(-1.9, 1.1) + 0.006), y: 1.1, z: -1.8, ry: (m * Math.PI) / 2, w: 0.56, h: 0.0933 });
  }
}

/** Two leaves with glass down to the foot; they swing outwards from both edges. */
function doors(b: Body): void {
  const { s, glass } = b;
  const w = (DOOR.z1 - DOOR.z0) / 2;
  const ys = [DOOR.y0 + 0.012, 0.36, 0.42, 1.02, 1.1, 1.225, 1.26, 1.6, 2.0, 2.12, DOOR.y1 - 0.01];
  const hinge = 1.0;
  for (const k of [0, 1]) {
    const z0 = DOOR.z0 + k * w + 0.004;
    const zs = [z0, z0 + 0.04, z0 + w - 0.048, z0 + w - 0.008];
    s.motion = { do: 'kapi', at: k ? [hinge, -1, DOOR.z1] : [hinge, 1, DOOR.z0] };
    s.sheet(
      zs.map((z) => ys.map((y): P3 => [b.wall(z, y) - 0.006, y, z])),
      (i, j) => (i !== 1 ? gloss : j === 2 || (j >= 4 && j <= 8) ? STUFF.glass : j === 0 || j === 1 ? BLUE : gloss),
      (q) => (q === STUFF.glass ? glass : s),
      { back: (_, __, q) => (q === STUFF.glass ? null : dash) },
    );
    const hx = b.wall(0, 1.1) - 0.07;
    const zc = k ? z0 + 0.07 : z0 + w - 0.075;
    s.pipe([[hx + 0.03, 0.8, zc], [hx - 0.03, 0.86, zc], [hx - 0.03, 1.5, zc], [hx + 0.0, 1.56, zc]], 0.014, YELLOW, 8);
    s.box(b.wall(z0, 1.06) + 0.004, 1.06, k ? z0 + 0.05 : z0 + w - 0.055, 0.012, 0.05, 0.03, steel, { round: 0.005 });
  }
  s.motion = null;
  glass.motion = null;
  const zc = (DOOR.z0 + DOOR.z1) / 2;
  const l = DOOR.z1 - DOOR.z0;
  s.box(0.88, 0.3, zc, 0.3, 0.03, l, dash);
  s.box(1.02, 0.317, zc, 0.03, 0.006, l - 0.04, YELLOW);
  s.box(0.73, 0.37, zc, 0.02, 0.14, l, dash);
  s.box(0.735, 0.442, zc, 0.03, 0.006, l - 0.04, YELLOW);
  s.box(0.718, 0.4, zc, 0.008, 0.02, l * 0.8, { color: '#dff0ff', rough: 0.4, light: 'ic' });
  for (const z of [DOOR.z0 - 0.02, DOOR.z1 + 0.02]) s.box(0.87, 0.78, z, 0.28, 0.96, 0.03, STUFF.lining);
}

function inside(b: Body): void {
  const { s, level } = b;
  const hero = level > 2;
  const n = hero ? 10 : 6;
  const floor: Stuff = { color: '#5d6063', rough: 0.85 };
  s.box(0, FLOOR - 0.02, 0.45, 1.36, 0.04, 4.6, floor);
  s.box(-0.8, FLOOR - 0.022, -0.03, 0.28, 0.04, 2.76, floor);
  if (hero) for (let i = 0; i < 60; i++) s.box(-0.1 + ((i * 37) % 100) / 100 - 0.4, FLOOR + 0.0015, -1.6 + ((i * 61) % 100) / 27, 0.012, 0.002, 0.008, { color: i % 2 ? '#7d8286' : '#3f4245', rough: 0.9 });
  s.box(0.8, FLOOR - 0.022, 0.5, 0.28, 0.04, 1.7, floor);
  const place = (x: number, y: number, z: number, w = 0.42) => {
    seat(s, x, y, z, { w, back: 0.62, stuff: CLOTH, plain: true });
    s.box(x, (FLOOR + y - 0.16) / 2, z, 0.05, y - 0.16 - FLOOR, 0.05, steel);
    // A yellow handle over every backrest.
    if (hero) s.pipe([[x - w * 0.36, y + 0.5, z + 0.37], [x - w * 0.34, y + 0.68, z + 0.42], [x + w * 0.34, y + 0.68, z + 0.42], [x + w * 0.36, y + 0.5, z + 0.37]], 0.013, YELLOW, n);
  };
  for (const [x, y, z] of SPECS.belediye.seats.slice(1)) place(x, y, z, z > 2 ? 0.44 : 0.42);
  s.box(0, FLOOR + 0.2, 2.22, 1.86, 0.44, 0.4, STUFF.lining);
  // Grab rails: along the ceiling on both sides of the aisle, posts at the door and between the seats.
  for (const x of [0.02, 0.46]) {
    s.pipe([[x, 2.3, -1.5], [x, 2.28, 1.95]], 0.015, YELLOW, n);
    if (hero) for (let z = -1.2; z < 1.9; z += 0.62) {
      s.motion = { do: 'salla', at: [x, 2.28, z], much: 0.7 };
      s.box(x, 2.2, z, 0.006, 0.15, 0.026, black);
      s.pipe([[x, 2.13, z - 0.045], [x, 2.05, z - 0.055], [x, 2.05, z + 0.055], [x, 2.13, z + 0.045], [x, 2.13, z - 0.045]], 0.007, { color: '#e8e5da', rough: 0.5 }, 5);
      s.motion = null;
    }
  }
  for (const [x, z] of [[0.5, -1.45], [0.5, -0.33], [0.02, -1.22], [0.02, 0.38], [0.46, 0.68], [0.02, 1.5]] as const) s.pipe([[x, FLOOR, z], [x, 2.29, z]], 0.017, YELLOW, n);
  s.pipe([[0.5, 1.2, -0.33], [0.94, 1.2, -0.33]], 0.015, YELLOW, n);
  s.pipe([[0.5, 1.2, -1.45], [0.94, 1.2, -1.45]], 0.015, YELLOW, n);
  // A red stop button on the posts.
  for (const [x, z] of [[0.5, -0.33], [0.02, 0.38], [0.46, 0.68]] as const) {
    s.box(x, 1.42, z + 0.022, 0.05, 0.085, 0.03, YELLOW, { round: 0.01 });
    s.rod(x, 1.425, z + 0.04, 0.016, 0.01, 'z', { color: '#d6201c', rough: 0.3, light: 'ic' }, 14);
  }
  for (const m of [1, -1]) s.box(m * 0.6, 2.44, 0.3, 0.07, 0.015, 3.6, { color: '#fff4dc', rough: 0.5, light: 'ic' });
  for (const m of [1, -1]) if (hero) for (let i = 0; i < 7; i++) s.rod(m * 0.74, 2.4, -0.9 + i * 0.45, 0.026, 0.012, 'y', black, 12);
}

/** The driver, his till and his mirror; the card with the line on the right behind the windscreen. */
function cockpit(b: Body, signs: SignAt[]): void {
  const { s, level } = b;
  const hero = level > 2;
  const [dx, sy, sz] = SPECS.belediye.seats[0]!;
  const face: Stuff = { color: '#3a3d41', rough: 0.8 };
  s.box(-0.5, FLOOR + 0.06, -1.95, 0.95, 0.12, 1.15, dash);
  seat(s, dx, sy, sz, { w: 0.48, stuff: { color: '#2b2e33', rough: 0.95 }, plain: false, ...(hero ? { seams: { color: '#8a8f96', rough: 0.9 } } : {}) });
  s.box(dx, FLOOR + 0.25, sz, 0.3, 0.26, 0.34, dark);
  const top = 1.24;
  s.prism([[-2.56, top - 0.05], [-2.3, top + 0.02], [-2.2, top - 0.02], [-2.16, top - 0.14], [-2.26, top - 0.5], [-2.5, top - 0.55]], -0.96, 0.96, face);
  s.box(dx, top + 0.04, -2.26, 0.44, 0.1, 0.18, face, { round: 0.035 });
  for (const m of [-1, 0, 1]) {
    const r = m ? 0.05 : 0.03;
    s.rod(dx + m * 0.12, top + 0.035, -2.168, r, 0.006, 'z', { color: '#dfe6ea', rough: 0.4, light: 'ic' }, hero ? 24 : 12);
    s.rod(dx + m * 0.12, top + 0.035, -2.165, r * 0.9, 0.006, 'z', dark, hero ? 24 : 12);
    s.box(dx + m * 0.12 + 0.01, top + 0.045, -2.16, 0.004, 0.034, 0.003, { color: '#ff5a36', rough: 0.5, light: 'ic' }, { rz: -0.4 - m });
  }
  steeringWheel(s, dx, sy + 0.34, sz - 0.48, 0.2, -0.85, black, hero ? 40 : 20);
  s.pipe([[dx, sy + 0.32, sz - 0.51], [dx, FLOOR + 0.12, -2.3]], 0.03, black, 7);
  // Till with coins, card reader with a green light, radio.
  s.box(-0.08, top - 0.03, -2.02, 0.26, 0.1, 0.2, dash, { round: 0.02 });
  if (hero) for (let i = 0; i < 5; i++) s.rod(-0.16 + i * 0.04, top + 0.026, -2.02, 0.016, 0.03 + (i % 3) * 0.012, 'y', { color: i % 2 ? '#d8b24a' : '#c9cdd0', rough: 0.3, metal: 0.8 }, 12);
  s.box(0.36, 1.32, -1.5, 0.15, 0.24, 0.07, { color: '#1a4f9c', rough: 0.4 }, { round: 0.02 });
  s.box(0.36, 1.36, -1.462, 0.1, 0.07, 0.006, { color: '#7df0a0', rough: 0.2, light: 'ic' });
  s.box(0.02, top - 0.1, -2.165, 0.2, 0.06, 0.016, gloss);
  s.box(0.02, top - 0.1, -2.155, 0.13, 0.03, 0.01, { color: '#57c8e0', rough: 0.3, light: 'ic' });
  // Low wall behind the driver with a pane on it.
  s.box(-0.5, FLOOR + 0.42, sz + 0.5, 0.92, 0.84, 0.03, STUFF.lining);
  s.pipe([[-0.06, FLOOR, sz + 0.5], [-0.06, 2.29, sz + 0.5]], 0.017, YELLOW, 8);
  // The card, leaning against the glass: same slope as the windscreen.
  const up = Math.atan2(2.3 - 1.26, 0.62);
  const [cy, cz] = [1.5, -2.47];
  s.box(0.42, cy, cz, 0.42, 0.01, 0.3, { color: '#f3f1e8', rough: 0.6 }, { rx: -up });
  signs.push({ what: 'hat', x: 0.42, y: cy + 0.006 * Math.cos(up) + 0.002, z: cz - 0.009, ry: Math.PI, rx: up - Math.PI / 2, w: 0.4, h: 0.28 });
  s.box(0, 2.24, -2.02, 0.36, 0.1, 0.03, black, { round: 0.02 });
  s.box(0, 2.24, -2.003, 0.33, 0.08, 0.004, MIRROR);
  bead(b, 0, 2.19, -2.02, 0.034);
}
const move = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
