import { friendPlace } from './friend';
import { fileOff, kerbRow } from '../world/parksira';
import { type Kind } from '@shared/protocol';
import type { WorldData } from '@shared/world';
import { clamp, yawOf } from './math';
import { bare, schedule, turned, type Track } from './timetable';
import { PERIOD, cheapest, network, newPlan, settle, trace, type Loop, type Net, type Plan, type Way } from './traffic';

/**
 * The town's municipal minibuses. Like the traffic they need no network: each drives its line by the server's clock, halts
 * at every stop with the door open, and is where everybody sees it. docs/sozlesme.md names the stops (lat, lon).
 */
const PLACES = {
  toki: ['TOKİ', 40.2301, 27.228], gun: ['Gün Caddesi', 40.2378, 27.2315], hukumet: ['Hükümet Meydanı', 40.228, 27.241], kopru: ['Köprübaşı', 40.22682, 27.2437], huzurevi: ['Huzurevi', 40.2216, 27.2325],
  belediye: ['Belediye', 40.2264, 27.2468], hastane: ['Devlet Hastanesi', 40.239, 27.265], sirintepe: ['Şirintepe', 40.2425, 27.2715], yenicekoy: ['Yeniceköy', 40.2229, 27.2549], ciceklidede: ['Çiçeklidede Son Durak', 40.2104, 27.2379],
} as const satisfies Record<string, readonly [string, number, number]>;
type PlaceKey = keyof typeof PLACES;
/** `via` leads a line through a street without halting there. */
const LINES: { name: string; color: string; stops: PlaceKey[]; back: boolean; via?: { after: number; street: string } }[] = [
  { name: 'TOKİ - Huzurevi', color: '#1b67c9', stops: ['toki', 'gun', 'hukumet', 'kopru', 'huzurevi'], back: true },
  { name: 'Hastane - Şirintepe', color: '#c9342c', stops: ['kopru', 'belediye', 'hastane', 'sirintepe'], back: true },
  { name: 'Yeniceköy', color: '#1f8f4e', stops: ['kopru', 'belediye', 'yenicekoy', 'ciceklidede'], back: false, via: { after: 3, street: 'Çan Caddesi' } },
];

export interface Stop { name: string; x: number; z: number; /** Looks at the street. */ yaw: number }
export interface Line { name: string; color: string; path: number[]; stops: Stop[]; minutes: number; count: number }
export interface Lines { loops: Loop[]; lines: Line[] }

/** İkikapılı Baharat, between İstiklal and Kurtuluş. */
export const SHOP = { x: -23, z: 54 };
/** The empty lot beside Köfteci Akif, where one of its vans stands and may be taken. */
export const LOT = { x: -108, z: 40 };
export const VAN = 'ikikapili' satisfies Kind;
export const VAN_WHITE = '#f1f2f1';
const VANS: { count: number; round: (string | { x: number; z: number })[] }[] = [
  { count: 2, round: [{ x: -153, z: -111 }, { x: 190, z: -230 }, 'İnönü Caddesi', { x: 340, z: 67 }, { x: 163, z: 222 }] },
  { count: 3, round: [{ x: -153, z: -111 }, { x: -962, z: -1199 }, { x: 1889, z: -1332 }, { x: 1030, z: 455 }] },
];

const where = (k: PlaceKey) => ({ x: (PLACES[k][2] - 27.2428) * 85111, z: -(PLACES[k][1] - 40.227) * 111039 });
/** Where the parked one stands that players may take: at the head of the long stop at the beginning of İnönü Caddesi. */
export const minibusHome = () => ({ x: 77.3, z: 4, yaw: -0.03 });
/** The long stop there, on the right going north; the lines stand behind each other, the first far enough behind the parked one to be back in the lane beside it. */
const LONG_STOP = { street: 'İnönü Caddesi', wide: 10, x: 78.4, z: [22, 30, 30] };

/** The lines are worked out twice, first without the posts at the stops; the second time nearly everything is known already. */
const nets = new WeakMap<WorldData, Net>();
const routes = new WeakMap<Net, Map<number, number[] | null>>();
/** Turns that are too tight for a bus or the town's minibus, by the names of the streets: from, into. Çan Caddesi is four metres wide there. */
export const TOO_TIGHT: readonly (readonly [string, string])[] = [['Park Sokak', 'Çan Caddesi']];
type Never = (from: Way, to: Way) => boolean;
const tight = (data: WorldData): Never => {
  const name = (w: Way) => data.roads[w.edge.road]!.name;
  return (from, to) => TOO_TIGHT.some(([a, b]) => name(from) === a && name(to) === b);
};
function way(net: Net, a: number, b: number, never?: Never): number[] | null {
  let known = routes.get(net);
  if (!known) routes.set(net, (known = new Map()));
  const k = (a * net.ways.length + b) * 2 + (never ? 1 : 0);
  let r = known.get(k);
  if (r === undefined) known.set(k, (r = cheapest(net, a, b, never)));
  return r;
}

