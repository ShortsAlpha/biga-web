import { friendPlace } from './friend';
import { zones } from './quarter';
import { fileOff } from '../world/parksira';
import { signalsOf } from './signals';
import { SPECS } from './specs';
import { BRAKE, Book, PULL_AWAY, Roads, Yard, bare, schedule, turned, type Gate, type LoopGate, type Track } from './timetable';
import type { Edge, WorldData } from '@shared/world';
import type { Kind } from '@shared/protocol';
import { clamp, lerp, pick, random, slicer, smooth, wrap, yawOf } from './math';

/**
 * Traffic without a network: every car drives a closed loop that takes exactly PERIOD seconds, so its place follows from the
 * server clock alone. All clients compute the same loops from the same world and seed, and the loops are laid out one after
 * the other so that no two cars are ever at the same place (Roads in timetable.ts). What they do about players is in flow.ts.
 */
export const PERIOD = 480;
const SEED = 1957;
const STEP = 2.5;

export interface Loop {
  id: string;
  kind: Kind;
  color: string;
  /** Seconds, x, z, direction and speed at every sample; the last sample is the first one again. */
  t: Float32Array;
  x: Float32Array;
  z: Float32Array;
  v: Float32Array;
  /** 1: on a bridge, 2: on the ring of a roundabout without lights, where the others give way. */
  bridge: Uint8Array;
  phase: number;
  /** Seconds the loop takes, PERIOD for ordinary cars. */
  period: number;
  /** Share of its proper speed it drives at to fill the period; above 1 it would have to race. */
  pace: number;
  /** Lights on its way. */
  gates?: LoopGate[];
  /** Municipal minibus: number of its line. */
  line?: number;
  /** On a fixed round, out at every hour. */
  fixed?: boolean;
  /**
   * Where `place` found it last, and the directions at the last samples it was asked for: a car stays between two of them for many
   * pictures, and one that is late looks along the same few metres again and again.
   */
  last?: { i: number; at: Int32Array; from: Float64Array; to: Float64Array };
}
export interface Spot { x: number; z: number; yaw: number; v: number; bridge: boolean; /** On a roundabout without lights. */ ring?: boolean }

export interface Way { edge: Edge; from: number; to: number; p: number[]; w: number; cls: string; /** m/s one drives here where nothing slows one down. */ pace: number; out: number; back: number }

const BIG = /^(motorway|trunk|primary|secondary|tertiary)/;
/** Where everybody passes by day, whatever the map calls the street; the two small ones belong to the round the owner drew (FLOW in world/carsi.ts). */
const MAIN = /^((Kıbrıs Şehitleri|İnönü|İstiklal|Çan) Caddesi|(Kasaplar|Hasan Özden) Sokak)$/;
/** In turn, so that a short street gets as many as a long one; '' is the roundabout by the mall. */
const TURNS = ['İnönü Caddesi', '', 'Kıbrıs Şehitleri Caddesi', 'İnönü Caddesi', 'İstiklal Caddesi', '', 'Çan Caddesi', 'İnönü Caddesi', 'Hasan Özden Sokak'];

/** Nobody drives through here, so that whoever appears at the stadium always finds parked cars (fleet.ts): with every other map the rounds could sweep all streets of the workshops. */
const STILL = 'w947383193'; // Sanayi 4. Sokak

/** Speed limits of a small town, km/h, by the class of the street. */
const LIMIT: Record<string, number> = { motorway: 82, trunk: 80, motorway_link: 45, trunk_link: 45, primary: 47, primary_link: 35, secondary: 42, secondary_link: 35, tertiary: 40, tertiary_link: 30, unclassified: 36, residential: 28 };
/** m/s on a street; `market`: in the çarşı, where everybody creeps. */
export const paceOf = (cls: string, sign: number, w: number, market: boolean): number =>
  Math.min(LIMIT[cls] ?? 18, sign || 99, w < 4 ? 20 : 99, market && !/trunk|motorway/.test(cls) ? (/^(primary|secondary)/.test(cls) ? 38 : 26) : 99) / 3.6;
/** m/s over a junction, straight on. */
export const crossing = (cls: string): number => (/^(trunk|motorway)/.test(cls) ? 99 : /^primary/.test(cls) ? 45 : /^(secondary|tertiary)/.test(cls) ? 36 : 23) / 3.6;
export const fastest = (kind: Kind): number => (kind === 'traktor' ? 28 : kind === 'belediye' ? 70 : 90) / 3.6;

/** Directed ways, restricted to the largest part of the town in which every place can be reached from every other. */
export function network(data: WorldData, allowed: (x: number, z: number) => boolean): { ways: Way[]; next: number[][]; degree: Uint8Array } {
  const ways: Way[] = [];
  const zone = zones(data);
  for (const edge of data.graph.edges) {
    const road = data.roads[edge.road];
    if (!road || road.id === STILL || edge.len < 1 || edge.p.length < 4) continue;
    let stays = true;
    for (let i = 0; i < edge.p.length && stays; i += 2) stays = allowed(edge.p[i]!, edge.p[i + 1]!);
    if (!stays) continue;
    const mid = (edge.p.length >> 2) * 2;
    const market = zone(edge.p[mid]!, edge.p[mid + 1]!) === 'carsi';
    const one = (from: number, to: number, p: number[]) => {
      const n = p.length;
      ways.push({ edge, from, to, p, w: road.w, cls: road.cls, pace: paceOf(road.cls, edge.speed, road.w, market), out: yawOf(p[2]! - p[0]!, p[3]! - p[1]!), back: yawOf(p[n - 2]! - p[n - 4]!, p[n - 1]! - p[n - 3]!) });
    };
    if (edge.oneway !== -1) one(edge.a, edge.b, edge.p);
    if (edge.oneway !== 1) {
      const p: number[] = [];
      for (let i = edge.p.length - 2; i >= 0; i -= 2) p.push(edge.p[i]!, edge.p[i + 1]!);
      one(edge.b, edge.a, p);
    }
  }
  const n = data.graph.nodes.length / 2;
  /** Streets that meet at a node. */
  const degree = new Uint8Array(n);
  for (const e of data.graph.edges) (degree[e.a]!++, degree[e.b]!++);
  const next: number[][] = Array.from({ length: n }, () => []);
  const prev: number[][] = Array.from({ length: n }, () => []);
  ways.forEach((w, i) => (next[w.from]!.push(i), prev[w.to]!.push(i)));
  const reach = (start: number, list: number[][], end: 'to' | 'from') => {
    const seen = new Uint8Array(n);
    const todo = [start];
    seen[start] = 1;
    while (todo.length) for (const w of list[todo.pop()!]!) if (!seen[ways[w]![end]]) (seen[ways[w]![end]] = 1), todo.push(ways[w]![end]);
    return seen;
  };
  // Largest strongly connected part: grow from nodes not yet covered until none can beat the best.
  const done = new Uint8Array(n);
  let best: Uint8Array | null = null;
  let size = 0;
  for (let i = 0; i < n; i++) {
    if (done[i] || !next[i]!.length) continue;
    const a = reach(i, next, 'to');
    const b = reach(i, prev, 'from');
    let count = 0;
    for (let j = 0; j < n; j++) if (a[j] && b[j]) (a[j] = 1), (done[j] = 1), count++;
    else a[j] = 0;
    if (count > size) (size = count), (best = a);
    if (size > n / 2) break;
  }
  return { ways, degree, next: next.map((list) => list.filter((w) => best?.[ways[w]!.from] && best[ways[w]!.to])) };
}

