import { friendPlace } from './friend';
import { zones } from './quarter';
import { SPECS } from './specs';
import type { Edge, WorldData } from '@shared/world';
import type { Kind } from '@shared/protocol';
import { clamp, lerp, pick, random, slicer, smooth, wrap, yawOf } from './math';

/**
 * Traffic without a network: every car drives a closed loop that takes exactly PERIOD seconds, so its place follows from the
 * server clock alone. All clients compute the same loops from the same world and seed, and the loops are laid out one after
 * the other so that they rarely meet. What they do about players is in flow.ts.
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
  bridge: Uint8Array;
  phase: number;
  /** Seconds the loop takes, PERIOD for ordinary cars. */
  period: number;
  /** Share of its proper speed it drives at to fill the period; above 1 it would have to race. */
  pace: number;
  /** Municipal minibus: number of its line. */
  line?: number;
  /** On a fixed round, out at every hour. */
  fixed?: boolean;
}
export interface Spot { x: number; z: number; yaw: number; v: number; bridge: boolean }

export interface Way { edge: Edge; from: number; to: number; p: number[]; w: number; cls: string; /** m/s one drives here where nothing slows one down. */ pace: number; out: number; back: number }

const BIG = /^(motorway|trunk|primary|secondary|tertiary)/;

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
    if (!road || edge.len < 1 || edge.p.length < 4) continue;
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
/** Cheapest list of ways between the end of `a` and the start of `b`, without both; null if there is none. */
export function cheapest({ ways, next }: Net, a: number, b: number): number[] | null {
  const goal = ways[b]!;
  const dist = new Map<number, number>([[a, 0]]);
  const via = new Map<number, number>();
  const heap = new Heap();
  heap.push(0, a);
  while (heap.size) {
    const [d, i] = heap.pop();
    if (d > dist.get(i)! + 1e-9) continue;
    const w = ways[i]!;
    if (w.to === goal.from && !uTurn(w, goal)) {
      const out: number[] = [];
      for (let k = i; k !== a; k = via.get(k)!) out.unshift(k);
      return out;
    }
    for (const j of next[w.to]!) {
      const o = ways[j]!;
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

export async function buildTraffic(data: WorldData, count: number, center: { x: number; z: number }, allowed: (x: number, z: number) => boolean = () => true, tick = slicer()): Promise<Loop[]> {
  const net = network(data, allowed);
  const { ways, next, degree } = net;
  const usable = ways.map((_, i) => i).filter((i) => next[ways[i]!.from]!.includes(i));
  if (!usable.length) return [];
  const wide = (w: Way) => (BIG.test(w.cls) ? 3 : 1) * clamp(w.w / 6, 0.3, 1.6);
  const far = (n: number) => Math.hypot(data.graph.nodes[n * 2]! - center.x, data.graph.nodes[n * 2 + 1]! - center.z);

  // Starting places: mostly the middle of the town and its larger roads.
  const weights = usable.map((i) => ways[i]!.edge.len * wide(ways[i]!) * (far(ways[i]!.from) < 500 ? 5 : far(ways[i]!.from) < 1000 ? 2 : 0.7));
  const total = weights.reduce((a, b) => a + b, 0);

  /** Which second and square is taken by a car going roughly one way; crossing cars count, oncoming ones have their own lane. */
  const busy = new Uint8Array(1 << 21);
  const cell = (t: number, x: number, z: number, q: number) => ((Math.imul(t, 73856093) ^ Math.imul(x, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(q, 39916801)) >>> 0) & (busy.length - 1);
  const spot: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
  const quarter = (yaw: number) => (Math.round(yaw / (Math.PI / 2)) + 4) & 3;
  const meets = (l: Loop) => {
    let n = 0;
    for (let s = 0; s < PERIOD; s++) {
      place(l, s, spot);
      if (busy[cell(s, Math.floor(spot.x / 5), Math.floor(spot.z / 5), quarter(spot.yaw))]) n++;
    }
    return n;
  };
  const mark = (l: Loop) => {
    for (let s = 0; s < PERIOD; s++) {
      place(l, s, spot);
      const cx = Math.floor(spot.x / 5);
      const cz = Math.floor(spot.z / 5);
      const q = quarter(spot.yaw);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of [q, (q + 1) & 3, (q + 3) & 3]) busy[cell(s, cx + i, cz + j, o)] = 1;
    }
  };

  const loops: Loop[] = [];
  for (let n = 0; n < count; n++) {
    const rnd = random(SEED + n * 7919);
    let r = rnd() * total;
    let first = usable[0]!;
    for (let i = 0; i < usable.length; i++) if ((r -= weights[i]!) <= 0) {
      first = usable[i]!;
      break;
    }
    // Wander for a bit less than the period, then go home.
    const kind = pick(rnd, ['hatchback', 'hatchback', 'hatchback', 'sedan', 'sedan', 'sedan', 'suv', 'suv', 'ticari', 'ticari', 'ticari', 'eski', 'eski', 'pikap', 'taksi', 'minibus', 'traktor'] as const);
    const colour = paint(rnd, kind, n);
    let loop: Loop | null = null;
    let until = PERIOD * 0.6;
    // Tried until it fills the period at its proper speed, or a little below.
    for (let tries = 0; tries < 7; tries++) {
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
    const one = drive(`t${n}`, route.concat(back).map((i) => ways[i]!), data, degree, kind, colour);
    if (one.pace <= 1 && one.pace > (loop?.pace ?? 0)) loop = one;
    if (loop && loop.pace > 0.86) break;
    until *= clamp(0.94 / one.pace, 0.5, 1.6);
    }
    if (!loop) continue;
    let least = Infinity;
    let phase = 0;
    for (let i = 0; i < 12 && least > 0; i++) {
      loop.phase = Math.floor(rnd() * PERIOD);
      const m = meets(loop);
      if (m < least) (least = m), (phase = loop.phase);
    }
    loop.phase = phase;
    mark(loop);
    loops.push(loop);
    await tick();
  }
  return loops;
}

/** White leads, then greys and black; red and blue are seen at every corner too. */
const PAINTS = ['#e9e9e6', '#8e1f22', '#c4c8cb', '#1f2226', '#2f5d8a', '#e9e9e6', '#8f959a', '#a8262a', '#1f2226', '#1f3b66', '#e9e9e6', '#4b4f55', '#b9a98a', '#c4c8cb', '#6b2b2b', '#3f5a45'];
/** With `turn` the colours come one after the other, so that a few cars in a row are never all white. */
export function paint(rnd: () => number, kind: Kind, turn?: number): string {
  const c = turn === undefined ? pick(rnd, PAINTS) : PAINTS[(turn * 5) % PAINTS.length]!;
  if (kind === 'taksi') return '#f2b705';
  if (kind === 'traktor') return '#b3261e';
  if (kind === 'minibus') return pick(rnd, ['#eceae4', '#eceae4', '#7fa6c9']);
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
function keepOnRoad(x: Float32Array, z: Float32Array, n: number, data: WorldData, half: number, reach: number): void {
  const grid = surface(data);
  const mx = new Float32Array(n);
  const mz = new Float32Array(n);
  // Only what has moved needs another look.
  let check = new Uint8Array(n).fill(1);
  for (let round = 0; round < 9; round++) {
    let any = false;
    for (let i = 0; i < n; i++) {
      mx[i] = mz[i] = 0;
      if (!check[i]) continue;
      const a = (i + n - 1) % n;
      const b = (i + 1) % n;
      const l = Math.hypot(x[b]! - x[a]!, z[b]! - z[a]!) || 1;
      const tx = (x[b]! - x[a]!) / l;
      const tz = (z[b]! - z[a]!) / l;
      let worst = 0.05;
      for (let q = 0; q < 6; q++) {
        const f = ((q % 3) - 1) * reach;
        const c = q < 3 ? -half : half;
        const px = x[i]! + tx * f - tz * c;
        const pz = z[i]! + tz * f + tx * c;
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
        if (over > worst && over < 3) (worst = over), (mx[i] = gx * over), (mz[i] = gz * over), (any = true);
      }
    }
    if (!any) return;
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
/** From the middle of a passing vehicle to the middle of the one at the kerb, m. */
const CLEAR = 2.45;
/** Turns a list of ways into a smooth line in the right-hand lane and a speed for every point of it. */
/** `stops`: places on the way where it halts for some seconds, and how far it pulls over there. Such a loop takes as long as it takes. */
export function drive(id: string, route: Way[], data: WorldData, degree: Uint8Array, kind: Kind, color: string, stops: { x: number; z: number; way: number; wait: number; aside: number }[] = []): Loop {
  const px: number[] = [];
  const pz: number[] = [];
  const cap: number[] = [];
  const onBridge: number[] = [];
  /** Index of the first point of every way, to find the stops again. */
  const starts: number[] = [];
  const add = (x: number, z: number, v: number, b: boolean) => {
    const n = px.length;
    if (n && Math.hypot(px[n - 1]! - x, pz[n - 1]! - z) < 0.4) return;
    px.push(x);
    pz.push(z);
    cap.push(v);
    onBridge.push(b ? 1 : 0);
  };
  const factor = kind === 'traktor' ? 0.75 : kind === 'belediye' ? 0.92 : 1;

  // Every way moved to its lane and shortened at both ends, so that there is room for the curve between them.
  const lanes = route.map((w) => {
    const road = data.roads[w.edge.road]!;
    // Two-way: middle of the right half, at most 1.8 m out. Narrow streets are shared, oneway ones used slightly right of the middle.
    const off = w.edge.oneway ? Math.min(0.6, w.w * 0.08) : clamp(w.w / 4, 0.5, road.lanes > 2 ? w.w * 0.36 : 2.1);
    const line = offset(w.p, off);
    const cut = Math.min(clamp(w.w / 2 + 2.5, 3.5, 9), w.edge.len * 0.38);
    const speed = Math.min(w.pace * factor, fastest(kind));
    return { line: trim(line, cut), v: w.edge.oneway || w.w > 6 ? speed : Math.min(speed, 7.2), bridge: !!road.bridge };
  });
  lanes.forEach((l, i) => {
    const n = (i + 1) % lanes.length;
    const m = lanes[n]!;
    starts.push(px.length);
    for (let k = 0; k < l.line.length; k += 2) add(l.line[k]!, l.line[k + 1]!, l.v, l.bridge);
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
    const v = degree[route[i]!.to]! > 2 ? Math.min(l.v, m.v, crossing(route[i]!.cls)) : Math.min(l.v, m.v);
    for (let k = 1; k < parts; k++) {
      const t = k / parts;
      const u = 1 - t;
      add(u ** 3 * ax + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * bx, u ** 3 * az + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * bz, v, l.bridge || m.bridge);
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
  keepOnRoad(x, z, n, data, SPECS[kind].width / 2, SPECS[kind].length * 0.4);
  for (let i = 0; i < n; i++) {
    // Over seven metres each way: a kink in the map is no bend.
    const a = (i + n - 3) % n;
    const b = (i + 3) % n;
    const bend = Math.abs(wrap(yawOf(x[b]! - x[i]!, z[b]! - z[i]!) - yawOf(x[i]! - x[a]!, z[i]! - z[a]!))) / (3 * step);
    v[i] = Math.max(2.2, Math.min(v[i]!, Math.sqrt(1.9 / Math.max(1e-4, bend))));
  }
  for (const i of halts.keys()) v[i] = 0;
  /** Real distance to the next sample: what was moved aside is no longer evenly spaced. */
  const far = (i: number) => Math.hypot(x[(i + 1) % n]! - x[i]!, z[(i + 1) % n]! - z[i]!);
  for (let i = 2 * n; i-- > 0; ) v[i % n] = Math.min(v[i % n]!, Math.sqrt(v[(i + 1) % n]! ** 2 + 2 * 1.8 * far(i % n)));
  for (let i = 0; i < 2 * n; i++) v[(i + 1) % n] = Math.min(v[(i + 1) % n]!, Math.sqrt(v[i % n]! ** 2 + 2 * 1.35 * far(i % n)));
  x[n] = x[0]!;
  z[n] = z[0]!;
  v[n] = v[0]!;
  bridge[n] = bridge[0]!;

  // Times. A halt is a sample that comes twice, with the wait in between.
  const keep: number[] = [];
  const times: number[] = [];
  let now = 0;
  for (let i = 0; i <= n; i++) {
    keep.push(i);
    times.push(now);
    const wait = i < n ? halts.get(i) : undefined;
    if (wait) {
      now += wait;
      keep.push(i);
      times.push(now);
    }
    if (i < n) now += (2 * far(i)) / Math.max(0.5, v[i]! + v[i + 1]!);
  }
  // Ordinary cars take it a little easier, so that the loop fills the whole period. Never the other way round: see `buildTraffic`.
  const period = stops.length ? now : PERIOD;
  const scale = period / now;
  const pickOut = (a: Float32Array | Uint8Array) => keep.map((i) => a[i]!);
  const t = Float32Array.from(times, (q) => q * scale);
  t[t.length - 1] = period;
  return { id, kind, color, t, x: Float32Array.from(pickOut(x)), z: Float32Array.from(pickOut(z)), v: Float32Array.from(pickOut(v), (q) => q / scale), bridge: Uint8Array.from(pickOut(bridge)), phase: 0, period, pace: now / period };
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

/** Where the car is at a moment in seconds. */
export function place(l: Loop, seconds: number, out: Spot): Spot {
  const s = (((seconds + l.phase) % l.period) + l.period) % l.period;
  let a = 0;
  let b = l.t.length - 1;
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
  const n = l.t.length - 1;
  const c = b + 1 > n ? 1 : b + 1;
  const z = a ? a - 1 : n - 1;
  // Around a halt two samples share a place; looking one further keeps the direction.
  const same = (i: number, j: number) => l.x[i] === l.x[j] && l.z[i] === l.z[j];
  const dir = (i: number, j: number) => {
    const p = same(i, j) || Math.hypot(l.x[j]! - l.x[i]!, l.z[j]! - l.z[i]!) < 0.5 ? [i ? i - 1 : n - 1, j + 1 > n ? 1 : j + 1] as const : [i, j] as const;
    return yawOf(l.x[p[1]]! - l.x[p[0]]!, l.z[p[1]]! - l.z[p[0]]!);
  };
  const from = dir(z, b);
  const to = dir(a, c);
  out.x = lerp(l.x[a]!, l.x[b]!, f);
  out.z = lerp(l.z[a]!, l.z[b]!, f);
  out.yaw = from + wrap(to - from) * f;
  out.v = lerp(v0, v1, u);
  out.bridge = !!(l.bridge[a]! | l.bridge[b]!);
  return out;
}

/** One car for so many metres of street, more would be a jam in the middle and more work for everybody. */
export const trafficFor = (data: WorldData) => clamp(Math.round(data.graph.edges.reduce((s, e) => s + e.len, 0) / 750), 10, 230);

/** How many of the cars are out at this time of day; the hour is the real one, so it is the same for everybody. */
export function outNow(count: number, unixMs: number): number {
  const hour = (unixMs / 3.6e6 + 3) % 24;
  const share = hour < 6 ? 0.3 : hour < 8 ? 0.65 : hour < 20 ? 1 : hour < 23 ? 0.75 : 0.45;
  return Math.round(count * share);
}
