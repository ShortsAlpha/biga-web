/**
 * Heads that belong to one person. The face is sculpted from smooth volumes and painted by the code below; measurements were taken by eye
 * from pictures, nothing of a picture is in here. Millimetres: x to the figure's left hand (right in a picture from ahead), y up from the line of the eyes, f forwards.
 * No three.js: runs in head.worker.ts.
 */
export interface HeadSpec {
  /** Half breadth of the skull, half breadth of the jaw at its corner and how far down that is, chin: height, half width, how far forwards. */
  w: number; jaw: number; jawY: number; chinY: number; chinW: number; chinF: number; cheek: number; brow: number; full: number;
  nose: { tipY: number; tipF: number; tipR: number; w: number; bridge: number; top: number; hump: number };
  mouth: { y: number; w: number; f: number; up: number; low: number; corner: number };
  eye: { x: number; open: number; low: number; tilt: number; hood: number }; ear: { y: number; h: number; out: number };
  skin: string; blush: string; lip: string; iris: string;
  brows: { color: string; pts: [x: number, y: number, half: number][]; n: number };
  beard: { color: string; stache: number; chin: number; shadow: number };
  moles: [x: number, y: number, r: number][];
  hair: { color: string; light: string; line: [turn: number, y: number][]; side: number; top: number; curl: number; /** How far the hair at the sides thins out below its line. */ fade: number; kind: 'dalgali' | 'kivircik'; seed: number };
}
type V3 = [number, number, number];
const { abs, min, max, hypot, exp, sin, cos, PI, sqrt, floor } = Math;
const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t, step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, bell = (v: number, s: number) => exp(-(v / s) * (v / s));
const smin = (a: number, b: number, k: number) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
const egg = (x: number, y: number, f: number, cx: number, cy: number, cf: number, a: number, b: number, c: number) => { const p = (x - cx) / a, q = (y - cy) / b, r = (f - cf) / c, k0 = hypot(p, q, r), k1 = hypot(p / a, q / b, r / c); return k1 < 1e-9 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1; };
const bar = (x: number, y: number, f: number, a: V3, b: V3, r0: number, r1: number) => { const bx = b[0] - a[0], by = b[1] - a[1], bf = b[2] - a[2], px = x - a[0], py = y - a[1], pf = f - a[2], t = clamp((px * bx + py * by + pf * bf) / (bx * bx + by * by + bf * bf)); return hypot(px - bx * t, py - by * t, pf - bf * t) - mix(r0, r1, t); };
export function random(seed: number): () => number { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x: number, y: number, z: number) => { const i = floor(x), j = floor(y), k = floor(z), s = (t: number) => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), c = s(z - k), l = (p: number, q: number) => mix(hash(i, j + p, k + q), hash(i + 1, j + p, k + q), a); return mix(mix(l(0, 0), l(1, 0), b), mix(l(0, 1), l(1, 1), b), c); };

/** Height of the line between the lips. */
const lipLine = (s: HeadSpec, x: number) => { const m = s.mouth, t = min(1.3, abs(x) / (m.w / 2)); return m.y + m.corner * t * t - 0.6 * bell(x, 5) + 0.6 * bell(abs(x) - 9, 5); };