/** Binary heap of [cost, item]. */
class Heap {
  private readonly a: [number, number][] = [];
  get size() {
    return this.a.length;
  }
  push(cost: number, item: number) {
    const a = this.a;
    a.push([cost, item]);
    for (let i = a.length - 1; i > 0; ) {
      const up = (i - 1) >> 1;
      if (a[up]![0] <= a[i]![0]) break;
      [a[up], a[i]] = [a[i]!, a[up]!];
      i = up;
    }
  }
  pop(): [number, number] {
    const a = this.a;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      for (let i = 0; ; ) {
        let k = i * 2 + 1;
        if (k >= a.length) break;
        if (k + 1 < a.length && a[k + 1]![0] < a[k]![0]) k++;
        if (a[i]![0] <= a[k]![0]) break;
        [a[k], a[i]] = [a[i]!, a[k]!];
        i = k;
      }
    }
    return top;
  }
}

const cost = (w: Way) => w.edge.len / w.pace + 1.5;
const turn = (a: Way, b: Way) => Math.abs(wrap(b.out - a.back));
const uTurn = (a: Way, b: Way) => a.edge === b.edge && a.from !== b.from;
export type Net = ReturnType<typeof network>;
/** Cheapest list of ways between the end of `a` and the start of `b`, without both; null if there is none. `never`: turns this vehicle cannot take. */
export function cheapest({ ways, next }: Net, a: number, b: number, never: (from: Way, to: Way) => boolean = () => false): number[] | null {
  const goal = ways[b]!;
  const dist = new Map<number, number>([[a, 0]]);
  const via = new Map<number, number>();
  const heap = new Heap();
  heap.push(0, a);
  while (heap.size) {
    const [d, i] = heap.pop();
    if (d > dist.get(i)! + 1e-9) continue;
    const w = ways[i]!;
    if (w.to === goal.from && !uTurn(w, goal) && !never(w, goal)) {
      const out: number[] = [];
      for (let k = i; k !== a; k = via.get(k)!) out.unshift(k);
      return out;
    }
    for (const j of next[w.to]!) {
      const o = ways[j]!;
      if (never(w, o)) continue;
      const nd = d + cost(o) + turn(w, o) + (uTurn(w, o) ? 60 : 0);
      if (nd < (dist.get(j) ?? Infinity)) {
        dist.set(j, nd);
        via.set(j, i);
        heap.push(nd, j);
      }
    }
  }
  return null;
}

