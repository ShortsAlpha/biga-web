import { Mesh } from './chunk';
import { Kit, made, rgb, type KitData, type V3 } from './kit';
import { L, type MeshData } from './layers';
import { railOf, type Rail } from './places';
import { KERB } from './kerbs';
import { ARCHES, CORNER, KIOSK, lowAt, LOW_PATH, QUAY_WALL, vaultAt } from './kibris';
import { type Deck, type Surface } from './surface';

/** Bridges and the river channel. Coordinates are relative to each part's origin. */
export interface Structure { x: number; z: number; r: number; ground: MeshData; kit: KitData; paint?: MeshData; water?: { pos: Float32Array; idx: Uint32Array; uv: Float32Array }; panels?: { pos: Float32Array; uv: Float32Array } }
export interface Wall { ax: number; az: number; bx: number; bz: number; y0: number; y1: number }
export interface Pier { x: number; z: number; r: number; y0: number; y1: number }

const STEEL = made(0x9aa1a5, 'steel'), CONC = made(0xb4b0a6, 'stone'), BLACK = made(0x202224, 'iron'), WHITE = rgb(0xe9e9e6), TURF = made(0x2f6a2c, 'leaf'), BEIGE = made(0xc9b796, 'stone');
const up = (p: V3, h: number): V3 => [p[0], p[1] + h, p[2]], mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const UP: V3 = [0, 1, 0];

/** One 4 m stretch of railing from a to b. `face` = +1 when the walkway is on the left of a→b (pictures must not be mirrored). */
function railing(kind: Rail, a: V3, b: V3, face: number, k: Kit, m: Mesh, pan: number[], puv: number[]) {
  const yaw = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), len = Math.hypot(b[0] - a[0], b[2] - a[2]), c = mix(a, b, 0.5), bar = (h: number, r: number, col = BLACK) => k.tube(up(a, h), up(b, h), r, r, col, 4), post = (p: V3, h: number, w: number, col = BLACK) => k.box(p[0], p[1] + h / 2, p[2], w, h, w, col, yaw);
  const panel = (p: V3, q: V3, y0: number, y1: number, row: number) => { const u0 = face > 0 ? 0 : 1, u1 = 1 - u0, v0 = row + 0.006, v1 = row + 0.494; pan.push(...up(p, y0), ...up(q, y0), ...up(q, y1), ...up(p, y0), ...up(q, y1), ...up(p, y1)); puv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); };
  if (kind === 'lattice') for (const [p, q] of [[a, c], [c, b]] as const) { post(p, 1.24, 0.15); k.box(p[0], p[1] + 1.27, p[2], 0.2, 0.06, 0.2, BLACK, yaw); k.tube(up(p, 1.12), up(q, 1.12), 0.035, 0.035, BLACK, 4); k.tube(up(p, 0.1), up(q, 0.1), 0.03, 0.03, BLACK, 4); panel(p, q, 0.12, 1.1, 0.5); }
  else if (kind === 'sun') for (const [p, q] of [[a, c], [c, b]] as const) { post(p, 1.15, 0.1, WHITE); k.tube(up(p, 0.12), up(q, 0.12), 0.025, 0.025, WHITE, 4); panel(p, q, 0.12, 0.92, 0); let e = up(p, 0.92); for (let i = 1; i <= 5; i++) { const n = up(mix(p, q, i / 5), 0.92 + Math.sin((i / 5) * Math.PI) * 0.26); k.tube(e, n, 0.03, 0.03, WHITE, 4); e = n; } }
  else if (kind === 'hedge') { k.box(c[0], c[1] + 0.52, c[2], len, 1.04, 0.13, TURF, yaw); for (const p of [a, c]) post(p, 1.1, 0.08); bar(1.07, 0.03); }
  else if (kind === 'stone') { const n: V3 = [Math.sin(yaw), 0, Math.cos(yaw)], o = 0.17, s = (p: V3, g: number, h: number): V3 => [p[0] + n[0] * o * g, p[1] + h, p[2] + n[2] * o * g]; for (const g of [-1, 1]) m.quad([s(a, g, -0.05), s(b, g, -0.05), s(b, g, 0.95), s(a, g, 0.95)], [n[0] * g, 0, n[2] * g], L.stone); m.quad([s(a, -1.25, 0.95), s(b, -1.25, 0.95), s(b, 1.25, 0.95), s(a, 1.25, 0.95)], UP, L.kerb); }
  else if (kind === 'barrier') { for (const p of [a, c]) post(p, 0.75, 0.1, STEEL); k.box(c[0], c[1] + 0.6, c[2], len, 0.3, 0.07, STEEL, yaw, true); k.box(c[0], c[1] + 0.6, c[2], len, 0.08, 0.11, STEEL, yaw, true); bar(1.05, 0.03, STEEL); for (const p of [a, c]) post(p, 1.05, 0.05, STEEL); }
  else if (kind === 'iron') { for (const p of [a, c]) post(p, 1.1, 0.06); bar(1.08, 0.03); bar(0.12, 0.02); for (let i = 1; i < 14; i++) { const p = mix(a, b, i / 14); k.tube(up(p, 0.12), up(p, 1.06), 0.011, 0.011, BLACK, 3); } }
  else { for (const p of [a, c]) k.tube(p, up(p, 1.05), 0.035, 0.035, STEEL, 4); for (const h of [0.35, 0.7, 1.05]) bar(h, h > 1 ? 0.04 : 0.02, STEEL); }
}