interface Halt { way: number; x: number; z: number; d: number }

/**
 * One round for several vehicles. They follow each other a whole period apart, so that the town looks the same after every period and each
 * light meets them at the same moment of its cycle. What is left over goes into a calmer pace and a rest at the first stop, as at any
 * terminus. A round that fits into one period is driven by `most` vehicles at different moments. `seen`: seconds of the period at which
 * others of the same firm halt at the first stop already; these come in between, not right behind them, if that can be had.
 */
function timed(track: Track, first: { x: number; z: number }, most: number, plan: Plan, from: number, seen: number[] = []): Loop[] {
  let t = track;
  // The sample of the first stop: the timetable may let them stay there longer.
  let term = [...t.halts.keys()][0]!;
  for (const i of t.halts.keys()) if (Math.hypot(t.x[i]! - first.x, t.z[i]! - first.z) < Math.hypot(t.x[term]! - first.x, t.z[term]! - first.z)) term = i;
  t = { ...t, halts: new Map(t.halts) };
  const wait = t.halts.get(term)!;
  const least = Math.max(1, Math.ceil((bare(t) + t.gates.length * 9) / PERIOD));
  /** Second of the period at which it comes to the first stop. */
  const comes = (l: Loop) => {
    let at = 0;
    for (let i = 0; i < l.t.length; i++) if (Math.hypot(l.x[i]! - first.x, l.z[i]! - first.z) < Math.hypot(l.x[at]! - first.x, l.z[at]! - first.z)) at = i;
    return (((l.t[at]! - l.phase) % PERIOD) + PERIOD) % PERIOD;
  };
  const between = (l: Loop) => seen.every((s) => Math.abs(((comes(l) - s + PERIOD * 1.5) % PERIOD) - PERIOD / 2) > 70);
  const find = (count: number, start: number, free = !seen.length): Loop | null => {
    const period = count * PERIOD;
    const spare = period - bare(t) - t.gates.length * 14;
    const calm = clamp(bare(t) / (bare(t) + Math.max(0, spare - 70)), 0.8, 1);
    const slow = { ...t, v: t.v.map((v) => v * calm) };
    const left = Math.max(0, period - bare(slow) - t.gates.length * 14);
    for (let k = 0; k < 480; k++) {
      const extra = Math.max(0, left - 25 - (k % 8) * 12);
      const q = turned({ ...slow, halts: new Map([...t.halts].map(([i, w]) => [i, i === term ? wait + extra : w])) });
      const one = schedule(q, (start + k * 7) % period, period, plan.book);
      if (!one || plan.yard.hits(one.loop) || plan.roads.hits(one.loop) || plan.roads.itself(one.loop) || !(free || between(one.loop))) continue;
      settle(plan, one);
      plan.fixed.push(one.loop);
      seen.push(comes(one.loop));
      return one.loop;
    }
    return free ? null : find(count, start, true);
  };
  if (least === 1) return Array.from({ length: most }, (_, k) => find(1, from + Math.round((k * PERIOD) / most))).filter((l) => l !== null);
  const loop = find(least, from) ?? find(least + 1, from);
  return loop ? Array.from({ length: Math.round(loop.period / PERIOD) }, (_, k) => ({ ...loop, phase: loop.phase + k * PERIOD })) : [];
}