export async function buildTraffic(data: WorldData, count: number, center: { x: number; z: number }, allowed: (x: number, z: number) => boolean = () => true, tick = slicer(), plan = newPlan(data)): Promise<Loop[]> {
  const net = network(data, allowed);
  const { ways, next, degree } = net;
  const usable = ways.map((_, i) => i).filter((i) => next[ways[i]!.from]!.includes(i));
  if (!usable.length) return [];
  const wide = (w: Way) => (BIG.test(w.cls) ? 3 : 1) * clamp(w.w / 6, 0.3, 1.6) * (MAIN.test(data.roads[w.edge.road]!.name ?? '') || data.roads[w.edge.road]!.round ? 2.4 : 1);
  const far = (n: number) => Math.hypot(data.graph.nodes[n * 2]! - center.x, data.graph.nodes[n * 2 + 1]! - center.z);

  // Starting places: mostly the middle of the town and its larger roads.
  const weights = usable.map((i) => ways[i]!.edge.len * wide(ways[i]!) * (far(ways[i]!.from) < 500 ? 5 : far(ways[i]!.from) < 1000 ? 2 : 0.7));
  const total = weights.reduce((a, b) => a + b, 0);

  /** Which second and square is taken by a car going roughly one way; crossing cars count, oncoming ones have their own lane. */
  const busy = new Uint8Array(1 << 21);
  const cell = (t: number, x: number, z: number, q: number) => ((Math.imul(t, 73856093) ^ Math.imul(x, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(q, 39916801)) >>> 0) & (busy.length - 1);
  const spot: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
  const quarter = (yaw: number) => (Math.round(yaw / (Math.PI / 2)) + 4) & 3;
  const meets = (l: Loop, most = Infinity) => {
    let n = 0;
    for (let s = 0; s < PERIOD && n < most; s++) {
      place(l, s, spot);
      if (busy[cell(s, Math.floor(spot.x / 5), Math.floor(spot.z / 5), quarter(spot.yaw))]) n++;
    }
    return n;
  };
  const mark = (l: Loop) => {
    for (let s = 0; s < l.period; s++) {
      place(l, s, spot);
      const cx = Math.floor(spot.x / 5);
      const cz = Math.floor(spot.z / 5);
      const q = quarter(spot.yaw);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of [q, (q + 1) & 3, (q + 3) & 3]) busy[cell(s % PERIOD, cx + i, cz + j, o)] = 1;
    }
  };

  for (const l of plan.fixed) mark(l);
  const big = plan.book.junctions.find((j) => j.ring);
  if (big) plan.gate = usable.filter((i) => {
    const w = ways[i]!;
    return !data.roads[w.edge.road]!.round && !!data.roads[ways[next[w.to]![0]!]!.edge.road]!.round && Math.hypot(w.p.at(-2)! - big.x, w.p.at(-1)! - big.z) < 40;
  });
  const main = TURNS.map((t) => usable.filter((i) => (t ? data.roads[ways[i]!.edge.road]!.name === t : data.roads[ways[i]!.edge.road]!.round) && far(ways[i]!.from) < 450));
  const loops: Loop[] = [];
  // Whoever finds no place at any moment is left out, and the next one tries.
  for (let n = 0; loops.length < count && n < count * 1.5; n++) {
    const rnd = random(SEED + n * 7919);
    const kind = MIX[(n * 7) % MIX.length]!;
    const colour = paint(rnd, kind, n);
    let best: { loop: Loop; entries: Entries; meets: number } | null = null;
    // Another round if none of the departures works out: somebody would always be in the way at a light.
    for (let start = 0; start < 5 && !best; start++) {
      let r = rnd() * total;
      let first = usable[0]!;
      // Every fifth car comes through the big junction by the hospital, as people from the villages do, and two along the main
      // streets of the centre.
      const gate = n % 5 === 2 ? plan.gate : n % 5 === 4 || n % 5 === 1 ? main[Math.floor(n / 2) % main.length]! : [];
      const via = gate.length ? gate[Math.floor(rnd() * gate.length)]! : -1;
      if (via >= 0) r = Infinity;
      if (via >= 0) first = via;
      for (let i = 0; i < usable.length; i++) if ((r -= weights[i]!) <= 0) {
        first = usable[i]!;
        break;
      }
      let until = PERIOD * 0.6;
      let track: Track | null = null;
      let fits = 0;
      /** What a round really takes, as a share of what `cost` says. */
      let known = 1;
      // Wanders for a bit less than the period, then goes home; tried until it fills the period at its proper speed, or a little below.
      for (let tries = 0, drawn = 0; tries < 16 && drawn < 5; tries++) {
        const route = [first];
        let spent = cost(ways[first]!);
        while (spent < until) {
          const w = ways[route.at(-1)!]!;
          const options = next[w.to]!.filter((j) => !uTurn(w, ways[j]!));
          const list = options.length ? options : next[w.to]!;
          if (!list.length) break;
          const away = far(w.to) > 1100;
          const weight = list.map((j) => {
            const o = ways[j]!;
            return wide(o) * (1.3 - turn(w, o) / 3) * (route.includes(j) ? 0.25 : 1) * (away && far(o.to) > far(o.from) ? 0.15 : 1);
          });
          let k = rnd() * weight.reduce((a, b) => a + b, 0);
          const j = list[Math.max(0, weight.findIndex((v) => (k -= v) <= 0))]!;
          route.push(j);
          spent += cost(ways[j]!);
        }
        const back = cheapest(net, route.at(-1)!, first);
        if (!back) continue;
        // How long it will take is known roughly before it is drawn, and drawing is the dear part.
        const rough = route.concat(back).reduce((s, i) => s + cost(ways[i]!), 0) / PERIOD;
        if (drawn && (rough * known > 1.03 || rough * known < Math.max(fits, 0.72))) {
          until *= clamp(0.95 / (rough * known), 0.5, 1.6);
          continue;
        }
        drawn++;
        const one = trace(`t${n}`, route.concat(back).map((i) => ways[i]!), data, degree, kind, colour, [], rnd());
        // A corner too tight for this one, a turn on the spot in a narrow street, or nearly all the way round the island, from one red light to the next.
        if (one.over > 0.55 || one.kink > 1.7 || one.gates.some((g, i) => g.inner && one.gates[i + 1]?.inner && one.gates[i + 2]?.inner)) {
          until *= 0.93;
          continue;
        }
        // A light costs a quarter of a minute now and then.
        const share = (bare(one) + one.gates.length * 13) / PERIOD;
        known = share / rough;
        if (share <= 1 && share > fits) (track = one), (fits = share);
        if (fits > 0.88) break;
        until *= clamp(0.95 / share, 0.5, 1.6);
      }
      if (!track || fits < 0.74) continue;
      track = turned(track);
      const from = Math.floor(rnd() * PERIOD);
      // Departures all over the period at which nobody is in the way; of the first few the one with the most room around it.
      let good = 0;
      let same = null as ReturnType<typeof schedule>;
      for (let k = 0; k < PERIOD / 2 && good < 3; k++) {
        const phase = (from + k * 37) % PERIOD;
        // Without a light on its way it drives the same at any moment.
        const s: ReturnType<typeof schedule> = same ? { loop: { ...same.loop, phase }, entries: [] } : schedule(track, phase, PERIOD, plan.book, plan.yard);
        if (!track.gates.length) same ??= s;
        if (!s) continue;
        if (plan.yard.hits(s.loop) || plan.roads.hits(s.loop)) continue;
        const m = meets(s.loop, best?.meets);
        if (!best || m < best.meets) best = { ...s, meets: m };
        if (!m) break;
        good++;
      }
    }
    if (!best) continue;
    settle(plan, best);
    mark(best.loop);
    loops.push(best.loop);
    await tick();
  }
  return loops;
}
type Entries = NonNullable<ReturnType<typeof schedule>>['entries'];
/** Everything that is laid out one after the other: who has which place at which light. */
export interface Plan { roads: Roads; book: Book; yard: Yard; fixed: Loop[]; /** Ways that lead into the big roundabout. */ gate: number[] }
export function newPlan(data: WorldData): Plan {
  const j = signalsOf(data);
  return { roads: new Roads(PERIOD), book: new Book(j, PERIOD), yard: new Yard(j, PERIOD), fixed: [], gate: [] };
}
export function settle(plan: Plan, s: { loop: Loop; entries: Entries }): void {
  for (const e of s.entries) e.list.push(e.b);
  plan.yard.add(s.loop);
  plan.roads.add(s.loop);
}

