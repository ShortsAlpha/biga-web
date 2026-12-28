import type { WorldData } from '@shared/world';
import { ARCHES } from './kibris';
import type { Pier, Structure } from './structures';
import type { Deck } from './surface';

/**
 * How the water runs: every stretch of water as one line from its spring to its mouth. No three.js here.
 * `run` is the way along the water in metres of a stream that flows at the usual pace: where it is narrow or falls, a real
 * metre counts for less. A pattern that moves evenly along `run` is therefore quicker there, for ever and without a break.
 */
export interface Course { x: number[]; z: number[]; y: number[]; /** To the right of the current, unit length. */ rx: number[]; rz: number[]; half: number[]; run: number[]; /** 0..1, how much it falls here. */ steep: number[]; river: boolean; /** The points came in this order (1) or the other way round. */ sign: 1 | -1 }
/** Something the water has to go around, from end to end along the current: side, run, side, run, radius, kind 1 = in the water. */
export interface Rock { a: [number, number]; b: [number, number]; r: number; x: number; z: number }
/** A bridge over the water: from run to run, height of its underside over the water. */
export interface Roof { from: number; to: number; h: number; x: number; z: number }
export interface Spot { c: Course; run: number; side: number; d: number; i: number; t: number }

/** Usual pace of the river's surface in midstream, m/s. */
export const PACE = 0.72;
/** Wide water is slow, narrow and falling water quick; the ditches and brooks hardly hurry at all. */
export const pace = (half: number, steep: number, river: boolean) => Math.min(1.3, Math.max(0.65, (2.5 / half) ** 0.6)) * (1 + 0.25 * steep) * (river ? 1 : 0.55);

export function coursesOf(parts: Structure[], water: WorldData['water']): { courses: Course[]; of: Map<Structure, { c: Course; from: number }> } {
  const raw: { x: number[]; z: number[]; y: number[]; half: number[]; s: number[]; rx: number[]; rz: number[]; parts: { p: Structure; from: number; n: number }[] }[] = [];
  for (const p of parts) {
    const w = p.water; if (!w) continue; const n = w.uv.length / 4; if (n < 2) continue; let c = raw.at(-1); const v0 = w.uv[1]!, x0 = p.x + (w.pos[0]! + w.pos[3]!) / 2, z0 = p.z + (w.pos[2]! + w.pos[5]!) / 2;
    const joins = !!c && v0 > 0 && Math.abs(c.s.at(-1)! - v0) < 0.01 && Math.hypot(c.x.at(-1)! - x0, c.z.at(-1)! - z0) < 0.1; if (!c || !joins) raw.push((c = { x: [], z: [], y: [], half: [], s: [], rx: [], rz: [], parts: [] }));
    c.parts.push({ p, from: joins ? c.x.length - 1 : 0, n });
    for (let i = joins ? 1 : 0; i < n; i++) { const a = i * 6, dx = w.pos[a + 3]! - w.pos[a]!, dz = w.pos[a + 5]! - w.pos[a + 2]!, l = Math.hypot(dx, dz) || 1; c.x.push(p.x + (w.pos[a]! + w.pos[a + 3]!) / 2); c.z.push(p.z + (w.pos[a + 2]! + w.pos[a + 5]!) / 2); c.y.push(w.pos[a + 1]!); c.half.push(l / 2); c.s.push(w.uv[i * 4 + 1]!); c.rx.push(dx / l); c.rz.push(dz / l); }
  }
  const courses: Course[] = [], of = new Map<Structure, { c: Course; from: number }>(); let start = 0;
  for (const c of raw) {
    // The map draws water in the direction it flows; only where the ground clearly says otherwise the line is turned round
    const N = c.x.length, river = water.some((w) => w.w > 8 && Math.hypot(w.p[0]! - c.x[0]!, w.p[1]! - c.z[0]!) < 6), sign = !river && c.y[N - 1]! > c.y[0]! + 0.3 ? -1 : 1;
    const len = c.s.map((s, i) => (i ? s - c.s[i - 1]! : 0)), fall = c.y.map((_, i) => { const a = Math.max(0, i - 2), b = Math.min(N - 1, i + 2); return Math.max(0, ((c.y[a]! - c.y[b]!) * sign) / Math.max(1, c.s[b]! - c.s[a]!)); }), steep = fall.map((f) => Math.min(1, f * 70)), v = c.half.map((h, i) => pace(h, steep[i]!, river)), run: number[] = [];
    if (sign > 0) { let r = start; for (let i = 0; i < N; i++) { if (i) r += len[i]! / ((v[i]! + v[i - 1]!) / 2); run.push(r); } start = r + 60; } else { let r = start; for (let i = N - 1; i >= 0; i--) { run[i] = r; if (i) r += len[i]! / ((v[i]! + v[i - 1]!) / 2); } start = r + 60; } // no two waters share a number
    const q: Course = { x: c.x, z: c.z, y: c.y, rx: c.rx.map((k) => k * sign), rz: c.rz.map((k) => k * sign), half: c.half, run, steep, river, sign }; courses.push(q); for (const p of c.parts) of.set(p.p, { c: q, from: p.from });
  }
  return { courses, of };
}

