import * as THREE from 'three';
import { STUFF, type Stuff } from '../shell';
import { BUS_SEAT, SPECS } from '../../specs';
import { bead, bowl } from './cars';
import { GRILLE, buildBody, seat, steeringWheel, type Body, type Level, type P3, type Pane, type Shape } from './body';
import { openness } from './open';
import { word } from './marks';
import type { CarModel, SignAt } from './model';

const { black, stop, geri, amber, seal, chrome, steel, paint, trim, dark } = STUFF;
const DOOR = { z0: -3.3, z1: -2.5, y0: 0.5, y1: 2.34 };
const rest: Pane[] = [[-2.38, -2.38, -1.2, -1.2], [-1.08, -1.08, 0.1, 0.1], [0.22, 0.22, 1.4, 1.4], [1.52, 1.52, 2.7, 2.7], [2.82, 2.82, 3.4, 3.38]];
const SHAPE: Shape = {
  belt: [[-3.56, 1.16], [-3.54, 1.22], [-3.45, 1.28], [-3.34, 1.36], [-3.2, 1.41], [-2.9, 1.42], [3.62, 1.42]],
  sill: 0.42, round: 0.04, side: [[0, 0.04], [0.06, 0.008], [0.5, 0], [0.8, 0.004], [1, 0.016]],
  front: {
    r: 0.24, bow: 0.1, taper: [0.5, 0.03], bumper: [0.42, 0.66, 0.045], rake: 0.05,
    patches: [
      [0, 1.1, 0.42, 0.5, black], [0, 0.42, 0.7, 0.86, GRILLE], [0.5, 0.86, 0.7, 0.9, black], [0, 1.2, 1.0, 1.12, trim], [0, 1.2, 1.145, 1.165, trim],
    ],
    wrap: [[0.12, 0.74, 0.86, amber], [0.5, 1.0, 1.12, trim], [0.5, 1.145, 1.165, trim]],
  },
  rear: {
    r: 0.14, bow: 0.03, taper: [0.5, 0.02], bumper: [0.42, 0.64, 0.045], rake: 0.01,
    patches: [[0, 1.1, 0.42, 0.5, black], [0, 1.2, 1.0, 1.12, trim], [0, 0.34, 0.72, 0.88, STUFF.shade], [0.8, 0.97, 0.68, 0.98, black]],
    wrap: [[0.5, 1.0, 1.12, trim], [0.5, 1.145, 1.165, trim]],
  },
  glass: [-3.44, -3.35, 3.54, 3.6], bend: [0.17, 0.03], roof: 2.78, top: { x: 0.97, crown: 0.06, r: 0.15 }, bulge: 0.014,
  windows: [[-3.24, -3.22, -2.5, -2.5], ...rest], windowsR: [[DOOR.z0, DOOR.z0, DOOR.z1, DOOR.z1], ...rest], pillar: 'seal',
  trim: 0.5, arch: black, archGap: 0.08,
  bands: [[-3.2, 3.2, 1.0, 1.12, trim], [-3.2, 3.2, 1.145, 1.165, trim]],
  hole: [DOOR.z0, DOOR.z1, DOOR.y0], doors: [], handles: [], fuel: [2.5, 0.8], boot: 'kapak',
};
const FLOOR = 0.84;
const CLARET: Stuff = { color: '#7d1f2b', rough: 0.95 };
const GOLD: Stuff = { color: '#d9a53a', rough: 0.7 };
const SEAT: Stuff = { color: '#34507e', rough: 0.95 };
const WOOD: Stuff = { color: '#a37b4d', rough: 0.9 };

