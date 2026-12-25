import { SPECS } from '../../specs';
import { STUFF, Shell, type Stuff } from '../shell';
import type { Level, P3 } from './body';
import { openness } from './open';
import { free } from './marks';
import type { CarModel, SignAt } from './model';

const { black, dark, paint, chrome, steel, stop, amber, far, seal } = STUFF;

/** The small one that brings the bread: leg shield, flat floor, a box behind the seat. */
export function scooter(level: Level): CarModel {
  const spec = SPECS.motor;
  const s = new Shell();
  const full = level > 1;
  const signs: SignAt[] = [];
  const n = full ? 10 : level ? 6 : 3;
  const seatStuff: Stuff = { color: '#2a2523', rough: 0.8 };
  const soft = (r: number) => (full ? { round: r } : {});

  // Rear body: an egg from the floor to the tail.
  const tail: [number, number, number, number][] = [[0.03, 0.12, 0.3, 0.66], [0.1, 0.15, 0.3, 0.72], [0.35, 0.165, 0.33, 0.74], [0.6, 0.15, 0.4, 0.75], [0.8, 0.09, 0.5, 0.74], [0.86, 0.04, 0.58, 0.7]];
  const arc = (z: number, w: number, y0: number, y1: number): P3[] => Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI;
    const c = Math.cos(a);
    return [Math.sign(c) * Math.abs(c) ** 0.7 * w, y0 + (y1 - y0) * Math.sin(a) ** 0.6, z];
  });
  const rows = tail.map((t) => arc(...t));
  s.sheet(rows, () => paint);
  s.cap(rows[0]!, paint, true);
  s.box(0, 0.785, 0.36, 0.27, 0.09, 0.72, seatStuff, soft(0.04));
  if (level) s.box(0, 0.815, 0.6, 0.25, 0.06, 0.28, seatStuff, soft(0.028));
  // Floor and the shield in front of the legs.
  s.box(0, 0.29, -0.16, 0.36, 0.05, 0.52, black, soft(0.02));
  s.box(0, 0.24, -0.02, 0.24, 0.1, 0.6, dark);
  const shield = Array.from({ length: full ? 7 : 3 }, (_, k, ) => {
    const t = k / (full ? 6 : 2);
    const y = 0.3 + 0.66 * t;
    const w = 0.17 + 0.06 * Math.sin(t * Math.PI * 0.8);
    return Array.from({ length: n + 1 }, (_, i): P3 => {
      const u = 1 - (2 * i) / n;
      return [u * w, y, -0.42 + 0.13 * t - 0.085 * (1 - u * u)];
    });
  });
  s.sheet(shield, () => paint, undefined, { back: () => black });

  // Everything that turns with the bars. The steering head leans back.
  const tilt = 0.42;
  s.motion = { do: 'gidon', at: [0, 0.6, -0.44], tilt };
  for (const m of [1, -1]) s.pipe([[m * 0.075, spec.wheel, -spec.a], [m * 0.075, 0.5, -0.5]], 0.018, steel, full ? 6 : 4);
  s.pipe([[0, 0.45, -0.4], [0, 0.98, -0.3]], 0.025, black, 6);
  const guard = Array.from({ length: full ? 9 : 4 }, (_, i, ) => {
    const a = 0.12 + (i / (full ? 8 : 3)) * 2.2;
    const R = spec.wheel + 0.035;
    const z = -spec.a - Math.cos(a) * R;
    const y = spec.wheel + Math.sin(a) * R;
    return [[0.07, y - 0.03, z], [0.05, y, z], [-0.05, y, z], [-0.07, y - 0.03, z]] as P3[];
  });
  s.sheet(guard, () => paint, undefined, { back: () => dark });
  s.box(0, 1.0, -0.35, 0.24, 0.15, 0.16, paint, soft(0.055));
  s.rod(0, 1.0, -0.432, 0.062, 0.03, 'z', far, full ? 16 : 6);
  for (const m of [1, -1]) {
    s.pipe([[m * 0.08, 1.05, -0.33], [m * 0.22, 1.14, -0.3], [m * 0.33, 1.13, -0.25]], 0.013, chrome, full ? 6 : 4);
    if (!level) continue;
    s.pipe([[m * 0.22, 1.14, -0.303], [m * 0.335, 1.13, -0.248]], 0.02, seal, 7);
    s.pipe([[m * 0.2, 1.125, -0.31], [m * 0.24, 1.26, -0.34]], 0.006, chrome, 4);
    s.box(m * 0.26, 1.3, -0.34, 0.12, 0.075, 0.025, black, soft(0.012));
    s.box(m * 0.26, 1.3, -0.326, 0.1, 0.058, 0.004, { color: '#9fb0ba', rough: 0.04, metal: 0.95 });
    s.pipe([[m * 0.2, 1.125, -0.33], [m * 0.32, 1.115, -0.315]], 0.006, steel, 4);
    s.box(m * 0.13, 0.99, -0.41, 0.05, 0.035, 0.03, amber);
  }
  if (full) {
    s.rod(0, 1.073, -0.32, 0.05, 0.012, 'y', { color: '#dfe6ea', rough: 0.4, light: 'ic' }, 14);
    s.rod(0, 1.077, -0.32, 0.042, 0.012, 'y', dark, 14);
  }
  s.motion = null;

  // Engine, exhaust, shock absorber, stand.
  s.box(-0.13, 0.27, 0.5, 0.1, 0.16, 0.42, { color: '#5c6063', rough: 0.5, metal: 0.4 }, soft(0.04));
  s.rod(0.14, 0.27, 0.68, 0.045, 0.42, 'z', steel, full ? 12 : 5);
  if (level) {
    s.box(0, 0.62, 0.89, 0.13, 0.06, 0.04, stop, soft(0.015));
    for (const m of [1, -1]) s.box(m * 0.1, 0.6, 0.86, 0.045, 0.045, 0.04, amber);
    s.pipe([[-0.12, 0.3, 0.64], [-0.12, 0.6, 0.56]], 0.022, chrome, 6);
    s.box(0, 0.42, spec.b + spec.wheel - 0.02, 0.12, 0.24, 0.012, black, { rx: -0.3 });
    s.pipe([[-0.1, 0.24, 0.1], [-0.2, 0.16, 0.16]], 0.01, black, 4);
  } else s.box(0, 0.62, 0.88, 0.12, 0.06, 0.03, stop);
  s.box(0, 0.5, 0.915, 0.22, 0.115, 0.012, STUFF.plate, { rx: -0.2 });
  signs.push({ what: 'plaka2', x: 0, y: 0.5, z: 0.923, ry: 0, rx: -0.2, w: 0.21, h: 0.105 });
  // Bread box.
  s.pipe([[0.08, 0.74, 0.72], [0.08, 0.86, 0.78]], 0.01, steel, 4);
  s.pipe([[-0.08, 0.74, 0.72], [-0.08, 0.86, 0.78]], 0.01, steel, 4);
  s.box(0, 1.02, 0.86, 0.36, 0.3, 0.28, { color: '#24282c', rough: 0.55 }, soft(0.035));
  if (level) s.box(0, 1.1, 0.86, 0.37, 0.012, 0.29, { color: '#c0392b', rough: 0.5 });
  if (full) for (const m of [1, -1]) signs.push(free('MONDIAL', m * 0.169, 0.56, 0.36, (m * Math.PI) / 2, 0.028));
  signs.push({ what: 'soz', x: 0, y: 1.0, z: 1.002, ry: 0, w: 0.33, h: 0.041 });
  return {
    body: s.build(level ? openness([s], [spec.width / 2, spec.height, spec.length / 2]) : undefined), glass: null, signs,
    wheels: [-spec.a, spec.b].map((z) => ({ x: 0, z, r: spec.wheel, w: 0.1, front: z < 0, style: 'motor' as const })),
  };
}