/** Attributes of one piece of water: side and run, half width and fall per corner, and the direction of the current. */
export function flowOf(p: Structure, o: { c: Course; from: number }): { flow: Float32Array; dir: Float32Array } {
  const n = p.water!.uv.length / 4, flow = new Float32Array(n * 8), dir = new Float32Array(n * 4), { c, from } = o;
  for (let i = 0; i < n; i++) for (const e of [0, 1]) { const k = from + i, a = i * 2 + e; flow.set([(e ? 1 : -1) * c.sign * c.half[k]!, c.run[k]!, c.half[k]!, c.steep[k]!], a * 4); dir.set([c.rz[k]!, -c.rx[k]!], a * 2); }
  return { flow, dir };
}

/** The nearest place on any water within `reach` metres. */
export function spotAt(courses: Course[], x: number, z: number, reach: number): Spot | null {
  let best: Spot | null = null;
  for (const c of courses) for (let i = 1; i < c.x.length; i++) {
    const ax = c.x[i - 1]!, az = c.z[i - 1]!; if (Math.abs(ax - x) > reach + 6 || Math.abs(az - z) > reach + 6) continue;
    const ex = c.x[i]! - ax, ez = c.z[i]! - az, t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), dx = x - ax - ex * t, dz = z - az - ez * t, d = Math.hypot(dx, dz); if (d > reach || (best && d >= best.d)) continue;
    best = { c, i: i - 1, t, d, run: c.run[i - 1]! + (c.run[i]! - c.run[i - 1]!) * t, side: dx * c.rx[i - 1]! + dz * c.rz[i - 1]! };
  }
  return best;
}
/** Where a place `run` along a water is; `side` metres to the right of the middle. Null beyond its ends. */
export function placeAt(c: Course, run: number, side: number): { x: number; y: number; z: number; half: number; dx: number; dz: number } | null {
  let a = 0, b = c.run.length - 1; if (c.sign > 0 ? run < c.run[a]! || run > c.run[b]! : run > c.run[a]! || run < c.run[b]!) return null;
  while (b - a > 1) { const m = (a + b) >> 1; if (c.sign > 0 ? c.run[m]! <= run : c.run[m]! >= run) a = m; else b = m; }
  const t = (run - c.run[a]!) / (c.run[b]! - c.run[a]! || 1), l = (v: number[]) => v[a]! + (v[b]! - v[a]!) * t, rx = l(c.rx), rz = l(c.rz);
  return { x: l(c.x) + rx * side, y: l(c.y), z: l(c.z) + rz * side, half: l(c.half), dx: rz, dz: -rx };
}

/** Piers that stand in the water or at its edge: the round ones of the concrete bridges and the walls between the arches of the stone bridge. */
export function rocksOf(courses: Course[], decks: Deck[], piers: Pier[]): Rock[] {
  const out: Rock[] = [], put = (a: Spot | null, b: Spot | null, r: number, x: number, z: number) => { if (!a || !b || a.c !== b.c) return; const [p, q] = a.run < b.run ? [a, b] : [b, a]; out.push({ a: [p.side, p.run], b: [q.side, q.run], r, x, z }); };
  const wet = (s: Spot | null, r: number) => !!s && s.d < s.c.half[s.i]! + r;
  for (const p of piers) { const s = spotAt(courses, p.x, p.z, 12); if (wet(s, p.r)) put(s, s, p.r, p.x, p.z); }
  for (const d of decks) if (d.low) for (let j = 1; j < ARCHES.length; j++) {
    const s = (ARCHES[j - 1]!.b + ARCHES[j]!.a) / 2, r = (ARCHES[j]!.a - ARCHES[j - 1]!.b) / 2; let i = 0; while (i < d.s.length - 2 && d.s[i + 1]! < s) i++; const t = (s - d.s[i]!) / (d.s[i + 1]! - d.s[i]! || 1), l = (v: number[], o: number) => v[i * 2 + o]! + (v[i * 2 + 2 + o]! - v[i * 2 + o]!) * t, at = (g: number) => [l(d.p, 0) + l(d.n, 0) * g, l(d.p, 1) + l(d.n, 1) * g] as const;
    // The river passes at a slant: the wall is given in short pieces, or a straight line would leave it
    const cut = [0, 0.34, 0.67, 1].map((u) => { const [x, z] = at(d.l0 + (d.l1 - d.l0) * u); return { x, z, s: spotAt(courses, x, z, 12) }; }); for (let k = 1; k < cut.length; k++) { const a = cut[k - 1]!, b = cut[k]!; if (wet(a.s, r) || wet(b.s, r)) put(a.s, b.s, r, (a.x + b.x) / 2, (a.z + b.z) / 2); }
  }
  return out;
}
/** Bridges over the water, for what it mirrors. */
export function roofsOf(courses: Course[], decks: Deck[]): Roof[] {
  const out: Roof[] = [];
  for (const d of decks) { let best: { s: Spot; i: number } | null = null; for (let i = 0; i < d.s.length; i++) { const s = spotAt(courses, d.p[i * 2]!, d.p[i * 2 + 1]!, 6); if (s && (!best || s.d < best.s.d)) best = { s, i }; } if (!best) continue;
    const { s, i } = best, nx = d.n[i * 2]!, nz = d.n[i * 2 + 1]!, x = d.p[i * 2]!, z = d.p[i * 2 + 1]!, a = spotAt(courses, x + nx * d.l0, z + nz * d.l0, 40), b = spotAt(courses, x + nx * d.l1, z + nz * d.l1, 40); if (!a || !b || a.c !== s.c || b.c !== s.c) continue;
    out.push({ from: Math.min(a.run, b.run), to: Math.max(a.run, b.run), h: Math.max(0.8, d.y[i]! - (d.low ? 0.9 : d.thick) - s.c.y[s.i]!), x, z }); }
  return out;
}