/** Kinds in the traffic, in turn, so that every handful of cars has a taxi, a van or a scooter among them. No tractors: nobody drives one through Biga. */
const MIX = [
  'hatchback', 'sedan', 'motor', 'ticari', 'suv', 'taksi', 'sedan', 'eski', 'hatchback', 'minibus', 'ticari', 'sedan', 'motor', 'hatchback', 'pikap', 'suv',
  'taksi', 'sedan', 'ticari', 'hatchback', 'eski', 'motor', 'suv', 'hatchback', 'taksi', 'sedan', 'minibus', 'ticari', 'hatchback', 'sedan',
] as const satisfies readonly Kind[];

/** White leads, then greys and black; red and blue are seen at every corner too. */
const PAINTS = ['#e9e9e6', '#8e1f22', '#c4c8cb', '#1f2226', '#2f5d8a', '#e9e9e6', '#8f959a', '#a8262a', '#1f2226', '#1f3b66', '#e9e9e6', '#4b4f55', '#b9a98a', '#c4c8cb', '#6b2b2b', '#3f5a45'];
/** With `turn` the colours come one after the other, so that a few cars in a row are never all white. */
export function paint(rnd: () => number, kind: Kind, turn?: number): string {
  const c = turn === undefined ? pick(rnd, PAINTS) : PAINTS[(turn * 5) % PAINTS.length]!;
  if (kind === 'taksi') return '#f2b705';
  if (kind === 'traktor') return '#b3261e';
  if (kind === 'minibus') return pick(rnd, ['#eceae4', '#eceae4', '#7fa6c9']);
  if (kind === 'motor') return pick(rnd, ['#1f2226', '#a8262a', '#e9e9e6', '#1f3b66', '#4b4f55']);
  return c;
}

type Piece = readonly [number, number, number, number, number];
const surfaces = new WeakMap<WorldData, Map<number, Piece[]>>();
const SQUARE = 24;
const square = (x: number, z: number) => Math.floor(x / SQUARE) * 65536 + Math.floor(z / SQUARE);
function surface(data: WorldData): Map<number, Piece[]> {
  let grid = surfaces.get(data);
  if (grid) return grid;
  surfaces.set(data, (grid = new Map()));
  for (const r of data.roads) {
    if (!r.car) continue;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const s: Piece = [r.p[i]!, r.p[i + 1]!, r.p[i + 2]!, r.p[i + 3]!, r.w / 2];
      const m = s[4] + 4;
      for (let a = Math.floor((Math.min(s[0], s[2]) - m) / SQUARE); a <= (Math.max(s[0], s[2]) + m) / SQUARE; a++)
        for (let b = Math.floor((Math.min(s[1], s[3]) - m) / SQUARE); b <= (Math.max(s[1], s[3]) + m) / SQUARE; b++) {
          const k = a * 65536 + b;
          (grid.get(k) ?? grid.set(k, []).get(k)!).push(s);
        }
    }
  }
  return grid;
}
/** Metres from a place to the nearest carriageway, negative on it; only exact close to one. */
export function kerb(data: WorldData): (x: number, z: number) => number {
  const grid = surface(data);
  return (x, z) => {
    let best = Infinity;
    for (const [ax, az, bx, bz, h] of grid.get(square(x, z)) ?? []) {
      const [dx, dz] = [bx - ax, bz - az];
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z) - h);
    }
    return best;
  };
}
/** Curves through a junction may take a wheel over the corner of the pavement: moves them back onto the asphalt, softly. */
function keepOnRoad(x: Float32Array, z: Float32Array, n: number, data: WorldData, half: number, reach: number): number {
  const grid = surface(data);
  const mx = new Float32Array(n);
  const mz = new Float32Array(n);
  // Only what has moved needs another look.
  let check = new Uint8Array(n).fill(1);
  /** What is left over the edge, sample by sample. */
  const left = new Float32Array(n);
  for (let round = 0; ; round++) {
    let any = false;
    for (let i = 0; i < n; i++) {
      mx[i] = mz[i] = 0;
      if (!check[i]) continue;
      left[i] = 0;
      const a = (i + n - 1) % n;
      const b = (i + 1) % n;
      const l = Math.hypot(x[b]! - x[a]!, z[b]! - z[a]!) || 1;
      const tx = (x[b]! - x[a]!) / l;
      const tz = (z[b]! - z[a]!) / l;
      let worst = 0.05;
      // In a bend also halfway to the next sample, where it cuts the corner.
      const many = Math.abs((x[b]! - x[i]!) * tz - (z[b]! - z[i]!) * tx) > 0.3 ? 12 : 6;
      const m = Math.hypot(x[b]! - x[i]!, z[b]! - z[i]!) || 1;
      for (let q = 0; q < many; q++) {
        const f = ((q % 3) - 1) * reach;
        const c = q % 6 < 3 ? -half : half;
        const on = q < 6;
        const [ux, uz] = on ? [tx, tz] : [(x[b]! - x[i]!) / m, (z[b]! - z[i]!) / m];
        const px = (on ? x[i]! : (x[i]! + x[b]!) / 2) + ux * f - uz * c;
        const pz = (on ? z[i]! : (z[i]! + z[b]!) / 2) + uz * f + ux * c;
        let over = Infinity;
        let gx = 0;
        let gz = 0;
        const list = grid.get(square(px, pz));
        if (list) for (const s of list) {
          const dx = s[2] - s[0];
          const dz = s[3] - s[1];
          const t = Math.max(0, Math.min(1, ((px - s[0]) * dx + (pz - s[1]) * dz) / (dx * dx + dz * dz || 1)));
          const ox = s[0] + dx * t - px;
          const oz = s[1] + dz * t - pz;
          const d = Math.sqrt(ox * ox + oz * oz);
          if (d - s[4] >= over) continue;
          over = d - s[4];
          gx = ox / (d || 1);
          gz = oz / (d || 1);
          // On the asphalt; how far does not matter.
          if (over < 0) break;
        }
        // Far off every street something else is going on, a bridge head for instance.
        if (over > worst && over < 3) (worst = over), (mx[i] = gx * over), (mz[i] = gz * over), (left[i] = over), (any = true);
      }
    }
    if (!any || round === 19) return left.reduce((a, b) => Math.max(a, b), 0);
    // Each push also takes its neighbours along, so that no kink comes in.
    const [sx, sz] = [new Float32Array(n), new Float32Array(n)];
    const R = Math.min(3, n >> 2);
    check = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (!mx[i] && !mz[i]) continue;
      for (let k = -R; k <= R; k++) {
        const j = (i + k + n) % n;
        const f = (1 + Math.cos((k / R) * Math.PI)) / 2;
        // The direction there follows from its own neighbours.
        check[(j + n - 1) % n] = check[j] = check[(j + 1) % n] = 1;
        if (Math.hypot(mx[i]! * f, mz[i]! * f) > Math.hypot(sx[j]!, sz[j]!)) (sx[j] = mx[i]! * f), (sz[j] = mz[i]! * f);
      }
    }
    for (let i = 0; i < n; i++) (x[i] = x[i]! + sx[i]! * 0.45), (z[i] = z[i]! + sz[i]! * 0.45);
  }
}
const rings = new WeakMap<WorldData, Edge[]>();
const ringsOf = (data: WorldData): Edge[] => rings.get(data) ?? (rings.set(data, data.graph.edges.filter((e) => data.roads[e.road]!.round)), rings.get(data)!);
/** From the middle of a passing vehicle to the middle of the one at the kerb, m. */
const CLEAR = 2.45;
/** Metres right of the middle of a one-way street for cars that keep to a lane; 0 where one just drives. */
type Lane = -1 | 0 | 1;
/**
 * Which lane a car takes on every way: before a light, on the ring of a roundabout and where it leaves it. Left for whoever turns left or goes
 * round, otherwise by `coin`.
 */