/** Distance to the skin, negative inside. */
export function flesh(s: HeadSpec, x0: number, y: number, f: number): number {
  const x = abs(x0), n = s.nose, m = s.mouth, e = s.eye;
  let d = egg(x, y, f, 0, 29, -3, s.w, 78, 91);
  d = smin(d, egg(x, y, f, 0, 36, 30, s.w * 0.84, 46, 61), 22); d = smin(d, egg(x, y, f, 0, -24, 18, s.w * 0.93, 64, 68), 22);
  d = smin(d, egg(x, y, f, 0, s.jawY + 6, 30, s.jaw - 3, 44, 52), 20); d = smin(d, bar(x, y, f, [s.jaw - 13, s.jawY + 4, 14], [s.chinW * 0.4, s.chinY + 14, s.chinF - 16], 12, 11), 22);
  d = smin(d, egg(x, y, f, 0, s.chinY + 18, s.chinF - 15, s.chinW, 18, 15), 14); d = smin(d, egg(x, y, f, s.w * 0.6, -20, 45, 15 + s.cheek, 13, 20 + s.cheek), 24);
  d = smin(d, egg(x, y, f, 27, -42, 62, 20, 20, 13 + s.full), 14); // flesh of the cheek
  d = smin(d, bar(x, y, f, [9, 13, 79.5 + s.brow], [45, 12, 61 + s.brow], 7.5, 6.5), 10); d = smin(d, egg(x, y, f, 0, m.y + 7, 66, 27, 25, 21), 13);
  d = smax(d, -egg(x, y, f, e.x, 0.5, 97, 17.5, 10.5, 17), 9); d = smin(d, hypot(x - e.x, y, f - 72) - 13.8, 3.2);
  // Nose: bridge, a slight hump, tip, wings, partition, nostrils
  const mid = (n.top + n.tipY) / 2; d = smin(d, bar(x, y, f, [0, n.top, 79], [0, n.tipY + 5, n.tipF - 13], n.bridge * 0.5, n.bridge * 0.5 + 2.6), 13); d -= n.hump * bell(y - mid - 4, 9) * bell(x, 8) * step(60, 80, f);
  d = smin(d, egg(x, y, f, 0, n.tipY, n.tipF - n.tipR, n.tipR * 1.12, n.tipR * 0.92, n.tipR), 6); d = smin(d, egg(x, y, f, n.w / 2 - 6.4, n.tipY - 3.4, n.tipF - 20.5, 6.6, 7.2, 10), 4.2); d = smin(d, egg(x, y, f, 0, n.tipY - 7, n.tipF - 16, 3.8, 4.4, 9), 3.5);
  d = smax(d, -egg(x, y, f, 6.7, n.tipY - 11, n.tipF - 16.5, 3.1, 3.8, 6.4), 2); d += 1.1 * bell(x - n.w / 2 + 2.5, 2.4) * bell(y - n.tipY - 4.5, 3.4) * step(70, 84, f);
  // Lips around their line, hollow under the lower one, groove under the nose, fold beside the mouth
  if (f > 40) {
    const L = lipLine(s, x), side = sqrt(max(0, 1 - (x / (m.w * 0.52)) ** 2)); d = smin(d, egg(x, y, f, 6, L + m.up * 0.5, m.f - 7.5, m.w * 0.36, m.up * 0.66, 7), 6.5); d = smin(d, egg(x, y, f, 0, L - m.low * 0.52, m.f - 8.6, m.w * 0.35, m.low * 0.64, 7.6), 4.5);
    d += 1.9 * bell(y - L, 1.15) * side + 2.4 * bell(y - (m.y - m.low - 7), 5) * bell(x, 17) + 0.9 * bell(x, 2.6) * step(L + m.up, L + m.up + 3, y) * step(n.tipY - 9, n.tipY - 13, y); d += 1.5 * bell(x - m.w / 2 - 1.5, 3) * bell(y - L, 3.6);
    const t = clamp((n.tipY - 2 - y) / (n.tipY - 2 - m.y)), fx = mix(n.w / 2 + 4, m.w / 2 + 9, t); d += 0.8 * bell(x - fx, 3) * step(n.tipY + 3, n.tipY - 6, y) * step(m.y - 9, m.y, y);
  }
  d += 2.2 * bell(x - s.w * 0.9, 13) * bell(y - 20, 20) * step(10, 35, f); return d; // temple
}
const slope = (s: HeadSpec, p: V3, e = 0.6): V3 => { const g: V3 = [flesh(s, p[0] + e, p[1], p[2]) - flesh(s, p[0] - e, p[1], p[2]), flesh(s, p[0], p[1] + e, p[2]) - flesh(s, p[0], p[1] - e, p[2]), flesh(s, p[0], p[1], p[2] + e) - flesh(s, p[0], p[1], p[2] - e)], l = hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
const HUB: V3 = [0, -32, 8];
/** Skin along a ray from the middle of the head; `grow` lies that much over it. */
function cast(s: HeadSpec, turn: number, up: number, grow = 0): V3 { const d: V3 = [sin(turn) * cos(up), sin(up), cos(turn) * cos(up)]; let t = 190; for (let i = 0; i < 60; i++) { const v = flesh(s, HUB[0] + d[0] * t, HUB[1] + d[1] * t, HUB[2] + d[2] * t) - grow; if (abs(v) < 0.03) break; t -= v * 0.8; if (t < 20) { t = 20; break; } } return [HUB[0] + d[0] * t, HUB[1] + d[1] * t, HUB[2] + d[2] * t]; }
/** Front surface at a place seen from ahead. */
const front = (s: HeadSpec, x: number, y: number): number => { let f = 125; for (let i = 0; i < 50; i++) { const v = flesh(s, x, y, f); if (v < 0.03) break; f -= v * 0.85; } return f; };

/** Columns are closest at the face, rows between chin and brow. */
const TURN = (q: number) => PI * q * (0.36 + 0.64 * abs(q) ** 1.5), UPS = (() => { const n = 400, a = [0], from = -1.36, to = 1.54; for (let i = 0; i < n; i++) { const v = from + ((to - from) * (i + 0.5)) / n; a.push(a[i]! + 1 + 1.9 * bell(v + 0.12, 0.52)); } return { a, n, from, to }; })();
const UP = (t: number) => { const { a, n, from, to } = UPS, v = clamp(t) * a[n]!; let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m]! <= v) lo = m; else hi = m; } return from + ((to - from) * (lo + (v - a[lo]!) / (a[hi]! - a[lo]! || 1))) / n; }, UPINV = (up: number) => { const { a, n, from, to } = UPS, k = clamp((up - from) / (to - from)) * n, i = min(n - 1, floor(k)); return (a[i]! + (a[i + 1]! - a[i]!) * (k - i)) / a[n]!; };
const TURNINV = (g: number) => { let a = 0, b = 1; const v = abs(g); for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (TURN(m) < v) a = m; else b = m; } return g < 0 ? -a : a; };
/** The painted sheet: skin on top, below it tiles for eye, hair, teeth and the inside of the mouth. */
export const SKIN_V = 0.8; const TILE = { eye: [0.01, 0.82, 0.16, 0.97], hair: [0.2, 0.82, 0.62, 0.985], teeth: [0.65, 0.83, 0.79, 0.89], gum: [0.65, 0.91, 0.79, 0.985], lash: [0.83, 0.83, 0.88, 0.88] } as const;
const uvOf = (p: V3): [number, number] => { const x = p[0] - HUB[0], y = p[1] - HUB[1], f = p[2] - HUB[2]; return [0.5 + 0.5 * TURNINV(Math.atan2(x, f)), SKIN_V * (1 - UPINV(Math.atan2(y, hypot(x, f))))]; };

export const MORPHS = ['agiz', 'gulus', 'ciddi', 'kapak'] as const;
export interface HeadMesh { pos: Float32Array; nor: Float32Array; uv: Float32Array; idx: Uint32Array; /** Offsets of places and normals per expression. */ morphs: { pos: Float32Array; nor: Float32Array }[] }