export function buildDeck(s: Surface, d: Deck): { part: Structure; walls: Wall[]; piers: Pier[] } {
  const m = new Mesh(), paint = new Mesh(), k = new Kit(), N = d.s.length, mid = Math.floor(N / 2) * 2, ox = d.p[mid]!, oz = d.p[mid + 1]!, walls: Wall[] = [], piers: Pier[] = [], rail = railOf(d) === 'steel' && d.lanes.some((l) => /^trunk/.test(s.data.roads[l.road]!.cls)) ? 'barrier' : d.arch ? 'steel' : railOf(d), pan: number[] = [], puv: number[] = [];
  const P = (i: number, l: number, h: number): V3 => [d.p[i * 2]! + d.n[i * 2]! * l - ox, d.y[i]! + h, d.p[i * 2 + 1]! + d.n[i * 2 + 1]! * l - oz], n3 = (i: number, sg: number): V3 => [d.n[i * 2]! * sg, 0, d.n[i * 2 + 1]! * sg];
  const lanes = d.lanes, cuts: { a: number; b: number; h: number; layer: number }[] = [], paved = (r: number) => s.data.roads[r]!.surface === 'paving'; let at = d.l0;
  if (!d.car) cuts.push({ a: d.l0, b: d.l1, h: 0.02, layer: L.concrete });
  else { for (const w of lanes) { if (w.a > at + 0.02) cuts.push({ a: at, b: w.a, h: KERB + 0.02, layer: L.sidewalk }); cuts.push({ a: w.a, b: w.b, h: 0.02, layer: paved(w.road) ? L.paving : L.asphalt }); at = w.b; } if (d.l1 > at + 0.02) cuts.push({ a: at, b: d.l1, h: KERB + 0.02, layer: L.sidewalk }); }
  const top = d.car ? KERB + 0.02 : 0.02, bright = rail === 'lattice' ? 255 : 0;
  /** Any point of the deck: `t` metres along, `l` to the side, `h` over the road. */
  const Q = (t: number, l: number, h: number): V3 => { let i = 0; while (i < N - 2 && t > d.s[i + 1]!) i++; const u = (t - d.s[i]!) / (d.s[i + 1]! - d.s[i]!); return mix(P(i, l, h), P(i + 1, l, h), u); }, piece = (t: number) => Math.min(N - 2, Math.floor((t / d.len) * (N - 1)));
  /** The stone bridge itself: two faces with arches cut out, vaults between them, buttresses and pointed niches over the piers. */
  const masonry = () => {
    const hw = top + LOW_PATH.wall, mid = (d.l0 + d.l1) / 2, foot = (t: number, l: number) => { const q = Q(t, l, 0); return Math.min(-1, s.groundAt(q[0] + ox, q[2] + oz, -99) - q[1] - 0.6); };
    const cut = [0, d.len]; for (let t = 1.5; t < d.len; t += 1.5) if (vaultAt(t) === null) cut.push(t);
    for (const q of ARCHES) for (let k = 0; k <= 24; k++) cut.push((q.a + q.b) / 2 - (Math.cos((k / 24) * Math.PI) * (q.b - q.a)) / 2); cut.sort((a, b) => a - b);
    for (let k = 1; k < cut.length; k++) {
      const a = cut[k - 1]!, b = cut[k]!, c = (a + b) / 2, i = piece(c), arch = ARCHES.find((q) => c > q.a && c < q.b); if (b - a < 1e-4) continue;
      const v = (t: number, l: number) => (arch ? -(vaultAt(Math.min(arch.b - 1e-5, Math.max(arch.a + 1e-5, t))) ?? arch.foot) : foot(t, l));
      for (const [l, g] of [[d.l0, -1], [d.l1, 1]] as const) m.quad([Q(a, l, v(a, l + g * 0.5)), Q(b, l, v(b, l + g * 0.5)), Q(b, l, hw), Q(a, l, hw)], n3(i, g), L.stone, 8, 240);
      if (arch) { const p = Q(a, mid, v(a, 0)), q = Q(b, mid, v(b, 0)), o = Q((arch.a + arch.b) / 2, mid, -arch.foot), n: V3 = [o[0] - (p[0] + q[0]) / 2, o[1] - (p[1] + q[1]) / 2 - 0.4, o[2] - (p[2] + q[2]) / 2], e = Math.hypot(...n); m.quad([Q(a, d.l0, v(a, 0)), Q(b, d.l0, v(b, 0)), Q(b, d.l1, v(b, 0)), Q(a, d.l1, v(a, 0))], [n[0] / e, n[1] / e, n[2] / e], L.stone, 45, 200); }
    }
    for (const q of ARCHES) for (const [t, g] of [[q.a, 1], [q.b, -1]] as const) { // sides of the piers under the springing, and something to run into
      const i = piece(t), n: V3 = [d.n[i * 2 + 1]! * g, 0, -d.n[i * 2]! * g], A = Q(t, d.l0, 0), B = Q(t, d.l1, 0); m.quad([Q(t, d.l0, foot(t + g * 0.4, d.l0)), Q(t, d.l1, foot(t + g * 0.4, d.l1)), Q(t, d.l1, -q.foot), Q(t, d.l0, -q.foot)], n, L.stone, 30, 200);
      walls.push({ ax: A[0] + ox, az: A[2] + oz, bx: B[0] + ox, bz: B[2] + oz, y0: A[1] - 9, y1: A[1] - 1.6 });
    }
    const solid = [0, ...ARCHES.flatMap((q) => [q.a, q.b]), d.len]; for (let k = 0; k < solid.length; k += 2) for (const l of [d.l0, d.l1]) { const A = Q(solid[k]!, l, 0), B = Q(solid[k + 1]!, l, 0); walls.push({ ax: A[0] + ox, az: A[2] + oz, bx: B[0] + ox, bz: B[2] + oz, y0: Math.min(A[1], B[1]) - 9, y1: Math.min(A[1], B[1]) - 1.6 }); }
    // retaining wall of the quay with a low parapet, and the railing round the corner to İnönü Caddesi
    for (let i = 0; i < QUAY_WALL.length - 2; i += 2) for (let j = 0, n = Math.max(1, Math.ceil(Math.hypot(QUAY_WALL[i + 2]! - QUAY_WALL[i]!, QUAY_WALL[i + 3]! - QUAY_WALL[i + 1]!) / 5)); j < n; j++) {
      const at = (t: number) => { const x = QUAY_WALL[i]! + (QUAY_WALL[i + 2]! - QUAY_WALL[i]!) * t, z = QUAY_WALL[i + 1]! + (QUAY_WALL[i + 3]! - QUAY_WALL[i + 1]!) * t; return { x, z, lo: s.quayLevel(z), hi: Math.max(s.quayLevel(z), s.h(x, z)) + 0.55 }; }, a = at(j / n), b = at((j + 1) / n), l = Math.hypot(b.x - a.x, b.z - a.z), nx = (b.z - a.z) / l, nz = -(b.x - a.x) / l, V = (q: typeof a, o: number, y: number): V3 => [q.x - nx * o - ox, y, q.z - nz * o - oz];
      const on = s.decksAt((a.x + b.x) / 2, (a.z + b.z) / 2).some((k) => s.onDeck(k, (a.x + b.x) / 2, (a.z + b.z) / 2)), under = on || s.near((a.x + b.x) / 2, (a.z + b.z) / 2).c < 0.4, top = (q: typeof a) => (under ? Math.min(q.hi, q.lo + 3.4, s.groundAt(q.x, q.z) - 0.25) : q.hi), ha = top(a), hb = top(b); // under a street the wall ends below its surface
      m.quad([V(a, 0, a.lo - 0.2), V(b, 0, b.lo - 0.2), V(b, 0, hb), V(a, 0, ha)], [nx, 0, nz], L.concrete, 30); m.quad([V(a, 0, ha), V(b, 0, hb), V(b, 0.35, hb), V(a, 0.35, ha)], UP, L.kerb); m.quad([V(a, 0.35, ha - 0.9), V(b, 0.35, hb - 0.9), V(b, 0.35, hb), V(a, 0.35, ha)], [-nx, 0, -nz], L.stone); walls.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, y0: a.lo - 1, y1: Math.max(ha, hb) });
    }
    { const start = P(1, lanes[0]!.a - LOW_PATH.sill + 0.1, top), pts: V3[] = [start]; for (let i = 0; i < CORNER.length; i += 2) pts.push([CORNER[i]! - ox, s.groundAt(CORNER[i]!, CORNER[i + 1]!), CORNER[i + 1]! - oz]); for (let i = 1; i < pts.length; i++) { const p = pts[i - 1]!, q = pts[i]!; railing(rail, p, q, -1, k, m, pan, puv); walls.push({ ax: p[0] + ox, az: p[2] + oz, bx: q[0] + ox, bz: q[2] + oz, y0: p[1] - 1, y1: p[1] + 1.1 }); } }
    { // the town's kiosk: white panels, window and board on its front, blue strip on the corner, open door on the long side
      const { x, z, w, l } = KIOSK, y = Math.max(...[-l, l].flatMap((a) => [-w, w].map((b) => s.groundAt(x + a, z + b)))) + 0.12, B = (dx: number, dy: number, dz: number, a: number, b: number, c: number, col: ReturnType<typeof rgb>) => k.box(x - ox + dx, y + dy, z - oz + dz, a, b, c, col), white = rgb(0xeceae4), frame = rgb(0xd6d3ca), glass = rgb(0x33424a), blue = rgb(0x24308f), dark = rgb(0x4a4038), text = rgb(0x59616e);
      B(0, 1.25, 0, l * 2, 2.5, w * 2, white); B(0, -0.35, 0, l * 2 - 0.1, 0.7, w * 2 - 0.1, frame); B(0, 2.56, 0, l * 2 + 0.24, 0.12, w * 2 + 0.24, frame); B(-l - 0.02, 1.62, -0.05, 0.05, 0.92, 1.72, frame); B(-l - 0.04, 1.62, -0.05, 0.05, 0.8, 1.6, glass); B(-l - 0.06, 1.62, -0.05, 0.04, 0.8, 0.05, frame);
      for (const a of [-1, 1]) B(-l + 0.05, 1.25, a * (w - 0.05), 0.16, 2.46, 0.16, blue); B(-l - 0.05, 1.98, -0.05, 0.05, 0.3, 1.6, white); B(-l - 0.2, 1.12, -0.05, 0.36, 0.05, 1.9, white); B(-l - 0.03, 0.36, 0, 0.03, 0.05, 1.8, blue); // half open shutter, shelf, blue edges
      for (const [h, n] of [[0.86, 11], [0.7, 9], [2.3, 12]] as const) for (let i = 0; i < n; i++) B(-l - 0.02, h, (i - (n - 1) / 2) * 0.13, 0.02, 0.085, 0.085, text);
      B(-l + 0.12, 1.25, w + 0.01, 0.26, 2.4, 0.04, blue); B(-0.5, 1.6, w + 0.02, 0.55, 1.1, 0.04, frame); B(-0.5, 1.6, w + 0.03, 0.42, 0.96, 0.04, glass); B(0.45, 1.05, w + 0.02, 0.8, 2.05, 0.04, dark); B(0.88, 1.05, w + 0.42, 0.05, 2.05, 0.84, white);
      const c = [[-l, -w], [l, -w], [l, w], [-l, w]] as const; for (let i = 0; i < 4; i++) { const a = c[i]!, b = c[(i + 1) % 4]!; walls.push({ ax: x + a[0], az: z + a[1], bx: x + b[0], bz: z + b[1], y0: y - 1.5, y1: y + 2.6 }); }
    }
    const DARK = made(0x3a322b, 'stone'), PALE = made(0xb9a486, 'stone');
    for (let j = 0; j < ARCHES.length; j++) {
      const t = j ? (ARCHES[j - 1]!.b + ARCHES[j]!.a) / 2 : ARCHES[0]!.a, i = piece(t), yaw = Math.atan2(d.n[i * 2]!, d.n[i * 2 + 1]!);
      for (const [l, g] of [[d.l0, -1], [d.l1, 1]] as const) {
        if (j) { const lo = foot(t, l + g * 0.5), h = hw - 0.4, c = Q(t, l + g * 0.05, (h + lo) / 2); k.box(c[0], c[1], c[2], 0.8, h - lo, 0.5, PALE, yaw); }
        for (const e of j ? [-1.95, -1.35, -0.78, 0.78, 1.35, 1.95] : [0.7, 1.3, 1.9]) { // the outer ones long, shorter towards the crown
          const c = t + e, v = vaultAt(c), y1 = -0.4, y0 = Math.max(v === null ? -3 : -v + 0.3, -2.9), w = 0.17, o = l + g * 0.02; if (y1 - y0 < 0.6) continue;
          const T = (a: number, h: number) => Q(c + a, o, h), f = [T(-w, y0 + 0.18), T(0, y0), T(w, y0 + 0.18), T(w, y1 - 0.4), T(0, y1), T(-w, y1 - 0.4)] as const; for (let q = 1; q < 5; q++) { k.tri(f[0], f[q]!, f[q + 1]!, DARK); k.tri(f[0], f[q + 1]!, f[q]!, DARK); }
        }
      }
    }
  };
  /** The breast wall under the outer railing: inner face and coping. */
  const breast = (i: number, l: number, g: number) => { const a = l - g * 0.34, h = top + LOW_PATH.wall, h0 = top - lowAt(d.s[i]!, d.len) - 0.03, h1 = top - lowAt(d.s[i + 1]!, d.len) - 0.03, lo = Math.min(a, l + g * 0.05), hi = Math.max(a, l + g * 0.05); m.quad([P(i, a, h0), P(i + 1, a, h1), P(i + 1, a, h), P(i, a, h)], n3(i, -g as 1 | -1), L.stone, 0, 240); m.quad([P(i, lo, h), P(i + 1, lo, h), P(i + 1, hi, h), P(i, hi, h)], UP, L.kerb); };
  /** Beside the road a narrow sidewalk with the inner railing, beyond it the footpath that dips under the road's level. */
  const lowSide = (i: number, g: 1 | -1) => {
    const e = g < 0 ? lanes[0]!.a : lanes[lanes.length - 1]!.b, edge = e + g * LOW_PATH.sill, out = g < 0 ? d.l0 : d.l1, h0 = top - lowAt(d.s[i]!, d.len), h1 = top - lowAt(d.s[i + 1]!, d.len), open = s.joins(d, (d.s[i]! + d.s[i + 1]!) / 2, g), flat = open ? 0.02 : 0;
    const band = (a: number, b: number, y0: number, y1: number, layer: number) => { const lo = Math.min(a, b), hi = Math.max(a, b); m.quad([P(i, lo, y0), P(i + 1, lo, y1), P(i + 1, hi, y1), P(i, hi, y0)], UP, layer); };
    if (open) { band(e, out, flat, flat, paved(lanes[0]!.road) ? L.paving : L.asphalt); return; }
    band(e, edge, top, top, L.sidewalk); band(edge, out, h0, h1, L.sidewalk);
    if (h0 < top - 0.01 || h1 < top - 0.01) m.quad([P(i, edge, h0 - 0.02), P(i + 1, edge, h1 - 0.02), P(i + 1, edge, top), P(i, edge, top)], n3(i, g), L.stone, 0, 240);
    if (Math.min(d.s[i]!, d.len - d.s[i + 1]!) < 3) return; // open at both ends
    const p = P(i, edge - g * 0.1, top), q = P(i + 1, edge - g * 0.1, top); railing(rail, p, q, -g, k, m, pan, puv); walls.push({ ax: p[0] + ox, az: p[2] + oz, bx: q[0] + ox, bz: q[2] + oz, y0: p[1] - 1, y1: p[1] + 1.1 });
  };
  for (let i = 0; i < N - 1; i++) {
    const at = (d.s[i]! + d.s[i + 1]!) / 2, open = (g: number) => (d.car || !!d.arch) && s.joins(d, at, g), side = (a: number, b: number) => (a === d.l0 && open(-1)) || (b === d.l1 && open(1)); // where a street comes in
    for (const c of cuts) { if (d.low && (c.a === d.l0 || c.b === d.l1)) { lowSide(i, c.a === d.l0 ? -1 : 1); continue; } const j = c.layer === L.sidewalk && side(c.a, c.b), h = j ? 0.02 : c.h; m.quad([P(i, c.a, h), P(i + 1, c.a, h), P(i + 1, c.b, h), P(i, c.b, h)], UP, j ? (paved(lanes[0]!.road) ? L.paving : L.asphalt) : c.layer); }
    for (const w of lanes) for (const [l, g] of [[w.a, 1], [w.b, -1]] as const) { if (l === (g > 0 ? lanes[0]!.a : lanes[lanes.length - 1]!.b) && open(-g)) continue; m.quad([P(i, l, 0.02), P(i + 1, l, 0.02), P(i + 1, l, top), P(i, l, top)], n3(i, g), L.kerb, 60, bright, [d.s[i]!, d.s[i + 1]!, d.s[i + 1]!, d.s[i]!]); m.quad([P(i, l, top + 0.004), P(i + 1, l, top + 0.004), P(i + 1, l - g * 0.18, top + 0.004), P(i, l - g * 0.18, top + 0.004)], UP, L.kerb, 0, bright, [d.s[i]!, d.s[i + 1]!, d.s[i + 1]!, d.s[i]!]); }
    for (const [l, sg] of [[d.l0, -1], [d.l1, 1]] as const) { // edge beam; near the ends an abutment down to the ground
      const low = (q: number) => { const e = l + sg * 0.6, g = s.groundAt(d.p[q * 2]! + d.n[q * 2]! * e, d.p[q * 2 + 1]! + d.n[q * 2 + 1]! * e, -99); return d.y[q]! - g < 2.1 ? Math.min(-d.thick, g - d.y[q]! - 0.5) : -d.thick; };
      let a = low(i), b = low(i + 1); if (Math.abs(a - b) > 1) a = b = -d.thick;
      if (!d.low) m.quad([P(i, l, a), P(i + 1, l, b), P(i + 1, l, open(sg) ? 0.02 : top), P(i, l, open(sg) ? 0.02 : top)], n3(i, sg), L.concrete, 40); if (open(sg)) continue;
      const w0 = d.low ? LOW_PATH.wall : 0; if (d.low) breast(i, l, sg);
      const p = P(i, l - sg * 0.12, top + w0), q = P(i + 1, l - sg * 0.12, top + w0); railing(rail, p, q, -sg, k, m, pan, puv);
      walls.push({ ax: p[0] + ox, az: p[2] + oz, bx: q[0] + ox, bz: q[2] + oz, y0: Math.min(p[1], q[1]) - 1, y1: Math.max(p[1], q[1]) + 1.1 });
    }
    if (!d.low) m.quad([P(i, d.l0, -d.thick), P(i + 1, d.l0, -d.thick), P(i + 1, d.l1, -d.thick), P(i, d.l1, -d.thick)], [0, -1, 0], L.concrete, 90);
  }
  for (const w of lanes) { if (paved(w.road)) continue; const c = Math.max(1, s.data.roads[w.road]!.lanes); for (let q = 1; q < c; q++) { const l = w.a + ((w.b - w.a) * q) / c; for (let i = 0; i < N - 1; i += 2) paint.quad([P(i, l - 0.07, 0.032), P(i + 1, l - 0.07, 0.032), P(i + 1, l + 0.07, 0.032), P(i, l + 0.07, 0.032)], UP, L.paint); } }
  // Across the ends of the arched footbridge's landings
  if (d.arch?.shut) for (const [i, g] of [[0, 1], [N - 1, -1]] as const) { const p = P(i, d.l0 + 0.12, 0.02), q = P(i, d.l1 - 0.12, 0.02); railing(rail, p, q, g as 1 | -1, k, m, pan, puv); walls.push({ ax: p[0] + ox, az: p[2] + oz, bx: q[0] + ox, bz: q[2] + oz, y0: p[1] - 1, y1: p[1] + 1.1 }); }
  if (d.low) masonry();
  // Piers where there is room under the deck, never in a street or in the water
  if (!d.low && !d.arch) for (let i = 3; i < N - 3; i += 4) for (const f of d.l1 - d.l0 > 9 ? [0.15, 0.5, 0.85] : [0.5]) {
    const l = d.l0 + (d.l1 - d.l0) * f, x = d.p[i * 2]! + d.n[i * 2]! * l, z = d.p[i * 2 + 1]! + d.n[i * 2 + 1]! * l, g = s.groundAt(x, z, -99), h = d.y[i]! - d.thick - g; if (h < 1.6 || s.near(x, z).c < 0.7 || s.inWater(x, z, 0.6)) continue; const r = d.car ? 0.5 : 0.22;
    k.tube([x - ox, g - 0.3, z - oz], [x - ox, g + h, z - oz], r, r, CONC, 10); piers.push({ x, z, r, y0: g - 1, y1: g + h });
  }
  return { part: { x: ox, z: oz, r: d.len / 2 + (d.low ? 50 : 15), ground: m.done(), paint: paint.done(), kit: k.done(), ...(pan.length ? { panels: { pos: new Float32Array(pan), uv: new Float32Array(puv) } } : {}) }, walls, piers };
}