function lanesFor(route: Way[], data: WorldData, coin: number): { lane: Lane; off: number }[] {
  const n = route.length;
  const junctions = signalsOf(data);
  const out = route.map((w) => ({ lane: 0 as Lane, off: w.edge.oneway ? fileOff(data.roads[w.edge.road]!, w.w) : clamp(w.w / 4, 0.5, data.roads[w.edge.road]!.lanes > 2 ? w.w * 0.36 : 2.1) }));
  // Two lanes side by side in a really wide street, and room for whoever stops at the right.
  route.forEach((w, i) => {
    if (w.edge.oneway && w.w >= 11 && data.roads[w.edge.road]!.lanes > 1 && !data.roads[w.edge.road]!.round) out[i] = (coin * 3) % 1 < 0.6 ? { lane: 1, off: w.w / 12 } : { lane: -1, off: -w.w / 4 };
  });
  const round = (i: number) => !!data.roads[route[(i + n) % n]!.edge.road]!.round;
  /** Metres once round the island, and its lanes by the width of the ring: made for the eleven metres before the hospital. */
  const ring = (w: Way) => ringsOf(data).reduce((s, e) => s + (Math.hypot(e.p[0]! - w.p[0]!, e.p[1]! - w.p[1]!) < 45 ? e.len : 0), 0);
  const take = (i: number, lane: Lane) => {
    const w = route[(i + n) % n]!;
    if (w.edge.oneway && w.w >= 7.5 && data.roads[w.edge.road]!.lanes > 1 && !round(i)) out[(i + n) % n] = { lane, off: (lane * w.w) / 4 };
  };
  for (let i = 0; i < n; i++) {
    if (round(i) && !round(i - 1)) {
      let k = i;
      let arc = 0;
      for (; round(k) && k < i + n; k++) arc += route[k % n]!.edge.len;
      // More than the next arm but one: keeps to the island, where it can wait without being in the way.
      const long = arc > ring(route[i]!) * 0.31;
      const lane: Lane = long ? -1 : (coin * 7 + i) % 1 < 0.6 ? 1 : -1;
      for (let q = i; q < k; q++) out[q % n] = { lane, off: ((long ? -3.7 : lane > 0 ? 2.5 : -0.9) * Math.min(12, route[q % n]!.w)) / 11.4 };
      take(i - 1, lane);
      take(k, lane);
    } else if (!round(i)) {
      const w = route[i]!;
      const [x, z] = [w.p.at(-2)!, w.p.at(-1)!];
      if (round(i + 1) || !junctions.some((j) => !j.ring && Math.hypot(j.x - x, j.z - z) < j.r + 6)) continue;
      const bend = wrap(route[(i + 1) % n]!.out - w.back);
      take(i, bend > 0.6 ? -1 : bend < -0.6 ? 1 : (coin * 5 + i) % 1 < 0.6 ? 1 : -1);
    }
  }
  return out;
}

