import { HB_ISLE, inHamdibey } from './hamdibey';
import { APRONS, BARK, GROUND, LAWNS, POCKETS, ROADS, WALKS } from './carsi';
import type { Road } from '@shared/world';
import earcut from 'three/src/extras/lib/earcut.js';
import { clamp, Grid, hash2, inPoly, lineAt, lineLen, smooth } from './geo';
import { L, type MeshData } from './layers';
import { DIKIM_CIM, DIKIM_ZEMIN } from './dikim';
import { CROSSINGS, QUAY, STOP, YARDS, ZIGZAG } from './kibris';
import { EARTH, EDGES, FLOORS, GREENS, KERB_LINES } from './dogankent';
import { JUNCTIONS, marks, measure } from './kavsak';
import { FLOOR, GRAVEL_LOTS, PATCHES, PAVINGS, PLAZAS, RIM, ROUNDABOUTS, SQUARE_LAWNS } from './places';
import { inTekel, TEKEL_ISLES, TEKEL_TONES } from './tekel';
import { LINES } from './stadyum';
import { gridCut, grow, op, toPaths, widen, type Paths } from './polygons';
import { CAST, type Crossings, ISLE, MEDIAN_TOWN, PLAZA_RUN, rampShapes } from './kerbs';
import { CELL, CHUNK, liftOf, type Median, type Surface } from './surface';

/** Builds the ground of one 250 m tile: every square metre belongs to exactly one layer, so nothing overlaps or fights. */

