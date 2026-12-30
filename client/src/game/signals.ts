import type { WorldData } from '@shared/world';
import { LIT } from '../world/isiklar';
import { JUNCTIONS } from '../world/kavsak';

/**
 * Junctions with traffic lights. The colour follows from the server's clock alone, so everybody sees the same one, and the timetable of
 * the traffic already contains the waiting: sixty seconds fit eight times into the period of its loops. Pure data and arithmetic, for
 * workers, the ground and the build as well.
 */
export const CYCLE = 60;
const YELLOW = 3;
const CLEAR = 2;
const READY = 1;

export type Colour = 'kirmizi' | 'hazir' | 'yesil' | 'sari';
export type Group = 0 | 1;
/** Across one carriageway: (x, z) is its middle, (dx, dz) the way one drives. `inner`: on the ring of a roundabout, before the next arm comes in. */
export interface StopLine { x: number; z: number; dx: number; dz: number; w: number; group: Group; inner: boolean }
/** A crossing over one carriageway, from kerb to kerb; (dx, dz) is the way one walks. `group`: the cars that have to stand meanwhile. */
export interface Walk { x: number; z: number; dx: number; dz: number; len: number; group: Group }
export interface Junction { id: string; name: string; x: number; z: number; r: number; ring: boolean; lines: StopLine[]; walks: Walk[]; /** Seconds of green for the two groups, and where in the cycle the first begins. */ green: readonly [number, number]; start: number; /** Seconds after both in which all cars stand and people cross wherever they like; 0: they cross while the other street drives. */ people: number; /** Its heads count the seconds. */ count: boolean }

/** Green for the two groups; with yellow and clearing after each they fill the cycle. */
const EVEN = [25, 25] as const;
/** From docs/gezi: the street view shows lights there. `r`: nodes this close to the middle belong to it. */
const SITES: { id: string; name: string; x: number; z: number; r: number; ring?: boolean; green?: readonly [number, number]; start: number; people?: number; /** The lesser street stops this much further back, m: clear of the rounded corner. */ back?: number }[] = [
  { id: 'hastane', name: 'Hastane kavşağı', x: 1336, z: -752.5, r: 24, ring: true, start: 0 },
  { id: 'otogar', name: 'Otogar kavşağı', x: -1405, z: -1857, r: 14, start: 20 },
  { id: 'inonu', name: 'D200, İnönü Caddesi', x: -494, z: -1127, r: 11, start: 40, back: 3.5 },
  { id: 'ustgecit', name: 'D555, üst geçidin güneyi', x: 1223, z: -1519, r: 24, start: 10 },
  { id: 'sirintepe', name: 'D200, Kıbrıs Şehitleri', x: 2638, z: -1913, r: 24, start: 35 },
  { id: 'hosgor', name: 'D555, Necdet Hoşgör Caddesi', x: 880, z: 156, r: 26, start: 50 },
];

/**
 * Times for the lights whose posts and lines are read off pictures (world/isiklar.ts). Kasaplar: İstiklal, then Kasaplar, then everybody on
 * foot. Uğur Mumcu, forty metres before it, begins a little earlier, so that one gets through both.
 */
const TIMES: Record<string, { green: readonly [number, number]; start: number; people: number }> = {
  kasaplar: { green: [25, 11], start: 25, people: 14 },
  ugurmumcu: { green: [36, 14], start: 20, people: 0 },
};

const mod = (t: number) => ((t % CYCLE) + CYCLE) % CYCLE;
/** Seconds since the green of a group began, 0..CYCLE. */
const since = (j: Junction, g: Group, seconds: number) => mod(seconds - j.start - (g ? j.green[0] + YELLOW + CLEAR : 0));

export function light(j: Junction, g: Group, seconds: number): Colour {
  const s = since(j, g, seconds);
  return s < j.green[g] ? 'yesil' : s < j.green[g] + YELLOW ? 'sari' : s >= CYCLE - READY ? 'hazir' : 'kirmizi';
}
/** May people cross the carriageway whose cars belong to `g`? Ends early enough for the last one to reach the other side. */
export function walkLight(j: Junction, g: Group, seconds: number): boolean {
  if (j.people) return mod(seconds - walkStart(j, g)) < j.people - 6;
  const o = (1 - g) as Group;
  return since(j, o, seconds) < Math.max(4, j.green[o] - 6);
}
/** Second of the cycle at which people may set out. */
export const walkStart = (j: Junction, g: Group): number => j.start + (j.people ? j.green[0] + j.green[1] + 2 * (YELLOW + CLEAR) : g ? 0 : j.green[0] + YELLOW + CLEAR);
/** Seconds until the light of the cars changes between go and stop, and that of the people: what the heads count. Yellow counts as stop. */
export function countdown(j: Junction, g: Group, seconds: number): { cars: number; people: number } {
  const s = since(j, g, seconds);
  const w = mod(seconds - walkStart(j, g));
  const free = j.people ? j.people - 6 : Math.max(4, j.green[(1 - g) as Group] - 6);
  return { cars: s < j.green[g] ? j.green[g] - s : CYCLE - s, people: w < free ? free - w : CYCLE - w };
}
/** Seconds until a driver may go over the line: 0 on green and in the first moment of yellow. */
export function goWait(j: Junction, g: Group, seconds: number): number {
  const s = since(j, g, seconds);
  return s < j.green[g] + 1.2 ? 0 : CYCLE - s;
}
/** Seconds of green, with that moment of yellow, that are left; 0 on red. */
export function goLeft(j: Junction, g: Group, seconds: number): number {
  return Math.max(0, j.green[g] + 1.2 - since(j, g, seconds));
}