/** Channels in pieces of 60 points. Each bank is an upright wall with a fence, or a grassy slope one can walk down. */
export function buildChannels(s: Surface): { parts: Structure[]; walls: Wall[] } {
  const parts: Structure[] = [], walls: Wall[] = [], STEP = 60;
  for (const c of s.channels) for (let from = 0, N = c.p.length / 2; from < N - 1; from += STEP) {
    const to = Math.min(N - 1, from + STEP), mid = (from + to) >> 1, ox = c.p[mid * 2]!, oz = c.p[mid * 2 + 1]!, m = new Mesh(), k = new Kit(), pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const X = (i: number, l: number) => c.p[i * 2]! + c.nx[i * 2]! * l, Z = (i: number, l: number) => c.p[i * 2 + 1]! + c.nx[i * 2 + 1]! * l, P = (i: number, l: number, y: number): V3 => [X(i, l) - ox, y, Z(i, l) - oz];
    for (let i = from; i <= to; i++) {
      for (const g of [-1, 1]) { const l = c.off[i]! + g * c.wet[i]!; pos.push(X(i, l) - ox, c.level[i]!, Z(i, l) - oz); uv.push(g * 6.5, i * c.step); }
      if (i === to) break; const q = (i - from) * 2, j = i + 1; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
      const kind = c.prof[i]!, town = c.river && s.zoneAt(X(i, 0), Z(i, 0)) > 0, soft = kind === 'earth' || kind === 'natural' || !c.river, bed = kind === 'canal' || kind === 'walled' ? L.apron : kind === 'reed' ? L.grass : L.dirt, face = kind === 'walled' && !s.decks.some((d) => d.low && s.onDeck(d, X(i, 0), Z(i, 0), 55)) ? L.stone : L.concrete; // plain streaked concrete beside the stone bridge
      for (const g of [-1, 1]) {
        const b = c.banks[g < 0 ? 0 : 1], ei = b.edge[i]!, ej = b.edge[j]!, fi = ei - b.run[i]!, fj = ej - b.run[j]!, wi = c.wet[i]! + c.off[i]! * g, wj = c.wet[j]! + c.off[j]! * g, ti = b.top[i]!, tj = b.top[j]!, bi = c.berm[i]!, bj = c.berm[j]!, nn: V3 = [-g * c.nx[i * 2]!, 0, -g * c.nx[i * 2 + 1]!], out: V3 = [-nn[0], 0, -nn[2]];
        { const at = (n: number, t: number): V3 => (n ? P(j, g * (fj + (wj - fj) * t), bj + (c.lip[j]! - bj) * t) : P(i, g * (fi + (wi - fi) * t), bi + (c.lip[i]! - bi) * t)), from = m.lay.length; m.quad([at(0, 0), at(1, 0), at(1, 0.55), at(0, 0.55)], UP, bed); m.quad([at(0, 0.55), at(1, 0.55), at(1, 1), at(0, 1)], UP, bed); if (bed === L.apron) for (const v of [6, 7]) m.lay[from + v * 4 + 1] = 255; } m.quad([P(i, g * wi, c.level[i]! - 0.5), P(j, g * wj, c.level[j]! - 0.5), P(j, g * wj, c.lip[j]!), P(i, g * wi, c.lip[i]!)], nn, bed);
        const wall = b.run[i]! < 0.6 || b.run[j]! < 0.6;
        if (!wall || soft) { for (let v = 0; v < 2; v++) { const f = (n: number, t: number): V3 => (n ? P(j, g * (fj + (ej - fj) * t), bj + (tj - bj) * t) : P(i, g * (fi + (ei - fi) * t), bi + (ti - bi) * t)), sl = Math.max(0.5, Math.hypot(ei - fi, ti - bi)), ny = (ei - fi) / sl, nh = (ti - bi) / sl; m.quad([f(0, v / 2), f(1, v / 2), f(1, (v + 1) / 2), f(0, (v + 1) / 2)], [nn[0] * nh, ny, nn[2] * nh], L.grass); } continue; }
        m.quad([P(i, g * fi, bi - 0.1), P(j, g * fj, bj - 0.1), P(j, g * ej, tj), P(i, g * ei, ti)], nn, face, 20);
        if (s.near((X(i, g * ei) + X(j, g * ej)) / 2, (Z(i, g * ei) + Z(j, g * ej)) / 2).c < 0.2) continue; // a street crosses on a culvert
        const h = town ? 0.45 : 0.15, a = g * (ei - 0.05), aj = g * (ej - 0.05), o = g * (ei + 0.35), oj = g * (ej + 0.35);
        m.quad([P(i, a, ti - 0.1), P(j, aj, tj - 0.1), P(j, aj, tj + h), P(i, a, ti + h)], nn, face); m.quad([P(i, o, ti - 0.4), P(j, oj, tj - 0.4), P(j, oj, tj + h), P(i, o, ti + h)], out, face); m.quad([P(i, a, ti + h), P(j, aj, tj + h), P(j, oj, tj + h), P(i, o, ti + h)], UP, L.kerb);
        if (town) { // iron fence between pale posts
          const A = P(i, g * (ei + 0.15), ti + h), B = P(j, g * (ej + 0.15), tj + h), yaw = Math.atan2(-(B[2] - A[2]), B[0] - A[0]); k.box(A[0], A[1] + 0.42, A[2], 0.3, 0.85, 0.3, BEIGE, yaw); k.box(A[0], A[1] + 0.87, A[2], 0.38, 0.07, 0.38, WHITE, yaw); for (const y of [0.14, 0.7]) k.tube(up(A, y), up(B, y), 0.02, 0.02, BLACK, 4); for (let v = 1; v < 16; v++) { const e = mix(A, B, v / 16); k.tube(up(e, 0.05), up(e, 0.8), 0.012, 0.008, BLACK, 3); }
        }
        walls.push({ ax: X(i, g * (ei + 0.2)), az: Z(i, g * (ei + 0.2)), bx: X(j, g * (ej + 0.2)), bz: Z(j, g * (ej + 0.2)), y0: bi - 1, y1: Math.max(ti, tj) + 1 });
      }
    }
    parts.push({ x: ox, z: oz, r: 160, ground: m.done(), kit: k.done(), water: { pos: new Float32Array(pos), uv: new Float32Array(uv), idx: new Uint32Array(idx) } });
  }
  return { parts, walls };
}
