import { Mesh } from './chunk';
import { Kit, made, rgb, type KitData, type V3 } from './kit';
import { L, type MeshData } from './layers';
import { railOf, type Rail } from './places';
import { KERB } from './kerbs';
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
  const m = new Mesh(), paint = new Mesh(), k = new Kit(), N = d.s.length, mid = Math.floor(N / 2) * 2, ox = d.p[mid]!, oz = d.p[mid + 1]!, walls: Wall[] = [], piers: Pier[] = [], rail = railOf(d) === 'steel' && d.lanes.some((l) => /^trunk/.test(s.data.roads[l.road]!.cls)) ? 'barrier' : railOf(d), pan: number[] = [], puv: number[] = [];
  const P = (i: number, l: number, h: number): V3 => [d.p[i * 2]! + d.n[i * 2]! * l - ox, d.y[i]! + h, d.p[i * 2 + 1]! + d.n[i * 2 + 1]! * l - oz], n3 = (i: number, sg: number): V3 => [d.n[i * 2]! * sg, 0, d.n[i * 2 + 1]! * sg];
  const lanes = d.lanes, cuts: { a: number; b: number; h: number; layer: number }[] = [], paved = (r: number) => s.data.roads[r]!.surface === 'paving'; let at = d.l0;
  if (!d.car) cuts.push({ a: d.l0, b: d.l1, h: 0.02, layer: L.concrete });
  else { for (const w of lanes) { if (w.a > at + 0.02) cuts.push({ a: at, b: w.a, h: KERB + 0.02, layer: L.sidewalk }); cuts.push({ a: w.a, b: w.b, h: 0.02, layer: paved(w.road) ? L.paving : L.asphalt }); at = w.b; } if (d.l1 > at + 0.02) cuts.push({ a: at, b: d.l1, h: KERB + 0.02, layer: L.sidewalk }); }
  const top = d.car ? KERB + 0.02 : 0.02, bright = rail === 'lattice' ? 255 : 0;
  for (let i = 0; i < N - 1; i++) {
    const at = (d.s[i]! + d.s[i + 1]!) / 2, open = (g: number) => d.car && s.joins(d, at, g), side = (a: number, b: number) => (a === d.l0 && open(-1)) || (b === d.l1 && open(1)); // where a street comes in
    for (const c of cuts) { const j = c.layer === L.sidewalk && side(c.a, c.b), h = j ? 0.02 : c.h; m.quad([P(i, c.a, h), P(i + 1, c.a, h), P(i + 1, c.b, h), P(i, c.b, h)], UP, j ? (paved(lanes[0]!.road) ? L.paving : L.asphalt) : c.layer); }
    for (const w of lanes) for (const [l, g] of [[w.a, 1], [w.b, -1]] as const) { if (l === (g > 0 ? lanes[0]!.a : lanes[lanes.length - 1]!.b) && open(-g)) continue; m.quad([P(i, l, 0.02), P(i + 1, l, 0.02), P(i + 1, l, top), P(i, l, top)], n3(i, g), L.kerb, 60, bright, [d.s[i]!, d.s[i + 1]!, d.s[i + 1]!, d.s[i]!]); m.quad([P(i, l, top + 0.004), P(i + 1, l, top + 0.004), P(i + 1, l - g * 0.18, top + 0.004), P(i, l - g * 0.18, top + 0.004)], UP, L.kerb, 0, bright, [d.s[i]!, d.s[i + 1]!, d.s[i + 1]!, d.s[i]!]); }
    for (const [l, sg] of [[d.l0, -1], [d.l1, 1]] as const) { // edge beam; near the ends an abutment down to the ground
      const low = (q: number) => { const e = l + sg * 0.6, g = s.groundAt(d.p[q * 2]! + d.n[q * 2]! * e, d.p[q * 2 + 1]! + d.n[q * 2 + 1]! * e, -99); return d.y[q]! - g < 2.1 ? Math.min(-d.thick, g - d.y[q]! - 0.5) : -d.thick; };
      let a = low(i), b = low(i + 1); if (Math.abs(a - b) > 1) a = b = -d.thick;
      m.quad([P(i, l, a), P(i + 1, l, b), P(i + 1, l, open(sg) ? 0.02 : top), P(i, l, open(sg) ? 0.02 : top)], n3(i, sg), L.concrete, 40); if (open(sg)) continue;
      const p = P(i, l - sg * 0.12, top), q = P(i + 1, l - sg * 0.12, top); railing(rail, p, q, -sg, k, m, pan, puv);
      walls.push({ ax: p[0] + ox, az: p[2] + oz, bx: q[0] + ox, bz: q[2] + oz, y0: Math.min(p[1], q[1]) - 1, y1: Math.max(p[1], q[1]) + 1.1 });
    }
    m.quad([P(i, d.l0, -d.thick), P(i + 1, d.l0, -d.thick), P(i + 1, d.l1, -d.thick), P(i, d.l1, -d.thick)], [0, -1, 0], L.concrete, 90);
  }
  for (const w of lanes) { if (paved(w.road)) continue; const c = Math.max(1, s.data.roads[w.road]!.lanes); for (let q = 1; q < c; q++) { const l = w.a + ((w.b - w.a) * q) / c; for (let i = 0; i < N - 1; i += 2) paint.quad([P(i, l - 0.07, 0.032), P(i + 1, l - 0.07, 0.032), P(i + 1, l + 0.07, 0.032), P(i, l + 0.07, 0.032)], UP, L.paint); } }
  // Piers where there is room under the deck, never in a street or in the water
  for (let i = 3; i < N - 3; i += 4) for (const f of d.l1 - d.l0 > 9 ? [0.15, 0.5, 0.85] : [0.5]) {
    const l = d.l0 + (d.l1 - d.l0) * f, x = d.p[i * 2]! + d.n[i * 2]! * l, z = d.p[i * 2 + 1]! + d.n[i * 2 + 1]! * l, g = s.groundAt(x, z, -99), h = d.y[i]! - d.thick - g; if (h < 1.6 || s.near(x, z).c < 0.7 || s.inWater(x, z, 0.6)) continue; const r = d.car ? 0.5 : 0.22;
    k.tube([x - ox, g - 0.3, z - oz], [x - ox, g + h, z - oz], r, r, CONC, 10); piers.push({ x, z, r, y0: g - 1, y1: g + h });
  }
  return { part: { x: ox, z: oz, r: d.len / 2 + 15, ground: m.done(), paint: paint.done(), kit: k.done(), ...(pan.length ? { panels: { pos: new Float32Array(pan), uv: new Float32Array(puv) } } : {}) }, walls, piers };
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
      const kind = c.prof[i]!, town = c.river && s.zoneAt(X(i, 0), Z(i, 0)) > 0, soft = kind === 'earth' || kind === 'natural' || !c.river, bed = kind === 'canal' || kind === 'walled' ? L.apron : kind === 'reed' ? L.grass : L.dirt, face = kind === 'walled' ? L.stone : L.concrete;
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