/** `signs` are the stop posts of the world; without them the nearest kerb has to do. */
export function buildLines(data: WorldData, allowed: (x: number, z: number) => boolean, signs: readonly { x: number; z: number }[] = [], plan: Plan = newPlan(data)): Lines {
  let net = nets.get(data);
  if (!net) nets.set(data, (net = network(data, allowed)));
  const loops: Loop[] = [];
  const lines: Line[] = [];
  // The delivery vans of İkikapılı: three on a short round past the shop, two through the whole town.
  const seen: number[] = [];
  VANS.forEach((v, vi) => {
    const shop = halts(net, data, SHOP, [], 'İstiklal Caddesi');
    const points = v.round.map((q) => (typeof q === 'string' ? halts(net, data, SHOP, [], q) : halts(net, data, q, [])));
    const route = around(net, [shop, ...points]);
    if (!route) return;
    const ways = route.ways.map((i) => net.ways[i]!);
    const w = ways[0]!;
    // A short halt at the door, as far aside as the street allows.
    const aside = clamp(w.w / 2 - (w.edge.oneway ? fileOff(data.roads[w.edge.road]!, w.w) : clamp(w.w / 4, 0.5, 2.1)) - 1.1, 0, kerbRow(data.roads[w.edge.road]!) ? 0.4 : 1.6);
    // A little further on, in front of the car that stands at the door.
    const h = route.stops[0]!.halt;
    const car = friendPlace(data);
    const at = car ? { x: h.x + car.dx * 16, z: h.z + car.dz * 16 } : h;
    const track = trace(`t${9100 + vi * 10}`, ways, data, net.degree, VAN, VAN_WHITE, [{ x: at.x, z: at.z, way: 0, wait: 9, aside }]);
    timed(track, at, v.count, plan, vi * 61, seen).forEach((l, k) => loops.push({ ...l, id: `t${9100 + vi * 10 + k}`, fixed: true }));
  });
  LINES.forEach((l, li) => {
    const keys = l.back ? [...l.stops, ...l.stops.slice(1, -1).reverse()] : l.stops;
    const own = { x: LONG_STOP.x, z: LONG_STOP.z[li]! };
    // A map from before the street was widened has no room for it.
    const long = net.ways.some((w) => w.w >= LONG_STOP.wide && data.roads[w.edge.road]!.name === LONG_STOP.street && nearest(w.p, own.x, own.z).d < 9);
    const route = around(net, keys.map((k) => (k === 'kopru' && long ? halts(net, data, own, [own], LONG_STOP.street) : halts(net, data, where(k), signs))), l.via && { ...l.via, ways: named(net, data, l.via.street) }, tight(data));
    if (!route) return;
    const ways = route.ways.map((i) => net.ways[i]!);
    const stops = route.stops.map(({ at, halt }, i) => {
      const w = ways[at]!;
      // Pulls over as far as the street is wide enough to let others pass; in narrow ones it stands in the lane.
      const lane = w.edge.oneway ? fileOff(data.roads[w.edge.road]!, w.w) : clamp(w.w / 4, 0.5, 2.1);
      // One broad lane without marks: a row of parked cars stands along the kerb (KERBSIDE in world/kibris.ts).
      const parked = !!w.edge.oneway && w.w >= 7.5 && data.roads[w.edge.road]!.lanes === 1;
      return { x: halt.x, z: halt.z, way: at, wait: i % 3 === 0 ? 7.5 : 6, aside: clamp(w.w / 2 - lane - 1.25, 0, parked ? 0.4 : w.w >= LONG_STOP.wide ? 3.8 : 1.7) };
    });
    const track = trace(`t${9000 + li * 10}`, ways, data, net.degree, 'belediye', '#f2f3f1', stops);
    const all = timed(track, stops[0]!, 3, plan, li * 37);
    const first = all[0];
    if (!first) return;
    const count = all.length;
    all.forEach((l, k) => loops.push({ ...l, id: `t${9000 + li * 10 + k}`, line: li, fixed: true }));
    const path: number[] = [];
    for (let i = 0; i < first.x.length; i += 3) path.push(first.x[i]!, first.z[i]!);
    path.push(first.x[0]!, first.z[0]!);
    lines.push({
      name: l.name, color: l.color, path, minutes: Math.round(first.period / count / 60), count,
      stops: stops.map((s, i) => {
        const w = ways[s.way]!;
        const { x, z, dx, dz } = nearest(w.p, s.x, s.z);
        const off = w.w / 2 + 0.9;
        return { name: PLACES[keys[i]!][0], x: x - dz * off, z: z + dx * off, yaw: yawOf(dz, -dx) };
      }),
    });
  });
  return { loops, lines };
}

