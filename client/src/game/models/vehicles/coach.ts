import * as THREE from 'three';
import { lerp, smooth } from '../../math';
import { COACH, SPECS } from '../../specs';
import { STUFF, type Stuff } from '../shell';
import { GRILLE, MIRROR, buildBody, seat, steeringWheel, type Body, type Level, type P3, type Pane, type Shape } from './body';
import { bowl, plate, wipers } from './cars';
import { free, painted, paintedSide } from './marks';
import type { CarModel, SignAt } from './model';
import { openness } from './open';

const { amber, black, chrome, clear, dark, dash: DASH, far, geri, gloss, lining, orange, paint, red, seal, steel, stop } = STUFF;
type Kind = 'temsa' | 'otokar';
/** Of an Otokar's four variants two have the stripe with the mountains, the others are white with blue letters. */
const STRIPED = 1 | 4;
const PLAIN = 2 | 8;
/** Doors on the right: z of their edges, foot, head. The front one is hinged at its front edge, the rear one at its rear edge. */
interface Door { z0: number; z1: number; y0: number; y1: number; rear: boolean }
const FRONT: Door = { z0: -3.42, z1: -2.6, y0: 0.42, y1: 2.51, rear: false };
const BACK: Record<Kind, Door> = { temsa: { z0: 2.42, z1: 3.06, y0: 0.5, y1: 2.55, rear: true }, otokar: { z0: 2.5, z1: 3.18, y0: 0.5, y1: 2.55, rear: true } };
const FLOOR = COACH.floor;
/** Dark film on side and rear windows. */
const FILM: Stuff = { color: '#1a2226', rough: 0.03, light: 'lens' };
const ORANGE: Stuff = { color: '#e2571c', rough: 0.32 };
const GREY: Stuff = { color: '#8d9298', rough: 0.34 };

const panes = (k: Kind): Pane[] => (k === 'temsa' ? [[-1.86, -1.86, -0.42, -0.42], [-0.34, -0.34, 1.1, 1.1], [1.18, 1.18, 2.32, 2.32]] : [[-1.94, -1.94, -0.46, -0.46], [-0.38, -0.38, 1.1, 1.1], [1.18, 1.18, 2.4, 2.4]]);
const shapeOf = (k: Kind): Shape => {
  const [d, t] = [BACK[k], k === 'temsa'];
  const end = SPECS[k].length / 2;
  const driver: Pane = [FRONT.z0, FRONT.z0 + 0.03, FRONT.z1, FRONT.z1];
  const last: Pane = [d.z1 + 0.09, d.z1 + 0.09, end - 0.2, end - 0.24];
  return {
    // The line of the windows sweeps down to the front door.
    belt: t
      ? [[-3.72, 1.1], [-3.68, 1.16], [-3.6, 1.2], [-3.4, 1.2], [-2.62, 1.2], [-2.32, 1.33], [-1.98, 1.57], [-1.8, 1.6], [0, 1.6], [3.84, 1.6]]
      : [[-3.86, 1.0], [-3.82, 1.07], [-3.7, 1.2], [-3.56, 1.26], [-3.3, 1.27], [-2.62, 1.27], [-2.32, 1.36], [-1.98, 1.57], [-1.8, 1.6], [0, 1.6], [3.98, 1.6]],
    sill: 0.36, round: 0.04, side: [[0, 0.05], [0.05, 0.012], [0.35, 0], [0.8, 0.004], [1, 0.018]], flare: 0.014,
    front: t
      ? { r: 0.34, bow: 0.12, taper: [0.55, 0.035], bumper: [0.36, 0.57, 0.03], rake: 0.09, patches: [[0, 0.46, 0.6, 0.675, GRILLE], [0, 0.44, 0.51, 0.575, GRILLE], [0.6, 1.3, 0.62, 0.86, clear]], wrap: [[0.34, 0.63, 0.86, clear]] }
      : { r: 0.38, bow: 0.14, taper: [0.6, 0.045], bumper: [0.36, 0.52, 0.03], rake: 0.12, patches: [[0, 0.56, 0.4, 0.5, GRILLE], [0, 0.62, 0.56, 0.68, GRILLE], [0.66, 1.3, 0.66, 0.84, clear]], wrap: [[0.5, 0.7, 0.86, clear]] },
    rear: {
      r: 0.18, bow: 0.05, taper: [0.5, 0.03], bumper: [0.36, 0.66, 0.035], rake: 0.03,
      patches: t ? [[0, 0.34, 0.78, 0.95, STUFF.shade], [0.88, 1.3, 0.74, 1.36, red], [0.88, 1.3, 0.98, 1.08, orange], [0.88, 1.3, 0.86, 0.96, clear]] : [[0, 0.34, 0.8, 0.97, STUFF.shade], [0.9, 1.3, 0.72, 1.5, red], [0.9, 1.3, 1.02, 1.12, orange], [0.9, 1.3, 0.9, 1.0, clear]],
      wrap: [[0.13, t ? 0.74 : 0.72, t ? 1.36 : 1.5, red]],
    },
    glass: t ? [-3.6, -3.4, end - 0.12, end - 0.2] : [-3.68, -3.42, end - 0.14, end - 0.26], bend: [0.22, 0.05], roof: 2.88, top: { x: 0.97, crown: 0.06, r: 0.17 }, bulge: 0.016, rail: 0.9, arc: [0.06, 0.05],
    windows: [driver, ...panes(k), last], windowsR: [driver, ...panes(k), [d.z0, d.z0, d.z1, d.z1], last], pillar: 'seal', posts: [t ? paint : gloss, paint, paint], tint: FILM, housing: { color: '#a3a9ad', rough: 0.22, metal: 0.5 },
    ...(t ? {} : { lid: gloss }), trim: 0.4, arch: null, archGap: 0.06, hole: [FRONT.z0, FRONT.z1, FRONT.y0], hole2: [d.z0, d.z1, d.y0], doors: [], handles: [],
  };
};
const SHAPES: Record<Kind, Shape> = { temsa: shapeOf('temsa'), otokar: shapeOf('otokar') };