/** The village bus: a white midibus with a folding door, curtains, a board with the village and half a farm on the roof. */
export function bus(level: Level): CarModel {
  const spec = SPECS.otobus;
  const b = buildBody(spec, SHAPE, level);
  const signs: SignAt[] = [];
  const { s, zf, zr } = b;
  const round = (r: number) => (level > 1 ? { round: r } : {});

  for (const m of [1, -1]) {
    // Round twin lamps in a black frame, stacked round ones behind.
    for (const [x, r] of [[0.6, 0.062], [0.75, 0.062]] as const) {
      const z = zf(x, 0.8);
      if (level < 2) s.rod(m * x, 0.8, z - 0.004, r, 0.02, 'z', STUFF.far, level ? 8 : 5);
      else {
        bowl(b, m * x, 0.8, z + 0.03, r, r, 0.034, level > 2 ? 24 : 12);
        s.ball(m * x, 0.8, z + 0.006, r * 0.34, r * 0.34, 0.016, STUFF.far, level > 2 ? 16 : 8);
        dome(b.glass, m * x, 0.8, z - 0.006, r, -0.016, STUFF.clear, level);
        s.add(new THREE.TorusGeometry(r * 1.06, 0.007, 6, level > 2 ? 28 : 14), chrome, new THREE.Matrix4().makeTranslation(m * x, 0.8, z - 0.006));
      }
    }
    for (const [y, q, lens] of [[0.92, stop, STUFF.red], [0.83, amber, STUFF.orange], [0.74, geri, STUFF.clear]] as const) {
      const z = zr(0.885, y);
      s.rod(m * 0.885, y, z + 0.008, 0.037, 0.02, 'z', q, level > 1 ? 18 : level ? 8 : 4);
      if (level > 1) dome(b.glass, m * 0.885, y, z + 0.018, 0.039, 0.016, lens, level);
    }
    if (level) s.box(m * 0.62, 0.56, zf(0.62, 0.56) - 0.003, 0.2, 0.08, 0.02, STUFF.lens, round(0.01));
    // Marker lamps on the roof edge.
    s.box(m * 0.72, 2.7, -3.31, 0.09, 0.04, 0.06, STUFF.far);
    s.box(m * 0.72, 2.66, 3.6, 0.09, 0.04, 0.04, stop);
    if (level) s.box(m * 0.88, 0.32, spec.b + 0.6, 0.3, 0.34, 0.015, black);
  }
  for (const [f, y] of [[-1, 0.57], [1, 0.8]] as const) {
    const z = (f < 0 ? zf(0, y) : zr(0, y)) + f * 0.008;
    s.box(0, y, z, 0.52, 0.115, 0.014, STUFF.plate);
    signs.push({ what: 'plaka', x: 0, y, z: z + f * 0.0085, ry: f < 0 ? Math.PI : 0, w: 0.51, h: 0.107 });
  }

  // Destination board over the windscreen, a small one beside the door and one behind.
  const by = 2.49;
  const bz = -3.5;
  s.box(0, by, bz + 0.05, 1.5, 0.25, 0.16, black, round(0.03));
  s.box(0, by, bz - 0.032, 1.42, 0.185, 0.01, level ? dark : { color: '#c96f12', rough: 0.6, light: 'ic' });
  signs.push({ what: 'hedef', x: 0, y: by, z: bz - 0.0385, ry: Math.PI, w: 1.4, h: 0.175 });
  signs.push({ what: 'hedef', x: b.x(-1.8, 1.3) - 0.032, y: 1.58, z: -1.78, ry: Math.PI / 2, rx: 0, w: 0.88, h: 0.11 });
  signs.push({ what: 'soz', x: -0.2, y: 2.3, z: 3.615, ry: 0, w: 1.24, h: 0.155 });
  signs.push({ what: 'koop', x: 0, y: 1.22, z: zr(0, 1.22) + 0.006, ry: 0, w: 1.0, h: 0.125 });
  for (const m of [1, -1]) signs.push({ what: 'koop', x: m * (b.x(0.8, 0.84) + 0.004), y: 0.86, z: 0.73, ry: (m * Math.PI) / 2, w: 1.04, h: 0.13 });

  if (level > 1) word(b, signs, -1, 'ISUZU', 0, 0.935, 0.05), word(b, signs, 1, 'ISUZU', -0.56, 0.93, 0.05);

  roof(b);
  if (level) {
    // Mirrors on long arms, like ears.
    for (const m of [1, -1]) {
      s.pipe([[m * 0.86, 2.5, -3.34], [m * 1.12, 2.46, -3.56], [m * 1.2, 2.3, -3.58]], 0.016, black, 5);
      s.box(m * 1.2, 2.1, -3.57, 0.2, 0.4, 0.1, black, round(0.04));
      s.box(m * 1.2, 2.1, -3.518, 0.165, 0.34, 0.006, { color: '#9fb0ba', rough: 0.04, metal: 0.95 });
    }
    // Ladder to the roof.
    const lz = 3.72;
    for (const x of [0.5, 0.82]) s.pipe([[x, 0.75, lz], [x, 2.62, lz], [x, 2.9, 3.4]], 0.016, steel, 5);
    for (let y = 0.86; y < 2.7; y += 0.29) s.pipe([[0.5, y, lz], [0.82, y, lz]], 0.012, steel, 4);
  }
  if (level > 1) {
    s.room = 'oda';
    door(b);
    inside(b);
    curtains(b);
    dash(b, signs);
    s.room = false;
    for (let i = 0; i < 5; i++) s.box(0, 0.72 + i * 0.03, zf(0, 0.78) - 0.012, 0.82, 0.01, 0.02, i % 2 ? steel : STUFF.dash);
    for (const x of [-0.7, 0.08]) s.pipe([[x, 1.3, -3.6], [x + 0.1, 1.36, -3.635], [x + 0.62, 1.52, -3.56]], 0.01, black, 4);
    for (const m of [1, -1])
      for (const p of rest.slice(0, 4)) {
        // Sliding panes: a bar across and one down the middle.
        const X = (y: number) => wall(b, y) + 0.004;
        s.ribbon([[m * X(2.1), 2.1, p[0]], [m * X(2.1), 2.1, p[2]]], [m, 0, 0], 0.022, seal);
        s.ribbon([[m * X(2.1), 2.1, (p[0] + p[2]) / 2], [m * X(2.33), 2.33, (p[0] + p[2]) / 2]], [m, 0, 0], 0.022, seal);
      }
    // Flaps of the luggage hold, filler cap, exhaust.
    for (const m of [1, -1]) for (const [z0, z1] of [[-1.28, 0.02], [0.08, 1.38]] as const) {
      const y0 = 0.53;
      const y1 = 0.96;
      const X = (y: number) => m * (b.x(0, y) + 0.003);
      s.ribbon([[X(y0), y0, z0], [X(y0), y0, z1]], [m, 0, 0], 0.01, seal);
      s.ribbon([[X(y1), y1, z0], [X(y1), y1, z1]], [m, 0, 0], 0.01, seal);
      for (const z of [z0, z1]) s.ribbon([[X(y0), y0, z], [X(0.75), 0.75, z], [X(y1), y1, z]], [m, 0, 0], 0.01, seal);
      s.box(X(0.6), 0.6, (z0 + z1) / 2, 0.02, 0.03, 0.1, chrome);
    }
    s.rod(-0.7, 0.36, 3.55, 0.045, 0.3, 'z', steel, 10);
  }
  return {
    body: s.build(level ? openness([s], [spec.width / 2, spec.height, spec.length / 2]) : undefined), glass: level > 1 ? b.glass.build() : null, signs,
    wheels: [-spec.a, spec.b].flatMap((z) => [-1, 1].map((m) => ({ x: (m * spec.track) / 2, z, r: spec.wheel, w: z < 0 ? 0.26 : 0.34, front: z < 0, style: 'sac' as const }))),
  };
}

