import { friendPlace } from './friend';
import type { Edge, WorldData } from '@shared/world';
import type { Kind } from '@shared/protocol';
import { clamp, lerp, pick, random, slicer, smooth, wrap, yawOf } from './math';

/**
 * Traffic without a network: every car drives a closed loop that takes exactly PERIOD seconds, so its place follows from the
 * server clock alone. All clients compute the same loops from the same world and seed, and the loops are laid out one after
 * the other so that they rarely meet. Only braking for players is local, see `Flow`.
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
  /** Municipal minibus: number of its line. */
  line?: number;
  /** On a fixed round, out at every hour. */
  fixed?: boolean;
}
export interface Spot { x: number; z: number; yaw: number; v: number; bridge: boolean }

export interface Way { edge: Edge; from: number; to: number; p: number[]; w: number; cls: string; out: number; back: number }

const BIG = /^(motorway|trunk|primary|secondary|tertiary)/;

/** Directed ways, restricted to the largest part of the town in which every place can be reached from every other. */
export function network(data: WorldData, allowed: (x: number, z: number) => boolean): { ways: Way[]; next: number[][]; degree: Uint8Array } {
  const ways: Way[] = [];
  for (const edge of data.graph.edges) {
    const road = data.roads[edge.road];
    if (!road || edge.len < 1 || edge.p.length < 4) continue;
    let stays = true;
    for (let i = 0; i < edge.p.length && stays; i += 2) stays = allowed(edge.p[i]!, edge.p[i + 1]!);
    if (!stays) continue;
    const one = (from: number, to: number, p: number[]) => {
      const n = p.length;
      ways.push({ edge, from, to, p, w: road.w, cls: road.cls, out: yawOf(p[2]! - p[0]!, p[3]! - p[1]!), back: yawOf(p[n - 2]! - p[n - 4]!, p[n - 1]! - p[n - 3]!) });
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

const cost = (w: Way) => w.edge.len / Math.max(3, w.edge.speed) + 1;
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
    const route = [first];
    let spent = cost(ways[first]!);
    const until = PERIOD * lerp(0.5, 0.72, rnd());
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
    const kind = pick(rnd, ['hatchback', 'hatchback', 'hatchback', 'sedan', 'sedan', 'sedan', 'suv', 'suv', 'ticari', 'ticari', 'ticari', 'eski', 'eski', 'pikap', 'taksi', 'minibus', 'traktor'] as const);
    const loop = drive(`t${n}`, route.concat(back).map((i) => ways[i]!), data, degree, kind, paint(rnd, kind));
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

const PAINTS = ['#e9e9e6', '#e9e9e6', '#e9e9e6', '#c4c8cb', '#c4c8cb', '#8f959a', '#4b4f55', '#1f2226', '#1f2226', '#8e1f22', '#1f3b66', '#2f5d8a', '#6b2b2b', '#3f5a45', '#b9a98a'];
export function paint(rnd: () => number, kind: Kind): string {
  const c = pick(rnd, PAINTS);
  if (kind === 'taksi') return '#f2b705';
  if (kind === 'traktor') return pick(rnd, ['#b3261e', '#1f5fa8', '#2f7a3a']);
  if (kind === 'minibus') return pick(rnd, ['#eceae4', '#eceae4', '#7fa6c9']);
  return c;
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
  const factor = kind === 'traktor' ? 0.75 : 1;

  // Every way moved to its lane and shortened at both ends, so that there is room for the curve between them.
  const lanes = route.map((w) => {
    const road = data.roads[w.edge.road]!;
    // Two-way: middle of the right half, at most 1.8 m out. Narrow streets are shared, oneway ones used slightly right of the middle.
    const off = w.edge.oneway ? Math.min(0.6, w.w * 0.08) : clamp(w.w / 4, 0.5, road.lanes > 2 ? w.w * 0.36 : 2.1);
    const line = offset(w.p, off);
    const cut = Math.min(clamp(w.w / 2 + 2.5, 3.5, 9), w.edge.len * 0.38);
    const speed = clamp(w.edge.speed, 3, 16) * factor;
    return { line: trim(line, cut), v: w.edge.oneway || w.w > 6 ? speed : Math.min(speed, 7.5), bridge: !!road.bridge };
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
    const v = degree[route[i]!.to]! > 2 ? Math.min(l.v, m.v, 8.5) : Math.min(l.v, m.v);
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
  for (let i = 0; i < n; i++) {
    const a = (i + n - 2) % n;
    const b = (i + 2) % n;
    const bend = Math.abs(wrap(yawOf(x[b]! - x[i]!, z[b]! - z[i]!) - yawOf(x[i]! - x[a]!, z[i]! - z[a]!))) / (2 * step);
    v[i] = Math.max(2.2, Math.min(v[i]!, Math.sqrt(2.4 / Math.max(1e-4, bend))));
  }
  for (const i of halts.keys()) v[i] = 0;
  for (let i = 2 * n; i-- > 0; ) v[i % n] = Math.min(v[i % n]!, Math.sqrt(v[(i + 1) % n]! ** 2 + 2 * 2.2 * step));
  for (let i = 0; i < 2 * n; i++) v[(i + 1) % n] = Math.min(v[(i + 1) % n]!, Math.sqrt(v[i % n]! ** 2 + 2 * 1.6 * step));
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
    if (i < n) now += (2 * step) / Math.max(0.5, v[i]! + v[i + 1]!);
  }
  // Ordinary cars are stretched a little so that the loop takes the whole period.
  const period = stops.length ? now : PERIOD;
  const scale = period / now;
  const pickOut = (a: Float32Array | Uint8Array) => keep.map((i) => a[i]!);
  const t = Float32Array.from(times, (q) => q * scale);
  t[t.length - 1] = period;
  return { id, kind, color, t, x: Float32Array.from(pickOut(x)), z: Float32Array.from(pickOut(z)), v: Float32Array.from(pickOut(v), (q) => q / scale), bridge: Uint8Array.from(pickOut(bridge)), phase: 0, period };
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

export interface Blocker { x: number; z: number; r: number; /** Stands for good: may be passed. */ still: boolean }

/** The local part: how far a car lags behind its loop because somebody is in its way, and whether it swings out. */
export class Flow {
  lag = 0;
  rate = 1;
  side = 0;
  wait = 0;
  /** Seconds it stays stopped after a knock. */
  stun = 0;
  braking = false;

  /** Checks the lane ahead. `ahead` gives the loop position some seconds further on. */
  update(dt: number, l: Loop, now: number, length: number, blockers: readonly Blocker[], here: Spot): void {
    let target = 1;
    let still = false;
    if (this.stun > 0) {
      this.stun -= dt;
      target = 0;
    } else if (blockers.length) {
      const reach = length / 2 + 2.2 + here.v * 1.1;
      for (const b of blockers) {
        if (Math.hypot(b.x - here.x, b.z - here.z) > reach + b.r + 4) continue;
        const gap = this.gap(l, now, b, reach, here.v);
        if (gap >= reach) continue;
        const wish = clamp((gap - length / 2 - 1.2) / Math.max(2, here.v * 1.1), 0, 1);
        if (wish < target) (target = wish), (still = b.still);
      }
    }
    if (target < 0.15 && this.rate < 0.15) this.wait += dt;
    else if (target > 0.6) this.wait = Math.max(0, this.wait - dt * 0.5);
    // A car left in the lane is passed after a while, a person is given more time.
    const swing = this.wait > (still ? 2.5 : 7) ? -2.9 : 0;
    this.side += clamp(swing - this.side, -1.4 * dt, 1.4 * dt);
    if (target === 1 && this.lag > 0) target = Math.min(1.3, 1 + this.lag * 0.2);
    this.braking = target < this.rate - 0.02 || this.rate < 0.1;
    this.rate += clamp(target - this.rate, -2.6 * dt, 0.9 * dt);
    if (target === 0 && this.rate < 0.03) this.rate = 0;
    this.lag = Math.max(0, this.lag + (1 - this.rate) * dt);
  }

  /** Distance along the lane to the blocker, or Infinity if it is beside the lane. */
  private gap(l: Loop, now: number, b: Blocker, reach: number, v: number): number {
    const step = 1.5 / Math.max(2.2, v);
    let s = 0;
    for (let i = 0; s < reach; i++, s += 1.5) {
      place(l, now - this.lag + i * step, probe);
      const x = probe.x + Math.cos(probe.yaw) * this.side;
      const z = probe.z - Math.sin(probe.yaw) * this.side;
      if (Math.hypot(b.x - x, b.z - z) < b.r + 1.05) return Math.max(0, s - b.r * 0.5);
    }
    return Infinity;
  }

  reset(): void {
    this.lag = this.side = this.wait = this.stun = 0;
    this.rate = 1;
    this.braking = false;
  }
}
const probe: Spot = { x: 0, z: 0, yaw: 0, v: 0, bridge: false };