/** The midibuses of Biga Birlik: a Temsa Prestij and an Otokar, white, with a door before the front axle and one behind the rear one. */
export function coach(kind: Kind, level: Level): CarModel {
  const spec = SPECS[kind];
  const b = buildBody(spec, SHAPES[kind], level);
  const { s } = b;
  const signs: SignAt[] = [];
  front(b, signs, kind);
  tail(b, signs, kind);
  sides(b, signs, kind);
  roof(b, kind);
  ears(b, kind);
  if (level > 1) {
    s.room = 'oda';
    for (const d of [FRONT, BACK[kind]]) leaf(b, d), steps(b, d);
    cabin(b, signs, kind);
    s.room = false;
    wipers(b, 0.74);
    s.rod(-0.72, 0.33, spec.length / 2 - 0.16, 0.042, 0.26, 'z', steel, 10);
  }
  return {
    body: s.build(level ? openness([s], [spec.width / 2, spec.height, spec.length / 2]) : undefined), glass: level > 1 ? b.glass.build() : null, signs,
    wheels: [-spec.a, spec.b].flatMap((z) => [-1, 1].map((m) => ({ x: (m * spec.track) / 2, z, r: spec.wheel, w: z < 0 ? 0.25 : 0.34, front: z < 0, style: kind === 'temsa' ? 'kapak' as const : 'sac' as const }))),
  };
}