/** Outer face of the side at a height, over the window line too. */
function wall(b: Body, y: number): number {
  const top = 1.416;
  if (y <= 1.38) return b.x(0, y);
  const eave = SHAPE.roof - SHAPE.top.crown - SHAPE.top.r;
  const t = Math.min(1, Math.max(0, (y - top) / (eave - top)));
  const foot = b.x(0, 1.38) - SHAPE.round - 0.008;
  return foot + (SHAPE.top.x - foot) * t + SHAPE.bulge! * Math.sin(t * Math.PI);
}

function door(b: Body): void {
  const { s, glass } = b;
  const w = (DOOR.z1 - DOOR.z0) / 2;
  const ys = [DOOR.y0 + 0.012, 0.6, 0.66, 1.2, 1.26, 1.38, 1.42, 1.8, 2.2, 2.26, DOOR.y1 - 0.01];
  const hinge = 1.09;
  for (const k of [0, 1]) {
    const z0 = DOOR.z0 + k * w + 0.004;
    const zs = [z0, z0 + 0.045, z0 + w - 0.053, z0 + w - 0.008];
    s.motion = k ? { do: 'kanat', at: [hinge, w, DOOR.z0] } : { do: 'kapi', at: [hinge, 0, DOOR.z0] };
    s.sheet(
      zs.map((z) => ys.map((y): P3 => [wall(b, y) - 0.006, y, z])),
      (i, j) => (i === 1 && (j === 2 || (j >= 4 && j <= 8)) ? STUFF.glass : i === 1 ? paint : seal),
      (q) => (q === STUFF.glass ? glass : s),
      { back: (_, __, q) => (q === STUFF.glass ? null : STUFF.dash) },
    );
    const hx = wall(b, 1.3) - 0.075;
    if (k) s.pipe([[hx + 0.03, 1.0, z0 + 0.07], [hx - 0.02, 1.05, z0 + 0.07], [hx - 0.04, 1.65, z0 + 0.07], [hx - 0.01, 1.7, z0 + 0.07]], 0.013, GOLD, 5);
  }
  s.motion = null;
  glass.motion = null;
  // Steps, lit from below at night.
  const zc = (DOOR.z0 + DOOR.z1) / 2;
  const lw = DOOR.z1 - DOOR.z0;
  s.box(0.82, 0.48, zc, 0.52, 0.04, lw, STUFF.dash);
  s.box(0.56, 0.62, zc, 0.03, 0.28, lw, STUFF.dash);
  s.box(0.44, 0.75, zc, 0.24, 0.02, lw, STUFF.dash);
  s.box(0.33, 0.8, zc, 0.03, 0.1, lw, STUFF.dash);
  for (const [x, y] of [[1.06, 0.502], [0.545, 0.762]] as const) s.box(x, y, zc, 0.03, 0.006, lw - 0.03, GOLD);
  s.box(0.57, 0.71, zc, 0.012, 0.02, lw * 0.8, { color: '#5aa2ff', rough: 0.4, light: 'ic' });
  for (const z of [DOOR.z0 - 0.02, DOOR.z1 + 0.02]) s.box(0.78, 0.92, z, 0.6, 0.9, 0.03, STUFF.dash);
}

