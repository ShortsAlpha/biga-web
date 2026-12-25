import type { Road, WorldData } from '@shared/world';
import { bbox, clamp, Grid, inPoly, lerp, lineAt, lineLen, polyDist, resample, segDist, smooth } from './geo';
import { ASPHALT_STREETS, CORE, CORE_STREETS, FLOOR, floorLevel, PAVED_STREETS, PAVED_UNTIL_X, PLAZAS, RED_STRIP, RIM, riverProfile, ROUNDABOUTS, SIDE_PARKING, WIDE_STREETS, SQUARE_NAME, SQUARE_RING, YELLOW_KERBS } from './places';

/** Where the ground is. One description of terrain, kerbs, river channel and bridge decks, used by the mesh worker, by physics and by placement. */

export const CELL = 5;          // terrain triangle grid, m
export const CHUNK = 250;       // ground tile, m
export const KERB = 0.13;

export interface HeightGrid { a: Float32Array; cols: number; rows: number; minX: number; minZ: number }

/** Exact height of the triangle mesh drawn for the grid (cells split from (1,0) to (0,1)). */
export function gridAt(g: HeightGrid, x: number, z: number): number {
  const fx = clamp((x - g.minX) / CELL, 0, g.cols - 1.0001), fz = clamp((z - g.minZ) / CELL, 0, g.rows - 1.0001);
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * g.cols + i, b = g.a[k + 1]!, c = g.a[k + g.cols]!;
  if (u + v <= 1) { const a = g.a[k]!; return a + (b - a) * u + (c - a) * v; }
  const d = g.a[k + g.cols + 1]!; return d + (c - d) * (1 - u) + (b - d) * (1 - v);
}

export type Profile = 'natural' | 'earth' | 'canal' | 'walled' | 'reed';
/** Which way a bank goes: outer edge, width of its slope (0 = upright wall) and the ground level at the edge, per point. */
export interface Bank { edge: number[]; run: number[]; top: number[] }
/** River or stream: centre line with normals and, per point, the kind of cross-section, both banks, half width and side shift of the water, heights. */
export interface Channel { p: number[]; nx: number[]; prof: Profile[]; banks: [Bank, Bank]; wet: number[]; off: number[]; berm: number[]; lip: number[]; level: number[]; river: boolean; step: number }
export interface Median { p: number[]; w: number[]; cut?: boolean; road?: Road } // green strip between two one-way carriageways: centre line and widths
export interface DeckLane { a: number; b: number; road: number } // lateral range of a carriageway
export interface Deck { p: number[]; n: number[]; s: number[]; y: number[]; l0: number; l1: number; lanes: DeckLane[]; ring: number[]; car: boolean; len: number; bb: [number, number, number, number]; thick: number }

/** Unit normals (left to right = +) of a polyline, averaged at the joints. */
function normals(p: number[]): number[] {
  const n: number[] = [];
  for (let i = 0; i < p.length; i += 2) {
    const a = Math.max(0, i - 2), b = Math.min(p.length - 2, i + 2), dx = p[b]! - p[a]!, dz = p[b + 1]! - p[a + 1]!, l = Math.hypot(dx, dz) || 1;
    n.push(-dz / l, dx / l);
  }
  return n;
}
const blur = (v: number[], r: number) => v.map((_, i) => { let s = 0, n = 0; for (let k = Math.max(0, i - r); k <= Math.min(v.length - 1, i + r); k++) { s += v[k]!; n++; } return s / n; });

/** `flats`: stretches of road close to a bank that carry their own level across, ten numbers each (see level). */
export interface Shape { grid: HeightGrid; decks: Deck[]; flats: Float32Array }
const FLAT = 10;
export interface Near { c: number; s: number; pl: number } // signed distances: carriageway, outer sidewalk edge, plaza

export class Surface {
  readonly grid: HeightGrid;
  readonly channels: Channel[] = [];
  readonly decks: Deck[] = [];
  readonly medians: Median[] = [];
  readonly leads = new Set<Road>(); // streets that end at a bridge
  readonly plazas: number[][];
  readonly square: number[];
  readonly bays: number[][] = []; readonly bayWalks: number[][] = [];
  readonly plazaBB: [number, number, number, number][];
  private readonly seg: number[] = [];        // ax,az,bx,bz,half,side,road
  private readonly from: number[] = [];       // metres from the road's start
  private readonly splitEnds: { x: number; z: number; r: number }[] = [];
  private readonly split = new Map<Road, number>(); // two-way streets with a green strip in the middle: its half width
  private readonly segs = new Grid(20);
  private readonly named: number[] = [];
  private readonly names = new Grid(40);
  private readonly deckGrid = new Grid(25);
  private readonly houses = new Grid(20); private readonly houseBB: [number, number, number, number][] = [];
  private readonly chan: number[] = [];       // channel, index
  private readonly chans = new Grid(30);
  private readonly dens: Float32Array; private readonly dc: number; private readonly dr: number;
  private readonly zones = new Map<number, number>(); // 60 m squares: 2 = carsi, 1 = merkez