/** Where skin goes when the mouth opens (jaw turns), smiles, or the brows come down. `low`: belongs to the lower lip. */
function move(s: HeadSpec, k: number, p: V3, low: boolean): V3 {
  const [x0, y, f] = p, x = abs(x0), g = Math.sign(x0) || 1, m = s.mouth; if (f < -20) return [0, 0, 0];
  if (k === 0) {
    const L = lipLine(s, x), w = (low ? 1 : 0) * step(-10, 50, f) * (1 - step(m.w * 0.34, m.w * 0.52, x) * step(L - 34, L - 1, y)) * (1 - step(s.jaw - 26, s.jaw - 2, x) * 0.85), a = 0.26 * w, dy = y + 22, df = f - 4; const ny = dy * cos(a) - df * sin(a), nf = df * cos(a) + dy * sin(a), lift = low ? 0 : 1.6 * bell(x, m.w * 0.3) * bell(y - L - 3, 7), pull = -3.2 * bell(x - m.w / 2, 7) * bell(y - L, 9);
    return [g * pull, ny - dy + lift, nf - df];
  }
  if (k === 1) { const L = lipLine(s, x), c = bell(x - m.w * 0.5, 12) * bell(y - L, 11), ch = bell(x - 36, 15) * bell(y + 34, 17), lip = bell(x, m.w * 0.45) * bell(y - L, 9); return [g * (6.8 * c + 1.8 * ch + lip * 2.6 * (x / m.w)), 5.2 * c + 3 * ch + (low ? 0.4 : 0.5 + 1.8 * step(0.2, 0.9, bell(x, m.w * 0.34))) * lip, -4.2 * c + 3 * ch - 1.4 * lip]; }
  if (k === 2) { const b = bell(x - 16, 17) * bell(y - 13, 10), L = lipLine(s, x), lip = bell(x, m.w * 0.55) * bell(y - L, 8); return [-g * 2.4 * b * bell(x - 13, 12), -2.3 * b + (low ? 0.6 : -0.6) * lip, 0.9 * b]; }
  return [0, 0, 0];
}