/** Round lamps behind the clear covers, meshes in the openings, name, maker, plate. */
function front(b: Body, signs: SignAt[], kind: Kind): void {
  const { s, level, zf, shape } = b;
  const [hero, t] = [level > 2, kind === 'temsa'];
  const R = shape.front.r;
  const at: [number, number, number][] = t ? [[0.69, 0.755, 0.062], [0.83, 0.765, 0.062], [0.945, 0.785, 0.045]] : [[0.735, 0.752, 0.06], [0.87, 0.77, 0.056], [0.975, 0.79, 0.04]];
  const edge = b.x(-10, 0.75);
  for (const m of [1, -1]) {
    if (!level) {
      s.box(m * 0.8, 0.75, zf(0.66, 0.75) + 0.05, 0.32, 0.16, 0.08, far);
      continue;
    }
    for (const [x, y, r] of at) {
      const over = Math.max(0, x + r * 0.4 - edge);
      const z = zf(Math.min(x, edge), y) + R - Math.sqrt(R * R - over * over) + over * 0.1;
      if (level < 2) {
        s.rod(m * x, y, z - 0.006, r, 0.03, 'z', far, 8);
        continue;
      }
      bowl(b, m * x, y, z + 0.045, r, r, 0.035, hero ? 24 : 12);
      s.ball(m * x, y, z + 0.01, r * 0.58, r * 0.58, 0.02, far, hero ? 18 : 9);
      if (hero) s.add(new THREE.TorusGeometry(r, 0.005, 6, 26), chrome, new THREE.Matrix4().makeTranslation(m * x, y, z + 0.014));
    }
    if (level > 1 && t) {
      // A row of small ones over them.
      for (let i = 0; i < 5; i++) {
        const [x, y] = [0.67 + i * 0.058, 0.835 + i * 0.002];
        const over = Math.max(0, x - edge);
        s.ball(m * x, y, zf(Math.min(x, edge), y) + R - Math.sqrt(R * R - over * over) + 0.02, 0.016, 0.014, 0.012, i < 3 ? far : amber, hero ? 10 : 6);
      }
    }
    // Fog lamps.
    const [fx, fy] = t ? [0.66, 0.475] : [0.72, 0.45];
    const fz = zf(fx, fy);
    s.rod(m * fx, fy, fz + 0.002, 0.052, 0.04, 'z', black, hero ? 20 : 9);
    s.rod(m * fx, fy, fz - 0.017, 0.038, 0.012, 'z', far, hero ? 18 : 8);
  }
  if (level > 1) {
    for (const p of shape.front.patches) {
      if (p[4] !== GRILLE) continue;
      // Woven mesh: slanted wires both ways on the nearest, level bars on the others.
      const n = hero ? Math.round((p[1] * 2) / 0.07) : 0;
      for (let i = 0; i < n; i++) for (const q of [1, -1]) {
        const x = lerp(-p[1] + 0.03, p[1] - 0.03, i / (n - 1));
        s.pipe([[x - 0.035 * q, p[2], zf(x, p[2]) + 0.026], [x + 0.035 * q, p[3], zf(x, p[3]) + 0.026]], 0.0035, steel, 3);
      }
      const rows = hero ? 3 : 4;
      for (let i = 1; i < rows; i++) s.pipe(Array.from({ length: 7 }, (_, j): P3 => { const x = lerp(-p[1], p[1], j / 6), y = lerp(p[2], p[3], i / rows); return [x, y, zf(x, y) + 0.022]; }), 0.005, steel, 4);
    }
  }
  if (t) {
    painted(b, signs, -1, 'biga mavi', 0, 1.0, 1.02);
    if (level) s.rod(0, 0.8, zf(0, 0.8) + 0.004, 0.05, 0.02, 'z', dark, hero ? 24 : 10), s.rod(0, 0.8, zf(0, 0.8) - 0.004, 0.04, 0.014, 'z', steel, hero ? 24 : 10);
    if (level > 1) s.rod(0, 0.8, zf(0, 0.8) - 0.0062, 0.028, 0.014, 'z', dark, hero ? 20 : 9);
  } else {
    painted(b, signs, -1, 'biga kirmizi', 0, 0.86, 1.14, STRIPED);
    painted(b, signs, -1, 'biga lacivert', 0, 0.86, 1.14, PLAIN);
    // The maker's name on the black slope under the windscreen.
    const [z0, z1] = [-3.84, -3.7];
    const [y0, y1] = [b.belt(z0), b.belt(z1)];
    const up = Math.atan2(y1 - y0, z1 - z0);
    signs.push({ ...free('OTOKAR', 0, (y0 + y1) / 2 + 0.035, (z0 + z1) / 2 - 0.135, Math.PI, 0.05), rx: up - Math.PI / 2 });
  }
  plate(s, signs, 0.44, zf(0, 0.44) - 0.012, -1, level);
}

function tail(b: Body, signs: SignAt[], kind: Kind): void {
  const { s, level, zr, shape } = b;
  const t = kind === 'temsa';
  const y = t ? 0.865 : 0.885;
  plate(s, signs, y, zr(0, y) + 0.01, 1, level);
  if (t) painted(b, signs, 1, 'biga mavi', 0, 1.2, 1.1);
  else painted(b, signs, 1, 'biga kirmizi', 0, 1.27, 1.2, STRIPED), painted(b, signs, 1, 'biga lacivert', 0, 1.27, 1.2, PLAIN);
  for (const m of [1, -1]) {
    // Marker lamps under the edge of the roof.
    const z = shape.glass[2];
    s.box(m * 0.62, 2.72, z + 0.03, 0.09, 0.035, 0.04, stop);
    if (!level) {
      s.box(m * 1.0, 1.05, zr(0.9, 1.05) - 0.03, 0.16, 0.6, 0.06, stop);
      continue;
    }
    if (level < 2) continue;
    const X = Math.min(b.x(10, 1), 1.02);
    for (const p of shape.rear.patches) {
      if (p[0] < 0.8) continue;
      const [cx, cy] = [(p[0] + X) / 2, (p[2] + p[3]) / 2];
      if (p[4] === red) for (let q = p[2] + 0.05; q < p[3]; q += 0.075) s.box(m * cx, q, zr(cx, q) - 0.03, X - p[0] - 0.02, 0.03, 0.014, stop, level > 2 ? { round: 0.006 } : {});
      else s.ball(m * cx, cy, zr(cx, cy) - 0.028, 0.032, 0.032, 0.016, p[4] === orange ? amber : geri, level > 2 ? 14 : 8);
    }
  }
  if (level < 2) return;
  // Flap of the engine, its two locks, and a lip over the bumper.
  const line = (pts: [number, number][], w = 0.007) => s.ribbon(pts.map(([x, v]): P3 => [x, v, zr(x, v) + 0.003]), [0, 0, 1], w, seal);
  const [w, y0, y1] = [0.8, 0.72, 1.08];
  line([[-w, y0], [-w, y1]]), line([[w, y0], [w, y1]]), line([-1, -0.5, 0, 0.5, 1].map((q) => [q * w, y1])), line([-1, -0.5, 0, 0.5, 1].map((q) => [q * w, y0]));
  for (const m of [1, -1]) s.box(m * 0.6, y0 + 0.05, zr(0.6, y0 + 0.05) + 0.004, 0.09, 0.05, 0.012, black);
  if (kind === 'otokar') {
    // The mountains of the side go on here, small.
    s.only = STRIPED;
    s.ribbon(([[-0.86, 1.12], [-0.5, 1.12], [-0.38, 1.2], [-0.27, 1.12], [-0.1, 1.1]] as [number, number][]).map(([x, v]): P3 => [x, v, zr(x, v) + 0.004]), [0, 0, 1], 0.022, ORANGE);
    s.ribbon(([[-0.86, 1.075], [-0.42, 1.075], [-0.3, 1.15], [-0.18, 1.08], [0.06, 1.06]] as [number, number][]).map(([x, v]): P3 => [x, v, zr(x, v) + 0.004]), [0, 0, 1], 0.014, GREY);
    s.only = 0;
  }
}

