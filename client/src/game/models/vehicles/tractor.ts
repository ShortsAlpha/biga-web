import { lerp } from '../../math';
import { SPECS } from '../../specs';
import { STUFF, Shell, type Stuff } from '../shell';
import { steeringWheel, type Level, type P3 } from './body';
import { openness } from './open';
import { free } from './marks';
import type { CarModel, SignAt } from './model';

const { black, dark, paint, chrome, steel, stop, amber, far } = STUFF;

export function tractor(level: Level): CarModel {
  const spec = SPECS.traktor;
  const s = new Shell();
  const f = -spec.a;
  const full = level > 1;
  const signs: SignAt[] = [];
  // Bonnet: narrow, a little higher towards the driver, with a pale band as they had it.
  const zs = level ? [-1.74, -1.72, -1.6, -1.3, -0.8, -0.3, 0.05] : [-1.74, -0.8, 0.05];
  const prof = (z: number): [number, number] => {
    const t = (z + 1.74) / 1.79;
    return [lerp(0.27, 0.33, Math.min(1, t * 4)) - (z < -1.73 ? 0.025 : 0), lerp(1.22, 1.39, t) - (z < -1.73 ? 0.04 : 0)];
  };
  const hood = zs.map((z) => {
    const [w, y] = prof(z);
    const half: P3[] = [[w * 1.02, 0.76, z], [w * 1.02, 1.0, z], [w * 1.02, 1.05, z], [w, y - 0.09, z], [w * 0.93, y - 0.03, z], [w * 0.78, y - 0.004, z], [0, y + 0.02, z]];
    return [...half, ...half.slice(0, -1).reverse().map(([x, a, b]): P3 => [-x, a, b])];
  });
  const band: Stuff = { color: '#e6e2d4', rough: 0.4 };
  s.sheet(hood, (_, j) => (j === 1 || j === 10 ? band : paint));
  s.cap(hood[0]!, black, true);
  s.cap(hood.at(-1)!, black, false);
  s.box(0, 0.68, -0.75, 0.42, 0.34, 1.75, { color: '#2f3133', rough: 0.7, metal: 0.2 });
  s.box(0, 0.76, 0.55, 0.5, 0.5, 1.15, { color: '#2f3133', rough: 0.7, metal: 0.2 });
  s.box(0, 0.6, -1.68, 0.5, 0.24, 0.2, { color: '#3a3c3f', rough: 0.7 }, full ? { round: 0.03 } : {});
  s.rod(0, 0.46, f, 0.055, spec.track - 0.1, 'x', black, full ? 10 : 6);
  s.rod(0, 0.72, spec.b, 0.1, spec.track - 0.1, 'x', black, full ? 12 : 6);
  const n = full ? 16 : level ? 8 : 5;
  for (const m of [1, -1]) {
    // Mudguard: an arch over the rear wheel, with a rolled edge.
    const rows: P3[][] = [];
    for (let i = 0; i <= n; i++) {
      const a = lerp(-0.1, Math.PI * 0.82, i / n);
      const z = spec.b - Math.cos(a) * 0.83;
      const y = 0.72 + Math.sin(a) * 0.83;
      const row: P3[] = [[m * 1.0, y - 0.045, z], [m * 0.985, y - 0.008, z], [m * 0.95, y + 0.005, z], [m * 0.5, y + 0.005, z]];
      rows.push(m > 0 ? row : row.reverse());
    }
    s.sheet(rows, () => paint, undefined, { back: () => dark });
    s.box(m * 0.51, 1.2, spec.b, 0.04, 0.66, 1.1, paint, full ? { round: 0.02 } : {});
    s.box(m * 0.8, 1.4, spec.b + 0.7, 0.2, 0.09, 0.05, stop);
    s.box(m * 0.92, 1.4, spec.b - 0.62, 0.09, 0.07, 0.05, amber);
    s.box(m * 0.4, 0.62, 0.0, 0.34, 0.035, 0.46, black);
    s.pipe([[m * 0.52, 1.3, spec.b + 0.4], [m * 0.52, 2.4, spec.b + 0.36]], 0.032, black, level ? 6 : 4);
    if (level) s.pipe([[m * 0.52, 1.3, -0.06], [m * 0.52, 2.4, 0.0]], 0.02, black, 5);
    // Round lamps on the sides of the grille.
    s.rod(m * 0.18, 1.08, -1.752, 0.066, 0.03, 'z', far, full ? 16 : 6);
    if (!full) continue;
    s.rod(m * 0.18, 1.08, -1.748, 0.076, 0.03, 'z', chrome, 16);
    for (let i = 0; i < 7; i++) s.box(m * 0.333, 1.17, -1.35 + i * 0.075, 0.012, 0.1, 0.028, dark);
    // Links and lower arms at the back.
    s.pipe([[m * 0.3, 0.62, 1.2], [m * 0.4, 0.45, 1.82]], 0.026, steel, 6);
    s.pipe([[m * 0.32, 1.0, 1.35], [m * 0.38, 0.5, 1.66]], 0.016, steel, 5);
  }
  s.box(0, 2.44, 0.66, 1.34, 0.07, 1.6, paint, full ? { round: 0.03 } : {});
  s.pipe([[0.2, 1.3, -0.62], [0.2, 2.02, -0.62], [0.2, 2.1, -0.56]], 0.034, black, level ? 8 : 4);
  s.rod(0.2, 1.52, -0.62, 0.062, 0.36, 'y', { color: '#6a5b50', rough: 0.7, metal: 0.4 }, level ? 10 : 5);
  s.box(0, 1.02, 0.78, 0.46, 0.1, 0.44, black, full ? { round: 0.04 } : {});
  s.box(0, 1.24, 1.0, 0.44, 0.4, 0.09, black, { ...(full ? { round: 0.04 } : {}), rx: 0.15 });
  s.box(0, 1.3, 0.06, 0.42, 0.34, 0.12, paint, full ? { round: 0.03 } : {});
  s.box(0, 0.86, 1.71, 0.52, 0.115, 0.014, STUFF.plate);
  signs.push({ what: 'plaka', x: 0, y: 0.86, z: 1.7185, ry: 0, w: 0.51, h: 0.107 });
  if (full) {
    for (const m of [1, -1]) signs.push(free('MASSEY FERGUSON', m * (prof(-0.45)[0] * 1.02 + 0.006), 1.135, -0.42, (m * Math.PI) / 2, 0.06));
    signs.push({ what: 'rozet', text: 'massey', x: 0, y: 1.135, z: -1.766, ry: Math.PI, w: 0.13, h: 0.13 });
  }
  if (level) {
    for (let i = 0; i < 9; i++) s.box(0, 0.82 + i * 0.045, -1.752, i > 4 ? 0.2 : 0.42, 0.012, 0.016, chrome);
    s.box(0, 0.5, 1.72, 0.12, 0.08, 0.3, steel);
    // Cushion on the seat, tool box, bell-shaped beacon.
    s.box(0, 1.09, 0.78, 0.42, 0.06, 0.4, { color: '#a4323a', rough: 1 }, full ? { round: 0.03 } : {});
    s.box(-0.44, 0.8, -0.2, 0.2, 0.2, 0.42, paint, full ? { round: 0.02 } : {});
    s.rod(0.42, 2.53, 0.2, 0.05, 0.1, 'y', { color: '#ff8c1a', rough: 0.2, light: 'ic' }, 10, 0.035);
  }
  if (full) {
    for (const m of [-1, 0, 1]) s.rod(m * 0.11, 1.4, 0.122, 0.045, 0.01, 'z', { color: '#dfe6ea', rough: 0.4, light: 'ic' }, 12);
    for (const m of [-1, 0, 1]) s.rod(m * 0.11, 1.4, 0.126, 0.036, 0.01, 'z', dark, 12);
    s.pipe([[0, 1.42, 0.14], [0, 1.52, 0.28]], 0.022, black, 6);
    for (const x of [0.16, 0.24]) {
      s.pipe([[x, 0.9, 0.3], [x + 0.02, 1.2, 0.36]], 0.01, chrome, 5);
      s.ball(x + 0.02, 1.22, 0.36, 0.024, 0.024, 0.024, { color: x < 0.2 ? '#c5281f' : '#1b1c1e', rough: 0.3 }, 7);
    }
  }
  if (level) steeringWheel(s, 0, 1.55, 0.29, 0.2, -0.95, black, full ? 20 : 10);
  return {
    body: s.build(level ? openness([s], [spec.width / 2, spec.height, spec.length / 2]) : undefined), glass: null, signs,
    wheels: [
      ...[-1, 1].map((m) => ({ x: (m * spec.track) / 2, z: f, r: 0.44, w: 0.24, front: true, style: 'traktor' as const })),
      ...[-1, 1].map((m) => ({ x: (m * spec.track) / 2, z: spec.b, r: 0.72, w: 0.42, front: false, style: 'traktor' as const })),
    ],
  };
}