/** Turns a list of ways into a smooth line in the right-hand lane and a speed for every point of it. */
/** `stops`: places on the way where it halts for some seconds, and how far it pulls over there. Such a loop takes as long as it takes. */
export function trace(id: string, route: Way[], data: WorldData, degree: Uint8Array, kind: Kind, color: string, stops: { x: number; z: number; way: number; wait: number; aside: number }[] = [], coin = 0): Track {
  const px: number[] = [];
  const pz: number[] = [];
  const cap: number[] = [];
  const onBridge: number[] = [];
  /** Index of the first point of every way, to find the stops again. */
  const starts: number[] = [];
  const add = (x: number, z: number, v: number, b: number) => {
    const n = px.length;
    if (n && Math.hypot(px[n - 1]! - x, pz[n - 1]! - z) < 0.4) return;
    px.push(x);
    pz.push(z);
    cap.push(v);
    onBridge.push(b);
  };
  const factor = kind === 'traktor' ? 0.75 : kind === 'belediye' ? 0.92 : 1;

  // Every way moved to its lane and shortened at both ends, so that there is room for the curve between them.
  // Two-way: middle of the right half, at most 1.8 m out. Narrow streets are shared, oneway ones used slightly right of the middle.
  const chosen = lanesFor(route, data, coin);
  const lit = (w: Way) => signalsOf(data).some((j) => j.ring && Math.hypot(j.x - w.p[0]!, j.z - w.p[1]!) < 45);
  const lanes = route.map((w, k) => {
    const road = data.roads[w.edge.road]!;
    const line = offset(w.p, chosen[k]!.off);
    const cut = Math.min(clamp(w.w / 2 + 2.5, 3.5, 9), w.edge.len * 0.38);
    const speed = Math.min(w.pace * factor, fastest(kind));
    return { line: trim(line, cut), v: w.edge.oneway || w.w > 6 ? speed : Math.min(speed, 7.2), on: (road.bridge ? 1 : 0) | (road.round && !lit(w) ? 2 : 0) };
  });
  lanes.forEach((l, i) => {
    const n = (i + 1) % lanes.length;
    const m = lanes[n]!;
    starts.push(px.length);
    for (let k = 0; k < l.line.length; k += 2) add(l.line[k]!, l.line[k + 1]!, l.v, l.on);
    // Curve through the junction, with the crossing point of both lanes as its handle.
    const ax = l.line.at(-2)!;
    const az = l.line.at(-1)!;
    const bx = m.line[0]!;
    const bz = m.line[1]!;
    const [dx, dz] = unit(ax - l.line.at(-4)!, az - l.line.at(-3)!);
    const [ex, ez] = unit(m.line[2]! - bx, m.line[3]! - bz);
    const gap = Math.hypot(bx - ax, bz - az);
    const det = dx * ez - dz * ex;
    const s = Math.abs(det) > 0.2 ? ((bx - ax) * ez - (bz - az) * ex) / det : gap / 2;
    const reach = clamp(s, gap * 0.2, gap);
    const c1 = [ax + dx * reach * 0.66, az + dz * reach * 0.66] as const;
    const c2 = [bx - ex * reach * 0.66, bz - ez * reach * 0.66] as const;
    const parts = Math.max(2, Math.ceil(gap / 1.5));
    // Crossings: slower, and slower still when turning. Where a street merely continues nothing changes.
    let v = degree[route[i]!.to]! > 2 ? Math.min(l.v, m.v, crossing(route[i]!.cls)) : Math.min(l.v, m.v);
    // Rolls up to a roundabout, looking to the left.
    if (m.on & 2 && !(l.on & 2)) v = Math.min(v, 4.2);
    for (let k = 1; k < parts; k++) {
      const t = k / parts;
      const u = 1 - t;
      add(u ** 3 * ax + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * bx, u ** 3 * az + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * bz, v, ((l.on | m.on) & 1) | (l.on & m.on & 2));
    }
  });

  // Even spacing, then limits from the bends, then braking and accelerating within what is comfortable.
  const n0 = px.length;
  const dist = [0];
  for (let i = 1; i <= n0; i++) dist.push(dist[i - 1]! + Math.hypot(px[i % n0]! - px[i - 1]!, pz[i % n0]! - pz[i - 1]!));
  const whole = dist[n0]!;
  const n = Math.max(8, Math.round(whole / STEP));
  const x = new Float32Array(n + 1);
  const z = new Float32Array(n + 1);
  const v = new Float32Array(n + 1);
  const bridge = new Uint8Array(n + 1);
  for (let i = 0, k = 0; i < n; i++) {
    const s = (i * whole) / n;
    while (dist[k + 1]! < s) k++;
    const t = (s - dist[k]!) / Math.max(1e-6, dist[k + 1]! - dist[k]!);
    const m = (k + 1) % n0;
    x[i] = lerp(px[k]!, px[m]!, t);
    z[i] = lerp(pz[k]!, pz[m]!, t);
    v[i] = Math.min(cap[k]!, cap[m]!);
    bridge[i] = onBridge[k]! | onBridge[m]!;
  }
  const step = whole / n;
  soften(x, z, n);
  // Halts: the nearest sample on the given way; towards it the line bends to the kerb and back.
  const halts = new Map<number, number>();
  for (const h of stops) {
    const from = Math.floor((dist[starts[h.way]!]! / whole) * n);
    const to = Math.ceil(((h.way + 1 < starts.length ? dist[starts[h.way + 1]!]! : whole) / whole) * n);
    let at = from;
    let near = Infinity;
    for (let i = from; i <= to; i++) {
      const d = Math.hypot(x[i % n]! - h.x, z[i % n]! - h.z);
      if (d < near) (near = d), (at = i % n);
    }
    halts.set(at, h.wait);
    if (h.aside < 0.2) continue;
    const reach = Math.round(17 / step);
    const moved: [number, number, number][] = [];
    for (let i = -reach; i <= reach; i++) {
      const k = (at + i + n) % n;
      const [a, b] = [(k + n - 1) % n, (k + 1) % n];
      const [tx, tz] = unit(x[b]! - x[a]!, z[b]! - z[a]!);
      const f = h.aside * smooth(17, 5, Math.abs(i * step));
      moved.push([k, x[k]! - tz * f, z[k]! + tx * f]);
    }
    for (const [k, mx, mz] of moved) (x[k] = mx), (z[k] = mz);
  }
  // The car that always stands at the kerb: everybody going its way keeps clear of it in a gentle bow.
  const car = friendPlace(data);
  if (car) {
    const moved: [number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const [ox, oz] = [x[i]! - car.x, z[i]! - car.z];
      const along = Math.abs(ox * car.dx + oz * car.dz);
      // To its left, where the street is.
      const beside = ox * car.dz - oz * car.dx;
      if (along > 16 || beside > CLEAR || beside < -1.5) continue;
      const [a, b] = [(i + n - 1) % n, (i + 1) % n];
      const [tx, tz] = unit(x[b]! - x[a]!, z[b]! - z[a]!);
      if (tx * car.dx + tz * car.dz < 0.8) continue;
      const f = (CLEAR - beside) * smooth(16, 5, along);
      moved.push([i, x[i]! + car.dz * f, z[i]! - car.dx * f]);
    }
    for (const [k, mx, mz] of moved) (x[k] = mx), (z[k] = mz);
  }
  const over = keepOnRoad(x, z, n, data, SPECS[kind].width / 2, SPECS[kind].length * 0.4);
  for (let i = 0; i < n; i++) {
    // Over seven metres each way: a kink in the map is no bend.
    const a = (i + n - 3) % n;
    const b = (i + 3) % n;
    const bend = Math.abs(wrap(yawOf(x[b]! - x[i]!, z[b]! - z[i]!) - yawOf(x[i]! - x[a]!, z[i]! - z[a]!))) / (3 * step);
    v[i] = Math.max(2.2, Math.min(v[i]!, Math.sqrt(1.9 / Math.max(1e-4, bend))));
  }
  for (const i of halts.keys()) v[i] = 0;
  /** Real distance to the next sample: what was moved aside is no longer evenly spaced. */
  const far = Float32Array.from({ length: n + 1 }, (_, i) => Math.hypot(x[(i + 1) % n]! - x[i % n]!, z[(i + 1) % n]! - z[i % n]!));
  for (let i = 2 * n; i-- > 0; ) v[i % n] = Math.min(v[i % n]!, Math.sqrt(v[(i + 1) % n]! ** 2 + 2 * BRAKE * far[i % n]!));
  for (let i = 0; i < 2 * n; i++) v[(i + 1) % n] = Math.min(v[(i + 1) % n]!, Math.sqrt(v[i % n]! ** 2 + 2 * PULL_AWAY * far[i % n]!));
  x[n] = x[0]!;
  z[n] = z[0]!;
  v[n] = v[0]!;
  bridge[n] = bridge[0]!;
  let kink = 0;
  for (let i = 0; i < n; i++) {
    // Over a metre and a half each way, however close the samples lie.
    let [a, b] = [i, i];
    for (let d = 0; d < 1.5; ) (a = (a + n - 1) % n), (d += Math.max(0.05, far[a]!));
    for (let d = 0; d < 1.5; b = (b + 1) % n) d += Math.max(0.05, far[b]!);
    kink = Math.max(kink, Math.abs(wrap(yawOf(x[b]! - x[i]!, z[b]! - z[i]!) - yawOf(x[i]! - x[a]!, z[i]! - z[a]!))));
  }
  return { id, kind, color, n, x, z, v, bridge, far, halts, over, kink, gates: gatesOf(data, x, z, far, n, SPECS[kind].length / 2) };
}