function nearest(p: number[], x: number, z: number): { x: number; z: number; dx: number; dz: number; d: number; s: number } {
  let best = { x: p[0]!, z: p[1]!, dx: 1, dz: 0, d: Infinity, s: 0 };
  let along = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const [ax, az] = [p[i]!, p[i + 1]!];
    const [dx, dz] = [p[i + 2]! - ax, p[i + 3]! - az];
    const l = Math.hypot(dx, dz);
    if (l < 1e-6) continue;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (l * l), 0, 1);
    const [qx, qz] = [ax + dx * t, az + dz * t];
    const d = Math.hypot(x - qx, z - qz);
    if (d < best.d) best = { x: qx, z: qz, dx: dx / l, dz: dz / l, d, s: along + l * t };
    along += l;
  }
  return best;
}
/** The place `s` metres from the beginning of a line. */
function metre(p: number[], s: number): { x: number; z: number } {
  for (let i = 0; i + 3 < p.length; i += 2) {
    const l = Math.hypot(p[i + 2]! - p[i]!, p[i + 3]! - p[i + 1]!);
    if (s <= l && l > 1e-6) return { x: p[i]! + ((p[i + 2]! - p[i]!) * s) / l, z: p[i + 1]! + ((p[i + 3]! - p[i + 1]!) * s) / l };
    s -= l;
  }
  return { x: p.at(-2)!, z: p.at(-1)! };
}
/** Ways that pass a stop, nearest first; at its post if there is one on their right-hand side. */
function halts(net: Net, data: WorldData, at: { x: number; z: number }, signs: readonly { x: number; z: number }[], street?: string): Halt[] {
  const near = signs.filter((s) => Math.hypot(s.x - at.x, s.z - at.z) < 110);
  const out: Halt[] = [];
  // Some last stops lie beyond the border of the game; there the line ends at the street that comes closest.
  let first = Infinity;
  const fits = (w: Way, way: number) => (!street || data.roads[w.edge.road]!.name === street) && net.next[w.from]!.includes(way) && w.edge.len >= 18 && !data.roads[w.edge.road]!.bridge && !/track|service|link/.test(w.cls);
  net.ways.forEach((w, way) => {
    if (fits(w, way)) first = Math.min(first, nearest(w.p, at.x, at.z).d);
  });
  const most = Math.max(90, first + 45);
  net.ways.forEach((w, way) => {
    if (!fits(w, way)) return;
    const q = nearest(w.p, at.x, at.z);
    if (q.d > most) return;
    // Where there is a post it is worth a few hundred metres: nobody waits in the middle of a street without one.
    let best: Halt = { way, x: q.x, z: q.z, d: q.d + (near.length ? 70 : 25) };
    for (const s of near) {
      const g = nearest(w.p, s.x, s.z);
      const right = (s.z - g.z) * g.dx - (s.x - g.x) * g.dz;
      if (right > 0.5 && g.d < w.w / 2 + 4 && g.s > 10 && g.s < w.edge.len - 8) {
        const d = Math.hypot(s.x - at.x, s.z - at.z);
        if (d < best.d) best = { way, x: g.x, z: g.z, d };
      }
    }
    // Not in the middle of a crossing, but where the street itself begins.
    const g = nearest(w.p, best.x, best.z);
    if (g.s < 8 || g.s > w.edge.len - 8) best = { way, ...metre(w.p, g.s < 8 ? Math.min(12, w.edge.len / 2) : Math.max(w.edge.len - 12, w.edge.len / 2)), d: best.d + 30 };
    out.push(best);
  });
  return out.sort((a, b) => a.d - b.d).slice(0, 6);
}
const named = (net: Net, data: WorldData, street: string) => net.ways.map((_, i) => i).filter((i) => data.roads[net.ways[i]!.edge.road]!.name === street && net.next[net.ways[i]!.from]!.includes(i));

/** Drives from stop to stop and back to the first, choosing at each the side that costs least. */
function around(net: Net, list: Halt[][], via?: { after: number; ways: number[] }, never?: Never): { ways: number[]; stops: { at: number; halt: Halt }[] } | null {
  if (list.some((l) => !l.length)) return null;
  const length = (r: number[]) => r.reduce((s, i) => s + net.ways[i]!.edge.len, 0);
  const link = (a: number, b: number, k: number): number[] | null => {
    if (via && k === via.after && via.ways.length) {
      // Enters the street where it is reached most easily and leaves it at its other end.
      let best: number[] | null = null;
      for (const w of [via.ways[0]!, via.ways[via.ways.length >> 1]!, via.ways.at(-1)!]) {
        const [p, q] = [way(net, a, w, never), way(net, w, b, never)];
        if (p && q && (!best || length(p) + length(q) < length(best))) best = [...p, w, ...q];
      }
      return best;
    }
    return way(net, a, b, never);
  };
  let best: { ways: number[]; stops: { at: number; halt: Halt }[]; cost: number } | null = null;
  for (const start of list[0]!.slice(0, 3)) {
    const ways = [start.way];
    const stops = [{ at: 0, halt: start }];
    let cost = start.d * 4;
    let ok = true;
    for (let i = 1; i <= list.length && ok; i++) {
      const last = i === list.length;
      let pick: { r: number[]; halt: Halt; c: number } | null = null;
      for (const halt of last ? [start] : list[i]!) {
        // Already on the street: nothing to drive.
        const r = halt.way === ways.at(-1) && !last ? [] : link(ways.at(-1)!, halt.way, i - 1);
        if (!r) continue;
        const c = length(r) + halt.d * 6;
        if (!pick || c < pick.c) pick = { r, halt, c };
      }
      if (!pick) ok = false;
      else {
        cost += pick.c;
        ways.push(...pick.r);
        if (!last) {
          if (pick.halt.way !== ways.at(-1)) ways.push(pick.halt.way);
          stops.push({ at: ways.length - 1, halt: pick.halt });
        }
      }
    }
    if (ok && (!best || cost < best.cost)) best = { ways, stops, cost };
  }
  return best;
}