/** Lettering, stripes, luggage flaps, side lamps, the seams of the panels. */
function sides(b: Body, signs: SignAt[], kind: Kind): void {
  const { s, level, spec } = b;
  const t = kind === 'temsa';
  const on = (m: number, z: number, y: number, off = 0.003): P3 => [m * (b.wall(z, y) + off), y, z];
  const D = BACK[kind];
  /** Is this point on a door? Then the paint belongs to the leaf. */
  const open = (m: number, z: number) => level > 1 && m > 0 && ((z > FRONT.z0 && z < FRONT.z1) || (z > D.z0 && z < D.z1));
  const strip = (m: number, pts: [number, number][], w: number, stuff: Stuff, off = 0.004) => {
    let run: P3[] = [];
    const flush = () => (run.length > 1 && s.ribbon(run, [m, 0, 0], w, stuff), (run = []));
    for (let i = 0; i + 1 < pts.length; i++) {
      const [a, c] = [pts[i]!, pts[i + 1]!];
      const n = Math.max(1, Math.ceil(Math.abs(c[0] - a[0]) / 0.09));
      for (let k = 0; k <= n; k++) {
        const [z, y] = [lerp(a[0], c[0], k / n), lerp(a[1], c[1], k / n)];
        if (open(m, z)) flush();
        else if (!k && run.length) continue;
        else run.push(on(m, z, y, off));
      }
    }
    flush();
  };
  for (const m of [1, -1] as const) {
    if (t) paintedSide(b, signs, m, 'el mavi', -0.95, 1.33, 1.42);
    else {
      paintedSide(b, signs, m, 'el kirmizi', -1.15, 1.43, 1.2, STRIPED);
      paintedSide(b, signs, m, 'el mavi', -0.95, 1.33, 1.42, PLAIN);
      if (level) {
        s.only = STRIPED;
        const e = spec.length / 2 - 0.2;
        strip(m, [[e, 1.265], [0.86, 1.265], [0.72, 1.225]], 0.075, ORANGE);
        strip(m, [[-0.42, 1.225], [-2.52, 1.225]], 0.05, ORANGE);
        strip(m, [[e, 1.155], [0.92, 1.155]], 0.085, GREY);
        // The line of the mountains.
        strip(m, [[0.92, 1.13], [0.76, 1.09], [0.5, 1.4], [0.4, 1.43], [0.3, 1.36], [0.12, 1.13], [-0.04, 1.2], [-0.3, 1.1], [-0.72, 1.07]], 0.026, GREY, 0.005);
        strip(m, [[0.72, 1.225], [0.56, 1.18], [0.4, 1.35], [0.22, 1.2], [0.04, 1.23]], 0.018, ORANGE, 0.005);
        s.only = 0;
      }
    }
    if (!level) continue;
    // Orange side lamps.
    for (const z of [-1.2, 0.35, spec.length / 2 - 0.45]) s.box(m * (b.x(z, 0.92) + 0.006), 0.92, z, 0.016, 0.035, 0.085, amber);
    if (level < 2) continue;
    // Two luggage flaps between the wheels, a seam over them that rises around the arches.
    const [f, r] = [-spec.a + 0.56, spec.b - 0.56];
    const mid = (f + r) / 2;
    for (const z of [f, mid, r]) b.sideGap(m, [[z, 0.4], [z, 0.6], [z, 0.8], [z, 1.0]]);
    b.sideGap(m, Array.from({ length: 16 }, (_, i): [number, number] => [lerp(-spec.a - (m > 0 ? 0.42 : 0.56), D.z0 - 0.02, i / 15), 1.0]));
    for (const z of [lerp(f, mid, 0.5), lerp(mid, r, 0.5)]) {
      s.box(m * (b.x(z, 0.56) + 0.002), 0.56, z, 0.012, 0.05, 0.12, dark);
      s.rod(m * (b.x(z + 0.14, 0.5) + 0.002), 0.5, z + 0.14, 0.014, 0.012, 'x', chrome, 8);
    }
    b.sideGap(m, [[spec.length / 2 - 0.42, 0.42], [spec.length / 2 - 0.42, 0.9], [spec.length / 2 - 0.42, 1.55]]);
    // Filler cap behind the front wheel on the left.
    if (m < 0) b.sideGap(m, Array.from({ length: 16 }, (_, i): [number, number] => [-1.34 + Math.cos((i / 16) * Math.PI * 2) * 0.08, 1.16 + Math.sin((i / 16) * Math.PI * 2) * 0.08]), true);
    // Black frames of the doors; without a door on the left only that of the driver's window.
    if (m > 0) for (const d of [FRONT, D]) for (const z of [d.z0 - 0.022, d.z1 + 0.022]) s.ribbon(Array.from({ length: 12 }, (_, i) => on(m, z, lerp(d.y0 - 0.02, 2.5, i / 11), 0.004)), [m, 0, 0], 0.05, gloss);
    signs.push(t ? free('PRESTİJ', m * (b.wall(-2.24, 1.7) + 0.006), 1.72, -2.24, (m * Math.PI) / 2, 0.045) : free('OTOKAR', m * (b.wall(-2.26, 1.72) + 0.006), 1.74, -2.26, (m * Math.PI) / 2, 0.04));
  }
}