/** Radians between the way to a sample and the way on from it. */
function bendAt(x: Float32Array, z: Float32Array, n: number, i: number): number {
  const [a, b] = [(i + n - 1) % n, (i + 1) % n];
  const [ux, uz, wx, wz] = [x[i]! - x[a]!, z[i]! - z[a]!, x[b]! - x[i]!, z[b]! - z[i]!];
  return Math.hypot(ux, uz) < 0.05 || Math.hypot(wx, wz) < 0.05 ? 0 : Math.abs(Math.atan2(ux * wz - uz * wx, ux * wx + uz * wz));
}
/** A corner that no car can drive like that is drawn out over the samples beside it. */
function soften(x: Float32Array, z: Float32Array, n: number): void {
  for (let round = 0; round < 12; round++) {
    const sharp: number[] = [];
    for (let i = 0; i < n; i++) if (bendAt(x, z, n, i) > 0.75) sharp.push(i);
    if (!sharp.length) return;
    for (const i of sharp)
      for (const k of [i, (i + n - 1) % n, (i + 1) % n]) {
        const [a, b] = [(k + n - 1) % n, (k + 1) % n];
        (x[k] = (x[a]! + x[k]! * 2 + x[b]!) / 4), (z[k] = (z[a]! + z[k]! * 2 + z[b]!) / 4);
      }
  }
}

/** Where a round crosses the line before a light. */
function gatesOf(data: WorldData, x: Float32Array, z: Float32Array, far: Float32Array, n: number, half: number): Gate[] {
  const out: Gate[] = [];
  signalsOf(data).forEach((j, ji) => {
    const reach = j.r + 45;
    for (let i = 0; i < n; i++) {
      if (Math.abs(x[i]! - j.x) > reach || Math.abs(z[i]! - j.z) > reach) continue;
      j.lines.forEach((l, li) => {
        const a = (x[i]! - l.x) * l.dx + (z[i]! - l.z) * l.dz;
        const b = (x[i + 1]! - l.x) * l.dx + (z[i + 1]! - l.z) * l.dz;
        if (a >= 0 || b < 0 || b - a < far[i]! * 0.6) return;
        const t = -a / (b - a);
        // Right of the middle of the line.
        const side = (lerp(x[i]!, x[i + 1]!, t) - l.x) * -l.dz + (lerp(z[i]!, z[i + 1]!, t) - l.z) * l.dx;
        if (Math.abs(side) > l.w / 2 + 0.8) return;
        let at = i;
        for (let d = far[i]! * t; d < half + 0.7; ) (at = (at + n - 1) % n), (d += far[at]!);
        const lanes = l.w >= 7 ? 2 : 1;
        out.push({ at, j: ji, g: l.group, inner: l.inner, lane: `${ji}.${li}.${lanes > 1 && side < (l.inner ? -2.2 : 0) ? 0 : 1}` });
      });
    }
  });
  return out.sort((a, b) => a.at - b.at);
}