export class Mesh {
  pos: number[] = []; nrm: number[] = []; lay: number[] = []; run: number[] = []; idx: number[] = [];
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, layer: number, a = 0, b = 0, zone = 0, run = 0) {
    this.pos.push(x, y, z); this.nrm.push(nx * 127, ny * 127, nz * 127, 0); this.lay.push(layer, a, b, zone); this.run.push(run); return this.pos.length / 3 - 1;
  }
  /** Corners in order around the face; `n` is its normal, the winding follows it. */
  quad(c: number[][], n: [number, number, number], layer: number, a = 0, b = 0, run?: number[], zone = 0) {
    const q = c.map((p, i) => this.v(p[0]!, p[1]!, p[2]!, n[0], n[1], n[2], layer, a, b, zone, run?.[i] ?? 0)), [p0, p1, p2] = c as [number[], number[], number[]];
    const ux = p1[0]! - p0[0]!, uy = p1[1]! - p0[1]!, uz = p1[2]! - p0[2]!, vx = p2[0]! - p0[0]!, vy = p2[1]! - p0[1]!, vz = p2[2]! - p0[2]!;
    const d = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
    if (d >= 0) this.idx.push(q[0]!, q[1]!, q[2]!, q[0]!, q[2]!, q[3]!); else this.idx.push(q[0]!, q[2]!, q[1]!, q[0]!, q[3]!, q[2]!);
  }
  /** Horizontal-ish triangle, always facing up. */
  up(a: number, b: number, c: number) {
    const p = this.pos, y = (p[b * 3 + 2]! - p[a * 3 + 2]!) * (p[c * 3]! - p[a * 3]!) - (p[b * 3]! - p[a * 3]!) * (p[c * 3 + 2]! - p[a * 3 + 2]!);
    if (Math.abs(y) < 1e-7) return; if (y > 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  done(): MeshData { return { pos: new Float32Array(this.pos), nrm: new Int8Array(this.nrm), lay: new Uint8Array(this.lay), run: new Float32Array(this.run), idx: new Uint32Array(this.idx) }; }
}

export class ChunkBuilder {
  private readonly roads = new Grid(CHUNK);
  private readonly areas = new Grid(CHUNK);
  /** Zebras as they are painted, see kerbs.ts. */
  private readonly meet: Crossings;

  constructor(readonly s: Surface) {
    this.meet = s.crossings;
    const d = s.data;
    d.roads.forEach((r, i) => { const b = box(r.p, r.w / 2 + r.sidewalk + 1); this.roads.add(b[0], b[1], b[2], b[3], i); });
    d.areas.forEach((a, i) => { const b = box(a.p, 0); this.areas.add(b[0], b[1], b[2], b[3], i); });
  }

  private urban(x: number, z: number, green: number[][]) { for (const p of green) if (inPoly(x, z, p)) return -1; // lawn
    const zone = JUNCTIONS.some((j) => Math.hypot(x - j.x, z - j.z) < j.reach + 45) ? 0 : this.s.zoneAt(x, z), w = this.s.wallAt(x, z, 11); let d = smooth(0.13, 0.3, this.s.density(x, z)); if (zone < 2) d *= 1 - smooth(zone ? 8 : 2.5, zone ? 11 : 6, w); // outside the çarşı open plots stay soil and grass
    if (d > 0.98 || !zone) return d;
    const n = this.s.near(x, z), yard = 1 - smooth(6, 11, w), edge = 1 - smooth(2, 9, Math.max(0, Math.min(n.s, n.c, n.pl))); return Math.max(d, yard, edge * (w < 11 || d > 0.3 ? 1 : this.s.zoneAt(x, z) === 2 ? 0.85 : 0.35)); } // forecourts are paved, open plots are not
  private normal(x: number, z: number): [number, number, number] { const s = this.s, e = 4, nx = s.h(x - e, z) - s.h(x + e, z), nz = s.h(x, z - e) - s.h(x, z + e), l = Math.hypot(nx, 2 * e, nz); return [nx / l, (2 * e) / l, nz / l]; }

  /** Tile whose corner is (ox, oz): ground mesh and paint. Coordinates are relative to the corner. */
  build(ox: number, oz: number): { ground: MeshData; paint: MeshData } {
    const s = this.s, d = s.data, M = CHUNK / CELL, m = new Mesh(), E = CHUNK * 1000, frame: Paths = [[{ X: 0, Y: 0 }, { X: E, Y: 0 }, { X: E, Y: E }, { X: 0, Y: E }]];
    const roads = this.roads.near(ox - 20, oz - 20, ox + CHUNK + 20, oz + CHUNK + 20).map((i) => d.roads[i]!).filter((r) => !r.bridge);
    const areas = this.areas.near(ox, oz, ox + CHUNK, oz + CHUNK).map((i) => d.areas[i]!);
    const line = (r: Road) => toLine(r.p, ox, oz), clip = (p: Paths) => op('and', p, frame), ring = (rs: number[][]) => (rs.length ? clip(op('union', toPaths(rs, ox, oz))) : []);
    // Streets that lead onto a bridge end where its deck begins; whatever passes below the deck stays
    const lead = (r: Road) => s.leads.has(r), under = roads.some(lead) ? ring(s.decks.filter((k) => k.car && k.bb[0] < ox + CHUNK && k.bb[2] > ox && k.bb[1] < oz + CHUNK && k.bb[3] > oz).map((k) => k.ring)) : [];
    const wide = (f: (r: Road) => boolean, half: (r: Road) => number) => { const w = (l: boolean) => clip(widen(roads.filter((r) => r.car && f(r) && lead(r) === l).map((r) => ({ p: line(r), half: half(r) })))), a = w(false); return under.length ? op('union', a, op('minus', w(true), under)) : a.length ? op('union', a, w(true)) : w(true); };
    const car = (f: (r: Road) => boolean) => wide(f, (r) => r.w / 2);

    const near = (rg: number[]) => { const b = box(rg, 0); return b[0] < ox + CHUNK && b[2] > ox && b[1] < oz + CHUNK && b[3] > oz; };
    const big = JUNCTIONS.filter((j) => near(j.area)); let asphalt0 = car((r) => r.surface === 'asphalt'); if (big.length) asphalt0 = op('minus', op('union', asphalt0, ring(big.map((j) => j.area))), ring(big.flatMap((j) => j.isles.map((q) => q.p)))); // traced junction: outline less islands
    // Mouths of the shopping streets: asphalt that ends at a paved street gives way to it, and the corners are rounded
    const fills = s.mouths.fills.filter((q) => near(q.p)), stoneFill = ring(fills.filter((q) => q.stone).map((q) => q.p)), tarFill = ring(fills.filter((q) => !q.stone).map((q) => q.p)), give = s.mouths.yields.map((q) => disc(q.x, q.z, q.r)).filter(near); let blocks = op('union', car((r) => r.surface === 'paving'), stoneFill);
    const cutEnds = s.mouths.flats.map((q) => ({ q, p: cap(q) })).filter((q) => near(q.p)); if (cutEnds.length) { const back = op('minus', ring(cutEnds.map((q) => q.p)), op('union', car((r) => !cutEnds.some((f) => f.q.r === r)), ring(fills.map((q) => q.p)))); if (back.length) { blocks = op('minus', blocks, back); asphalt0 = op('minus', asphalt0, back); } } // the round end behind a straight one goes back to the sidewalk
    if (give.length) asphalt0 = op('minus', asphalt0, op('and', ring(give), blocks)); if (stoneFill.length) asphalt0 = op('minus', asphalt0, op('and', stoneFill, ring(give))); if (tarFill.length) asphalt0 = op('union', asphalt0, tarFill);
    const taken0 = big.length ? op('union', asphalt0, ring(big.flatMap((j) => [j.area, ...j.isles.map((q) => q.p)]))) : asphalt0, paving0 = op('minus', blocks, taken0), dirt = op('minus', op('minus', car((r) => r.surface === 'dirt'), asphalt0), paving0);
    // Squares are one paved floor: streets that cross them take the same blocks
    const round = ROUNDABOUTS.filter((q) => near(disc(q.x, q.z, q.R))), floor = ring([...s.data.areas.filter((a) => a.kind === 'plaza').map((a) => a.p), ...PLAZAS].filter(near)), discs = round.length ? ring(round.map((q) => disc(q.x, q.z, q.R))) : [], isles = round.length ? ring(round.map((q) => disc(q.x, q.z, q.r))) : [];
    const cut: number[][] = []; for (const q of s.medians) if (q.cut) cut.push(...pieces(q, ox, oz, 0)); for (const q of TEKEL_ISLES) if (near(q.p)) cut.push(q.p);
    let asphalt = asphalt0, paving = paving0; if (floor.length) { paving = op('union', paving, op('and', asphalt, floor)); asphalt = op('minus', asphalt, floor); } if (discs.length) { paving = op('minus', paving, discs); asphalt = op('minus', op('union', asphalt, discs), isles); }
    if (cut.length) { const k = ring(cut); asphalt = op('minus', asphalt, k); paving = op('minus', paving, k); } // green strip inside a two-way street
    const bayOf = POCKETS.map((_, i) => i).filter((i) => near(POCKETS[i]!.p)), cutIn = (c: number) => { const l = bayOf.filter((i) => POCKETS[i]!.c === c); return l.length ? op('minus', ring(l.map((i) => POCKETS[i]!.p)), op('union', asphalt, paving)) : []; }, laybys = cutIn(0), cobbled = cutIn(1), banded = cutIn(2); if (cobbled.length) paving = op('union', paving, cobbled); // lay-bys (carsi.ts)
    let C = op('union', op('union', asphalt, paving), dirt); for (const q of [laybys, banded]) if (q.length) C = op('union', C, q);
    const squareNear = near(s.square), plazaAll = ring(s.plazas.filter(near)), square = squareNear ? op('minus', ring([s.square]), C) : [];
    let taken = C; const take = (p: Paths) => { const o = op('minus', p, taken); taken = op('union', taken, o); return o; };
    const quay = near(QUAY) ? take(ring([QUAY])) : [];
    const lawns = squareNear ? op('minus', ring(SQUARE_LAWNS), C) : [];
    const sq = take(square), bays = take(ring(s.bays.filter(near))), bayWalk = take(ring(s.bayWalks.filter(near))), plaza = take(plazaAll), lowered = taken, strips: number[][] = [];
    for (const q of s.medians) strips.push(...pieces(q, ox, oz, q.cut ? 0 : 0.3)); for (const j of big) strips.push(...j.isles.map((q) => q.p)); for (const q of [...GREENS, ...LAWNS]) if (near(q.p)) strips.push(q.p);
    const median = take(isles.length ? op('union', ring(strips), isles) : ring(strips)), apron = big.length ? clip(grow(ring(big.map((j) => j.area)), JUNCTIONS[0]!.walk)) : []; let banket = clip(widen(roads.filter((r) => /^trunk/.test(r.cls) && !r.sidewalk).map((r) => ({ p: line(r), half: r.w / 2 + (r.cls === 'trunk' ? 1.9 : 0.9) })))); if (apron.length) banket = op('minus', banket, apron); const shoulder = take(banket);
    let walks = wide((r) => r.sidewalk > 0 && !r.side, (r) => r.w / 2 + r.sidewalk); { const one = roads.filter((r) => r.car && r.sidewalk > 0 && r.side); if (one.length) walks = op('union', walks, ring(one.flatMap(halfWalk))); } if (apron.length) walks = op('union', walks, apron); if (APRONS.some(near)) walks = op('union', walks, ring(APRONS.filter(near))); { const joints = under.length ? ring(s.decks.filter((k) => k.car).flatMap((k) => k.joints).filter(near)) : []; if (joints.length) walks = op('minus', walks, joints); } const walked = take(walks);
    // Cutting one street out of another leaves slits a millimetre wide between them. As sidewalk they stood in the middle of the carriageway as a line of kerbs: what is thinner than 8 mm there is road
    const whole = walked.length ? op('and', walked, grow(grow(walked, -0.004), 0.02)) : [], thin = walked.length ? op('minus', walked, whole) : [], edge = thin.length ? grow(lowered, 0.02) : [], slits = op('and', thin, edge), walk = thin.length ? op('union', whole, op('minus', thin, edge)) : walked;
    let canal: Paths = []; for (const c of s.channels) { const N = c.p.length / 2; for (let i = 0; i < N - 1; i++) { const x = c.p[i * 2]!, z = c.p[i * 2 + 1]!; if (x > ox - 20 && x < ox + CHUNK + 20 && z > oz - 20 && z < oz + CHUNK + 20) canal = canal.concat(toPaths([s.channelRing(c, i, i + 1)], ox, oz)); } }
    const wetland = canal.length ? clip(grow(op('union', canal), 0.002)) : [], dry = (p: Paths) => (wetland.length && p.length ? op('minus', p, wetland) : p); // gardens end at the water
    const gardens = dry(ring(DIKIM_CIM.filter(near))), lawn = take(gardens.length ? op('union', lawns, gardens) : lawns);
    const water = wetland.length ? take(wetland) : []; void water; // left open: its walls are a mesh of their own
    const tar = take(clip(widen(roads.filter((r) => !r.car && r.surface === 'asphalt').map((r) => ({ p: line(r), half: r.w / 2 }))))), brink = tar.length ? take(ring(EDGES)) : []; // asphalted walks with their painted edge
    const floors = [...PATCHES, ...YARDS, ...GROUND, ...FLOORS, ...DIKIM_ZEMIN].filter((q) => near(q.p)).map((q) => ({ c: q.c, p: take(ring([q.p])) }));
    const gravel = take(ring(GRAVEL_LOTS.map((q) => q.ring).filter(near)));
    const slope = near(RIM) ? op('minus', ring([RIM]), ring([FLOOR])) : [], lots = ring(areas.filter((a) => a.kind === 'parking').map((a) => a.p)), park = take(slope.length ? op('minus', lots, slope) : lots); // the bank above the car parks is green
    const foot = take(clip(widen(roads.filter((r) => !r.car && r.surface !== 'dirt').map((r) => ({ p: line(r), half: Math.max(0.7, r.w / 2) })))));
    const trail = take(clip(widen(roads.filter((r) => !r.car && r.surface === 'dirt').map((r) => ({ p: line(r), half: r.w / 2 })))));
    const pitch = take(ring(areas.filter((a) => a.kind === 'pitch').map((a) => a.p)));
    const rest = op('minus', frame, taken);

    const brim = walk.length || median.length ? grow(lowered, 0.16) : [], stone = op('and', median, KERB_LINES.some(near) ? op('union', brim, ring(KERB_LINES.filter(near))) : brim), verge = op('minus', median, stone);
    // The sidewalk in pieces, each with straight slopes: what is lowered for crossings and gates (kerbs.ts), what comes down to a square, and the rest
    const dips = walk.length ? s.rampsNear(ox - 6, oz - 6, ox + CHUNK + 6, oz + CHUNK + 6).map((k) => rampShapes(s.ramps, k)) : [], down = [0, 1, 2].map((q) => ring(dips.map((d) => d[q]!).filter(near))), squares = op('union', plazaAll, square), by = squares.length && walk.length ? clip(grow(squares, PLAZA_RUN)) : [];
    const slabs: { p: Paths; tilt: boolean }[] = []; { let left = walk; for (const q of [...down, by]) if (q.length) { const p = op('and', left, q); if (p.length) { slabs.push({ p, tilt: true }); left = op('minus', left, q); } } slabs.push({ p: left, tilt: false }); }
    const green = areas.filter((a) => /^(park|grass|cemetery|forest|farmland)$/.test(a.kind)).map((a) => a.p);
    const flat = () => 0, up = (x: number, z: number) => s.top(x, z), mid = (x: number, z: number) => s.medianH(x, z, 0.06) || s.medianH(x, z, 0.5) || MEDIAN_TOWN, soft = (x: number, z: number) => { const n = s.near(x, z); return n.s < 0 ? s.top(x, z, n) : s.rise(x, z, n); };
    const lay = (p: Paths, layer: number, off: (x: number, z: number) => number, tone = 0, tilt = false, use?: (x: number, z: number) => readonly [number, number], plain = false, walk?: number) => {
      const seen = new Map<number, number>();
      const vert = (X: number, Y: number) => {
        const k = X * 262144 + Y; let v = seen.get(k); if (v !== undefined) return v;
        const x = ox + X / 1000, z = oz + Y / 1000, n = this.normal(x, z); if (tilt) { const e = 0.12; n[0] += (off(x - e, z) - off(x + e, z)) / (2 * e); n[2] += (off(x, z - e) - off(x, z + e)) / (2 * e); const l = Math.hypot(...n); n[0] /= l; n[1] /= l; n[2] /= l; }
        let a = tone, b = 0, run = 0, look: ReturnType<Surface['lookAt']>; if (layer === L.terrain) { const u = this.urban(x, z, green); if (u < 0) a = 100; else b = u * 255; } if (layer === L.sidewalk || layer === L.kerb) { const q = s.walkAt(x, z); run = q.run; if (layer === L.kerb) b = q.main ? 255 : q.blue ? 90 : 0; else { a = clamp(q.c, 0, 7.9) * 32; b = clamp(-q.s, 0, 7.9) * 32; } }
        if (layer === L.asphalt || layer === L.paving) { const q = s.along(x, z); run = q.run; a = clamp(q.lat + 8, 0, 15.9) * 16; b = clamp(q.half, 0, 15.9) * 16; }
        if (use) [b, run] = use(x, z); if (plain) (a = 128), (b = 255); // the middle of a junction has no edges and no lanes
        let edge = 0; if (layer === L.kerb && !use) { const d = s.near(x, z), e = 0.05; if (Math.min(d.c, d.pl) < 0.03) { const gx = Math.min(s.near(x + e, z).c, s.near(x + e, z).pl) - Math.min(s.near(x - e, z).c, s.near(x - e, z).pl), gz = Math.min(s.near(x, z + e).c, s.near(x, z + e).pl) - Math.min(s.near(x, z - e).c, s.near(x, z - e).pl), l = Math.hypot(gx, gz) || 1; n[0] -= (gx / l) * 0.85; n[2] -= (gz / l) * 0.85; const m = Math.hypot(...n); n[0] /= m; n[1] /= m; n[2] /= m; edge = 0.012; } } // worn, rounded edge
        v = m.v(X / 1000, s.h(x, z) + off(x, z) - edge, Y / 1000, n[0], n[1], n[2], layer, a, b, walk !== undefined ? walk : plain ? ROADS.acikalan : layer === L.asphalt && big.some((j) => measure(j, x, z).out < 0.5) ? 50 : (layer === L.sidewalk || layer === L.paving || layer === L.asphalt) && (look = s.lookAt(x, z)) && (layer !== L.sidewalk ? look.road && (look.road === 'soluk') === (layer === L.asphalt) : look.walk) ? (layer !== L.sidewalk ? ROADS[look.road !== 'kup' && look.road !== 'acikkup' && look.road !== 'soluk' && s.crossings.junctionNear(x, z, 5.5) ? 'duz' : look.road!] : WALKS[inHamdibey(x, z) && inPoly(x, z, HB_ISLE) ? 'gri' : look.left && s.along(x, z).lat < 0 ? look.left : look.walk!]) : layer === L.sidewalk && s.quarter(x, z) ? 100 : layer === L.paving && (s.sideStreet(x, z) || inTekel(x, z)) ? ROADS.duz : (layer === L.sidewalk ? s.coreAt(x, z) : s.zoneAt(x, z) === 2) ? (layer === L.sidewalk && s.walkAt(x, z).bold ? 200 : 255) : layer === L.paving && s.redStrip(x, z) ? (s.quarter(x, z) ? s.blocks(x, z) : 100) : 0, run); seen.set(k, v); return v;
      };
      const S = CELL * 1000;
      gridCut(p, M, CELL, (i0, j0, i1, j1) => {
        for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const a = vert(i * S, j * S), b = vert((i + 1) * S, j * S), c = vert(i * S, (j + 1) * S), e = vert((i + 1) * S, (j + 1) * S); m.up(a, c, b); m.up(b, c, e); }
      }, (i, j, outer, holes) => {
        const pts: number[] = [], hi: number[] = []; for (const q of outer) pts.push(q.X, q.Y); for (const h of holes) { hi.push(pts.length / 2); for (const q of h) pts.push(q.X, q.Y); }
        const t = earcut(pts, hi, 2), D = i * S + (j + 1) * S; // the cell's fold: X + Y = D
        for (let k = 0; k < t.length; k += 3) foldCut([0, 1, 2].map((q) => [pts[t[k + q]! * 2]!, pts[t[k + q]! * 2 + 1]!]), D, (f) => { for (let q = 2; q < f.length; q++) m.up(vert(...f[0]!), vert(...f[q - 1]!), vert(...f[q]!)); });
      });
    };
    // Flat stone gutter between asphalt and kerb on shopping streets
    const lined = roads.filter((r) => r.car && r.sidewalk > 0 && r.surface === 'asphalt' && s.coreAt(r.p[0]!, r.p[1]!));
    const gutter = lined.length && walk.length ? op('and', op('minus', clip(widen(lined.map((r) => ({ p: line(r), half: r.w / 2 })))), clip(widen(roads.filter((r) => r.car).map((r) => ({ p: line(r), half: Math.max(0.3, r.w / 2 - 0.32) }))))), asphalt) : [];
    const pale = CROSSINGS.some(near) ? ring(CROSSINGS.filter(near)) : []; if (pale.length) { lay(op('and', op('union', asphalt, paving), pale), L.rubber, flat, 27); asphalt = op('minus', asphalt, pale); paving = op('minus', paving, pale); }
    lay(op('minus', asphalt, gutter), L.asphalt, flat); lay(gutter, L.gutter, flat);
    lay(slits, L.paving, flat);
    const floorOf = (p: Paths, base: (x: number, z: number) => number, road = false, walk = false) => { let left = p; for (const q of PAVINGS) { if (!near(q.p) || !!q.road !== road || (walk && q.rest)) continue; const R = ring([q.p]), on = op('and', left, R); if (!on.length) continue; left = op('minus', left, R); lay(on, L.meydan, (x, z) => base(x, z) + liftOf(q, x, z), q.k * 10); } return left; };
    for (const q of PAVINGS) if (q.up && near(q.p)) for (let i = 0, n = q.p.length; i < n; i += 2) { // sides of the raised ones
      const ax = q.p[i]!, az = q.p[i + 1]!, dx = q.p[(i + 2) % n]! - ax, dz = q.p[(i + 3) % n]! - az, len = Math.hypot(dx, dz), k = Math.max(1, Math.ceil(len / 2.5)); for (let j = 0; j < k; j++) {
        const P = (t: number) => { const x = ax + dx * t, z = az + dz * t; return { x, z, y: s.h(x, z), top: s.h(x, z) + soft(x, z) + liftOf(q, x, z) }; }, a = P(j / k), b = P((j + 1) / k), mx = (a.x + b.x) / 2 - ox, mz = (a.z + b.z) / 2 - oz; if (mx < 0 || mx >= CHUNK || mz < 0 || mz >= CHUNK) continue;
        for (const g of [1, -1]) m.quad([[a.x - ox, a.y - 0.05, a.z - oz], [b.x - ox, b.y - 0.05, b.z - oz], [b.x - ox, b.top, b.z - oz], [a.x - ox, a.top, a.z - oz]], [(-dz / len) * g, 0, (dx / len) * g], L.concrete); } } // the floors around Kapalı Çarşı
    lay(quay, L.rubber, (x, z) => s.quayLevel(z) - s.h(x, z), 20, true);
    { const mid = s.mouths.zones.filter(near), all = floorOf(paving, flat, true), on = mid.length ? op('and', all, ring([...mid, ...fills.filter((q) => q.stone).map((q) => q.p)])) : []; if (on.length) lay(on, L.paving, flat, 0, false, undefined, true); lay(on.length ? op('minus', all, on) : all, L.paving, flat); } lay(dirt, L.dirt, flat); lay(sq, L.square, flat); lay(plaza, L.paving, flat); lay(bays, L.parking, flat); { const mid = s.mouths.zones.filter(near), on = mid.length && laybys.length ? op('and', laybys, ring(mid)) : []; if (on.length) lay(on, L.paving, flat, 0, false, undefined, true); lay(on.length ? op('minus', laybys, on) : laybys, L.paving, flat); } lay(banded, L.rubber, flat, 32, false, (x, z) => { const q = s.along(x, z); return [clamp(Math.abs(q.lat) - q.half, 0, 7.9) * 32, q.run]; }); lay(bayWalk, L.path, flat); lay(shoulder, L.shoulder, soft);
    for (const q of slabs) { const k = op('and', q.p, brim); lay(k, L.kerb, up, 0, q.tilt); let slab = floorOf(op('minus', q.p, k), up, false, true); if (ZIGZAG.some(near)) { const on = op('and', slab, ring(ZIGZAG.filter(near))); if (on.length) { lay(on, L.rubber, up, 28, q.tilt, (x, z) => { const w = s.walkAt(x, z); return [clamp(w.c, 0, 7.9) * 32, w.run]; }); slab = op('minus', slab, on); } } if (near(STOP)) { const on = op('and', slab, ring([STOP])); if (on.length) { lay(on, L.rubber, up, 31, q.tilt); slab = op('minus', slab, on); } } for (const t of TEKEL_TONES) if (near(t.p)) { const on = op('and', slab, ring([t.p])); if (on.length) { lay(on, L.sidewalk, up, 0, q.tilt, () => [255, 2], false, WALKS[t.k]); slab = op('minus', slab, on); } } lay(slab, L.sidewalk, up, 0, q.tilt); } { const cast = ring([...big.flatMap((j) => j.isles.filter((q) => ISLE[q.kerb] > CAST).map((q) => q.p)), ...s.medians.flatMap((q) => pieces(q, ox, oz, 0.3, CAST))]), on = cast.length ? op('and', stone, cast) : []; lay(on, L.concrete, mid, 40); lay(on.length ? op('minus', stone, cast) : stone, L.kerb, mid); } { const soil = [...EARTH.filter(near), ...BARK.filter(near), ...round.map((q) => disc(q.x, q.z, q.r + 0.1))], bare = soil.length ? op('and', verge, ring(soil)) : []; if (bare.length) lay(bare, L.rubber, mid, 24); lay(bare.length ? op('minus', verge, bare) : verge, L.grass, mid); } lay(lawn, L.grass, soft); for (const q of floors) lay(q.p, L.rubber, soft, q.c); lay(gravel, L.dirt, soft, 200); lay(park, L.parking, soft); lay(floorOf(foot, soft), L.path, soft); lay(trail, L.dirt, soft); lay(tar, L.rubber, soft, 20); if (brink.length) this.brink(brink, tar, roads, lay, soft, m, ox, oz); lay(pitch, L.grass, soft); { const low = under.length ? op('and', rest, under) : []; lay(floorOf(low.length ? op('minus', rest, under) : rest, soft), L.terrain, soft); if (low.length) lay(low, L.terrain, () => -0.12); } // under a deck the ground must not come through

    // Kerb faces: outline of a sidewalk where lower ground touches it, and all round a median. Cutting the square out of its streets leaves
    // slits a millimetre wide: no slab lies behind their edges, and a face would stand there like a sheet of paper. Asked piece by piece, because one
    // straight edge can be the real kerb first and run on as such a slit across the mouth of a parking bay.
    const holds = (p: Paths, X: number, Y: number) => { let on = false; for (const r of p) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i]!, b = r[j]!; if (a.Y > Y !== b.Y > Y && X < ((b.X - a.X) * (Y - a.Y)) / (b.Y - a.Y) + a.X) on = !on; } return on; };
    for (const [own, high, all] of [...slabs.map((q) => [q.p, up, false] as const), [median, mid, true] as const]) for (const r of own) for (let k = 0; k < r.length; k++) {
      const a = r[k]!, b = r[(k + 1) % r.length]!; if ((a.X === b.X && (a.X === 0 || a.X === E)) || (a.Y === b.Y && (a.Y === 0 || a.Y === E))) continue;
      const ax = a.X / 1000, az = a.Y / 1000, dx = b.X / 1000 - ax, dz = b.Y / 1000 - az, l = Math.hypot(dx, dz); if (l < 0.01) continue;
      if (!all) { const nr = s.near(ox + ax + dx / 2, oz + az + dz / 2); if (Math.min(nr.c, nr.pl) > 0.12) continue; }
      const solid = (u: number) => holds(own, (ax + dx * u - (dz / l) * 0.01) * 1000, (az + dz * u + (dx / l) * 0.01) * 1000), m2 = Math.ceil(l / 0.25), slit = !all && inTekel(ox + ax + dx / 2, oz + az + dz / 2) && Array.from({ length: m2 }, (_, i) => (i + 0.5) / m2).some((u) => !solid(u));
      const n = slit ? m2 : Math.ceil(l / 2.5), N: [number, number, number] = [dz / l, 0, -dx / l]; let p = [ax, s.h(ox + ax, oz + az), az], t0 = high(ox + ax, oz + az);
      for (let q = 1; q <= n; q++) { const x = ax + (dx * q) / n, z = az + (dz * q) / n, e = [x, s.h(ox + x, oz + z), z], t1 = high(ox + x, oz + z); if (slit && !solid((q - 0.5) / n)) { p = e; t0 = t1; continue; } const w = s.walkAt(ox + (p[0]! + x) / 2, oz + (p[2]! + z) / 2), w0 = s.walkAt(ox + p[0]!, oz + p[2]!).run, w1 = s.walkAt(ox + x, oz + z).run; m.quad([[p[0]!, p[1]! - 0.06, p[2]!], [e[0]!, e[1]! - 0.06, e[2]!], [e[0]!, e[1]! + t1 - 0.011, e[2]!], [p[0]!, p[1]! + t0 - 0.011, p[2]!]], N, all && t0 + t1 > CAST * 2 ? L.concrete : L.kerb, 60, w.main ? 255 : w.blue ? 90 : 0, [w0, w1, w1, w0]); { const k = m.nrm.length - 8; for (const o of [0, 4]) { m.nrm[k + o] = N[0] * 84; m.nrm[k + o + 1] = 95; m.nrm[k + o + 2] = N[2] * 84; } } p = e; t0 = t1; }
    }
    return { ground: m.done(), paint: this.paint(ox, oz, roads) };
  }

  /** Low kerb along an asphalted walk, painted in turn: top and both faces. */
  private brink(p: Paths, tar: Paths, roads: Road[], lay: (p: Paths, layer: number, off: (x: number, z: number) => number, tone?: number, tilt?: boolean, use?: (x: number, z: number) => readonly [number, number]) => void, soft: (x: number, z: number) => number, m: Mesh, ox: number, oz: number) {
    const UP = 0.05, s = this.s, ways = roads.filter((r) => !r.car && r.surface === 'asphalt'), run = (x: number, z: number) => { let best = 1e9, at = 0; for (const r of ways) for (let i = 2, L = 0; i < r.p.length; i += 2) { const ax = r.p[i - 2]!, az = r.p[i - 1]!, dx = r.p[i]! - ax, dz = r.p[i + 1]! - az, l = Math.hypot(dx, dz) || 1, t = clamp(((x - ax) * dx + (z - az) * dz) / l, 0, l), d = Math.hypot(x - ax - (dx * t) / l, z - az - (dz * t) / l); if (d < best) { best = d; at = L + t; } L += l; } return at + 1; };
    lay(p, L.kerb, (x, z) => soft(x, z) + UP, 0, false, (x, z) => [30, run(x, z)]); void tar;
    for (const r of p) for (let k = 0; k < r.length; k++) { const a = r[k]!, b = r[(k + 1) % r.length]!, ax = a.X / 1000, az = a.Y / 1000, bx = b.X / 1000, bz = b.Y / 1000, l = Math.hypot(bx - ax, bz - az); if (l < 0.02 || (a.X === b.X && (a.X === 0 || a.X === CHUNK * 1000)) || (a.Y === b.Y && (a.Y === 0 || a.Y === CHUNK * 1000))) continue; const y = (x: number, z: number) => s.h(ox + x, oz + z) + soft(ox + x, oz + z), y0 = y(ax, az), y1 = y(bx, bz), r0 = run(ox + ax, oz + az), r1 = run(ox + bx, oz + bz); m.quad([[ax, y0 - 0.05, az], [bx, y1 - 0.05, bz], [bx, y1 + UP, bz], [ax, y0 + UP, az]], [(bz - az) / l, 0, -(bx - ax) / l], L.kerb, 60, 30, [r0, r1, r1, r0]); }
  }

  private paint(ox: number, oz: number, roads: Road[]): MeshData {
    const m = new Mesh(), s = this.s, inside = (x: number, z: number) => x >= ox && x < ox + CHUNK && z >= oz && z < oz + CHUNK;
    const strip = (x: number, z: number, dx: number, dz: number, len: number, w: number, col = 0) => {
      if (!inside(x + (dx * len) / 2, z + (dz * len) / 2)) return; const n = Math.max(1, Math.ceil(len / 1.7)), nx = (-dz * w) / 2, nz = (dx * w) / 2; let q: [number, number] | null = null;
      for (let i = 0; i <= n; i++) {
        const px = x + (dx * len * i) / n, pz = z + (dz * len * i) / n, a = [px - nx, pz - nz] as const, b = [px + nx, pz + nz] as const, v = (c: readonly [number, number]) => m.v(c[0] - ox, s.h(c[0], c[1]) + 0.012, c[1] - oz, 0, 1, 0, L.paint, col), va = v(a), vb = v(b);
        if (q) { m.up(q[0], q[1], va); m.up(q[1], vb, va); } q = [va, vb];
      }
    };
    for (const k of this.meet.zgrid.near(ox - 15, oz - 15, ox + CHUNK + 15, oz + CHUNK + 15)) {
      const c = this.meet.zebras[k]!; if (!this.meet.drawn(c)) continue; const n = Math.floor((c.w - 0.5) / 0.95); if (!inside(c.x, c.z)) continue;
      for (let i = 0; i < n; i++) { const l = (i - (n - 1) / 2) * 0.95; strip(c.x - c.dz * l - c.dx * 1.4, c.z + c.dx * l - c.dz * 1.4, c.dx, c.dz, 2.8, 0.48); }
    }
    for (const p of CROSSINGS) { const ux = p[2]! - p[0]!, uz = p[3]! - p[1]!, ul = Math.hypot(ux, uz), vx = p[6]! - p[0]!, vz = p[7]! - p[1]!, vl = Math.hypot(vx, vz); for (let v = 0.7; v < vl - 0.4; v += 1.05) { const x = p[0]! + (vx / vl) * v + (ux / ul) * 0.5, z = p[1]! + (vz / vl) * v + (uz / ul) * 0.5; if (s.roadAt(x + ux / 2, z + uz / 2).c < -0.35 && !s.medianH(x + ux / 2, z + uz / 2, 0.3)) strip(x, z, ux / ul, uz / ul, ul - 1, 0.46); } } // bars of the wide crossings
    for (const r of roads) if (r.car && s.plazaBB.some((b) => r.p.some((v, i) => i % 2 === 0 && v > b[0] - 5 && v < b[2] + 5 && r.p[i + 1]! > b[1] - 5 && r.p[i + 1]! < b[3] + 5))) for (let t = 0, Ln = lineLen(r.p); t + 1 < Ln; t += 2) for (const g of [1, -1]) { // where cars go on a square: a faint darker row of blocks
      const [x, z, dx, dz] = lineAt(r.p, t + 1), px = x - dz * g * (r.w / 2 - 0.1), pz = z + dx * g * (r.w / 2 - 0.1), n = s.near(px, pz); if (n.pl < -0.4 && n.c > -0.2) strip(px - dx, pz - dz, dx, dz, 2.03, 0.2, 120);
    }
    for (const j of JUNCTIONS) if (Math.abs(j.x - ox - CHUNK / 2) < CHUNK / 2 + j.reach && Math.abs(j.z - oz - CHUNK / 2) < CHUNK / 2 + j.reach) for (const q of marks(j)) { const l = Math.hypot(q.bx - q.ax, q.bz - q.az); if (l > 0.02) strip(q.ax, q.az, (q.bx - q.ax) / l, (q.bz - q.az) / l, l, q.w); }
    // Iron: gully grates at the kerb and round covers in the street
    const iron = (x: number, z: number, dx: number, dz: number, l: number, w: number, tone: number) => { if (!inside(x, z)) return; const v = (a: number, b: number) => m.v(x + dx * a * l * 0.5 - dz * b * w * 0.5 - ox, s.h(x + dx * a * l * 0.5 - dz * b * w * 0.5, z + dz * a * l * 0.5 + dx * b * w * 0.5) + 0.013, z + dz * a * l * 0.5 + dx * b * w * 0.5 - oz, 0, 1, 0, L.paint, tone, b > 0 ? 255 : 0, 0, a > 0 ? 1 : 0), a = v(-1, -1), b = v(1, -1), c = v(1, 1), d = v(-1, 1); m.up(a, b, c); m.up(a, c, d); };
    for (const r of roads) if (r.car && r.surface !== 'dirt' && r.cls !== 'track' && s.zoneAt(r.p[0]!, r.p[1]!) > 0) for (let t = 9 + 11 * hash2(r.p[0]!, r.p[1]!), k = 0, Ln = lineLen(r.p); t < Ln - 5; t += 17, k++) {
      const [x, z, dx, dz] = lineAt(r.p, t), g = k % 2 ? 1 : -1; if (k % 3 === 1) { const o = (hash2(x, z) - 0.5) * r.w * 0.5, px = x - dz * o, pz = z + dx * o; if (s.near(px, pz).c < -0.5) iron(px, pz, dx, dz, 0.66, 0.66, 250); }
      else if (r.sidewalk > 0) { const o = g * (r.w / 2 - 0.24), px = x - dz * o, pz = z + dx * o, n = s.near(px, pz); if (n.c < -0.2 && n.c > -0.3 && n.pl > 0) iron(px, pz, dx, dz, 0.62, 0.38, 220); }
    }
    if (ox < 1300 && ox + CHUNK > 900 && oz < -330 && oz + CHUNK > -570) for (const [ax, az, bx, bz, w] of LINES) { const l = Math.hypot(bx - ax, bz - az); strip(ax, az, (bx - ax) / l, (bz - az) / l, l, w); } // pitch, track and courts of the stadium
    for (const q of [] as typeof ROUNDABOUTS) for (let i = 0; i < 72; i++) { if (i % 3 === 2) continue; const a = (i / 72) * 6.28319, b = ((i + 1) / 72) * 6.28319, R = q.r + 3.4, x = q.x + Math.cos(a) * R, z = q.z + Math.sin(a) * R, ex = q.x + Math.cos(b) * R - x, ez = q.z + Math.sin(b) * R - z, l = Math.hypot(ex, ez); strip(x, z, ex / l, ez / l, l, 0.22); }
    for (const r of roads) {
      if (!r.car || r.surface !== 'asphalt' || r.w < 5.4 || /^(service|track|living_street)$/.test(r.cls)) continue;
      const Ln = lineLen(r.p), fast = /^trunk/.test(r.cls), named = /^(trunk|primary|secondary|tertiary)/.test(r.cls); if (!named && r.w < 6.4) continue;
      const lines: { l: number; dash: boolean }[] = []; const n = Math.max(1, r.lanes);
      if (r.oneway) for (let i = 1; i < n; i++) lines.push({ l: (i / n - 0.5) * r.w, dash: true }); else lines.push({ l: 0, dash: true });
      if (fast) lines.push({ l: r.w / 2 - 0.35, dash: false }, { l: -r.w / 2 + 0.35, dash: false });
      const on = 3, gap = fast ? 6 : 4.5;
      for (const q of lines) for (let t = 1; t + 3 < Ln; t += q.dash ? on + gap : 3) {
        const [x, z, dx, dz] = lineAt(r.p, t), px = x - dz * q.l, pz = z + dx * q.l, mx = px + dx * 1.5, mz = pz + dz * 1.5; if (!inside(mx, mz) || JUNCTIONS.some((j) => Math.hypot(mx - j.x, mz - j.z) < j.reach && measure(j, mx, mz).out < 0) || s.near(mx, mz).pl < 0 || this.meet.junctionNear(mx, mz, fast && !q.dash ? 1 : 6)) continue;
        const e = lineAt(r.p, t + 3), ex = e[0] - e[3] * q.l - px, ez = e[1] + e[2] * q.l - pz, l = Math.hypot(ex, ez) || 1; if (this.s.roadAt(mx, mz).c > -0.1) continue;
        strip(px, pz, ex / l, ez / l, q.dash ? Math.min(on, l) : l + 0.05, 0.14);
      }
    }
    return m.done();
  }
}