/** Smooth hoods of white plastic: over the driver, and over the cooling unit; ridges along the edges on the Temsa. */
function roof(b: Body, kind: Kind): void {
  const { s, level, roofY } = b;
  const t = kind === 'temsa';
  const n = [2, 4, 8, 14][level]!;
  const hood = (z0: number, z1: number, X: number, h: number, up: number, down: number, stuff: Stuff = paint) => {
    const zs = level ? [z0, z0 + up * 0.25, z0 + up * 0.6, z0 + up, ...(z1 - z0 > 1.6 ? [(z0 + up + z1 - down) / 2] : []), z1 - down, z1 - down * 0.5, z1 - down * 0.15, z1] : [z0, z0 + up, z1 - down, z1];
    const rows = zs.map((z) => {
      const k = Math.min(smooth(z0, z0 + up, z), 1 - smooth(z1 - down, z1, z));
      return Array.from({ length: n + 1 }, (_, i): P3 => {
        const a = (i / n) * Math.PI;
        const c = Math.cos(a);
        const x = Math.sign(c) * Math.abs(c) ** 0.42 * X;
        const top = roofY(z) - b.shape.top.crown * (x / b.shape.top.x) ** 2;
        return [x, top - 0.03 + (h * k + 0.03) * Math.sin(a) ** 0.5, z];
      });
    });
    s.sheet(rows, () => stuff);
  };
  const end = b.spec.length / 2;
  // Brow over the windscreen.
  hood(b.shape.glass[1] - (t ? 0.16 : 0.08), t ? -1.9 : -2.3, 0.9, t ? 0.13 : 0.1, 0.35, 0.7);
  // The cooling unit.
  const [a0, a1] = t ? [0.75, 2.95] : [0.2, 2.5];
  hood(a0, a1, 0.76, 0.2, 0.55, 0.35);
  if (!level) return;
  if (level > 1) for (const z of [lerp(a0, a1, 0.52), lerp(a0, a1, 0.72)]) {
    s.rod(0, roofY(z) + 0.172, z, 0.19, 0.012, 'y', black, level > 2 ? 26 : 12);
    if (level > 2) for (let i = 0; i < 6; i++) s.box(0, roofY(z) + 0.181, z, 0.36, 0.006, 0.012, steel, { ry: (i * Math.PI) / 6 });
  }
  if (t) for (const m of [1, -1]) s.box(m * 0.83, roofY(0) - 0.035, 0.25, 0.1, 0.05, end * 2 - 1.5, paint, level > 1 ? { round: 0.024 } : {});
  else {
    // A dark hatch behind the cooling unit.
    s.box(0, roofY(end - 0.7) + 0.02, end - 0.7, 1.2, 0.06, 0.34, gloss, level > 1 ? { round: 0.024 } : {});
  }
  s.box(0, roofY(-1.35) + 0.02, -1.35, 0.66, 0.06, 0.66, lining, level > 1 ? { round: 0.024 } : {});
  for (const x of [-0.5, 0, 0.5]) s.box(x, roofY(-3.1) + (t ? 0.115 : 0.085), -3.12, 0.08, 0.025, 0.05, amber);
}

