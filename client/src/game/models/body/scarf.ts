import { clamp, smooth } from '../../math';
import { B, SLOT, type Level, type Shape, type Surface } from './figure';
import type { Corners, Pull, V3 } from './loft';
import { AREA } from './paint';

/**
 * Two ways to wear a headscarf. `ortu`: smooth and close, the edge of a cap under it at the forehead, wrapped once under the chin,
 * its ends flat over chest and back. `yemeni`: a light printed triangle that begins behind the hairline, needle lace along its edge,
 * tied under the chin, the point over the back.
 */
export const SCARF = { ortu: 2, yemeni: 4 } as const;

type Row = readonly [y: number, side: number, front: number, back: number, z: number];
const HEAD: readonly Row[] = [
  [1.585, 0.0755, 0.082, 0.098, -0.004], [1.61, 0.081, 0.088, 0.102, -0.001], [1.64, 0.0852, 0.094, 0.106, 0.001], [1.672, 0.0866, 0.0975, 0.109, 0.003],
  [1.705, 0.0855, 0.0975, 0.108, 0.005], [1.734, 0.079, 0.089, 0.1, 0.007], [1.756, 0.0655, 0.0715, 0.0825, 0.009], [1.772, 0.044, 0.048, 0.055, 0.01], [1.7835, 0.016, 0.018, 0.02, 0.011],
];
const NEAT: readonly Row[] = [
  [1.29, 0.19, 0.157, 0.128, 0.002], [1.35, 0.183, 0.147, 0.131, 0.004], [1.4, 0.166, 0.133, 0.122, 0.006], [1.44, 0.135, 0.115, 0.108, 0.009], [1.478, 0.098, 0.097, 0.095, 0.009], [1.518, 0.078, 0.082, 0.091, 0.002], [1.551, 0.0725, 0.0745, 0.094, -0.002], ...HEAD,
];
const LOOSE: readonly Row[] = [
  [1.29, 0.19, 0.15, 0.126, 0.002], [1.35, 0.181, 0.14, 0.129, 0.004], [1.4, 0.162, 0.12, 0.12, 0.006], [1.44, 0.127, 0.099, 0.105, 0.009], [1.478, 0.086, 0.079, 0.089, 0.009], [1.518, 0.0665, 0.07, 0.083, 0.001], [1.551, 0.0685, 0.0745, 0.09, -0.002], ...HEAD,
];
/** Smooth through the rows of a table. */
function at(t: readonly Row[], y: number): [number, number, number, number] {
  let i = 0;
  while (i < t.length - 2 && y > t[i + 1]![0]) i++;
  const [a, b] = [t[i]!, t[i + 1]!];
  const [p, q] = [t[Math.max(0, i - 1)]!, t[Math.min(t.length - 1, i + 2)]!];
  const h = b[0] - a[0];
  const k = clamp((y - a[0]) / h, 0, 1);
  const one = (n: 1 | 2 | 3 | 4) => {
    const m = i ? ((b[n] - p[n]) / (b[0] - p[0])) * h : b[n] - a[n];
    const o = i < t.length - 2 ? ((q[n] - a[n]) / (q[0] - a[0])) * h : b[n] - a[n];
    const [k2, k3] = [k * k, k * k * k];
    return (2 * k3 - 3 * k2 + 1) * a[n] + (k3 - 2 * k2 + k) * m + (3 * k2 - 2 * k3) * b[n] + (k3 - k2) * o;
  };
  return [one(1), one(2), one(3), one(4)];
}

/** Columns around, rows below the chin, beside the face and above it. */
const GRID: Record<Level, readonly [number, number, number, number]> = { 2: [46, 9, 16, 9], 1: [22, 4, 8, 4], 0: [10, 2, 4, 2] };