function inside(b: Body): void {
  const { s } = b;
  const floor: Stuff = { color: '#4b4a47', rough: 0.9 };
  s.box(0, FLOOR - 0.02, (DOOR.z1 + 3.5) / 2, 2.0, 0.04, 3.5 - DOOR.z1, floor);
  s.box(-0.36, FLOOR - 0.02, -3.0, 1.34, 0.04, 1.0, floor);
  // The runner: a village rug down the aisle.
  const len = 4.6;
  s.box(0.2, FLOOR + 0.006, 0.0, 0.42, 0.012, len, { color: '#8c2b2f', rough: 1 });
  if (b.level > 2) for (let i = 0; i < 24; i++) s.box(0.2, FLOOR + 0.013, -len / 2 + 0.1 + i * 0.19, i % 2 ? 0.34 : 0.22, 0.004, 0.05, i % 3 ? { color: '#d9c08a', rough: 1 } : { color: '#27406b', rough: 1 });
  const one = (x: number, z: number, w = 0.41) => {
    seat(s, x, BUS_SEAT.y, z, { w, back: 0.66, stuff: SEAT, plain: true });
    // Lace over the headrest.
    s.prism([[z + 0.262, BUS_SEAT.y + 0.45], [z + 0.29, BUS_SEAT.y + 0.44], [z + 0.352, BUS_SEAT.y + 0.7], [z + 0.33, BUS_SEAT.y + 0.7], [z + 0.3, BUS_SEAT.y + 0.655]], x - w * 0.42, x + w * 0.42, { color: '#ece8dc', rough: 1 });
  };
  for (const z of BUS_SEAT.rows) {
    for (const x of BUS_SEAT.x) one(x, z);
    for (const x of [-0.6, 0.8]) s.box(x, FLOOR + 0.13, z + 0.02, x < 0 ? 0.6 : 0.3, 0.26, 0.3, dark);
    s.pipe([[-0.16, BUS_SEAT.y + 0.52, z + 0.36], [-0.13, BUS_SEAT.y + 0.68, z + 0.38], [-0.24, BUS_SEAT.y + 0.72, z + 0.39]], 0.013, GOLD, 5);
  }
  for (let i = 0; i < 5; i++) one(-0.84 + i * 0.42, BUS_SEAT.back);
  s.box(0, FLOOR + 0.13, BUS_SEAT.back + 0.05, 1.95, 0.26, 0.4, dark);
  // Rails under the ceiling with straps that swing, poles at the door.
  for (const x of [-0.12, 0.5]) {
    s.pipe([[x, 2.5, -2.3], [x, 2.5, 2.9]], 0.014, GOLD, 5);
    if (b.level > 2) for (let z = -1.9; z < 2.8; z += 0.83) {
      s.motion = { do: 'salla', at: [x, 2.5, z], much: 0.6 };
      s.box(x, 2.42, z, 0.012, 0.15, 0.028, black);
      s.pipe([[x, 2.35, z - 0.045], [x, 2.27, z - 0.05], [x, 2.27, z + 0.05], [x, 2.35, z + 0.045], [x, 2.35, z - 0.045]], 0.008, { color: '#e8e5da', rough: 0.6 }, 4);
      s.motion = null;
    }
  }
  s.pipe([[0.42, FLOOR, -2.44], [0.42, 2.55, -2.44]], 0.017, GOLD, 6);
  s.pipe([[1.0, 1.36, -2.44], [0.42, 1.36, -2.44]], 0.015, GOLD, 5);
  s.box(0.73, 1.1, -2.44, 0.56, 0.5, 0.02, STUFF.lining);
  // Blue light strips along the ceiling: every self-respecting village bus has them.
  for (const m of [1, -1]) s.box(m * 0.8, 2.6, 0.4, 0.03, 0.02, 6.2, { color: '#4a7dff', rough: 0.5, light: 'ic' });
  for (const z of [-1.6, 0.4, 2.4]) s.box(0.18, 2.69, z, 0.2, 0.02, 0.5, { color: '#fff0cf', rough: 0.5, light: 'ic' });
}