/** Crossings over the lanes that lead away from the hospital's circle, as `marks` in world/kavsak.ts paints them. */
const LEAVING: readonly (readonly [number, number, number, number, number, Group])[] = [[1345.1, -783, 0.09, -0.996, 8.4, 0], [1326.6, -719.5, 0.1, 0.995, 7, 0], [1304.6, -738.4, -0.692, 0.722, 11.5, 1], [1363.2, -762.4, 0.639, -0.769, 8.5, 1]];

const known = new WeakMap<WorldData, Junction[]>();

/** Works out lines and crossings from the streets as they are, so that they move along when a street is corrected. */
export function signalsOf(data: WorldData): Junction[] {
  let all = known.get(data);
  if (all) return all;
  const { nodes, edges } = data.graph;
  all = [];
  known.set(data, all);
  // The stand-in town of the tests has other streets at these places.
  if (data.meta.generated === 'stub') return all;
  for (const s of SITES) {
    const j: Junction = { id: s.id, name: s.name, x: s.x, z: s.z, r: s.r, ring: !!s.ring, lines: [], walks: [], green: s.green ?? EVEN, start: s.start, people: s.people ?? 0, count: false };
    const drawn = JUNCTIONS.find((q) => q.id === s.id);
    if (drawn && data.roads.some((r) => (r as { round?: boolean }).round)) {
      // Traced by hand: lines, lamps and paint are where the picture has them.
      for (const a of drawn.arms) {
        j.lines.push({ x: a.x, z: a.z, dx: a.dx, dz: a.dz, w: a.w, group: a.phase, inner: a.inner });
        if (!a.inner) j.walks.push({ x: a.x + a.dx * 3.1, z: a.z + a.dz * 3.1, dx: -a.dz, dz: a.dx, len: a.w, group: a.phase });
      }
      for (const [x, z, dx, dz, w, g] of LEAVING) j.walks.push({ x: x + dx * 1.5, z: z + dz * 1.5, dx: -dz, dz: dx, len: w, group: g });
    } else {
      const isRing = (road: number) => !!(data.roads[road] as { round?: boolean }).round;
      const ringed = s.ring && data.roads.some((r) => (r as { round?: boolean }).round);
      const inside = new Set<number>();
      for (let i = 0; i < nodes.length / 2; i++) if (Math.hypot(nodes[i * 2]! - s.x, nodes[i * 2 + 1]! - s.z) <= s.r) inside.add(i);
      if (ringed) {
        inside.clear();
        for (const e of edges) if (isRing(e.road) && Math.hypot(e.p[0]! - s.x, e.p[1]! - s.z) < 40) inside.add(e.a).add(e.b);
      }
      arms(data, j, inside, (road) => !!ringed && isRing(road), s.back);
    }
    if (j.lines.length) all.push(j);
  }
  for (const q of LIT) {
    const t = TIMES[q.id];
    // Only where the street of that name still is.
    if (!t || !edges.some((e) => e.p.some((x, i) => i % 2 === 0 && Math.hypot(x - q.x, e.p[i + 1]! - q.z) < 12))) continue;
    all.push({ id: q.id, name: q.name, x: q.x, z: q.z, r: 7, ring: false, lines: q.lines.map((l) => ({ ...l, inner: false })), walks: q.walks.map((w) => ({ ...w })), ...t, count: q.poles.some((p) => p.heads.some((h) => h.count)) });
  }
  return all;
}