  /** Built once from the height file; other threads get the finished shape. */
  constructor(readonly data: WorldData, from: Int16Array | Shape) {
    const roads = data.roads;
    for (const w of WIDE_STREETS) for (const r of roads) { if (!r.car || r.bridge || r.oneway || !(r.name === w.name || lineDist(w.x, w.z, r.p) < 9)) continue; r.w = Math.max(r.w, w.w); r.sidewalk = Math.max(r.sidewalk, 1.8); this.split.set(r, w.median / 2); }
    this.plazas = data.areas.filter((a) => a.kind === 'plaza').map((a) => a.p);
    const sq = data.areas.find((a) => a.name === SQUARE_NAME); this.square = sq?.p ?? SQUARE_RING; this.plazas.push(...PLAZAS, SQUARE_RING); if (sq && sq.kind !== 'plaza') this.plazas.push(this.square);
    for (const q of SIDE_PARKING) for (const r of roads) if (r.car && !r.bridge && lineDist(q.x, q.z, r.p) < 12) { // bays at right angles beside a street, on the side of the given point
      const L = lineLen(r.p), pts: [number, number, number, number][] = []; for (let t = 0; t <= L; t += 3) { const a = lineAt(r.p, t); if (a[1] > q.z0 && a[1] < q.z1) pts.push(a); } if (pts.length < 4) continue;
      const m = pts[pts.length >> 1]!, g = -(q.sx - m[0]) * m[3] + (q.sz - m[1]) * m[2] > 0 ? 1 : -1, off = (a: [number, number, number, number], o: number) => [a[0] - a[3] * o * g, a[1] + a[2] * o * g], w = r.w / 2;
      const strip = (a: number, b: number) => [...pts.flatMap((p) => off(p, a)), ...pts.slice().reverse().flatMap((p) => off(p, b))]; this.bays.push(strip(w - 0.1, w + 5.4)); this.bayWalks.push(strip(w + 5.4, w + 7.6)); this.plazas.push(this.bays[this.bays.length - 1]!, this.bayWalks[this.bayWalks.length - 1]!);
    }
    this.plazaBB = this.plazas.map(bbox);
    roads.forEach((r, i) => {
      let run = 0;
      for (let k = 2; k < r.p.length; k += 2) {
        const ax = r.p[k - 2]!, az = r.p[k - 1]!, bx = r.p[k]!, bz = r.p[k + 1]!;
        if (r.car && !r.bridge) this.segs.add(...pad(ax, az, bx, bz, r.w / 2 + r.sidewalk + 7), this.seg.push(ax, az, bx, bz, r.w / 2, r.sidewalk, i) / 7 - 1), this.from.push(run);
        run += Math.hypot(bx - ax, bz - az);
        if (r.name) this.names.add(...pad(ax, az, bx, bz, r.w / 2 + r.sidewalk + 12), this.named.push(ax, az, bx, bz, r.w / 2, i) / 6 - 1);
      }
    });
    if (from instanceof Int16Array) { this.grid = this.buildGrid(from); this.buildDecks(); }
    else { this.grid = from.grid; this.decks = from.decks; this.useFlats(from.flats); }
    this.decks.forEach((d, k) => { const m = Math.max(-d.l0, d.l1) + 3; for (let i = 0; i < d.p.length - 2; i += 2) this.deckGrid.add(...pad(d.p[i]!, d.p[i + 1]!, d.p[i + 2]!, d.p[i + 3]!, m), k); });
    if (from instanceof Int16Array) { this.underpasses(); this.slipRoads(); }
    const tips = roads.filter((r) => r.bridge && r.car).flatMap((r) => [[r.p[0]!, r.p[1]!], [r.p[r.p.length - 2]!, r.p[r.p.length - 1]!]] as [number, number][]);
    for (const r of roads) if (r.car && !r.bridge && tips.some(([x, z]) => Math.hypot(r.p[0]! - x, r.p[1]! - z) < 1.5 || Math.hypot(r.p[r.p.length - 2]! - x, r.p[r.p.length - 1]! - z) < 1.5)) this.leads.add(r);
    this.buildChannels();
    // Share of ground under buildings, 25 m squares, blurred: tells town from field
    const g = this.grid; this.dc = Math.ceil((g.cols * CELL) / 25) + 1; this.dr = Math.ceil((g.rows * CELL) / 25) + 1; const share = new Float32Array(this.dc * this.dr);
    for (const b of data.buildings) {
      const bb = bbox(b.p); this.houses.add(bb[0], bb[1], bb[2], bb[3], this.houseBB.push(bb) - 1);
      let a = 0; for (let i = 0, n = b.p.length, j = n - 2; i < n; j = i, i += 2) a += b.p[j]! * b.p[i + 1]! - b.p[i]! * b.p[j + 1]!;
      const k = Math.floor((b.p[1]! - g.minZ) / 25) * this.dc + Math.floor((b.p[0]! - g.minX) / 25); if (k >= 0 && k < share.length) share[k]! += Math.abs(a) / 2 / 625;
      const z = b.zone === 'carsi' ? 2 : b.zone === 'merkez' ? 1 : 0; if (z) for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = zoneKey(b.p[0]! + p * 60, b.p[1]! + q * 60); if ((this.zones.get(c) ?? 0) < z) this.zones.set(c, z); }
    }
    for (const r of roads) if (r.car && r.surface === 'paving' && ASPHALT_STREETS.includes(r.name ?? '')) r.surface = 'asphalt'; // the street notes decide, whatever the data guessed
    for (const r of roads) if (r.car && !r.bridge && r.surface === 'asphalt' && /^(residential|living_street|unclassified|tertiary)$/.test(r.cls) && !ASPHALT_STREETS.includes(r.name ?? '')) { const m = lineAt(r.p, lineLen(r.p) / 2); if (this.zoneAt(m[0], m[1]) >= (r.cls === 'tertiary' ? 2 : 1)) r.surface = 'paving'; } // side streets of the town
    for (const r of roads) if (r.car && !r.bridge && r.surface === 'asphalt' && /^(residential|living_street|unclassified)$/.test(r.cls) && !ASPHALT_STREETS.includes(r.name ?? '')) { const m = lineAt(r.p, lineLen(r.p) / 2); if (this.redStrip(m[0], m[1])) r.surface = 'paving'; }
    for (const r of roads) if (r.name && PAVED_STREETS[r.name] && r.surface === 'asphalt') { const m = lineAt(r.p, lineLen(r.p) / 2); if (this.zoneAt(m[0], m[1]) >= PAVED_STREETS[r.name]! && m[0] < (PAVED_UNTIL_X[r.name] ?? 1e9)) r.surface = 'paving'; }
    this.findMedians();
    this.dens = new Float32Array(share.length);
    for (let j = 0; j < this.dr; j++) for (let i = 0; i < this.dc; i++) { let v = 0, n = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const w = p || q ? 1 : 2; v += w * share[clamp(j + q, 0, this.dr - 1) * this.dc + clamp(i + p, 0, this.dc - 1)]!; n += w; } this.dens[j * this.dc + i] = v / n; }
  }
  /** 0..1 share of built ground around a point. */
  density(x: number, z: number) {
    const g = this.grid, u = clamp((x - g.minX) / 25 - 0.5, 0, this.dc - 1.01), v = clamp((z - g.minZ) / 25 - 0.5, 0, this.dr - 1.01), i = Math.floor(u), j = Math.floor(v), f = u - i, a = this.dens, k = j * this.dc + i;
    return lerp(lerp(a[k]!, a[k + 1]!, f), lerp(a[k + this.dc]!, a[k + this.dc + 1]!, f), v - j);
  }
  /** Distance to the nearest building outline, up to `max`; negative inside. */
  wallAt(x: number, z: number, max: number) { let m = max; for (const i of this.houses.near(x - max, z - max, x + max, z + max)) { const b = this.houseBB[i]!; if (x < b[0] - m || x > b[2] + m || z < b[1] - m || z > b[3] + m) continue; m = Math.min(m, polyDist(x, z, this.data.buildings[i]!.p)); } return m; }
  /** 2 near buildings of the çarşı zone, 1 near the centre's, else 0. */
  zoneAt(x: number, z: number) { return this.zones.get(zoneKey(x, z)) ?? 0; }

  private buildGrid(raw: Int16Array): HeightGrid {
    const { bounds: b } = this.data.meta, t = this.data.terrain;
    const minX = Math.floor(b.minX / CHUNK) * CHUNK, minZ = Math.floor(b.minZ / CHUNK) * CHUNK;
    const cols = (Math.ceil(b.maxX / CHUNK) * CHUNK - minX) / CELL + 1, rows = (Math.ceil(b.maxZ / CHUNK) * CHUNK - minZ) / CELL + 1, a = new Float32Array(cols * rows);
    const at = (i: number, j: number) => raw[clamp(j, 0, t.rows - 1) * t.cols + clamp(i, 0, t.cols - 1)]! / 100;
    // Cubic B-spline, first along the columns and then along the rows
    const axis = (n: number, at0: number, min: number, max: number) => { const o = new Int32Array(n), w = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const v = clamp((at0 + i * CELL - min) / t.cell, 0, max - 1), k = Math.floor(v), f = v - k, g = 1 - f; o[i] = k; w[i * 4] = (g * g * g) / 6; w[i * 4 + 1] = (3 * f * f * f - 6 * f * f + 4) / 6; w[i * 4 + 2] = (-3 * f * f * f + 3 * f * f + 3 * f + 1) / 6; w[i * 4 + 3] = (f * f * f) / 6; } return { o, w }; };
    const AX = axis(cols, minX, t.minX, t.cols), AZ = axis(rows, minZ, t.minZ, t.rows), mid = new Float32Array(cols * t.rows);
    for (let j = 0; j < t.rows; j++) for (let i = 0; i < cols; i++) { const k = AX.o[i]!; let h = 0; for (let q = 0; q < 4; q++) h += AX.w[i * 4 + q]! * at(k + q - 1, j); mid[j * cols + i] = h; }
    const ends = this.data.roads.filter((r) => r.bridge && r.car).flatMap((r) => [[r.p[0]!, r.p[1]!], [r.p[r.p.length - 2]!, r.p[r.p.length - 1]!]] as [number, number][]), entries: number[] = []; // where a street drives down to the car parks: the slope gets longer there
    for (const r of this.data.roads) if (r.car && !r.bridge) for (let k = 2; k < r.p.length; k += 2) if (inPoly(r.p[k]!, r.p[k + 1]!, RIM) !== inPoly(r.p[k - 2]!, r.p[k - 1]!, RIM)) {
      let u = 0, v = 1; const inA = inPoly(r.p[k - 2]!, r.p[k - 1]!, RIM);
      for (let it = 0; it < 12; it++) { const m = (u + v) / 2; if (inPoly(lerp(r.p[k - 2]!, r.p[k]!, m), lerp(r.p[k - 1]!, r.p[k + 1]!, m), RIM) === inA) u = m; else v = m; }
      const ex = lerp(r.p[k - 2]!, r.p[k]!, u), ez = lerp(r.p[k - 1]!, r.p[k + 1]!, u);
      if (!ends.some(([a, b]) => Math.hypot(a - ex, b - ez) < 14)) entries.push(ex, ez); // approaches of a bridge stay up
    }
    const rim = bbox(RIM);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = minX + i * CELL, z = minZ + j * CELL, j0 = AZ.o[j]!; let h = 0; for (let q = 0; q < 4; q++) h += AZ.w[j * 4 + q]! * mid[clamp(j0 + q - 1, 0, t.rows - 1) * cols + i]!;
      if (x > rim[0] && x < rim[2] && z > rim[1] && z < rim[3]) {
        const dO = -polyDist(x, z, RIM);
        if (dO > 0) {
          const dI = polyDist(x, z, FLOOR); let k = dI <= 0 ? 1 : dO / (dO + dI); k = k * k * (3 - 2 * k);
          for (let e = 0; e < entries.length; e += 2) k = Math.min(k, Math.hypot(x - entries[e]!, z - entries[e + 1]!) / 38);
          h = lerp(h, Math.min(h, floorLevel(z)), k);
        }
      }
      a[j * cols + i] = h;
    }
    return { a, cols, rows, minX, minZ };
  }

  h(x: number, z: number) { const y = gridAt(this.grid, x, z); return this.flats.length ? this.level(x, z, y) : y; }
  flats: Float32Array = new Float32Array(0); private readonly flatIdx = new Grid(20);
  private useFlats(f: Float32Array) { this.flats = f; for (let k = 0; k < f.length / FLAT; k++) { const o = k * FLAT, m = f[o + 8]! + 3.4; this.flatIdx.add(...pad(f[o]!, f[o + 1]!, f[o + 4]!, f[o + 5]!, m), k); } }
  /** The 5 m grid cannot hold a level road right beside a steep bank: there the road is level across, and the bank starts at its shoulder. */
  private level(x: number, z: number, y: number) {
    const ks = this.flatIdx.at(x, z); if (!ks.length) return y; const f = this.flats, by: { id: number; d: number; y: number; w: number }[] = [];
    for (const k of ks) { const o = k * FLAT, ax = f[o]!, az = f[o + 1]!, dx = f[o + 4]! - ax, dz = f[o + 5]! - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t) - f[o + 8]!; if (d > 3.3) continue; const id = f[o + 9]!, q = by.find((v) => v.id === id); if (q && q.d <= d) continue; const v = { id, d, y: lerp(f[o + 2]!, f[o + 6]!, t), w: lerp(f[o + 3]!, f[o + 7]!, t) * (1 - smooth(1, 3.3, d)) }; if (q) Object.assign(q, v); else by.push(v); }
    let w = 0, sum = 0, to = 0; for (const q of by) { const k = 1 - smooth(-2.5, 3.3, q.d); w = Math.max(w, q.w); sum += k; to += q.y * k; } // where two of them fork they share the level
    if (w <= 0) return y; let main = 99; for (const i of this.segs.at(x, z)) if (this.data.roads[this.seg[i * 7 + 6]!]!.cls !== 'trunk_link') main = Math.min(main, this.dist(i, x, z));
    return sum > 0 ? lerp(y, to / sum, w * smooth(-0.5, 2, main)) : y;
  }

  private buildDecks() {
    const br = this.data.roads.map((r, i) => ({ r, i })).filter((q) => q.r.bridge && lineLen(q.r.p) > 3), used = new Set<number>();
    const len = (r: Road) => lineLen(r.p);
    br.sort((a, b) => Number(b.r.car) - Number(a.r.car) || len(b.r) - len(a.r));
    for (const m of br) {
      if (used.has(m.i)) continue; used.add(m.i);
      let axis = m.r.p.slice();
      const L = len(m.r), group = [m];
      for (const o of br) { // carriageways side by side share one deck
        if (used.has(o.i)) continue; const a = lineAt(m.r.p, L / 2), q = lineAt(o.r.p, len(o.r) / 2);
        const along = Math.abs((q[0] - a[0]) * a[2] + (q[1] - a[1]) * a[3]), touch = group.some((g) => { const c = lineAt(g.r.p, len(g.r) / 2); return Math.abs((q[0] - c[0]) * -c[3] + (q[1] - c[1]) * c[2]) < (g.r.w + o.r.w) / 2 + g.r.sidewalk + 6; });
        if (Math.abs(a[2] * q[2] + a[3] * q[3]) > 0.985 && along < L * 0.2 + 8 && len(o.r) > L * 0.6 && touch) { group.push(o); used.add(o.i); }
      }
      if (group.some((q) => q.r.car) && L > 30) { // the deck rests on the bank: 4 m longer at both ends, so that the ground may drop right behind it
        const e = axis.length, a = lineAt(axis, 0), b = lineAt(axis, lineLen(axis)); axis = [a[0] - a[2] * 4, a[1] - a[3] * 4, ...axis.slice(2, e - 2), b[0] + b[2] * 4, b[1] + b[3] * 4];
      }
      axis = resample(axis, 4); const n = normals(axis);
      const lateral = (x: number, z: number) => { let b = Infinity, v = 0; for (let k = 0; k < axis.length; k += 2) { const d = Math.hypot(x - axis[k]!, z - axis[k + 1]!); if (d < b) { b = d; v = (x - axis[k]!) * n[k]! + (z - axis[k + 1]!) * n[k + 1]!; } } return v; };
      const lanes: DeckLane[] = []; let l0 = Infinity, l1 = -Infinity; const car = group.some((q) => q.r.car);
      for (const q of group) {
        let c = 0, k = 0; for (const s of [0.1, 0.3, 0.5, 0.7, 0.9]) { const a = lineAt(q.r.p, len(q.r) * s); c += lateral(a[0], a[1]); k++; } c /= k;
        const e = q.r.w / 2 + (q.r.car ? Math.max(1.3, q.r.sidewalk) : 0.15);
        l0 = Math.min(l0, c - e); l1 = Math.max(l1, c + e); if (q.r.car) lanes.push({ a: c - q.r.w / 2, b: c + q.r.w / 2, road: q.i });
      }
      lanes.sort((a, b) => a.a - b.a);
      for (let k = 1; k < lanes.length; k++) if (lanes[k]!.a < lanes[k - 1]!.b + 0.6) { const c = (lanes[k]!.a + lanes[k - 1]!.b) / 2; lanes[k - 1]!.b = c - 0.4; lanes[k]!.a = c + 0.4; }
      const N = axis.length / 2, s = Array.from({ length: N }, (_, i) => (lineLen(axis) * i) / (N - 1)), D = s[N - 1]!, mid = (l0 + l1) / 2;
      const px = (i: number, l: number) => axis[i * 2]! + n[i * 2]! * l, pz = (i: number, l: number) => axis[i * 2 + 1]! + n[i * 2 + 1]! * l;
      const y0 = this.h(px(0, mid), pz(0, mid)), y1 = this.h(px(N - 1, mid), pz(N - 1, mid)), thick = car ? 0.9 : 0.45;
      const need = new Array<number>(N).fill(-Infinity);
      for (let i = 1; i < N - 1; i++) { // headroom over streets that pass below
        for (const l of [l0, mid, l1]) { const x = px(i, l), z = pz(i, l); need[i] = Math.max(need[i]!, this.h(x, z) + 0.25); for (const k of this.segs.at(x, z)) { const r = this.data.roads[this.seg[k * 7 + 6]!]!; if (r.cls !== 'service' && r.cls !== 'track' && s[i]! > 25 && D - s[i]! > 25 && this.dist(k, x, z) < 1) need[i] = Math.max(need[i]!, this.h(x, z) + 5.2); } }
      }
      const high = !car && need.some((v, i) => v > lerp(y0, y1, s[i]! / D) + 2.6), rise = high ? 0.55 : car ? 0.09 : 0.12; // footbridges over a road climb by stairs
      const y = s.map((v, i) => { let t = lerp(y0, y1, v / D) + (car ? Math.min(0.35, D * 0.006) : Math.min(0.9, D * 0.016)) * Math.sin((Math.PI * v) / D); for (let k = 1; k < N - 1; k++) if (need[k]! > t) t = Math.max(t, need[k]! - Math.abs(s[k]! - s[i]!) * (high ? 0.02 : 0.055)); return Math.min(t, lerp(y0, y1, v / D) + Math.min(v, D - v) * rise + 0.02); });
      const sm = blur(y, 2); sm[0] = y0; sm[N - 1] = y1;
      if (car && D > 200) this.embank(px, pz, s, sm, l0, l1);
      const ring: number[] = []; for (let i = 0; i < N; i++) ring.push(px(i, l0), pz(i, l0)); for (let i = N - 1; i >= 0; i--) ring.push(px(i, l1), pz(i, l1));
      for (const e of [0, N - 1]) this.levelEnd(px(e, mid), pz(e, mid), e ? [n[N * 2 - 1]!, -n[N * 2 - 2]!] : [-n[1]!, n[0]!], (l1 - l0) / 2, e ? y1 : y0);
      this.decks.push({ p: axis, n, s, y: sm, l0, l1, lanes, ring, car, len: D, bb: bbox(ring), thick });
    }
  }
  /** A long overpass is an earth bank with short openings where streets pass below, not a viaduct. */
  private embank(px: (i: number, l: number) => number, pz: (i: number, l: number) => number, s: number[], y: number[], l0: number, l1: number) {
    const N = s.length, cross: number[] = [], street = (x: number, z: number, m: number) => this.segs.at(x, z).some((k) => { const r = this.data.roads[this.seg[k * 7 + 6]!]!; return !/^(trunk_link|service|track)$/.test(r.cls) && this.dist(k, x, z) < m; });
    for (let i = 0; i < N; i++) for (const l of [l0, (l0 + l1) / 2, l1]) if (s[i]! > 20 && s[N - 1]! - s[i]! > 20 && street(px(i, l), pz(i, l), 2.5)) { cross.push(s[i]!); break; }
    const g = this.grid, done = new Map<number, number>(), mid = (l0 + l1) / 2, half = (l1 - l0) / 2;
    for (let i = 0; i < N; i++) { // the best (highest) bank over all places along the road
      let open = 1e9; for (const c of cross) open = Math.min(open, Math.abs(c - s[i]!)); const cut = open < 7 ? (7 - open) * 2.6 + 0.8 : 0, cx = px(i, mid), cz = pz(i, mid), R = half + 16;
      for (let q = Math.max(0, Math.ceil((cz - R - g.minZ) / CELL)); q <= Math.min(g.rows - 1, (cz + R - g.minZ) / CELL); q++) for (let p = Math.max(0, Math.ceil((cx - R - g.minX) / CELL)); p <= Math.min(g.cols - 1, (cx + R - g.minX) / CELL); p++) {
        const x = g.minX + p * CELL, z = g.minZ + q * CELL, dx = px(i, l1) - cx, dz = pz(i, l1) - cz, l = Math.hypot(dx, dz) || 1, v = Math.abs(((x - cx) * dx + (z - cz) * dz) / l), u = Math.abs((-(x - cx) * dz + (z - cz) * dx) / l); if (u > 2.6) continue;
        const t = y[i]! - 0.28 - Math.max(0, v - half) / 1.6 - cut, k = q * g.cols + p; if (t > g.a[k]! && t > (done.get(k) ?? -1e9) && !(v > half && street(x, z, 3))) done.set(k, t);
      }
    }
    for (const [k, v] of done) g.a[k] = Math.max(g.a[k]!, v);
  }
  /** Streets that pass below a bridge lie in a cutting deep enough to drive through; the height data smears the bank over them. */
  private underpasses() {
    const R = this.data.roads, caps: { x: number; z: number; y: number; upper: Set<number> }[] = [], ROOM = 5.1;
    for (const d of this.decks) {
      if (!d.car) continue; const n = d.s.length - 1, dir = (i: number) => { const x = d.p[i * 2 + 2]! - d.p[i * 2]!, z = d.p[i * 2 + 3]! - d.p[i * 2 + 1]!, l = Math.hypot(x, z) || 1; return [x / l, z / l]; }, upper = new Set<number>();
      R.forEach((r, i) => { if (!r.car || r.bridge) return; for (const e of [0, r.p.length - 2]) { const q = this.onDeck(d, r.p[e]!, r.p[e + 1]!, 9); if (q && (q.s < 12 || q.s > d.len - 12)) { const o = lineAt(r.p, e ? lineLen(r.p) - 0.1 : 0.1), t = dir(q.s < 12 ? 0 : n - 1); if (Math.abs(o[2] * t[0]! + o[3] * t[1]!) > 0.75) upper.add(i); } } });
      const from0 = caps.length, lower = new Set<number>();
      R.forEach((r, i) => { if (!r.car || r.bridge || upper.has(i) || /^(service|track)$/.test(r.cls)) return; const L = lineLen(r.p);
        for (let t = 0; t <= L; t += 4) { const [x, z, dx, dz] = lineAt(r.p, t), q = this.onDeck(d, x, z, 1); if (!q || q.s < 6 || q.s > d.len - 6) continue; let k = 0; while (k < n - 1 && d.s[k + 1]! < q.s) k++; const u = dir(k); if (Math.abs(dx * u[0]! + dz * u[1]!) > 0.75 || q.y - this.h(x, z) > ROOM || this.inWaterCourse(x, z)) continue; caps.push({ x, z, y: q.y - ROOM, upper }); lower.add(i); } });
      if (caps.length > from0) for (let hop = 0; hop < 2; hop++) { const tips = [...upper].flatMap((i) => [[R[i]!.p[0]!, R[i]!.p[1]!], [R[i]!.p[R[i]!.p.length - 2]!, R[i]!.p[R[i]!.p.length - 1]!]]); R.forEach((r, i) => { if (r.car && !r.bridge && !lower.has(i) && r.cls !== 'trunk_link') for (const e of [0, r.p.length - 2]) if (tips.some(([x, z]) => Math.hypot(r.p[e]! - x!, r.p[e + 1]! - z!) < 1.5)) upper.add(i); }); } // what continues from the bridge stays up as well
    }
    const g = this.grid, set = new Map<number, number>(), reach = 95;
    for (const c of caps) for (let j = Math.max(0, Math.ceil((c.z - reach - g.minZ) / CELL)); j <= Math.min(g.rows - 1, (c.z + reach - g.minZ) / CELL); j++) for (let i = Math.max(0, Math.ceil((c.x - reach - g.minX) / CELL)); i <= Math.min(g.cols - 1, (c.x + reach - g.minX) / CELL); i++) {
      const x = g.minX + i * CELL, z = g.minZ + j * CELL, D = Math.hypot(x - c.x, z - c.z), k = j * g.cols + i, low = c.y + Math.max(0, D - 14) * 0.06; if (D > reach || low >= g.a[k]!) continue;
      let side = 99, top = 99; for (const q of this.segs.at(x, z)) { const id = this.seg[q * 7 + 6]!, r = R[id]!; if (/^(service|track)$/.test(r.cls)) continue; const m = this.dist(q, x, z); if (c.upper.has(id)) top = Math.min(top, m); else if (r.cls !== 'trunk_link') side = Math.min(side, m); }
      if (side > 12 || top < 3.5) continue; const y = low + Math.max(0, side - 3) * 0.65; if (y < g.a[k]!) set.set(k, Math.min(set.get(k) ?? 1e9, y));
    }
    for (const [k, y] of set) g.a[k] = y;
    this.cut = caps.map((c) => [c.x, c.z, c.y] as [number, number, number]);
  }
  /** Places where a street was lowered below a bridge (x, z, level); for checks. */
  cut: [number, number, number][] = [];
  private inWaterCourse(x: number, z: number) { return this.data.water.some((w) => { for (let i = 2; i < w.p.length; i += 2) if (segDist(x, z, w.p[i - 2]!, w.p[i - 1]!, w.p[i]!, w.p[i + 1]!) < w.w / 2 + 6) return true; return false; }); }
  /** Slip roads climb evenly between the bank of the main road and the street they leave, whatever the ground does beside them. */
  private slipRoads() {
    const R = this.data.roads, links = R.filter((r) => r.cls === 'trunk_link' && !r.bridge && lineLen(r.p) > 8), key = (x: number, z: number) => `${Math.round(x)},${Math.round(z)}`, meet = new Map<string, number>(), used = new Set<Road>();
    for (const r of links) for (const i of [0, r.p.length - 2]) { const k = key(r.p[i]!, r.p[i + 1]!); meet.set(k, (meet.get(k) ?? 0) + 1); }
    const end = (p: number[], last: boolean) => (last ? key(p[p.length - 2]!, p[p.length - 1]!) : key(p[0]!, p[1]!)), flip = (p: number[]) => { const o: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i]!, p[i + 1]!); return o; };
    const chains: { p: number[]; half: number }[] = [];
    for (const r of links) {
      if (used.has(r)) continue; used.add(r); let p = r.p.slice(), half = r.w / 2;
      for (let side = 0; side < 2; side++) { for (let go = true; go; ) { go = false; const k = end(p, true); if (meet.get(k) !== 2) break; const o = links.find((q) => !used.has(q) && (end(q.p, false) === k || end(q.p, true) === k)); if (o) { used.add(o); half = Math.max(half, o.w / 2); p.push(...(end(o.p, false) === k ? o.p : flip(o.p)).slice(2)); go = true; } } p = flip(p); }
      chains.push({ p, half });
    }
    const g = this.grid, best = new Map<number, { d: number; y: number }>(), done: { p: number[]; y: number[]; half: number }[] = [];
    for (const c of chains) {
      const p = resample(c.p, CELL), N = p.length / 2, raw: number[] = [], pin: boolean[] = [];
      for (let i = 0; i < N; i++) { // on the bank of the main road its level holds; where the link passes under a bridge the ground does
        const x = p[i * 2]!, z = p[i * 2 + 1]!, h = this.h(x, z); let y = h, on = i === 0 || i === N - 1; let near = 4; for (const k of this.segs.at(x, z)) { // beside the main road the link lies at that road's level
          const o = k * 7, e = this.seg, r = R[e[o + 6]!]!; if (r.cls !== 'trunk') continue; const m = this.dist(k, x, z); if (m >= near) continue; near = m; const ax = e[o]!, az = e[o + 1]!, bx = e[o + 2]! - ax, bz = e[o + 3]! - az, t = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1); y = this.h(ax + bx * t, az + bz * t); on = true; }
        for (const d of this.decksAt(x, z)) { const q = d.car && this.onDeck(d, x, z, 3); if (q && q.y - h < 2.6) { y = q.y; on = true; } } raw.push(y); pin.push(on);
      }
      const y = raw.slice(); for (let it = 0; it < 400; it++) for (let i = 1; i < N - 1; i++) if (!pin[i]) y[i] = lerp((y[i - 1]! + y[i + 1]!) / 2, raw[i]!, 0.01);
      done.push({ p, y, half: c.half }); const reach = c.half + 13;
      for (let i = 0; i < N - 1; i++) { const ax = p[i * 2]!, az = p[i * 2 + 1]!, dx = p[i * 2 + 2]! - ax, dz = p[i * 2 + 3]! - az, q = dx * dx + dz * dz || 1;
        for (let v = Math.max(0, Math.ceil((Math.min(az, az + dz) - reach - g.minZ) / CELL)); v <= Math.min(g.rows - 1, (Math.max(az, az + dz) + reach - g.minZ) / CELL); v++) for (let u = Math.max(0, Math.ceil((Math.min(ax, ax + dx) - reach - g.minX) / CELL)); u <= Math.min(g.cols - 1, (Math.max(ax, ax + dx) + reach - g.minX) / CELL); u++) {
          const x = g.minX + u * CELL, z = g.minZ + v * CELL, t = clamp(((x - ax) * dx + (z - az) * dz) / q, 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t), k = v * g.cols + u; if (d < reach && d < (best.get(k)?.d ?? Infinity)) best.set(k, { d, y: lerp(y[i]!, y[i + 1]!, t) });
        } }
    }
    for (const [k, b] of best) {
      const x = g.minX + (k % g.cols) * CELL, z = g.minZ + Math.floor(k / g.cols) * CELL; if (this.decksAt(x, z).some((d) => this.onDeck(d, x, z, 0.5))) continue;
      let main = 99; for (const i of this.segs.at(x, z)) { const r = R[this.seg[i * 7 + 6]!]!; if (r.car && r.cls !== 'trunk_link') main = Math.min(main, this.dist(i, x, z)); } // metres to the edge of the nearest other road
      const w = smooth(2, 7, main) * (1 - smooth(8.5, 17, b.d)); g.a[k] = lerp(g.a[k]!, b.y - 0.02, w); // a node beside a road shapes its edge too, so it stays with that road
    }
    const flats: number[] = [];
    for (const [id, { p, y, half }] of done.entries()) {
      const n = normals(p), N = p.length / 2, e = half + 0.9, need = y.map((v, i) => { const x = p[i * 2]!, z = p[i * 2 + 1]!, nx = n[i * 2]! * e, nz = n[i * 2 + 1]! * e, a = this.h(x + nx, z + nz), b = this.h(x - nx, z - nz); return Math.max(Math.abs(a - b) / (2 * e), Math.abs(this.h(x, z) - v) / 3) > 0.035; });
      const w = y.map((_, i) => { let m = 0; for (let j = Math.max(0, i - 6); j <= Math.min(N - 1, i + 6); j++) if (need[j]) m = Math.max(m, 1 - smooth(8, 30, Math.abs(i - j) * CELL)); return m; });
      for (let i = 0; i < N - 1; i++) if (w[i]! > 0 || w[i + 1]! > 0) flats.push(p[i * 2]!, p[i * 2 + 1]!, y[i]! - 0.02, w[i]!, p[i * 2 + 2]!, p[i * 2 + 3]!, y[i + 1]! - 0.02, w[i + 1]!, half, id);
    }
    this.useFlats(new Float32Array(flats));
  }
  /** Makes the ground meet a deck end without a step; `d` points away from the bridge. */
  private levelEnd(x: number, z: number, d: number[], half: number, y: number) {
    const g = this.grid, R = half + 26; if (d[0]! * 0 !== 0) return;
    for (let j = Math.max(0, Math.floor((z - R - g.minZ) / CELL)); j <= Math.min(g.rows - 1, (z + R - g.minZ) / CELL); j++) for (let i = Math.max(0, Math.floor((x - R - g.minX) / CELL)); i <= Math.min(g.cols - 1, (x + R - g.minX) / CELL); i++) {
      const dx = g.minX + i * CELL - x, dz = g.minZ + j * CELL - z, u = dx * d[0]! + dz * d[1]!, v = Math.abs(dx * -d[1]! + dz * d[0]!);
      const w = (1 - smooth(6, 24, u)) * (1 - smooth(half + 5, half + 14, v)) * smooth(-5.8, -3, u);
      if (w > 0) g.a[j * g.cols + i] = lerp(g.a[j * g.cols + i]!, y, w);
    }
  }

  private buildChannels() {
    // River pieces that continue one another are one channel, so that level and width change smoothly
    const pieces = this.data.water.filter((w) => lineLen(w.p) >= 8).map((w) => ({ p: w.p.slice(), river: w.w > 8, prof: (w as { profile?: Profile }).profile})), chains: { p: number[]; river: boolean; parts: { len: number; prof?: Profile }[] }[] = [];
    for (const w of pieces) {
      const len = lineLen(w.p), last = chains.find((c) => c.river && w.river && Math.hypot(c.p[c.p.length - 2]! - w.p[0]!, c.p[c.p.length - 1]! - w.p[1]!) < 1.5);
      if (last) { last.p.push(...w.p.slice(2)); last.parts.push({ len, prof: w.prof }); } else chains.push({ p: w.p, river: w.river, parts: [{ len, prof: w.prof }] });
    }
    for (const w of chains) {
      const river = w.river, step = river ? 5 : 4, p = resample(w.p, step), nx = normals(p), N = p.length / 2, L = lineLen(p), all = w.parts.reduce((a, b) => a + b.len, 0);
      const prof = Array.from({ length: N }, (_, i): Profile => { let s = (i / (N - 1)) * all; for (const q of w.parts) { if (s <= q.len + 0.01) return q.prof ?? riverProfile(p[i * 2]!, p[i * 2 + 1]!); s -= q.len; } return 'natural'; });
      const V = prof.map((k) => (river ? SECTION[k] : BROOK)), num = (f: (v: Section, i: number) => number) => blur(V.map(f), 3), wet = num((v) => v.wet), off = blur(V.map((v, i) => v.sway * Math.sin(i * 0.31) * Math.sin(i * 0.13 + 1)), 1);
      const outer = num((v) => v.half); let top: number[] = []; for (let i = 0; i < N; i++) top.push(Math.min(...[-1, 0, 1].map((g) => this.h(p[i * 2]! + nx[i * 2]! * outer[i]! * g, p[i * 2 + 1]! + nx[i * 2 + 1]! * outer[i]! * g))));
      top = blur(top.map((_, i) => Math.min(...top.slice(Math.max(0, i - 5), i + 6))), 5); const down = top[N - 1]! < top[0]!; let m = Infinity; // water only runs downhill
      for (let q = 0; q < N; q++) { const i = down ? q : N - 1 - q; m = Math.min(m, top[i]!); top[i] = m; }
      const bank = (g: number): Bank => { // the edge steps in where a street or a parking aisle runs close to the water
        const o = outer.map((half, i) => { const c = (l: number) => this.near(p[i * 2]! + nx[i * 2]! * l * g, p[i * 2 + 1]! + nx[i * 2 + 1]! * l * g).c; if (!river || c(0) < 1) return half; let l = Math.min(6.7, half); while (l < half && c(l + 0.5) > 1.1) l += 0.5; return l; });
        const low = o.map((_, i) => Math.min(...o.slice(Math.max(0, i - 2), i + 3))), edge = blur(low, 2).map((v, i) => Math.min(v, o[i]!)), run = num((v, i) => (nx[i * 2]! * g > 0 ? v.east : v.west)).map((r, i) => (r < 0.6 ? 0 : clamp(r, 0, edge[i]! - wet[i]! - off[i]! * g - 0.6)));
        return { edge, run, top: edge.map((l, i) => { const x = p[i * 2]! + nx[i * 2]! * g * (l + 0.01), z = p[i * 2 + 1]! + nx[i * 2 + 1]! * g * (l + 0.01); return this.h(x, z) + this.rise(this.near(x, z)); }) };
      };
      const berm = blur(V.map((v, i) => top[i]! - v.berm), 2), level = blur(V.map((v, i) => top[i]! - v.level), 2), lip = V.map((v, i) => (v.ledge ? berm[i]! : level[i]! + 0.08));
      const id = this.channels.push({ p, nx, prof, banks: [bank(-1), bank(1)], wet, off, berm, lip, level, river, step: L / (N - 1) }) - 1;
      for (let i = 0; i < N - 1; i++) this.chans.add(...pad(p[i * 2]!, p[i * 2 + 1]!, p[i * 2 + 2]!, p[i * 2 + 3]!, Math.max(outer[i]!, outer[i + 1]!) + 1), this.chan.push(id, i) / 2 - 1);
    }
  }
  /** Outline of a channel between two of its points. */
  channelRing(c: Channel, from = 0, to = c.p.length / 2 - 1) {
    const o: number[] = [], at = (i: number, l: number) => o.push(c.p[i * 2]! + c.nx[i * 2]! * l, c.p[i * 2 + 1]! + c.nx[i * 2 + 1]! * l);
    for (let i = from; i <= to; i++) at(i, -c.banks[0].edge[i]!); for (let i = to; i >= from; i--) at(i, c.banks[1].edge[i]!); return o;
  }
  /** Bed height of a channel at point i, `v` metres to the side (right +). */
  bedAt(c: Channel, i: number, v: number) {
    const g = v < 0 ? 0 : 1, sg = g ? 1 : -1, a = Math.abs(v), b = c.banks[g], foot = b.edge[i]! - b.run[i]!, w = c.wet[i]! + c.off[i]! * sg;
    if (a > foot && b.run[i]! > 0) return lerp(c.berm[i]!, b.top[i]!, clamp((a - foot) / b.run[i]!, 0, 1)); if (a > w) return lerp(c.lip[i]!, c.berm[i]!, clamp((a - w) / Math.max(0.1, foot - w), 0, 1)); return c.level[i]! - 0.3;
  }

  private findMedians() {
    const cars = this.data.roads.filter((r) => r.car && !r.bridge);
    for (const r of this.split.keys()) { // strip in the middle, open at every side street
      for (let k = 0; k < r.p.length; k += 2) { let w = 0; for (const o of cars) if (o !== r && lineDist(r.p[k]!, r.p[k + 1]!, o.p) < 0.6) w = Math.max(w, this.split.has(o) ? 0 : o.w); if (w) this.splitEnds.push({ x: r.p[k]!, z: r.p[k + 1]!, r: w / 2 + 5 }); }
    }
    for (const [r, half] of this.split) { let cur: Median | null = null; for (let t = 0, L = lineLen(r.p); t <= L; t += 3) { const [x, z] = lineAt(r.p, t); if (this.junction(x, z)) { cur = null; continue; } if (!cur) this.medians.push((cur = { p: [], w: [], cut: true })); cur.p.push(x, z); cur.w.push(half * 2); } }
    const one = this.data.roads.map((r, i) => ({ r, i })).filter((q) => q.r.oneway && q.r.car && !q.r.bridge && q.r.name).map((q) => ({ ...q, bb: bbox(q.r.p) })), pair = (a: Road, b: Road) => a.name === b.name || (a.cls === 'trunk' && b.cls === 'trunk');
    for (const { r, i, bb } of one) {
      const others = one.filter((o) => o.i !== i && pair(o.r, r) && o.bb[0] < bb[2] + 26 && o.bb[2] > bb[0] - 26 && o.bb[1] < bb[3] + 26 && o.bb[3] > bb[1] - 26); if (!others.length) continue;
      let cur: Median | null = null; const L = lineLen(r.p), g = r.oneway;
      for (let t = 0; t <= L; t += 4) {
        const [x, z, dx, dz] = lineAt(r.p, t); let best = 99, wb = 0; // traffic keeps right, so the other carriageway is on the left: (dz, -dx)
        for (const o of others) for (let k = 2; k < o.r.p.length; k += 2) {
          const ax = o.r.p[k - 2]!, az = o.r.p[k - 1]!, ex = o.r.p[k]! - ax, ez = o.r.p[k + 1]! - az, q = ex * ex + ez * ez, u = ((x - ax) * ex + (z - az) * ez) / q; if (u < 0 || u > 1 || (ex * dx + ez * dz) * g * o.r.oneway > -0.9 * Math.sqrt(q)) continue;
          const lat = (ax + ex * u - x) * dz * g - (az + ez * u - z) * dx * g; if (lat > 0 && lat < best) { best = lat; wb = o.r.w; }
        }
        const w = best - (r.w + wb) / 2; if (best < 24 && w > 0.7) { if (!cur) this.medians.push((cur = { p: [], w: [], road: r })); const m = r.w / 2 + w / 2; cur.p.push(x + dz * g * m, z - dx * g * m); cur.w.push(w); } else cur = null;
      }
    }
    for (let i = this.medians.length - 1; i >= 0; i--) if (this.medians[i]!.w.length < 3) this.medians.splice(i, 1);
  }

  private dist(k: number, x: number, z: number) {
    const s = this.seg, o = k * 7, d = segDist(x, z, s[o]!, s[o + 1]!, s[o + 2]!, s[o + 3]!), half = this.split.size ? this.split.get(this.data.roads[s[o + 6]!]!) : undefined;
    if (half === undefined || d > half + 3 || this.junction(x, z)) return d - s[o + 4]!;
    let m = d; for (const r of this.split.keys()) m = Math.min(m, lineDist(x, z, r.p)); return half - m; // the strip runs on across the joints of the street
  }
  private junction(x: number, z: number) { for (const e of this.splitEnds) if ((x - e.x) ** 2 + (z - e.z) ** 2 < e.r * e.r) return true; return false; }
  near(x: number, z: number): Near {
    let c = 1e3, s = 1e3, pl = 1e3;
    for (const k of this.segs.at(x, z)) { const d = this.dist(k, x, z), w = this.seg[k * 7 + 5]!; if (d < c) c = d; if (w && d - w < s) s = d - w; }
    for (let i = 0; i < this.plazas.length; i++) { const b = this.plazaBB[i]!; if (x > b[0] - 8 && x < b[2] + 8 && z > b[1] - 8 && z < b[3] + 8) pl = Math.min(pl, polyDist(x, z, this.plazas[i]!)); }
    for (const q of ROUNDABOUTS) { const d = Math.hypot(x - q.x, z - q.z); if (d < q.R + 8) { c = d < q.r + 2 ? q.r - d : Math.min(c, d - q.R); if (d < q.r) s = Math.min(s, -1); } }
    return { c, s, pl };
  }
  /** Place on a sidewalk: distance to the kerb, to the far edge (negative inside) and metres along the street. */
  walkAt(x: number, z: number) {
    let c = 1e3, s = 1e3, run = 0, main = false, bold = false; const q = this.seg;
    for (const k of this.segs.at(x, z)) {
      const o = k * 7; if (!q[o + 5]) continue; const d = this.dist(k, x, z); s = Math.min(s, d - q[o + 5]!); if (d >= c) continue; c = d;
      const dx = q[o + 2]! - q[o]!, dz = q[o + 3]! - q[o + 1]!, l = Math.hypot(dx, dz) || 1; const r = this.data.roads[q[o + 6]!]!; main = YELLOW_KERBS.includes(r.name ?? '') && this.zoneAt(x, z) > 0; bold = r.name === 'İstiklal Caddesi'; run = this.from[k]! + clamp(((x - q[o]!) * dx + (z - q[o + 1]!) * dz) / l, 0, l);
    }
    return { c, s, run, main, bold };
  }
  /** Shopping streets with their banded sidewalks, bollards and curled lamps. */
  coreAt(x: number, z: number) { if (this.zoneAt(x, z) !== 2) return false; if (x > CORE.minX && x < CORE.maxX && z > CORE.minZ && z < CORE.maxZ) return true; const r = this.roadAt(x, z); return r.r >= 0 && r.c < 5 && CORE_STREETS.includes(this.data.roads[r.r]!.name ?? '') && x < 740 && z > -720; }
  redStrip(x: number, z: number) { return RED_STRIP.some((q) => Math.hypot(q.x - x, q.z - z) < q.r); }
  /** Position on the nearest street: metres along it and to its right. */
  along(x: number, z: number) {
    let c = 1e3, run = 0, lat = 0, half = 0; const q = this.seg;
    for (const k of this.segs.at(x, z)) { const d = this.dist(k, x, z); if (d >= c) continue; c = d; const o = k * 7, dx = q[o + 2]! - q[o]!, dz = q[o + 3]! - q[o + 1]!, l = Math.hypot(dx, dz) || 1; run = this.from[k]! + ((x - q[o]!) * dx + (z - q[o + 1]!) * dz) / l; lat = (-(x - q[o]!) * dz + (z - q[o + 1]!) * dx) / l; half = q[o + 4]!; }
    return { run, lat, half };
  }
  /** Nearest carriageway: its road and the distance to its edge. */
  roadAt(x: number, z: number) { let c = 1e3, r = -1; for (const k of this.segs.at(x, z)) { const d = this.dist(k, x, z); if (d < c) { c = d; r = this.seg[k * 7 + 6]!; } } return { c, r }; }
  /** Height over the terrain for ground that is neither carriageway, plaza nor sidewalk: it runs up to the sidewalk's level. */
  rise(n: Near) { return n.s > 6 ? 0 : KERB * (1 - Math.max(0, n.s) / 6) * clamp(n.c / 1.5, 0, 1) * clamp(n.pl / 1.5, 0, 1); }

  /** Position across and along a deck, or null outside it. */
  decksAt(x: number, z: number) { return this.deckGrid.at(x, z).map((k) => this.decks[k]!); }
  onDeck(d: Deck, x: number, z: number, margin = 0) {
    if (x < d.bb[0] - margin || x > d.bb[2] + margin || z < d.bb[1] - margin || z > d.bb[3] + margin) return null;
    let best = Infinity, r: { l: number; y: number; s: number } | null = null;
    for (let i = 0; i < d.s.length - 1; i++) {
      const ax = d.p[i * 2]!, az = d.p[i * 2 + 1]!, dx = d.p[i * 2 + 2]! - ax, dz = d.p[i * 2 + 3]! - az, q = dx * dx + dz * dz, t = ((x - ax) * dx + (z - az) * dz) / q;
      if ((i > 0 && t < -0.2) || (i < d.s.length - 2 && t > 1.2) || t < -0.2 || t > 1.2) continue;
      if ((i === 0 && t * Math.sqrt(q) < -margin) || (i === d.s.length - 2 && (t - 1) * Math.sqrt(q) > margin)) continue;
      const u = clamp(t, 0, 1), e = Math.hypot(x - ax - dx * u, z - az - dz * u);
      if (e < best) { best = e; const len = Math.sqrt(q); r = { l: ((x - ax) * -dz + (z - az) * dx) / len, y: lerp(d.y[i]!, d.y[i + 1]!, u), s: d.s[i]! + u * len }; }
    }
    return r && r.l >= d.l0 - margin && r.l <= d.l1 + margin ? r : null;
  }
  deckTop(d: Deck, q: { l: number; y: number }) { if (!d.car) return q.y + 0.02; let k = KERB; for (const w of d.lanes) k = Math.min(k, KERB * smooth(0, 0.25, Math.max(w.a - q.l, q.l - w.b))); return q.y + 0.02 + k; }

  /** Place in a channel (`v` metres to the side, right +), or null outside. */
  inChannel(x: number, z: number) {
    let best = Infinity, r: { c: Channel; v: number; i: number; t: number } | null = null;
    for (const k of this.chans.at(x, z)) {
      const c = this.channels[this.chan[k * 2]!]!, i = this.chan[k * 2 + 1]!, ax = c.p[i * 2]!, az = c.p[i * 2 + 1]!, dx = c.p[i * 2 + 2]! - ax, dz = c.p[i * 2 + 3]! - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), l = Math.hypot(x - ax - dx * t, z - az - dz * t), g = (x - ax) * c.nx[i * 2]! + (z - az) * c.nx[i * 2 + 1]! < 0 ? 0 : 1, e = c.banks[g].edge;
      if (l < lerp(e[i]!, e[i + 1]!, t) && l < best) { best = l; r = { c, v: g ? l : -l, i, t }; }
    }
    return r;
  }
  inWater(x: number, z: number, margin = 0) { const q = this.inChannel(x, z); return !!q && Math.abs(q.v - q.c.off[q.i]!) < q.c.wet[q.i]! + margin; }

  groundAt(x: number, z: number, y?: number): number {
    for (const k of this.deckGrid.at(x, z)) {
      const d = this.decks[k]!, q = this.onDeck(d, x, z); if (!q) continue;
      const t = this.deckTop(d, q); if (y === undefined || y > t - 1.3) return t;
    }
    const n = this.near(x, z), h = this.h(x, z);
    if (n.c > 0) { const q = this.inChannel(x, z); if (q) return lerp(this.bedAt(q.c, q.i, q.v), this.bedAt(q.c, q.i + 1, q.v), q.t); }
    if (n.c <= 0 || n.pl <= 0) return h;
    if (n.s <= 0) return h + KERB * smooth(0, 0.25, n.c) * smooth(0, 0.25, n.pl);
    return h + this.rise(n);
  }

  roadNameAt(x: number, z: number): string | null {
    let b = 1e3, name: string | null = null; const s = this.named;
    for (const k of this.names.at(x, z)) { const o = k * 6, r = this.data.roads[s[o + 5]!]!, d = segDist(x, z, s[o]!, s[o + 1]!, s[o + 2]!, s[o + 3]!) - s[o + 4]! - r.sidewalk; if (d < b && d < 10) { b = d; name = r.name!; } }
    return name;
  }
}
function lineDist(x: number, z: number, p: number[]) { let d = 1e9; for (let k = 2; k < p.length; k += 2) d = Math.min(d, segDist(x, z, p[k - 2]!, p[k - 1]!, p[k]!, p[k + 1]!)); return d; }
interface Section { half: number; wet: number; west: number; east: number; berm: number; level: number; sway: number; ledge?: boolean }
/** Cross-sections seen along the town (docs/gezi-notlari.md): half width, water half width, slope widths, depths under the bank. */
const SECTION: Record<Profile, Section> = {
  natural: { half: 13.5, wet: 4.4, west: 7, east: 7, berm: 1.7, level: 2.1, sway: 1 }, earth: { half: 14.5, wet: 2.3, west: 9, east: 9, berm: 2.1, level: 2.35, sway: 1.2 },
  canal: { half: 12, wet: 2.8, west: 0, east: 5.2, berm: 2.2, level: 2.5, sway: 0 }, walled: { half: 12, wet: 2.5, west: 0, east: 0, berm: 2.05, level: 2.45, sway: 0.7 }, reed: { half: 12, wet: 1.7, west: 0, east: 0, berm: 2.2, level: 2.5, sway: 4 },
};
const BROOK: Section = { half: 2.6, wet: 0.9, west: 1.2, east: 1.2, berm: 0.75, level: 0.95, sway: 0 };
const zoneKey = (x: number, z: number) => Math.floor(x / 60) * 100003 + Math.floor(z / 60);
const pad = (ax: number, az: number, bx: number, bz: number, r: number): [number, number, number, number] => [Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r];