function foldCut(t: number[][], D: number, out: (f: [number, number][]) => void) {
  for (const s of [1, -1]) {
    const o: [number, number][] = [];
    for (let i = 0; i < 3; i++) { const a = t[i]!, b = t[(i + 1) % 3]!, da = s * (a[0]! + a[1]! - D), db = s * (b[0]! + b[1]! - D); if (da >= 0) o.push([a[0]!, a[1]!]); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const u = da / (da - db); o.push([Math.round(a[0]! + (b[0]! - a[0]!) * u), Math.round(a[1]! + (b[1]! - a[1]!) * u)]); } }
    if (o.length > 2) out(o);
  }
}
/** Half disc behind the straight end of a street. */
const cap = (q: { x: number; z: number; dx: number; dz: number; h: number }) => { const o: number[] = [], r = q.h + 0.06; for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI, u = Math.cos(a) * r, v = Math.sin(a) * r; o.push(q.x - q.dz * u - q.dx * v, q.z + q.dx * u - q.dz * v); } return o; };
const disc = (x: number, z: number, r: number) => { const o: number[] = []; for (let i = 0; i < 40; i++) o.push(x + Math.cos((i / 40) * 6.28319) * r, z + Math.sin((i / 40) * 6.28319) * r); return o; };
/** Quads along a green strip near a tile. */
function pieces(q: Median, ox: number, oz: number, extra: number, above = 0) {
  const out: number[][] = [];
  for (let i = 0; i < q.w.length - 1; i++) { if ((q.h[i]! + q.h[i + 1]!) / 2 <= above) continue; const ax = q.p[i * 2]!, az = q.p[i * 2 + 1]!, bx = q.p[i * 2 + 2]!, bz = q.p[i * 2 + 3]!; if (ax < ox - 10 || ax > ox + CHUNK + 10 || az < oz - 10 || az > oz + CHUNK + 10) continue; const l = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / l, uz = (bz - az) / l, a = q.w[i]! / 2 + extra, b = q.w[i + 1]! / 2 + extra, e = 0.03; out.push([ax - ux * e - uz * a, az - uz * e + ux * a, bx + ux * e - uz * b, bz + uz * e + ux * b, bx + ux * e + uz * b, bz + uz * e - ux * b, ax - ux * e + uz * a, az - uz * e - ux * a]); }
  return out;
}
/** Sidewalk of a street that has one on one side only. */
function halfWalk(r: Road): number[][] {
  const o: number[][] = [], g = r.side!, e = r.w / 2 + r.sidewalk; for (let i = 2; i < r.p.length; i += 2) { const ax = r.p[i - 2]!, az = r.p[i - 1]!, bx = r.p[i]!, bz = r.p[i + 1]!, l = Math.hypot(bx - ax, bz - az); if (l < 0.05) continue; const nx = (-(bz - az) / l) * g * e, nz = ((bx - ax) / l) * g * e; o.push([ax, az, bx, bz, bx + nx, bz + nz, ax + nx, az + nz]); const j = i + 2; if (j < r.p.length) { const cx = r.p[j]! - bx, cz = r.p[j + 1]! - bz, k = Math.hypot(cx, cz) || 1, mx = (-cz / k) * g * e, mz = (cx / k) * g * e; o.push([bx, bz, bx + nx, bz + nz, bx + (nx + mx) / 2 * 1.02, bz + (nz + mz) / 2 * 1.02, bx + mx, bz + mz]); } }
  return o;
}
const toLine = (p: number[], ox: number, oz: number) => { const o = []; for (let i = 0; i < p.length; i += 2) o.push({ X: Math.round((p[i]! - ox) * 1000), Y: Math.round((p[i + 1]! - oz) * 1000) }); return o; };
function box(p: number[], m: number): [number, number, number, number] { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]!); c = Math.max(c, p[i]!); b = Math.min(b, p[i + 1]!); d = Math.max(d, p[i + 1]!); } return [a - m, b - m, c + m, d + m]; }