/** Pleated curtains at the edges of every window, and a fringed pelmet over the windscreen. */
function curtains(b: Body): void {
  const { s } = b;
  const drape = (m: number, z: number, w: number) => {
    const y0 = 2.36;
    s.motion = { do: 'salla', at: [m * 0.95, y0, z], much: 0.22 };
    const n = 6;
    const rows = Array.from({ length: n + 1 }, (_, i) => {
      const row = [1.5, 1.72, 2.1, y0].map((y, k): P3 => {
        // Tied together at a third of the height.
        const tie = k === 1 ? 0.6 : 1;
        return [m * (wall(b, y) - 0.05 - (i % 2 ? 0.035 : 0)), y, z + (i / n) * w * tie];
      });
      return m > 0 ? row : row.reverse();
    });
    s.sheet(rows, () => CLARET, undefined, { flip: w < 0, back: () => CLARET });
    s.box(m * (wall(b, 1.72) - 0.06), 1.72, z + w * 0.3, 0.05, 0.035, Math.abs(w) * 0.66, GOLD);
    s.motion = null;
  };
  for (const m of [1, -1]) {
    for (const p of rest) {
      drape(m, p[0] + 0.02, 0.17);
      if (p[2] - p[0] > 1) drape(m, p[2] - 0.02, -0.17);
    }
    s.pipe([[m * 0.94, 2.37, -2.4], [m * 0.94, 2.37, 3.4]], 0.007, GOLD, 4);
  }
  const n = 26;
  const X = (i: number) => -0.86 + (1.72 * i) / n;
  s.motion = { do: 'salla', at: [0, 2.42, -3.3], much: 0.12 };
  s.sheet([2.42, 2.36, 2.3].map((y, k) => Array.from({ length: n + 1 }, (_, i): P3 => [X(i), y - (k === 2 ? 0.02 * Math.sin((i / n) * Math.PI * 6) : 0), -3.32 + (i % 2 ? 0.014 : 0)])), () => CLARET, undefined, { back: () => CLARET });
  for (let i = 0; i <= n; i++) s.box(X(i), 2.265, -3.313, 0.014, 0.07, 0.008, GOLD);
  s.motion = null;
}