const mix = (n: number) => { let h = Math.imul(n | 0, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** One thing on the water. `kind` 0 a leaf, 1 a twig; `v` a number of its own, 0..1. */
export interface Afloat { x: number; y: number; z: number; yaw: number; kind: 0 | 1; v: number; size: number }
/** Two lanes: midstream and the slow water beside it; how fast, how far apart, how far from the middle. */
const LANES = [{ v: 0.98, gap: 5.5, mid: 0.42, base: 0 }, { v: 0.6, gap: 9, mid: 0.74, base: 1 << 20 }] as const;
/**
 * What drifts past within `reach` metres of a spot at the moment `t` (seconds of the server's clock). Each thing has a number and
 * starts at the spring at a time that follows from it, so everybody sees the same leaf at the same place, also behind a bridge.
 */
export function afloat(near: Spot, reach: number, t: number, rocks: readonly Rock[], out: Afloat[], share = 1): Afloat[] {
  out.length = 0; const { c } = near, most = pace(0.9, 1, c.river);
  for (const l of LANES) {
    const gap = l.gap * (c.river ? 1 : 2.6), way = t * PACE * l.v, span = reach / Math.min(most, 0.35 + 0.3 * +c.river);
    for (let k = Math.ceil((near.run - span - gap - way) / gap), end = (near.run + span - way) / gap; k <= end; k++) {
      const id = Math.imul(k % 0x100000, 7) + l.base, r = mix(id); if (mix(id + 3) > 0.72 * share) continue; // now and then none at all
      const run = k * gap + way + r * gap, sway = Math.sin(run * 0.11 + r * 40), side = (mix(id + 1) < 0.5 ? -1 : 1) * l.mid * Math.sqrt(mix(id + 2)) + 0.1 * sway, p = placeAt(c, run, 0); if (!p) continue;
      const half = Math.max(0.25, p.half - 0.18); let x = Math.max(-half, Math.min(half, side * p.half));
      for (const q of rocks) { // around the pier, on the side with more water
        const u = Math.min(1, Math.max(0, (run - q.a[1]) / (q.b[1] - q.a[1] || 1))), over = Math.max(q.a[1] - run, run - q.b[1], 0); if (over > 4) continue;
        const m = q.a[0] + (q.b[0] - q.a[0]) * u, w = q.r + 0.22, go = x > m ? (half - m > w + 0.15 ? 1 : -1) : m + half > w + 0.15 ? -1 : 1, want = go > 0 ? Math.max(x, m + w) : Math.min(x, m - w), e = 1 - over / 4; x += (want - x) * e * e * (3 - 2 * e);
      }
      x = Math.max(-half, Math.min(half, x)); const kind = mix(id + 4) < 0.2 ? 1 : 0, turn = r * 6.283 + run * (kind ? 0.03 : 0.12) * (r < 0.5 ? 1 : -1) + sway * 0.4;
      out.push({ x: p.x - p.dz * x, y: p.y, z: p.z + p.dx * x, yaw: turn, kind, v: mix(id + 5), size: 0.75 + 0.6 * mix(id + 6) });
    }
  }
  return out;
}
