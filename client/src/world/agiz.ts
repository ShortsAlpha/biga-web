import type { Road, WorldData } from '@shared/world';
import { CARSI, HALKA, inside, OPEN_SPACE } from './carsi';
import { HAMDIBEY, HB_PLAIN, HB_ROUND } from './hamdibey';
import { SAKARYA } from './sakarya';
import { TEKEL_STREET } from './tekel';
import { bbox, polyDist } from './geo';
import { STONE_CROSSINGS } from './isiklar';

/**
 * Mouths of the streets in the shopping quarter. A street is a strip with round ends, so where a narrow one meets a wide one at a sharp angle its end
 * stuck out into the crossing like a tongue, and the kerbs met in points. Here every corner between two arms gets a curve, and a street of asphalt
 * that ends at paved ones stops at their edge. Pure data: what is drawn (chunk.ts) and what is walked and driven on (surface.ts) both come from it.
 */
export interface Fill { p: number[]; /** Blocks; otherwise asphalt. */ stone: boolean }
export interface Mouths { fills: Fill[]; /** Middle of a junction, from corner to corner: plain blocks of one tone, whatever the streets that meet there look like. */ zones: number[][]; /** Within `r` metres of these nodes the paved streets go on and the asphalt gives way. */ yields: { x: number; z: number; r: number }[]; /** Ends of wide streets at a narrower one that runs through: cut straight, or their round end would push the kerb across the street back. (dx, dz) points into the street. */ flats: { r: Road; start: boolean; x: number; z: number; dx: number; dz: number; h: number }[] }

/** Curve of a corner in metres, the clear width it leaves in front of a house, and how far it may run along the kerb. */
const CURVE = 3, CLEAR = 1.4, REACH = 6;
/** Their junctions have a plan of their own. */
const APART = ['Kurtuluş Caddesi', 'Kesenkes Sokak', 'Atatürk Caddesi'];
/** Where people step onto a stone crossing the kerb stays straight. */
const STEPS = STONE_CROSSINGS.flatMap((p) => [[(p[0]! + p[2]!) / 2, (p[1]! + p[3]!) / 2], [(p[4]! + p[6]!) / 2, (p[5]! + p[7]!) / 2]] as [number, number][]);
interface Arm { r: Road; k: number; x: number; z: number; a: number }

export function mouths(data: WorldData): Mouths {
  const at = new Map<string, { x: number; z: number; arms: Arm[] }>(), out: Mouths = { fills: [], zones: [], yields: [], flats: [] };
  for (const r of data.roads) if (r.car && !r.bridge) for (let k = 0; k < r.p.length; k += 2) {
    const x = r.p[k]!, z = r.p[k + 1]!; if (!inside(x, z)) continue;
    const key = `${x.toFixed(1)},${z.toFixed(1)}`; let q = at.get(key); if (!q) at.set(key, (q = { x, z, arms: [] }));
    for (const g of [-2, 2]) { const t = ahead(r.p, k, g); if (t) q.arms.push({ r, k, x: t[0], z: t[1], a: Math.atan2(t[1], t[0]) }); }
  }
  const houses = data.buildings.map((b) => ({ p: b.p, b: bbox(b.p) })).filter((q) => [CARSI, HALKA, HAMDIBEY, SAKARYA].some((k) => q.b[2] > k[0] && q.b[0] < k[2] && q.b[3] > k[1] && q.b[1] < k[3]));
  const free = (x: number, z: number) => STEPS.every((q) => Math.hypot(q[0] - x, q[1] - z) > 1.7) && houses.every((q) => x < q.b[0] - CLEAR || x > q.b[2] + CLEAR || z < q.b[1] - CLEAR || z > q.b[3] + CLEAR || polyDist(x, z, q.p) >= CLEAR);
  for (const q of at.values()) {
    if (q.arms.length < 3) continue;
    const hard = q.arms.filter((a) => a.r.surface === 'asphalt'), soft = q.arms.filter((a) => a.r.surface === 'paving');
    if (hard.length && soft.length > 1 && !hard.some((a, i) => hard.slice(i + 1).some((b) => a.x * b.x + a.z * b.z < -0.75))) out.yields.push({ x: q.x, z: q.z, r: 14 });
    for (const w of q.arms) if (w.k === 0 || w.k === w.r.p.length - 2) { const rest = q.arms.filter((o) => o !== w); if (rest.every((o) => o.r.w < w.r.w - 1.2 && o.x * w.x + o.z * w.z > -0.75)) out.flats.push({ r: w.r, start: w.k === 0, x: q.x, z: q.z, dx: w.x, dz: w.z, h: w.r.w / 2 }); }
    const open = OPEN_SPACE.find((o) => Math.hypot(o.at[0] - q.x, o.at[1] - q.z) < 1); if (open) { out.fills.push({ p: open.p, stone: true }); out.zones.push(open.p); continue; }
    const arms = q.arms.sort((a, b) => a.a - b.a);
    out.zones.push(arms.flatMap((a, i) => { const b = arms[(i + 1) % arms.length]!, m = meet(a, b), on = (o: Arm, g: number): [number, number] => [q.x - o.z * g * (o.r.w / 2), q.z + o.x * g * (o.r.w / 2)]; return m ? [q.x + m[0], q.z + m[1]] : [...on(a, 1), ...on(b, -1)]; }));
    arms.forEach((a, i) => { const b = arms[(i + 1) % arms.length]!; if (a.r.name && a.r.name === b.r.name) return; /* two carriageways of one street, or its bend */ if (APART.includes(a.r.name ?? '') || APART.includes(b.r.name ?? '')) return; const p = corner(q.x, q.z, a, b, free); if (p) out.fills.push({ p, stone: a.r.surface === 'paving' || b.r.surface === 'paving' }); });
  }
  for (const p of HB_ROUND) out.fills.push({ p, stone: true }); out.zones.push(...HB_PLAIN, ...TEKEL_STREET); return out;
}