/** The driver's place: dashboard, big flat wheel, engine cover with a rug, and everything that nods. */
function dash(b: Body, signs: SignAt[]): void {
  const { s } = b;
  const [dx, sy, sz] = SPECS.otobus.seats[0]!;
  seat(s, dx, sy, sz, { w: 0.5, stuff: CLARET, back: 0.62 });
  s.box(dx, FLOOR + 0.15, sz, 0.34, 0.3, 0.34, dark);
  // Beads over the driver's seat.
  if (b.level > 2) for (let i = 0; i < 6; i++) for (let k = 0; k < 9; k++) s.box(dx - 0.15 + i * 0.06, sy + 0.02 + k * 0.06, sz + 0.195 + k * 0.0135, 0.034, 0.034, 0.014, WOOD, { rx: 0.22 });
  const top = 1.43;
  s.prism([[-3.46, 1.2], [-3.4, top - 0.06], [-3.12, top], [-3.0, top - 0.04], [-2.98, top - 0.14], [-3.06, top - 0.42], [-3.4, top - 0.44]], -1.02, 0.32, STUFF.dash);
  s.prism([[-3.46, 1.2], [-3.4, top - 0.06], [-3.3, top - 0.04], [-3.3, top - 0.4], [-3.4, top - 0.44]], 0.32, 1.0, STUFF.dash);
  s.box(dx, top + 0.045, -3.07, 0.5, 0.1, 0.16, STUFF.dash, { round: 0.03 });
  for (const m of [-1, 0, 1]) {
    s.rod(dx + m * 0.14, top + 0.045, -2.988, 0.05, 0.006, 'z', { color: '#dfe6ea', rough: 0.4, light: 'ic' }, 14);
    s.rod(dx + m * 0.14, top + 0.045, -2.985, 0.043, 0.006, 'z', dark, 14);
    s.box(dx + m * 0.14 + 0.01, top + 0.055, -2.98, 0.004, 0.034, 0.003, { color: '#ff5a36', rough: 0.5, light: 'ic' }, { rz: -0.4 - m });
  }
  s.box(0.02, top - 0.12, -2.985, 0.22, 0.08, 0.02, seal);
  s.box(0.02, top - 0.12, -2.973, 0.15, 0.036, 0.01, { color: '#57e0a0', rough: 0.3, light: 'ic' });
  for (let i = 0; i < 6; i++) s.rod(-0.34 + i * 0.045, top - 0.11, -2.98, 0.011, 0.02, 'z', i % 3 ? STUFF.lining : { color: '#d23a2a', rough: 0.4 }, 6);
  steeringWheel(s, dx, sy + 0.34, sz - 0.5, 0.235, -0.95, { color: '#d8d2c0', rough: 0.45 }, 24);
  s.pipe([[dx, sy + 0.32, sz - 0.53], [dx, FLOOR + 0.1, -3.12]], 0.032, black, 6);
  // Engine cover under a rug, long gear stick with a big knob.
  s.box(-0.06, FLOOR + 0.2, -2.72, 0.5, 0.42, 0.62, { color: '#7d3140', rough: 1 }, { round: 0.06 });
  for (let i = 0; i < 5; i++) s.box(-0.06, FLOOR + 0.412, -2.95 + i * 0.115, 0.44, 0.006, 0.03, i % 2 ? GOLD : { color: '#27406b', rough: 1 });
  s.pipe([[-0.24, FLOOR + 0.38, -2.9], [-0.26, 1.5, -2.84]], 0.012, chrome, 6);
  s.ball(-0.26, 1.53, -2.835, 0.036, 0.042, 0.036, { color: '#1c57b8', rough: 0.15 }, 9);

  // The dog that agrees with everything.
  const [gx, gy, gz] = [-0.12, top - 0.0, -3.2];
  const fur: Stuff = { color: '#a86a32', rough: 0.95 };
  const ear: Stuff = { color: '#5d3515', rough: 0.95 };
  s.ball(gx, gy + 0.045, gz - 0.03, 0.05, 0.045, 0.085, fur, 9);
  s.ball(gx, gy + 0.07, gz + 0.03, 0.036, 0.055, 0.036, fur, 8);
  for (const m of [1, -1]) s.box(gx + m * 0.03, gy + 0.015, gz + 0.05, 0.022, 0.026, 0.08, fur, { round: 0.008 });
  s.motion = { do: 'salla', at: [gx, gy + 0.12, gz + 0.04] };
  s.ball(gx, gy + 0.145, gz + 0.06, 0.043, 0.041, 0.045, fur, 10);
  s.ball(gx, gy + 0.132, gz + 0.1, 0.022, 0.02, 0.03, { color: '#e0c39a', rough: 0.95 }, 8);
  s.ball(gx, gy + 0.142, gz + 0.129, 0.009, 0.008, 0.007, dark, 6);
  for (const m of [1, -1]) {
    s.ball(gx + m * 0.042, gy + 0.14, gz + 0.055, 0.01, 0.032, 0.02, ear, 7);
    s.ball(gx + m * 0.018, gy + 0.16, gz + 0.098, 0.0065, 0.008, 0.005, dark, 6);
  }
  s.motion = null;
  // Tea on its saucer.
  const [tx, tz] = [0.12, -3.14];
  s.rod(tx, top + 0.006, tz, 0.05, 0.008, 'y', { color: '#e8e4da', rough: 0.2 }, 14);
  s.rod(tx, top + 0.026, tz, 0.019, 0.032, 'y', { color: '#a53a10', rough: 0.08 }, 10, 0.024);
  s.rod(tx, top + 0.056, tz, 0.019, 0.028, 'y', { color: '#b8450f', rough: 0.08 }, 10, 0.027);
  s.rod(tx, top + 0.075, tz, 0.027, 0.012, 'y', { color: '#e6e3dc', rough: 0.05 }, 10, 0.028);
  // Hanging from the mirror: a bead, prayer beads and two pennants.
  s.box(0, 2.24, -3.3, 0.42, 0.11, 0.03, black, { round: 0.02 });
  s.box(0, 2.24, -3.283, 0.39, 0.09, 0.004, { color: '#9fb0ba', rough: 0.04, metal: 0.95 });
  bead(b, 0, 2.18, -3.29, 0.045);
  s.motion = { do: 'salla', at: [0.12, 2.2, -3.29] };
  s.pipe(Array.from({ length: 13 }, (_, i): P3 => [0.12 + Math.sin((i / 6) * Math.PI) * 0.035, 2.08 + Math.cos((i / 6) * Math.PI) * 0.12, -3.29]), 0.007, { color: '#c98a1c', rough: 0.3 }, 5);
  s.box(0.12, 1.925, -3.29, 0.014, 0.07, 0.014, CLARET);
  s.motion = null;
  for (const [x, c] of [[-0.6, '#c9252b'], [0.62, '#1f5fb0']] as const) {
    s.motion = { do: 'salla', at: [x, 2.26, -3.3] };
    s.box(x, 2.25, -3.3, 0.17, 0.01, 0.01, GOLD);
    for (const f of [0, 1]) s.sheet([[[x + 0.08, 2.25, -3.3], [x - 0.08, 2.25, -3.3]], [[x + 0.001, 2.05, -3.3], [x - 0.001, 2.05, -3.3]]], () => ({ color: c, rough: 0.9 }), undefined, { flip: !!f });
    s.motion = null;
  }
  signs.push({ what: 'ucret', x: 0.66, y: top - 0.2, z: -3.292, ry: 0, w: 0.4, h: 0.1 });
}