export function buildHead(s: HeadSpec, fine: boolean): HeadMesh {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], low: boolean[] = [], lid: number[] = [], soft: (V3 | null)[] = [], fixed: V3[] = [];
  const put = (p: V3, u: number, v: number, isLow = false, n: V3 | null = null, close: V3 = [0, 0, 0]) => { pos.push(...p); uv.push(u, v); low.push(isLow); soft.push(n); fixed.push(close); lid.push(0); return pos.length / 3 - 1; }, quad = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d);
  const m = s.mouth, e = s.eye, C = fine ? 74 : 38, R = fine ? 55 : 30;
  // --- skin, one row exactly along the line of the lips; there the sheet dips into the mouth
  const lipUp = Math.atan2(m.y - HUB[1], front(s, 0, m.y) - HUB[2]), mt = UPINV(lipUp), mr = Math.round(mt * R), T = (j: number) => (j <= mr ? (mt * j) / mr : mt + ((1 - mt) * (j - mr)) / (R - mr)), cols = Array.from({ length: C + 1 }, (_, i) => (i / C) * 2 - 1);
  const lineUp = cols.map((q) => { const g = TURN(q); if (abs(g) > 0.75) return lipUp; let u = lipUp; for (let i = 0; i < 6; i++) { const p = cast(s, g, u); u += (lipLine(s, p[0]) - p[1]) / 95; } return mix(u, lipUp, step(0.45, 0.72, abs(g))); });
  const grid: number[][] = [], hole = (p: V3) => hypot((abs(p[0]) - e.x) / 13.5, p[1] / 9) < 1 && p[2] > 50;
  const row = (j: number, dip: number, isLow: boolean, gum = false) => cols.map((q, i) => { const g = TURN(q), t = T(j), w = bell(j - mr, R * 0.11); const up = UP(t) + (lineUp[i]! - lipUp) * w; let p = cast(s, g, up); const uvp: [number, number] = [0.5 + 0.5 * q, SKIN_V * (1 - UPINV(up))], inside = dip * step(m.w * 0.5, m.w * 0.42, abs(p[0])) * (p[2] > 40 ? 1 : 0); let n: V3 | null = slope(s, p); if (inside > 0) { p = [p[0] * (1 - inside * 0.012), p[1], p[2] - inside]; if (gum) { uvp[0] = mix(TILE.gum[0], TILE.gum[2], 0.5); uvp[1] = mix(TILE.gum[1], TILE.gum[3], dip > 14 ? 0.9 : 0.3); n = null; } } if (hole(p)) p = [p[0], p[1], p[2] - 7]; return put(p, uvp[0], uvp[1], isLow, n); });
  for (let j = 0; j <= R; j++) { if (j === mr) { grid.push(row(j, 0, true), row(j, 5, true), row(j, 5, true, true), row(j, 24, true, true), row(j, 24, false, true), row(j, 5, false, true), row(j, 5, false), row(j, 0, false)); continue; } grid.push(row(j, 0, j < mr)); }
  for (let j = 0; j + 1 < grid.length; j++) for (let i = 0; i < C; i++) quad(grid[j]![i]!, grid[j]![i + 1]!, grid[j + 1]![i + 1]!, grid[j + 1]![i]!);
  // --- eyes: ball, and lids as a ring around the almond opening
  for (const g of [-1, 1]) {
    const c: V3 = [g * e.x, 0, 72], r = 12.4, n = fine ? 14 : 8, base = pos.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * 2.1, b = (j / n - 0.5) * 1.7, d: V3 = [sin(a) * cos(b), sin(b), cos(a) * cos(b)]; const q = d[2] > 0.88 ? 0.55 * step(0.88, 0.96, d[2]) : 0; put([c[0] + d[0] * (r + q), c[1] + d[1] * (r + q), c[2] + d[2] * (r + q)], mix(TILE.eye[0], TILE.eye[2], 0.5 + d[0] * 0.55), mix(TILE.eye[1], TILE.eye[3], 0.5 - d[1] * 0.55), false, d); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = base + j * (n + 1) + i; quad(k, k + 1, k + n + 2, k + n + 1); }
    const A = fine ? 30 : 14, rings = fine ? [0, 0.05, 0.3, 0.62, 1] : [0, 0.3, 1], W = 14.2, lids: number[][] = [];
    const edge = (a: number, shut: number): [number, number] => { const x = cos(a) * W, t = max(0, 1 - (x / W) ** 2), y = sin(a) >= 0 ? e.open * t ** 0.62 : -e.low * t ** 0.8; return [x, mix(y, -e.low * 0.98 * t ** 0.8 - 0.2, shut * (sin(a) >= 0 ? 1 : 0)) + (g * x * e.tilt) / W * g]; };
    const lidAt = (a: number, k: number, shut: number): V3 => { const [ex, ey] = edge(a, shut), ox = cos(a) * 19.5, oy = sin(a) * (sin(a) > 0 ? 12.5 : 11.5), x = mix(ex, ox, k), y = mix(ey, oy, k ** (sin(a) > 0 ? 1.15 : 1)), over = k < 0.04 ? 0.35 : 1.25 + (sin(a) > 0 ? 0.5 * bell(k - 0.25, 0.2) : 0), on = sqrt(max(0, (r + over) ** 2 - x * x - y * y)) + c[2], skin = front(s, c[0] + x, y) + 0.12, hood = sin(a) > 0 ? e.hood * bell(k - 0.55, 0.2) * sin(a) : 0; return [c[0] + x, y - hood * 0.9, mix(max(on, k > 0.5 ? skin - 1 : 0), skin, step(0.3, 0.95, k)) + hood * 0.6]; };
    for (const k of rings) lids.push(Array.from({ length: A + 1 }, (_, i) => { const a = (i / A) * 2 * PI, p = lidAt(a, k, 0), z = lidAt(a, k, 1), t = uvOf([p[0], p[1], p[2]]); return k === 0 ? put([p[0], p[1], p[2] - 0.7], TILE.lash[0], TILE.lash[1], false, null, [z[0] - p[0], z[1] - p[1], z[2] - p[2]]) : put(p, t[0], t[1], false, k === 1 ? slope(s, p) : null, [z[0] - p[0], z[1] - p[1], z[2] - p[2]]); }));
    for (let j = 0; j + 1 < lids.length; j++) for (let i = 0; i < A; i++) quad(lids[j]![i + 1]!, lids[j]![i]!, lids[j + 1]![i]!, lids[j + 1]![i + 1]!);
    // Lashes: a dark fringe on the upper edge
    if (fine) { const L = Array.from({ length: 13 }, (_, i) => { const a = 0.18 + (i / 12) * (PI - 0.36), p = lidAt(a, 0.05, 0), z = lidAt(a, 0.05, 1), q: V3 = [z[0] - p[0], z[1] - p[1], z[2] - p[2]], o = cos(a) * g > 0 ? 1.2 : 0.8; return [put([p[0], p[1] - 0.2, p[2] + 0.1], TILE.lash[0], TILE.lash[1], false, [0, 0.3, 0.95], q), put([p[0] + cos(a) * 0.9 * o, p[1] + 0.5 * o, p[2] + 2.1 * o], TILE.lash[0], TILE.lash[1], false, [0, 0.3, 0.95], [q[0], q[1] * 1.12, q[2] - 0.5])] as const; }); for (let i = 0; i < 12; i++) { quad(L[i]![0], L[i + 1]![0], L[i + 1]![1], L[i]![1]); quad(L[i + 1]![0], L[i]![0], L[i]![1], L[i + 1]![1]); } }
  }
  // --- ears: rim, hollow and lobe on a tilted oval
  for (const g of [-1, 1]) {
    const A = fine ? 22 : 10, h = s.ear.h / 2, side = cast(s, g * 1.62, Math.atan2(s.ear.y - HUB[1], 80)), rings = [[0.62, -7, 0.86], [0.98, 0.42, 1], [1, 0.72, 1], [0.9, 0.92, 1], [0.8, 0.78, 1], [0.66, 0.5, 1], [0.38, 0.32, 1], [0.0, 0.18, 1]] as const, at: number[][] = [];
    for (const [k, o] of rings) at.push(Array.from({ length: A + 1 }, (_, i) => { const a = (i / A) * 2 * PI, lobe = step(-0.45, -1, sin(a)), v = sin(a) * h * k * (1 - 0.06 * lobe), w = cos(a) * h * 0.55 * k * (1 - 0.3 * lobe) * (sin(a) > 0 ? 1.1 : 0.95), lie = -w * 0.55 + v * 0.02, y = s.ear.y + v + w * 0.12, f = side[2] - 7 + w - v * 0.2, out = (o < 0 ? o : o * s.ear.out) * (1 - 0.3 * lobe) + (o < 0 ? 0 : max(0, lie) * 0.5) - (k > 0.5 && cos(a) > 0.55 && sin(a) < 0.5 && o > 0 ? 3.2 * (cos(a) - 0.4) : 0); const p: V3 = [side[0] + g * out, y, f]; const t = uvOf([side[0], y * 0.6 + s.ear.y * 0.4, side[2] + w * 0.3]); return put(p, t[0], t[1]); }));
    for (let j = 0; j + 1 < at.length; j++) for (let i = 0; i < A; i++) if (g > 0) quad(at[j]![i]!, at[j + 1]![i]!, at[j + 1]![i + 1]!, at[j]![i + 1]!); else quad(at[j]![i + 1]!, at[j + 1]![i + 1]!, at[j + 1]![i]!, at[j]![i]!);
  }
  // --- teeth and tongue behind the lips
  for (const up of [true, false]) { const n = fine ? 12 : 6, a = Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * 2 - 1, x = t * m.w * 0.43, f = m.f - 11 - 11 * t * t, y = m.y + (up ? 5 : -5.5); return [0, 1].map((k) => put([x, up ? y - (k ? 0 : 9 - 1.5 * t * t) : y - (k ? 8 : 0), f - k], mix(TILE.teeth[0], TILE.teeth[2], i / n), k ? TILE.teeth[1] : TILE.teeth[3], !up, [t * 0.4, 0, 0.9])); }); for (let i = 0; i < n; i++) if (up) quad(a[i]![0]!, a[i + 1]![0]!, a[i + 1]![1]!, a[i]![1]!); else quad(a[i]![1]!, a[i + 1]![1]!, a[i + 1]![0]!, a[i]![0]!); }
  { const n = 6, b = pos.length / 3; for (let j = 0; j <= 4; j++) for (let i = 0; i <= n; i++) { const a = (i / n) * PI, t = j / 4; put([cos(a) * -13 * (1 - 0.5 * t * t), m.y - 7.5 + sin(a) * 5, m.f - 34 + 20 * t], mix(TILE.gum[0], TILE.gum[2], 0.5), mix(TILE.gum[1], TILE.gum[3], 0.5), true); } for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) { const k = b + j * (n + 1) + i; quad(k, k + 1 + n + 1, k + n + 1, k); idx.length -= 3; idx.push(k, k + 1, k + n + 2); } }
  hairOf(s, fine, put, quad, idx);

  // --- normals: worked out from the shape, except where the volumes know better; expressions as offsets
  const count = pos.length / 3, P = new Float32Array(pos), I = new Uint32Array(idx), normals = (q: Float32Array) => { const n = new Float32Array(count * 3); for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i]! * 3, I[i + 1]! * 3, I[i + 2]! * 3], ux = q[b]! - q[a]!, uy = q[b + 1]! - q[a + 1]!, uz = q[b + 2]! - q[a + 2]!, vx = q[c]! - q[a]!, vy = q[c + 1]! - q[a + 1]!, vz = q[c + 2]! - q[a + 2]!, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const k of [a, b, c]) { n[k] = n[k]! + nx; n[k + 1] = n[k + 1]! + ny; n[k + 2] = n[k + 2]! + nz; } } for (let i = 0; i < count; i++) { const l = hypot(n[i * 3]!, n[i * 3 + 1]!, n[i * 3 + 2]!) || 1; for (let k = 0; k < 3; k++) n[i * 3 + k] = n[i * 3 + k]! / l; } return n; };
  const geo = normals(P), N = new Float32Array(geo); soft.forEach((n, i) => { if (n) N.set(n, i * 3); });
  const hairFrom = hairStart, morphs = MORPHS.map((_, k) => { const d = new Float32Array(count * 3); for (let i = 0; i < count; i++) { if (i >= hairFrom) continue; const p: V3 = [P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!]; d.set(k === 3 ? fixed[i]! : move(s, k, p, low[i]!), i * 3); } const q = P.map((v, i) => v + d[i]!), n = normals(q); return { pos: d, nor: n.map((v, i) => (i < hairFrom * 3 ? v - geo[i]! : 0)) }; });
  return { pos: P, nor: N, uv: new Float32Array(uv), idx: I, morphs };
}