/** Mirrors that hang from the corners of the roof like ears. */
function ears(b: Body, kind: Kind): void {
  const { s, level } = b;
  if (!level) return;
  const t = kind === 'temsa';
  const soft = (r: number) => (level > 1 ? { round: r } : {});
  const z = -b.spec.length / 2 - (t ? 0.02 : 0.04);
  const body: Stuff = t ? paint : black;
  for (const m of [1, -1]) {
    s.pipe([[m * 0.86, 2.6, z + 0.5], [m * 1.0, 2.66, z + 0.2], [m * 1.1, 2.6, z], [m * 1.13, 2.48, z - 0.01]], t ? 0.035 : 0.026, body, level > 1 ? 8 : 5);
    s.box(m * 1.13, 2.24, z, 0.23, 0.48, 0.13, body, soft(0.05));
    if (t) s.box(m * 1.13, 2.47, z, 0.2, 0.07, 0.11, black, soft(0.03));
    if (level < 2) continue;
    s.box(m * 1.13, 2.28, z + 0.066, 0.185, 0.27, 0.006, MIRROR);
    s.box(m * 1.13, 2.075, z + 0.066, 0.185, 0.095, 0.006, MIRROR);
    // The small one that looks down at the kerb.
    if (m > 0) s.box(0.78, 2.5, z - 0.02, 0.16, 0.1, 0.06, body, soft(0.03)), s.pipe([[0.9, 2.62, z + 0.24], [0.8, 2.54, z]], 0.014, body, 5);
  }
}

/** One leaf of white sheet metal and dark glass; it turns outwards around the edge it hangs at. */
function leaf(b: Body, d: Door): void {
  const { s, glass, wall, belt } = b;
  const hinge: P3 = [wall((d.z0 + d.z1) / 2, 1.2) - 0.02, d.rear ? -1 : 1, d.rear ? d.z1 : d.z0];
  s.motion = glass.motion = { do: 'kapi', at: hinge };
  const e = 0.006;
  const low = d.rear ? belt(d.z0) + 0.02 : 1.3;
  const ys = [d.y0 + 0.012, 0.56, 0.72, 0.9, 1.05, 1.16, low, low + 0.05, 1.85, 2.2, d.y1 - 0.06, d.y1 - 0.01];
  const zs = [d.z0 + e, d.z0 + 0.06, lerp(d.z0, d.z1, 0.36), lerp(d.z0, d.z1, 0.68), d.z1 - 0.06, d.z1 - e];
  s.sheet(zs.map((z) => ys.map((y): P3 => [wall(z, y) - 0.005, y, z])), (i, j) => {
    const [y, side] = [(ys[j]! + ys[j + 1]!) / 2, i === 0 || i === 4];
    if (y > low + 0.05 && y < d.y1 - 0.06) return side ? gloss : FILM;
    if (y > low) return gloss;
    return paint;
  }, (q) => (q === FILM ? glass : s), { back: (_, __, q) => (q === FILM ? null : lining) });
  if (!d.rear) {
    // Dark below the window too, in a curve that ends at the foot of the rear edge.
    const n = b.level > 2 ? 14 : 7;
    s.sheet(Array.from({ length: n + 1 }, (_, i) => {
      const z = lerp(d.z0 + 0.03, d.z1 - e, i / n);
      const to = 1.24 - 0.56 * (i / n) ** 1.5;
      // At the heights of the leaf below, so that the two never cross.
      return [0.72, 0.9, 1.05, 1.16, low, low + 0.05].map((v): P3 => { const y = Math.max(to, v); return [wall(z, y) + 0.003, y, z]; });
    }), () => gloss);
  }
  const zc = (d.z0 + d.z1) / 2;
  s.box(wall(d.rear ? d.z0 + 0.12 : d.z1 - 0.14, 1.12) + 0.004, d.rear ? 1.06 : 1.22, d.rear ? d.z0 + 0.12 : d.z1 - 0.14, 0.014, 0.06, 0.13, black, { round: 0.006 });
  const x = wall(zc, 1.4) - 0.08;
  const h = d.rear ? d.z1 - 0.12 : d.z0 + 0.12;
  s.pipe([[x + 0.04, 1.02, h], [x - 0.02, 1.08, h], [x - 0.03, 1.72, h], [x + 0.01, 1.8, h]], 0.014, YELLOW, 6);
  s.motion = glass.motion = null;
}
const YELLOW: Stuff = { color: '#e0b21c', rough: 0.4 };
/** Steps with yellow edges, walls beside them, a pole. */
function steps(b: Body, d: Door): void {
  const { s } = b;
  const [zc, lw] = [(d.z0 + d.z1) / 2, d.z1 - d.z0];
  const tread: Stuff = { color: '#5a5c5e', rough: 0.85 };
  const X = [1.06, 0.8, 0.58, 0.4];
  for (let i = 0; i < 3; i++) {
    const y = lerp(0.46, FLOOR, i / 3);
    s.box((X[i]! + X[i + 1]!) / 2, y, zc, X[i]! - X[i + 1]!, 0.03, lw, tread);
    s.box(X[i + 1]!, (y + lerp(0.46, FLOOR, (i + 1) / 3)) / 2, zc, 0.02, (FLOOR - 0.46) / 3, lw, DASH);
    s.box(X[i]! - 0.015, y + 0.018, zc, 0.03, 0.005, lw - 0.03, YELLOW);
  }
  for (const z of [d.z0 - 0.02, d.z1 + 0.02]) s.box(0.75, 0.82, z, 0.62, 0.9, 0.03, DASH);
  s.pipe([[0.42, FLOOR, d.rear ? d.z0 - 0.04 : d.z1 + 0.04], [0.42, 2.6, d.rear ? d.z0 - 0.04 : d.z1 + 0.04]], 0.017, YELLOW, 6);
}