/** Rack with rails, and what has to go to the village today. */
function roof(b: Body): void {
  const { s, level, roofY } = b;
  const y0 = 2.74;
  const y1 = 2.93;
  const [z0, z1] = [-0.9, 3.25];
  const X = 0.82;
  if (!level) {
    s.box(0, 2.86, (z0 + z1) / 2, 1.5, 0.14, z1 - z0, { color: '#8b8879', rough: 0.9 });
    return;
  }
  const bar = level > 1 ? 6 : 4;
  s.pipe([[-X, y1, z1], [-X, y1, z0], [X, y1, z0], [X, y1, z1], [-X, y1, z1]], 0.017, steel, bar);
  for (let i = 0; i <= 6; i++) {
    const z = z0 + ((z1 - z0) * i) / 6;
    for (const m of [1, -1]) s.pipe([[m * X, y0 - 0.12, z], [m * X, y1, z]], 0.013, steel, 4);
    s.box(0, roofY(z) + 0.035, z, X * 2, 0.02, 0.05, steel);
  }
  // Roof hatch in front of it.
  s.box(0, roofY(-2) + 0.02, -1.95, 0.72, 0.07, 0.72, STUFF.lining, level > 1 ? { round: 0.025 } : {});
  s.box(0, roofY(-2) + 0.06, -1.95, 0.6, 0.02, 0.6, STUFF.black);

  const g = 2.84;
  const soft = (r: number) => (level > 1 ? { round: r } : {});
  s.box(-0.36, g + 0.1, 2.2, 0.78, 0.26, 1.5, { color: '#3f6b4a', rough: 0.95 }, { ...soft(0.11), ry: 0.05 });
  s.box(0.42, g + 0.07, 2.55, 0.42, 0.24, 0.66, { color: '#cdbb8c', rough: 1 }, { ...soft(0.1), ry: -0.12 });
  s.box(0.4, g + 0.06, 1.86, 0.44, 0.22, 0.6, { color: '#d9cfb4', rough: 1 }, { ...soft(0.1), ry: 0.1 });
  // Spare wheel.
  s.add(torus(0.27, 0.095, level > 1 ? 16 : 8), STUFF.tyre, lay(-0.4, g + 0.08, 0.95));
  s.rod(-0.4, g + 0.07, 0.95, 0.19, 0.06, 'y', { color: '#b9bcbd', rough: 0.5, metal: 0.4 }, level > 1 ? 14 : 8);
  // Crate of oranges.
  s.box(0.42, g + 0.06, 1.1, 0.5, 0.18, 0.36, WOOD);
  if (level > 1) for (let i = 0; i < 12; i++) s.ball(0.24 + (i % 4) * 0.12, g + 0.16, 0.99 + Math.floor(i / 4) * 0.11, 0.052, 0.05, 0.052, { color: '#e07b16', rough: 0.7 }, 6);
  // And the hen, in her coop, looking around.
  const [cx, cz] = [0.0, -0.45];
  const [w, h, d] = [0.62, 0.42, 0.46];
  const c0 = g + 0.0;
  s.box(cx, c0, cz, w, 0.03, d, WOOD);
  s.box(cx, c0 + h, cz, w, 0.03, d, WOOD);
  const slats = level > 1 ? 6 : 3;
  for (let i = 0; i <= slats; i++) for (const f of [-1, 1]) s.box(cx - w / 2 + (w * i) / slats, c0 + h / 2, cz + (f * d) / 2, 0.022, h, 0.018, WOOD);
  for (let i = 1; i < 4; i++) for (const f of [-1, 1]) s.box(cx + (f * w) / 2, c0 + h / 2, cz - d / 2 + (d * i) / 4, 0.018, h, 0.022, WOOD);
  const white: Stuff = { color: '#f2efe6', rough: 1 };
  s.ball(cx, c0 + 0.14, cz, 0.15, 0.11, 0.1, white, 9);
  if (level < 2) return;
  s.ball(cx + 0.14, c0 + 0.22, cz, 0.06, 0.08, 0.03, white, 7);
  s.motion = { do: 'salla', at: [cx - 0.08, c0 + 0.18, cz], much: 0.6 };
  s.ball(cx - 0.12, c0 + 0.24, cz, 0.045, 0.08, 0.045, white, 8);
  s.ball(cx - 0.135, c0 + 0.31, cz, 0.042, 0.04, 0.036, white, 8);
  s.box(cx - 0.13, c0 + 0.355, cz, 0.05, 0.035, 0.012, { color: '#d0251f', rough: 0.8 });
  s.prism([[-0.012 + cz, c0 + 0.31], [0.012 + cz, c0 + 0.31], [cz, c0 + 0.29]], cx - 0.205, cx - 0.165, { color: '#e2a21c', rough: 0.6 });
  s.box(cx - 0.16, c0 + 0.275, cz, 0.014, 0.03, 0.012, { color: '#d0251f', rough: 0.8 });
  for (const m of [1, -1]) s.ball(cx - 0.155, c0 + 0.32, cz + m * 0.031, 0.007, 0.008, 0.005, dark, 5);
  s.motion = null;
}

/** Half a flattened ball, standing out to +z or, with a negative depth, to -z. */
const dome = (to: Body['s'], x: number, y: number, z: number, r: number, deep: number, stuff: Stuff, level: Level) =>
  to.add(new THREE.SphereGeometry(1, level > 2 ? 22 : 11, level > 2 ? 8 : 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(deep > 0 ? Math.PI / 2 : -Math.PI / 2).scale(r, r, Math.abs(deep)), stuff, new THREE.Matrix4().makeTranslation(x, y, z));
const torus = (r: number, t: number, n: number) => new THREE.TorusGeometry(r, t, Math.max(6, n / 2), n);
const lay = (x: number, y: number, z: number) => new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, z);