let hairStart = 0;
type Put = (p: V3, u: number, v: number, low?: boolean, n?: V3 | null) => number;
/** Height of the hairline at a turn of the head (0 = forehead, π = nape). */
const lineAt = (s: HeadSpec, turn: number) => { const a = abs(turn), l = s.hair.line; let i = 0; while (i < l.length - 2 && a > l[i + 1]![0]) i++; const [p, q] = [l[i]!, l[i + 1]!]; return mix(p[1], q[1], step(p[0], q[0], a)); };
/** A cap that grows out of the skin at the hairline, and loose locks on it. */
function hairOf(s: HeadSpec, fine: boolean, put: Put, quad: (a: number, b: number, c: number, d: number) => void, idx: number[]): void {
  hairStart = put([0, 0, 0], 0, 0); const h = s.hair, r = random(h.seed), wavy = h.kind === 'dalgali', C = fine ? (wavy ? 60 : 104) : 34, R = fine ? (wavy ? 18 : 27) : 10, rows: number[][] = [], hu = (a: number) => mix(TILE.hair[0], TILE.hair[2], clamp(a)), hv = (a: number) => mix(TILE.hair[1], TILE.hair[3], clamp(a));
  /** Thickness of the hair at a place: short at the sides, full on top, longest where it falls over the forehead. */
  const clump = (a: number, y: number, z: number) => { // round tufts side by side: height over the nearest middle
    const X = a, Y = y, i = floor(X), j = floor(Y); let best = 9; for (let p = i - 1; p <= i + 1; p++) for (let q = j - 1; q <= j + 1; q++) best = min(best, hypot(p + 0.15 + 0.7 * hash(p, q, z) - X, q + 0.15 + 0.7 * hash(p, q, z + 1) - Y)); return 1 - min(1, best) ** 1.4; };
  const thick = (turn: number, y: number, k: number) => {
    const top = wavy ? step(22, 74, y) : step(38, 84, y), back = step(1.5, 2.6, abs(turn)), t = mix(h.side, h.top * (1 - 0.35 * back), top);
    if (!wavy) return max(0, t * step(0, 0.1, k) + h.curl * (clump(turn * 7.6, y * 0.115, 3) - 0.55) * mix(0.25, 1, top) * step(-0.02, 0.05, k) + h.curl * 0.35 * clump(turn * 17, y * 0.26, 8) * top);
    const roll = bell(turn - 0.1, 0.95) * bell(k - 0.32, 0.27), wave = sin(turn * 8 + y * 0.05 + 2.2 * sin(y * 0.045 + 1)) * 2.4 + sin(turn * 19 - y * 0.11) * 1.4; // rolls up over the forehead
    return max(0, t * step(0, 0.13, k) + wave * top * step(0.05, 0.3, k) + 13 * roll * top);
  };
  for (let j = 0; j <= R; j++) rows.push(Array.from({ length: C + 1 }, (_, i) => { const turn = ((i / C) * 2 - 1) * PI, jag = wavy ? 0 : 6.5 * clump(turn * 8.4, 0.5, 21) * step(1.1, 0.7, abs(turn)) + 1.5 * noise(turn * 14, 1, 5), y0 = lineAt(s, turn) - jag, k = (j / R) ** 1.25; const base = cast(s, turn, Math.atan2(y0 - HUB[1], 86)); let up = Math.atan2(base[1] - HUB[1], hypot(base[0], base[2] - HUB[2])); up = mix(up, PI / 2, k); const skin = cast(s, turn, up), t = j ? thick(turn, skin[1], k) : -0.8, n = slope(s, skin, 2); return put([skin[0] + n[0] * t, skin[1] + n[1] * t, skin[2] + n[2] * t], hu(0.05 + 0.9 * abs(((i / C) * 5) % 2 - 1)), hv(0.04 + 0.7 * k)); }));
  for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) quad(rows[j]![i]!, rows[j]![i + 1]!, rows[j + 1]![i + 1]!, rows[j + 1]![i]!);
  /** A flat lock with a raised middle along the given places. */
  const lock = (pts: V3[], nrm: V3[], wide: number, tone: number) => { const n = pts.length, a = pts.map((p, i) => { const q = pts[min(n - 1, i + 1)]!, o = pts[max(0, i - 1)]!, d: V3 = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], m = nrm[i]!, c: V3 = [d[1] * m[2] - d[2] * m[1], d[2] * m[0] - d[0] * m[2], d[0] * m[1] - d[1] * m[0]], l = hypot(...c) || 1, w = (wide * (i === n - 1 ? 0.08 : i ? 1 - 0.55 * (i / n) ** 2 : 0.7)) / l, v = hv(0.05 + 0.85 * (i / (n - 1))), u = tone; return [put([p[0] - c[0] * w, p[1] - c[1] * w, p[2] - c[2] * w], hu(u), v), put([p[0] + m[0] * wide * 0.3, p[1] + m[1] * wide * 0.3, p[2] + m[2] * wide * 0.3], hu(u + 0.05), v), put([p[0] + c[0] * w, p[1] + c[1] * w, p[2] + c[2] * w], hu(u + 0.1), v)] as const; }); for (let i = 0; i + 1 < n; i++) { const [p, q] = [a[i]!, a[i + 1]!]; quad(p[0], p[1], q[1], q[0]); quad(p[1], p[2], q[2], q[1]); quad(q[0], q[2], p[2], p[0]); } };
  void idx; if (!wavy) return; const count = Math.round(136 * (fine ? 1 : 0.3)), S = fine ? 7 : 4;
  for (let i = 0; i < count; i++) { // locks: the front ones start behind the hairline, go up and over to the figure's left and end in a hook on the forehead; the others lie back
    const fringe = i < count * 0.42, turn = fringe ? mix(-0.75, 0.95, r()) : (r() * 2 - 1) * 2.8, y0 = fringe ? mix(70, 97, r()) : mix(46, 102, sqrt(r())), len = fringe ? mix(38, 62, r()) : mix(26, 46, r()), root = cast(s, turn, Math.atan2(y0 - HUB[1], 92 * sqrt(max(0.03, 1 - ((y0 - 28) / 80) ** 2)))), sway = r() - 0.5, ph = r() * 6, swing = mix(0.12, 0.4, r()), pts: V3[] = [], ns: V3[] = [], T0 = thick(turn, root[1], 0.45);
    let p = root; const drop = fringe ? mix(0.5, 1.5, step(-0.2, 0.9, turn)) : 0.8;
    for (let j = 0; j < S; j++) {
      const t = j / (S - 1), n = slope(s, p, 2), hl = lineAt(s, Math.atan2(p[0], p[2] - HUB[2])), over = p[1] > hl ? thick(Math.atan2(p[0], p[2] - HUB[2]), p[1], clamp((p[1] - hl) / 48)) : 2, lift = fringe ? mix(T0 * 0.8, max(3, over * 0.75), step(0, 0.7, t)) + 3.5 * sin(t * PI) : max(1.5, over) + 1.2; pts.push([p[0] + n[0] * lift, p[1] + n[1] * lift, p[2] + n[2] * lift]); ns.push(n);
      const d: V3 = fringe ? [0.62 + sway * 0.6 + swing * cos(ph + t * 6), 0.15 - drop * 1.6 * t, 1 - 0.8 * t + swing * sin(ph + t * 6)] : [sin(turn) * 0.8 + sway * 0.7 + swing * cos(ph + t * 7), -0.15 - drop * t, cos(turn) * 0.3 - 0.7 + swing * sin(ph + t * 7)], dot = d[0] * n[0] + d[1] * n[1] + d[2] * n[2], q: V3 = [d[0] - n[0] * dot, d[1] - n[1] * dot, d[2] - n[2] * dot], l = hypot(...q) || 1, a = len / (S - 1);
      p = [p[0] + (q[0] / l) * a, p[1] + (q[1] / l) * a, p[2] + (q[2] / l) * a]; const off = flesh(s, ...p), g = slope(s, p, 2); p = [p[0] - g[0] * off, p[1] - g[1] * off, p[2] - g[2] * off];
    }
    lock(pts, ns, fringe ? mix(5, 9.5, r()) : mix(5, 8.5, r()), 0.05 + 0.8 * r());
  }
}