interface Arm { p: number[]; w: number; /** The other half of the same street. */ both: boolean; cls: string; node: number; road: number; inn: boolean }
const flip = (p: number[]) => {
  const o: number[] = [];
  for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i]!, p[i + 1]!);
  return o;
};
/** Place and direction `s` metres before the end of a line. */
function before(p: number[], s: number): { x: number; z: number; dx: number; dz: number } {
  for (let i = p.length - 2; i > 0; i -= 2) {
    const [ax, az, bx, bz] = [p[i - 2]!, p[i - 1]!, p[i]!, p[i + 1]!];
    const l = Math.hypot(bx - ax, bz - az);
    if (l < 1e-6) continue;
    if (s <= l || i === 2) {
      const [dx, dz] = [(bx - ax) / l, (bz - az) / l];
      return { x: bx - dx * Math.min(s, l), z: bz - dz * Math.min(s, l), dx, dz };
    }
    s -= l;
  }
  return { x: p[0]!, z: p[1]!, dx: 0, dz: 1 };
}

function arms(data: WorldData, j: Junction, inside: Set<number>, ring: (road: number) => boolean, back = 0): void {
  const { edges } = data.graph;
  const list: Arm[] = [];
  for (const e of edges) {
    const r = data.roads[e.road]!;
    if (!r.car || ring(e.road) || /service|track/.test(r.cls) || inside.has(e.a) === inside.has(e.b)) continue;
    const comes = inside.has(e.b);
    const both = !e.oneway;
    if (both || (e.oneway === 1) === comes) list.push({ p: comes ? e.p : flip(e.p), w: r.w, both, cls: r.cls, node: comes ? e.b : e.a, road: e.road, inn: true });
    // Kept in the direction towards the junction too.
    if (!both && (e.oneway === 1) !== comes) list.push({ p: comes ? e.p : flip(e.p), w: r.w, both, cls: r.cls, node: comes ? e.b : e.a, road: e.road, inn: false });
  }
  const rank = (a: Arm) => (/^trunk$|motorway$/.test(a.cls) ? 3 : /^primary$/.test(a.cls) ? 2 : /link/.test(a.cls) ? 0 : 1);
  const main = [...list].filter((a) => a.inn).sort((a, b) => rank(b) - rank(a) || b.w - a.w)[0];
  if (!main) return;
  const axis = before(main.p, 25);
  const width = Math.max(0, ...edges.filter((e) => ring(e.road)).map((e) => data.roads[e.road]!.w));
  for (const a of list) {
    const len = lengthOf(a.p);
    // Clear of the street that crosses at this node, with room for the people in between.
    let edge = width / 2;
    if (!width) {
      const own = before(a.p, 6);
      for (const e of edges) {
        const r = data.roads[e.road]!;
        if (!r.car || (e.a !== a.node && e.b !== a.node) || e.road === a.road || /service|track/.test(r.cls)) continue;
        const d = before(e.b === a.node ? e.p : flip(e.p), 6);
        if (Math.abs(d.dx * own.dx + d.dz * own.dz) < 0.75) edge = Math.max(edge, r.w / 2);
      }
    }
    const far = Math.min(edge + 5 + (rank(a) < rank(main) ? back : 0), len * 0.62);
    const at = before(a.p, far);
    const turn = before(a.p, Math.min(25, len));
    const along = Math.abs(turn.dx * axis.dx + turn.dz * axis.dz);
    // A lesser street waits while the main one drives, whatever its angle.
    const group: Group = rank(a) < rank(main) || (!width && along <= 0.7) ? 1 : 0;
    // The right half of a street with two directions.
    const off = a.both ? a.w / 4 : 0;
    if (a.inn) j.lines.push({ x: at.x - at.dz * off, z: at.z + at.dx * off, dx: at.dx, dz: at.dz, w: a.both ? a.w / 2 : a.w, group, inner: false });
    const c = before(a.p, Math.max(1.6, far - 2.6));
    j.walks.push({ x: c.x, z: c.z, dx: -c.dz, dz: c.dx, len: a.w, group });
  }
  if (!width) return;
  // On the ring: whoever goes on round it waits before the next arm while that one has green.
  for (const a of list) {
    if (!a.inn) continue;
    const e = edges.find((q) => ring(q.road) && (q.oneway === -1 ? q.a : q.b) === a.node);
    if (!e) continue;
    const p = e.oneway === -1 ? flip(e.p) : e.p;
    const at = before(p, Math.min(a.w / 2 + 0.5, lengthOf(p) * 0.45));
    const same = j.lines.find((l) => !l.inner && Math.hypot(l.x - before(a.p, 1).x, l.z - before(a.p, 1).z) < width + 8 && l.w === a.w)!;
    j.lines.push({ ...at, w: data.roads[e.road]!.w, group: (1 - (same?.group ?? (rank(a) === rank(main) ? 0 : 1))) as Group, inner: true });
  }
}

function lengthOf(p: number[]): number {
  let s = 0;
  for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!);
  return s;
}