/** Aisle, seats, racks, curtains and the driver's place. */
function cabin(b: Body, signs: SignAt[], kind: Kind): void {
  const { s, level, wall } = b;
  const [hero, t] = [level > 2, kind === 'temsa'];
  const D = BACK[kind];
  const cloth: Stuff = t ? { color: '#5b3536', rough: 0.95 } : { color: '#3b4557', rough: 0.95 };
  const drapes: Stuff = t ? { color: '#a5413a', rough: 1 } : { color: '#c0592c', rough: 1 };
  const head: Stuff = { color: '#dcd8cc', rough: 1 };
  const carpet: Stuff = { color: '#3d3f45', rough: 1 };
  const end = b.spec.length / 2 - 0.3;
  // Floor: full width between the doors, narrow beside their steps.
  s.box(0, FLOOR - 0.02, (FRONT.z1 + D.z0) / 2, 2.08, 0.04, D.z0 - FRONT.z1, carpet);
  for (const d of [FRONT, D]) s.box(-0.32, FLOOR - 0.02, (d.z0 + d.z1) / 2, 1.44, 0.04, d.z1 - d.z0, carpet);
  s.box(0, FLOOR - 0.02, (D.z1 + end) / 2, 2.08, 0.04, end - D.z1, carpet);
  const y = COACH.seat;
  const bench = b.spec.length / 2 - COACH.back;
  const one = (x: number, z: number) => {
    seat(s, x, y, z, { w: 0.42, back: 0.68, stuff: cloth, plain: true });
    s.prism([[z + 0.287, y + 0.59], [z + 0.318, y + 0.58], [z + 0.357, y + 0.72], [z + 0.335, y + 0.72], [z + 0.305, y + 0.69]], x - 0.15, x + 0.15, head);
  };
  for (const [i, z] of COACH.rows.entries()) {
    for (const x of COACH.x) if (x < 0 || i < COACH.rows.length - 1) one(x, z);
    for (const x of [-0.6, 0.8]) if (x < 0 || i < COACH.rows.length - 1) s.box(x, FLOOR + 0.13, z + 0.02, x < 0 ? 0.6 : 0.3, 0.26, 0.3, dark);
    if (hero) s.pipe([[-0.15, y + 0.06, z - 0.2], [-0.15, y + 0.1, z + 0.18]], 0.02, black, 5);
  }
  // Three at the back; beside them, behind the door, a locker.
  for (let i = 0; i < 3; i++) one(-0.76 + i * 0.4, bench);
  s.box(-0.36, FLOOR + 0.13, bench + 0.05, 1.2, 0.26, 0.4, dark);
  s.box(0.66, FLOOR + 0.24, (D.z1 + end) / 2 + 0.03, 0.6, 0.48, end - D.z1 - 0.1, DASH, { round: 0.02 });
  // Racks over the windows with lamps and nozzles, a strip of light, a screen behind the driver.
  const [r0, r1] = [-2.2, end - 0.1];
  for (const m of [1, -1]) {
    s.box(m * 0.8, 2.44, (r0 + r1) / 2, 0.36, 0.035, r1 - r0, lining, { rz: m * 0.12 });
    s.pipe([[m * 0.61, 2.5, r0], [m * 0.61, 2.5, r1]], 0.013, chrome, 5);
    s.box(m * 0.62, 2.425, (r0 + r1) / 2, 0.02, 0.012, r1 - r0, { color: '#8fb4ff', rough: 0.5, light: 'ic' });
    if (hero) for (const z of COACH.rows) s.box(m * 0.78, 2.418, z, 0.16, 0.014, 0.1, { color: '#fff2d6', rough: 0.4, light: 'ic' });
  }
  for (const z of [-1.4, 0.4, 2.2]) s.box(0, 2.74, z, 0.2, 0.02, 0.5, { color: '#fff0cf', rough: 0.5, light: 'ic' });
  s.box(-0.1, 2.46, -2.42, 0.5, 0.3, 0.05, black, { round: 0.015 });
  s.box(-0.1, 2.46, -2.39, 0.45, 0.25, 0.004, gloss);

  // Curtains, tied back at every post.
  for (const m of [1, -1]) {
    const drape = (z: number, w: number) => {
      const top = 2.4;
      s.motion = { do: 'salla', at: [m * 0.98, top, z], much: 0.16 };
      const n = hero ? 6 : 4;
      const rows = Array.from({ length: n + 1 }, (_, i) => {
        const row = [1.64, 1.84, 2.12, top].map((v, k): P3 => [m * (wall(z, v) - 0.05 - (i % 2 ? 0.03 : 0)), v, z + (i / n) * w * (k === 1 ? 0.6 : 1)]);
        return m > 0 ? row : row.reverse();
      });
      s.sheet(rows, () => drapes, undefined, { flip: w < 0, back: () => drapes });
      s.motion = null;
    };
    for (const p of panes(kind)) drape(p[0] + 0.03, 0.16), drape(p[2] - 0.03, -0.16);
  }
  const g0 = b.shape.glass[0];

  // Dashboard, instruments, wheel, gear lever, the driver's own seat.
  const [dx, sy, sz] = b.spec.seats[0]!;
  seat(s, dx, sy, sz, { w: 0.5, stuff: { color: '#26282c', rough: 0.95 }, back: 0.7 });
  s.box(dx, FLOOR + 0.12, sz, 0.34, 0.24, 0.34, dark);
  const top = b.belt(g0) + 0.1;
  const zd = sz - 0.62;
  s.prism([[g0 + 0.05, top - 0.24], [g0 + 0.1, top - 0.05], [zd - 0.12, top], [zd, top - 0.05], [zd + 0.02, top - 0.16], [zd - 0.08, top - 0.46], [g0 + 0.1, top - 0.46]], -1.0, 0.36, DASH);
  s.prism([[g0 + 0.05, top - 0.24], [g0 + 0.1, top - 0.05], [g0 + 0.2, top - 0.04], [g0 + 0.2, top - 0.42], [g0 + 0.1, top - 0.46]], 0.36, 0.98, DASH);
  // Dark plastic right up to the bent windscreen.
  const lip = (d: number, y: number): P3[] => Array.from({ length: 13 }, (_, i) => { const u = 1 - i / 6; return [u * 1.0, y, g0 + 0.03 + d - (d ? 0 : b.shape.bend[0] * (1 - u * u))]; });
  s.sheet([lip(0, b.belt(g0) + 0.08), lip(0.3, top - 0.03)], () => DASH);
  s.box(dx, top + 0.05, zd - 0.06, 0.54, 0.11, 0.16, DASH, { round: 0.03 });
  for (const m of [-1, 1]) {
    s.rod(dx + m * 0.1, top + 0.05, zd + 0.021, 0.06, 0.006, 'z', { color: '#dfe6ea', rough: 0.4, light: 'ic' }, hero ? 22 : 12);
    s.rod(dx + m * 0.1, top + 0.05, zd + 0.024, 0.053, 0.006, 'z', dark, hero ? 22 : 12);
    s.box(dx + m * 0.1 + 0.012, top + 0.062, zd + 0.029, 0.004, 0.04, 0.003, { color: '#ff5a36', rough: 0.5, light: 'ic' }, { rz: -0.4 * m });
  }
  s.box(dx, top + 0.05, zd + 0.024, 0.06, 0.05, 0.006, { color: '#57b6e0', rough: 0.3, light: 'ic' });
  s.box(0.05, top - 0.1, zd + 0.012, 0.26, 0.1, 0.02, gloss);
  s.box(0.05, top - 0.1, zd + 0.023, 0.18, 0.06, 0.004, { color: '#57e0a0', rough: 0.3, light: 'ic' });
  for (let i = 0; i < 6; i++) s.box(-0.32 + i * 0.05, top - 0.17, zd + 0.004, 0.034, 0.022, 0.016, i % 3 ? lining : { color: '#d23a2a', rough: 0.4 });
  steeringWheel(s, dx, sy + 0.36, sz - 0.44, 0.225, -0.85, black, hero ? 32 : 20);
  s.pipe([[dx, sy + 0.34, sz - 0.47], [dx, FLOOR + 0.1, zd]], 0.032, black, 6);
  s.box(-0.12, FLOOR + 0.17, sz - 0.12, 0.34, 0.34, 0.6, DASH, { round: 0.05 });
  s.pipe([[-0.14, FLOOR + 0.34, sz - 0.3], [-0.16, FLOOR + 0.62, sz - 0.24]], 0.012, chrome, 6);
  s.ball(-0.16, FLOOR + 0.65, sz - 0.235, 0.03, 0.036, 0.03, black, 9);
  s.box(0.62, FLOOR + 0.22, FRONT.z1 + 0.07, 0.7, 0.44, 0.03, DASH);
  // Mirror inside, and the red card with the town behind the glass.
  s.box(0, 2.42, b.shape.glass[1] + 0.02, 0.44, 0.12, 0.03, black, { round: 0.02 });
  s.box(0, 2.42, b.shape.glass[1] + 0.037, 0.41, 0.1, 0.004, MIRROR);
  signs.push({ what: 'sefer', x: 0.6, y: top + 0.17, z: g0 - 0.03, ry: Math.PI, rx: -0.22, w: 0.44, h: 0.176 });
}