export function scarf(c: Corners, level: Level, s: Shape, kind: 2 | 4, surface: Surface): void {
  const neat = kind === SCARF.ortu;
  const table = neat ? NEAT : LOOSE;
  const part = { slot: SLOT.hair, style: kind, rough: neat ? 0.72 : 0.86 };
  const area = { ...AREA.scarf, x: AREA.scarf.x + (neat ? 256 : 0), w: 256 };
  // The opening for the face: a tall round shape from the hairline over the temples to under the chin.
  const [low, high] = neat ? [1.5485, 1.7225] : [1.5475, 1.7365];
  const [mid, half] = [(low + high) / 2, (high - low) / 2];
  const wide = neat ? 0.166 : 0.182;
  const gap = (y: number) => wide * Math.max(0, 1 - Math.abs((y - mid) / half) ** 2.6) ** 0.47;
  /** Lower edge for a turn away from the front, 0 to 0.5. */
  const hem = (d: number) => neat
    ? 1.318 + 0.132 * smooth(0.03, 0.19, d) - 0.112 * smooth(0.29, 0.5, d)
    : 1.536 - 0.036 * smooth(0.02, 0.13, d) - 0.066 * smooth(0.12, 0.25, d) - 0.122 * smooth(0.25, 0.5, d);
  const fold = (u: number, y: number) => (level && neat ? smooth(1.535, 1.42, y) * (Math.sin(u * 37.7 + y * 26) * 0.0036 + Math.sin(u * 18.85 - y * 34 + 1) * 0.0044) : level ? smooth(1.5, 1.4, y) * Math.sin(u * 31.4 + 0.6) * 0.0036 : 0);
  /** The cloth without the edge around the face, `out` metres off itself. */
  const cloth = (u: number, y: number, out = 0): V3 => {
    let [side, front, back, z] = at(table, y);
    const fat = s.fat * 0.008 * smooth(1.6, 1.45, y);
    // A broad jaw or cheek needs more room.
    if (y > 1.56 && y < 1.7) side = Math.max(side, Math.abs(surface(0.25, y, 0.008, false)[0]));
    const d = Math.min(0.5, Math.abs(u - 0.5));
    // Hair gathered at the back of the head under the neat one.
    const knot = (neat ? 0.013 : 0.004) * Math.exp(-(((y - 1.655) / 0.034) ** 2)) * smooth(0.27, 0.45, d);
    const g = Math.PI / 2 + u * Math.PI * 2;
    const [co, si] = [Math.cos(g), Math.sin(g)];
    const o = out + fat + knot + fold(u, y);
    return [co * (side + o), y, z + si * ((si < 0 ? front : back) + o)];
  };
  /** Lies on the face at its edge and leaves it within three centimetres. */
  const point = (u: number, y: number, under: number): V3 => {
    // As the crow flies from the edge, whichever part of it is the nearest.
    const [dx, dy] = [Math.abs(u - 0.5), (y - mid) / half];
    const r = ((dx / wide) ** (1 / 0.47) + Math.abs(dy) ** 2.6) ** (1 / 2.35);
    const d = r > 1 ? (1 - 1 / r) * Math.hypot(dx * 0.5, dy * half) : 0;
    const p = cloth(u, y);
    if (d > 0.03) return p;
    const f = surface(u, y, 0.0034 - under, true);
    const k = smooth(0, 0.03, d);
    return [f[0] + (p[0] - f[0]) * k, f[1] + (p[1] - f[1]) * k, f[2] + (p[2] - f[2]) * k];
  };
  const pulls = new Map<number, Pull>();
  const pull = (y: number): Pull => {
    const k = Math.round(smooth(1.445, 1.56, y) * 20) / 20;
    let w = pulls.get(k);
    if (!w) pulls.set(k, (w = { [B.head]: k, [B.torso]: 1 - k }));
    return w;
  };
  const [cols, below, beside, above] = GRID[level];
  /** Share of the way around for a column; the first and last lie turned in under the edge. */
  const share = (j: number) => {
    if (!j || j === cols) return j / cols;
    const t = (j - 1) / (cols - 2);
    return clamp(0.0015 + 0.997 * (t - (Math.sin(t * Math.PI * 2) * 0.45) / (Math.PI * 2)), 0, 1);
  };
  const facing = (u: number, y: number): V3 => {
    const e = 0.004;
    const [l, r, d, t] = [point(u - e, y, 0), point(u + e, y, 0), point(u, y - 0.002, 0), point(u, Math.min(1.7834, y + 0.002), 0)];
    const [p, q] = [[r[0] - l[0], r[1] - l[1], r[2] - l[2]], [t[0] - d[0], t[1] - d[1], t[2] - d[2]]] as [V3, V3];
    const n: V3 = [q[1] * p[2] - q[2] * p[1], q[2] * p[0] - q[0] * p[2], q[0] * p[1] - q[1] * p[0]];
    const g = Math.PI / 2 + u * Math.PI * 2;
    const out = n[0] * Math.cos(g) + n[2] * Math.sin(g) + (y > 1.72 ? n[1] : 0) < 0 ? -1 : 1;
    const len = Math.hypot(...n) * out || 1;
    return [n[0] / len, n[1] / len, n[2] / len];
  };
  const rows: V3[][] = [];
  /** Turn and height of every corner. */
  const turns: [number, number][][] = [];
  const add = (y: (u: number) => number, edge: number, open = false) => {
    const r = Array.from({ length: cols + 1 }, (_, j): [number, number] => {
      const u = 0.5 + edge + (1 - 2 * edge) * share(j);
      const v = u > 1 ? u - 1 : u;
      return [v, y(Math.abs(v - 0.5))];
    });
    turns.push(r);
    rows.push(r.map(([u, h], j) => point(u, h, open && (!j || j === cols) ? 0.006 : 0)));
  };
  for (let i = 0; i < below; i++) add((d) => hem(d) + (low - hem(d)) * (i / below) ** 0.9, 0);
  for (let i = 0; i <= beside; i++) { const y = mid + half * Math.sin((i / beside - 0.5) * Math.PI); add(() => y, gap(y), i > 0 && i < beside); }
  for (let i = 1; i <= above; i++) { const y = high + (1.7835 - high) * smooth(0, 1, i / above); add(() => y, 0); }
  const top = rows.at(-1)!.slice(0, cols).reduce<V3>((a, p) => [a[0] + p[0] / cols, a[1] + p[1] / cols, a[2] + p[2] / cols], [0, 0, 0]);
  rows.push(rows.at(-1)!.map((): V3 => [top[0], top[1] + 0.0015, top[2]]));
  const last = rows.length - 1;
  const uv = (i: number, j: number): [number, number] => // The same on both sides, so that it meets in front and at the back.
    [area.x + 3 + 250 * Math.abs(share(j) * 2 - 1), area.y + 4 + 474 * (1 - i / last)];
  const w = rows.map((r) => r.map((p) => pull(p[1])));
  const first = c.slot.length;
  c.grid(rows, uv, (i, j) => w[i]![j]!, part);
  // Directions from the cloth itself: the rows lie so close at the top of the opening that those of the grid show as a line.
  if (c.slot.length > first) {
    const nor = turns.map((r) => r.map(([u, y]) => facing(u, y)));
    let v = first;
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < cols; j++) for (const [p, q] of [[i, j], [i + 1, j], [i, j + 1], [i, j + 1], [i + 1, j], [i + 1, j + 1]] as const) {
      const n: V3 = p < nor.length ? nor[p]![q]! : [0, 1, 0];
      for (let k = 0; k < 3; k++) c.nor[v * 3 + k] = n[k]!;
      v++;
    }
  }
  if (!level) return;
  if (!neat) {
    // Seen from below and beside the neck: its inner side.
    const inner = rows.slice(0, below + 2).map((r) => r.map(([x, y, z]): V3 => { const q = Math.hypot(x, z) || 1; return [x - (x / q) * 0.003, y, z - (z / q) * 0.003]; }));
    c.grid(inner, uv, (i, j) => w[i]![j]!, part, { flip: true });
  }
  const strip: [number, number] = [area.x + 128, area.y + 500];
  const head: Pull = { [B.head]: 1 };
  if (neat) {
    // Edge of the cap below.
    const n = level === 2 ? 16 : 8;
    const line = (d: number) => mid + half * Math.max(0, 1 - (d / wide) ** (1 / 0.47)) ** (1 / 2.6);
    const cap = ([[-0.0062, 0], [-0.0055, 0.0016], [0.004, 0.0022]] as const).map(([dy, out]) => Array.from({ length: n + 1 }, (_, j) => { const d = (0.5 - j / n) * 0.27; return surface(0.5 - d, line(Math.abs(d)) + dy * (1 - (Math.abs(d) / 0.135) ** 4), out, true); }));
    c.grid(cap, () => strip, () => head, part);
    // The length that goes once around under the chin and over the other shoulder.
    const way: [number, number][] = [[0.83, 1.628], [0.72, 1.584], [0.62, 1.546], [0.5, 1.515], [0.39, 1.487], [0.29, 1.455], [0.19, 1.43]];
    const m = level === 2 ? 26 : 12;
    const band = (level === 2 ? [0, 0.08, 0.17, 0.26, 0.35, 0.44, 0.53, 0.62, 0.71, 0.8, 0.9, 1] : [0, 0.12, 0.35, 0.6, 0.86, 1]).map((q) => Array.from({ length: m + 1 }, (_, j) => {
      const t = (j / m) * (way.length - 1);
      const i = Math.min(way.length - 2, Math.floor(t));
      const k = t - i;
      const e = k * k * (3 - 2 * k) * 0.3 + k * 0.7;
      const [a, b] = [way[i]!, way[i + 1]!];
      const r = j / m;
      const tall = 0.018 + 0.021 * smooth(0.35, 1, r);
      const y = a[1] + (b[1] - a[1]) * e + (q - 0.5) * 2 * tall;
      const rise = Math.sin(r * Math.PI) ** 0.5;
      const pleat = Math.sin(q * 11 + r * 2.4) * 0.0019 * (0.35 + 0.65 * r);
      return cloth(a[0] + (b[0] - a[0]) * e, Math.min(y, 1.7), (q === 0 || q === 1 ? -0.002 : 0.0052 + pleat) * rise - 0.004 * (1 - rise));
    }));
    c.grid(band, (i, j) => [area.x + 20 + (j / m) * 210, area.y + 330 + (i * 80) / (band.length - 1)], (i, j) => pull(band[i]![j]![1]), part, { flip: true });
    return;
  }
  // Hair that shows in front of it, parted in the middle.
  const n = level === 2 ? 18 : 8;
  const strands = [0, 0.3, 0.65, 1].map((q) => Array.from({ length: n + 1 }, (_, j) => {
    const d = (0.5 - j / n) * 0.44;
    const a = Math.abs(d) * 2;
    return surface(0.5 - d, 1.7205 - a * a * 0.35 + q * 0.036, -0.0015 + 0.006 * Math.sqrt(q) - 0.0025 * Math.exp(-((d / 0.008) ** 2)), true);
  }));
  c.grid(strands, (i, j) => [AREA.hair.x + 10 + (Math.abs(j / n - 0.5) * 2) * 230, AREA.hair.y + 260 - i * 40], () => head, { slot: SLOT.dark, style: kind, rough: 0.72 });
  // Needle lace: small points along the edge that lie on forehead and cheeks.
  const teeth = level === 2 ? 46 : 18;
  const loop = (t: number, k: number): V3 => {
    const a = (t - 0.5) * 2 * 2.55;
    const y = mid + half * Math.cos(a) * k;
    const x = gap(mid + half * Math.cos(a)) * k * Math.sign(a);
    return surface(0.5 - x, y, 0.0042, true);
  };
  const lace = [0, 1].map((q) => Array.from({ length: teeth * 2 + 1 }, (_, j) => loop(j / (teeth * 2), q ? 1.012 : j & 1 ? 0.925 : 0.985)));
  c.grid(lace, () => strip, () => head, part, { flip: true });
  // The knot and its two ends.
  const ring = (x: number, y: number, z: number, rx: number, d: number) => ({ c: [x, y, z] as V3, rx, rf: d, rb: d, w: pull(y) });
  c.tube([ring(-0.017, 1.533, -0.0745, 0.004, 0.004), ring(-0.012, 1.5335, -0.079, 0.0095, 0.0085), ring(0, 1.533, -0.083, 0.0115, 0.0105), ring(0.012, 1.5335, -0.079, 0.0095, 0.0085), ring(0.017, 1.533, -0.0745, 0.004, 0.004)], { ...part, steps: level === 2 ? 9 : 5, sides: level === 2 ? 10 : 6, area: { ...area, h: 60 }, caps: 3, back: [0, 0, 1] });
  for (const m of [-1, 1]) {
    const end = [[0.006, 1.531, -0.0815, 0.004], [0.019, 1.515, -0.0855, 0.0105], [0.035, 1.49, -0.0865, 0.0165], [0.047, 1.466, -0.0905, 0.0185], [0.054, 1.449, -0.0945, 0.006]] as const;
    c.tube(end.map(([x, y, z, rx]) => ring(m * x, y, z, rx, 0.0024)), { ...part, steps: level === 2 ? 9 : 5, sides: 8, area: { ...area, x: area.x + 40, w: 80, y: area.y + 300, h: 120 }, caps: 3, back: [0, 0.3, 0.95] });
  }
}