/** Direction of a line seven metres from one of its points. */
function ahead(p: number[], k: number, g: number): [number, number] | null {
  let left = 7, x = p[k]!, z = p[k + 1]!; const x0 = x, z0 = z;
  for (let i = k + g; i >= 0 && i < p.length && left > 0; i += g) { const dx = p[i]! - x, dz = p[i + 1]! - z, l = Math.hypot(dx, dz) || 1e-6, t = Math.min(1, left / l); x += dx * t; z += dz * t; left -= l; }
  const l = Math.hypot(x - x0, z - z0); return l < 1 ? null : [(x - x0) / l, (z - z0) / l];
}
/** Where the kerbs of two neighbouring arms meet, from the node; null if they run straight on or side by side. */
function meet(a: Arm, b: Arm): [number, number] | null {
  let turn = b.a - a.a; if (turn <= 0) turn += Math.PI * 2; if (turn < 0.2 || turn > 2.75) return null;
  const ha = a.r.w / 2, t = (b.r.w / 2 + ha * Math.cos(turn)) / Math.sin(turn); return t > 12 ? null : [-a.z * ha + a.x * t, a.x * ha + a.z * t];
}
/** Ground between the kerbs of two arms and the curve that joins them; from `a` to `b` the angle grows. */
function corner(x: number, z: number, a: Arm, b: Arm, free: (x: number, z: number) => boolean): number[] | null {
  let turn = b.a - a.a; if (turn <= 0) turn += Math.PI * 2; if (turn < 0.2 || turn > 2.75) return null;
  const ha = a.r.w / 2, hb = b.r.w / 2, na = [-a.z, a.x] as const, nb = [b.z, -b.x] as const, s = Math.sin(turn); // sides that face each other
  // where the two kerbs would meet
  const ta = (hb + ha * Math.cos(turn)) / s, P = [x + na[0] * ha + a.x * ta, z + na[1] * ha + a.z * ta] as const, half = turn / 2; if (ta > 12) return null; // a wedge so long is ground of its own
  const mx = a.x + b.x, mz = a.z + b.z, ml = Math.hypot(mx, mz) || 1;
  for (let R = Math.min(CURVE, REACH * Math.tan(half)); R > 0.45; R -= 0.4) {
    const L = R / Math.tan(half), C = [P[0] + (mx / ml) * (R / Math.sin(half)), P[1] + (mz / ml) * (R / Math.sin(half))] as const, arc: number[] = [];
    const a0 = Math.atan2(P[1] + a.z * L - C[1], P[0] + a.x * L - C[0]); let d = Math.atan2(P[1] + b.z * L - C[1], P[0] + b.x * L - C[0]) - a0; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    const n = 7; for (let i = 0; i <= n; i++) arc.push(C[0] + Math.cos(a0 + (d * i) / n) * R, C[1] + Math.sin(a0 + (d * i) / n) * R);
    let ok = true; for (let i = 0; i < arc.length && ok; i += 2) ok = free(arc[i]!, arc[i + 1]!); if (!ok) continue;
    const E = 0.5; return [arc[0]! - na[0] * E, arc[1]! - na[1] * E, ...arc, arc[arc.length - 2]! - nb[0] * E, arc[arc.length - 1]! - nb[1] * E, P[0] - (mx / ml) * E, P[1] - (mz / ml) * E].map((v) => +v.toFixed(3));
  }
  return null;
}