const rgb = (h: string): V3 => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as V3;
/** Paints skin, brows, beard, lips, eye, hair and teeth; alpha is the roughness. sRGB bytes, `N` x `N`. */
export function paintHead(s: HeadSpec, N: number): Uint8Array {
  const out = new Uint8Array(N * N * 4), r = random(s.hair.seed + 5), base = rgb(s.skin), blush = rgb(s.blush), lipC = rgb(s.lip), hairC = rgb(s.hair.color), browC = rgb(s.brows.color), beardC = rgb(s.beard.color), m = s.mouth, e = s.eye, h = s.hair;
  // Hairs are drawn on a flat sheet in front of the face first, four to the millimetre
  const W = 640, H = 880, X0 = -80, Y0 = -130, ink = new Float32Array(W * H), tone = new Uint8Array(W * H);
  const hairline = (x: number, y: number, dx: number, dy: number, w: number, a: number, t: number) => { const n = Math.ceil(hypot(dx, dy) * 4); for (let i = 0; i <= n; i++) { const k = i / n, cx = (x + dx * k - X0) * 4, cy = (y + dy * k - Y0) * 4, R = w * 4 * (1 - 0.65 * k); for (let q = floor(cy - R - 1); q <= cy + R + 1; q++) for (let p = floor(cx - R - 1); p <= cx + R + 1; p++) { if (p < 0 || q < 0 || p >= W || q >= H) continue; const c = clamp(R + 0.6 - hypot(p - cx, q - cy)) * a, at = q * W + p; if (c > ink[at]!) { ink[at] = c; tone[at] = t; } } } };
  for (const g of [-1, 1]) {
    const b = s.brows.pts; for (let i = 0; i < s.brows.n; i++) { const t = r(), k = t * (b.length - 1), j = min(b.length - 2, floor(k)), q = k - j, [ax, ay, ah] = b[j]!, [bx, by, bh] = b[j + 1]!, half = mix(ah, bh, q), v = (r() + r() - 1) * half, x = mix(ax, bx, q), y = mix(ay, by, q) + v, a = mix(1.15, -0.15, t ** 0.7) - v * 0.12, L = mix(4.2, 6.2, r()) * (1 - 0.35 * t); hairline(g * x, y, g * cos(a) * L, sin(a) * L * (v > 0 && t > 0.3 ? 0.4 : 1), 0.34, 0.66 + 0.32 * r(), 1); }
    const st = s.beard.stache; if (st) for (let i = 0; i < 380 * st; i++) { const t = r() ** 0.8, x = 2.2 + t * (m.w / 2 + 3.5), top = mix(m.y + m.up + 9.2, m.y + 5.2, t ** 1.15), y = top - r() * mix(6.4, 4, t), a = mix(-1.25, -0.72, t); hairline(g * x, y, g * cos(a) * 3.6, sin(a) * 3.6, 0.26, 0.6 + 0.35 * r(), 2); }
    const ch = s.beard.chin; if (ch) { for (let i = 0; i < 620 * ch; i++) { const t = r(), x = t * 33, y = s.chinY + 6 + 12 * t * t + r() * mix(11, 6, t); hairline(g * x, y, g * 0.8 + r() - 0.5, -2.6, 0.25, (0.55 + 0.35 * r()) * (1 - 0.5 * t), 2); } for (let i = 0; i < 26 * ch; i++) hairline((r() - 0.5) * 8, m.y - m.low - 2.5 - r() * 5, (r() - 0.5) * 0.8, -2.4, 0.2, 0.55, 2); }
  }
  const sheet = (x: number, y: number): [number, number] => { const p = (x - X0) * 4, q = (y - Y0) * 4, i = floor(p), j = floor(q); if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return [0, 0]; const u = p - i, v = q - j, a = j * W + i; return [mix(mix(ink[a]!, ink[a + 1]!, u), mix(ink[a + W]!, ink[a + W + 1]!, u), v), tone[a]! || tone[a + 1]! || tone[a + W]!]; };
  const M = 80, places: V3[][] = Array.from({ length: M + 1 }, (_, j) => Array.from({ length: M + 1 }, (_, i) => cast(s, TURN((i / M) * 2 - 1), UP(1 - j / M))));
  const cave: number[][] = places.map((row) => row.map((p) => { const n = slope(s, p, 1.5); return clamp(flesh(s, p[0] + n[0] * 7, p[1] + n[1] * 7, p[2] + n[2] * 7) / 7); })), SH = Math.round(N * SKIN_V);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = (j * N + i) * 4; let c: V3 = [base[0], base[1], base[2]], rough = 0.55; const to = (t: V3, k: number) => { c = [mix(c[0], t[0], k), mix(c[1], t[1], k), mix(c[2], t[2], k)]; }, dark = (k: number) => { c = [c[0] * k, c[1] * k ** 1.12, c[2] * k ** 1.2]; };
    if (j < SH + 3) {
      { const g = TURN((i / N) * 2 - 1), v = j / SH; if (abs(g) > 1.9 && v < 0.55) { c = [hairC[0] * 0.8, hairC[1] * 0.8, hairC[2] * 0.8]; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 178; continue; } } // under the hair at the back
      const a = (i / N) * M, b = min(1, j / SH) * M, p = min(M - 1, floor(a)), q = min(M - 1, floor(b)), u = a - p, v = b - q, L = (k: number) => mix(mix(places[q]![p]![k]!, places[q]![p + 1]![k]!, u), mix(places[q + 1]![p]![k]!, places[q + 1]![p + 1]![k]!, u), v), x = L(0), y = L(1), f = L(2), ax = abs(x), turn = Math.atan2(x, f - HUB[2]), hl = lineAt(s, turn);
      if (y > hl + 9) { const k = 0.72 + 0.2 * ((i * 7 + j * 13) % 5) / 5; out[o] = hairC[0] * k; out[o + 1] = hairC[1] * k; out[o + 2] = hairC[2] * k; out[o + 3] = 178; continue; } // under the cap of hair
      const face = f > 25, hole = mix(mix(cave[q]![p]!, cave[q]![p + 1]!, u), mix(cave[q + 1]![p]!, cave[q + 1]![p + 1]!, u), v), line = lipLine(s, x), n1 = noise(x * 0.09 + 9, y * 0.09, f * 0.09), n2 = noise(x * 0.42, y * 0.42, f * 0.42), n3 = noise(x * 1.7, y * 1.7, f * 1.7), ahead = step(25, 60, f);
      if (face) to(blush, 0.42 * bell(ax - 40, 16) * bell(y + 30, 15) * ahead + 0.4 * bell(ax, 13) * bell(y - s.nose.tipY + 1, 10) * ahead + 0.12 * bell(ax, 30) * bell(y - s.chinY - 10, 12) * ahead); to(blush, 0.35 * bell(ax - s.w, 9) * bell(y + 20, 34) * step(20, -5, f) + 0.16 * n1); if (face) to([min(255, base[0] * 1.03), base[1] * 1.02, base[2] * 0.93], 0.35 * bell(ax, 45) * bell(y - 45, 26));
      dark(mix(0.9 + 0.13 * n1, 1, 0.45) * (0.965 + 0.07 * n2) * (0.975 + 0.05 * n3) * mix(0.62, 1, step(0.1, 0.85, hole))); if (face) { dark(1 - 0.17 * bell(ax - e.x + 3, 13) * bell(y + 11, 5) * ahead); to([150, 92, 74], 0.24 * bell(ax - e.x, 14) * bell(y - 6, 4.5) * ahead); dark(1 - 0.3 * bell(y - (e.open + 3.4 - ((ax - e.x) / 15) ** 2 * 4), 0.8) * step(15, 12, abs(ax - e.x)) * ahead); } // lid and its fold
      if (s.beard.shadow) { const jaw = step(m.y + 14, m.y + 2, y) * step(s.w * 1.02, s.w * 0.9, ax) * step(-12, 14, f), lipZone = bell(ax, 24) * bell(y - m.y - 11, 6) * ahead, k = max(jaw * 0.55, lipZone) * s.beard.shadow * (0.7 + 0.6 * n2); to([92, 84, 82], 0.5 * k); }
      if (face) { const t = ax / (m.w / 2), up = line + m.up * (1 - t ** 1.7) * (1 - 0.16 * bell(x, 3)), lo = line - m.low * (1 - t ** 2.1); if (t < 1.02 && f > 40) { const k = step(lo - 1, lo + 1, y) * step(up + 0.8, up - 0.8, y); to(lipC, 0.82 * k * (0.86 + 0.28 * n2)); dark(1 - 0.1 * k * noise(x * 1.5, y * 0.25, 2)); if (k > 0.4) rough = 0.36; } dark(1 - 0.62 * bell(y - line, 0.75) * step(1.08, 0.9, t) * ahead); }
      for (const [mx, my, mr] of s.moles) { const d = hypot(x - mx, y - my); if (d < mr * 2 && f > 0) to([92, 54, 40], 0.75 * step(mr * 1.4, mr * 0.6, d)); }
      if (face) { const nost = bell(ax - 6.7, 3) * bell(y - s.nose.tipY + 10, 2.4) * step(80, 90, f); to([58, 26, 22], 0.85 * clamp(nost * 1.3)); rough -= 0.13 * (bell(ax, 9) * bell(y - s.nose.tipY, 9) + 0.6 * bell(ax, 30) * bell(y - 42, 20)) * ahead; } rough += 0.05 * n3;
      if (f > 25) { const [k, t] = sheet(x, y); if (k > 0) { to(t === 1 ? browC : beardC, k); rough = mix(rough, 0.62, k); } }
      // Short hair is painted on the skin: thicker towards the cap, thinning out below the line and in front of the ears
      const side = step(0.75, 1.15, abs(turn)), burn = side * step(1.62, 1.42, abs(turn)) * step(-30, -8, y) * (h.fade > 20 ? 0.35 : 1), grow = step(hl - mix(2.5, h.fade, side), hl + mix(1, 7, side), y), k = clamp(max(grow, burn * 0.72)) * (0.72 + 0.5 * noise(x * 2.1, y * 0.9, f * 2.1)); to(hairC, clamp(k) * 0.94); rough = mix(rough, 0.68, clamp(k));
    } else {
      const u = i / N, v = j / N, inT = (t: readonly [number, number, number, number]) => u >= t[0] - 0.004 && u <= t[2] + 0.004 && v >= t[1] - 0.004 && v <= t[3] + 0.004;
      if (inT(TILE.eye)) { const x = ((u - TILE.eye[0]) / (TILE.eye[2] - TILE.eye[0]) - 0.5) / 0.55, y = ((v - TILE.eye[1]) / (TILE.eye[3] - TILE.eye[1]) - 0.5) / 0.55, d = hypot(x, y) * 12.4, a = Math.atan2(y, x), iris = rgb(s.iris); c = [214, 202, 190]; to([204, 142, 126], 0.55 * step(7, 12, abs(x) * 12.4)); dark(1 - 0.42 * step(1, -5, y * 12.4)); dark(1 - 0.25 * step(6, 11, abs(x) * 12.4)); const vein = noise(a * 7, d * 0.7, 4); to([205, 120, 110], 0.16 * step(0.6, 0.85, vein)); if (d < 6.9) { const k = step(6.8, 6.1, d), ray = noise(a * 13, d * 0.4, 1); const t: V3 = [iris[0] * (0.7 + 0.8 * ray), iris[1] * (0.7 + 0.75 * ray), iris[2] * (0.7 + 0.65 * ray)]; to(t, k); dark(1 - 0.72 * step(4.9, 6.6, d) * k); dark(1 - 0.35 * step(1, -5, y * 12.4) * k); to([9, 6, 5], step(2.7, 2.2, d)); } rough = 0.05; }
      else if (inT(TILE.hair)) { const x = (u - TILE.hair[0]) / (TILE.hair[2] - TILE.hair[0]), y = (v - TILE.hair[1]) / (TILE.hair[3] - TILE.hair[1]), curl = s.hair.kind === 'kivircik', k = curl ? noise(x * 70, y * 34, 2) * 0.6 + noise(x * 30, y * 15, 7) * 0.5 : noise(x * 150, y * 5, 2) * 0.55 + noise(x * 46, y * 2.4, 7) * 0.55, l = rgb(s.hair.light); c = [hairC[0], hairC[1], hairC[2]]; dark(curl ? 0.25 + 1.15 * k : 0.45 + 0.75 * k); to(l, step(0.55, 0.98, k) * (curl ? 0.6 : 0.22 + 0.4 * y)); rough = curl ? 0.8 : 0.66; }
      else if (inT(TILE.teeth)) { const x = ((u - TILE.teeth[0]) / (TILE.teeth[2] - TILE.teeth[0])) * 12; c = [236, 229, 214]; dark(1 - 0.35 * bell(abs((x % 1) - 0.5) - 0.5, 0.07)); dark(1 - 0.3 * step(3, 6, abs(x - 6))); rough = 0.2; }
      else if (inT(TILE.gum)) { const y = (v - TILE.gum[1]) / (TILE.gum[3] - TILE.gum[1]); c = y > 0.78 ? [30, 9, 9] : y > 0.38 ? [176, 84, 82] : [112, 42, 42]; rough = 0.6; } else { c = [20, 13, 11]; rough = 0.8; }
    }
    out[o] = clamp(c[0], 0, 255); out[o + 1] = clamp(c[1], 0, 255); out[o + 2] = clamp(c[2], 0, 255); out[o + 3] = 255 * clamp(rough, 0.03, 1);
  } return out;
}