const unit = (x: number, z: number): [number, number] => {
  const l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
};
/** The line moved to its right by `d`. */
export function offset(p: ArrayLike<number>, d: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < p.length; i += 2) {
    const [ax, az] = i ? unit(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!) : [0, 0];
    const [bx, bz] = i + 2 < p.length ? unit(p[i + 2]! - p[i]!, p[i + 3]! - p[i + 1]!) : [0, 0];
    const [tx, tz] = unit(ax + bx, az + bz);
    // Right of a direction (x, z) seen from above with z pointing south is (-z, x).
    out.push(p[i]! - tz * d, p[i + 1]! + tx * d);
  }
  return out;
}
/** Without the first and last `cut` metres. */
function trim(p: number[], cut: number): number[] {
  const one = (q: number[]) => {
    let left = cut;
    let i = 0;
    for (; i + 3 < q.length; i += 2) {
      const l = Math.hypot(q[i + 2]! - q[i]!, q[i + 3]! - q[i + 1]!);
      if (l > left) return [lerp(q[i]!, q[i + 2]!, left / l), lerp(q[i + 1]!, q[i + 3]!, left / l), ...q.slice(i + 2)];
      left -= l;
    }
    return q.slice(-4);
  };
  const flip = (q: number[]) => {
    const o: number[] = [];
    for (let i = q.length - 2; i >= 0; i -= 2) o.push(q[i]!, q[i + 1]!);
    return o;
  };
  return flip(one(flip(one(p))));
}

/** Samples of a loop whose directions are kept. */
const KEPT = 8;
/** Direction of the way between two samples. Around a halt two of them share a place; looking one further keeps the direction. */
function heading(l: Loop, i: number, j: number, n: number): number {
  if (Math.hypot(l.x[j]! - l.x[i]!, l.z[j]! - l.z[i]!) < 0.5) (i = i ? i - 1 : n - 1), (j = j + 1 > n ? 1 : j + 1);
  return yawOf(l.x[j]! - l.x[i]!, l.z[j]! - l.z[i]!);
}
/** Where the car is at a moment in seconds; `at`: the sample just before it, if that is known. */
export function place(l: Loop, seconds: number, out: Spot, at = -1): Spot {
  const s = (((seconds + l.phase) % l.period) + l.period) % l.period;
  const last = (l.last ??= { i: -1, at: new Int32Array(KEPT).fill(-1), from: new Float64Array(KEPT), to: new Float64Array(KEPT) });
  let a = Math.max(0, at);
  let b = at < 0 ? l.t.length - 1 : at + 1;
  const h = last.i;
  // There still, or one further.
  if (at < 0 && h >= 0 && l.t[h]! <= s) {
    if (l.t[h + 1]! > s) (a = h), (b = h + 1);
    else if (l.t[h + 2]! > s) (a = h + 1), (b = h + 2);
  }
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (l.t[m]! <= s) a = m;
    else b = m;
  }
  const t0 = l.t[a]!;
  const T = l.t[b]! - t0;
  const v0 = l.v[a]!;
  const v1 = l.v[b]!;
  // Constant acceleration within a step, so that the speed has no jumps.
  const u = (s - t0) / T;
  const f = v0 + v1 > 1e-3 ? ((v0 * u + ((v1 - v0) * u * u) / 2) * 2) / (v0 + v1) : 0;
  last.i = a;
  const k = a % KEPT;
  if (last.at[k] !== a) {
    const n = l.t.length - 1;
    last.at[k] = a;
    last.from[k] = heading(l, a ? a - 1 : n - 1, b, n);
    last.to[k] = heading(l, a, b + 1 > n ? 1 : b + 1, n);
  }
  const from = last.from[k]!;
  const to = last.to[k]!;
  out.x = lerp(l.x[a]!, l.x[b]!, f);
  out.z = lerp(l.z[a]!, l.z[b]!, f);
  out.yaw = from + wrap(to - from) * f;
  out.v = lerp(v0, v1, u);
  out.bridge = !!((l.bridge[a]! | l.bridge[b]!) & 1);
  out.ring = !!((l.bridge[a]! | l.bridge[b]!) & 2);
  return out;
}

/**
 * A timetable that asks for more than a car can do gets the time it needs. That never happens to what is worked out here; it is for a
 * file that no longer fits the program, and as everybody has the same file, everybody mends it alike.
 */
export function mend(l: Loop): Loop {
  const most = fastest(l.kind) * 1.05;
  const n = l.t.length - 1;
  const far = (i: number) => Math.hypot(l.x[i + 1]! - l.x[i]!, l.z[i + 1]! - l.z[i]!);
  const fair = (i: number) => {
    const [T, d] = [l.t[i + 1]! - l.t[i]!, far(i)];
    return T >= 0 && l.v[i]! <= most && Math.abs(l.v[i + 1]! ** 2 - l.v[i]! ** 2) <= 2 * 2.4 * d + 1 && (d < 0.02 || d <= T * ((l.v[i]! + l.v[i + 1]!) / 2 + 0.5));
  };
  let good = true;
  for (let i = 0; i < n && good; i++) good = fair(i);
  if (good) return l;
  const v = l.v.map((q) => (q <= most ? q : most));
  v[0] = v[n] = Math.min(v[0]!, v[n]!);
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < n; i++) v[i + 1] = Math.min(v[i + 1]!, Math.sqrt(v[i]! ** 2 + 2 * PULL_AWAY * far(i)));
    v[0] = Math.min(v[0]!, v[n]!);
    for (let i = n; i-- > 0; ) v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * BRAKE * far(i)));
    v[n] = v[0]!;
  }
  const t = l.t.slice();
  let at = 0;
  for (let i = 0; i < n; i++) {
    const d = far(i);
    // Where it stands, it stands as long as before.
    at += d < 0.02 ? Math.max(0, l.t[i + 1]! - l.t[i]!) : d / Math.max(0.25, (v[i]! + v[i + 1]!) / 2);
    t[i + 1] = at;
  }
  const { gates: _, ...rest } = l;
  return { ...rest, v, t, period: t[n]! };
}

/** One car for so many metres of street, more would be a jam in the middle and more work for everybody. */
export const trafficFor = (data: WorldData) => clamp(Math.round(data.graph.edges.reduce((s, e) => s + e.len, 0) / 550), 10, 350);

/** How many of the cars are out at this time of day; the hour is the real one, so it is the same for everybody. */
export function outNow(count: number, unixMs: number): number {
  const hour = (unixMs / 3.6e6 + 3) % 24;
  const share = hour < 6 ? 0.18 : hour < 8 ? 0.6 : hour < 20 ? 1 : hour < 23 ? 0.65 : 0.33;
  return Math.round(count * share);
}
