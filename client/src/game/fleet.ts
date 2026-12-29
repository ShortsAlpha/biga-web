import type { Road, WorldData } from '@shared/world';
import { KINDS, type Kind } from '@shared/protocol';
import { along, clamp, inside, lengthOf, pick, random, yawOf } from './math';
import { paint, type Loop } from './traffic';
import { COACH_WHITE, LOT_COACHES, LOT_FREE, isCoach, standing, toExit } from './birlik';
import type { Border } from './border';
import { shapeOf } from './car';
import { FRIEND, FRIEND_WHITE, friendPlace } from './friend';
import { LOT, VAN, VAN_WHITE, minibusHome } from './lines';
import { wholeRoads } from '../world/yollar';
import { fields } from './quarter';
import { SPECS } from './specs';
import type { Ground, Slot, World } from './worldApi';

export interface Home { id: string; kind: Kind; color: string; x: number; z: number; yaw: number }

/**
 * The parked cars everybody may take. The list follows from the world and a seed, so the server only needs to know the ones
 * somebody has moved. They stand on the asphalt at the edge of streets without traffic (`way.loops`: where that drives) or in free bays, never on a
 * sidewalk; `way.fits` knows. A car whose own place is no good takes the nearest good one and keeps its id.
 */
export async function buildFleet(data: WorldData, ground: Ground, border: Border, center: { x: number; z: number }, slots: Slot[] = [], tick: () => Promise<void> | undefined = () => undefined, way: Partial<NonNullable<World['parking']>> & { loops?: Loop[] } = {}): Promise<Home[]> {
  const out: Home[] = [];
  /** Pieces of the cars placed so far: a bus is as long as three cars. */
  const taken = new Map<number, { x: number; z: number; r: number }[]>();
  const key = (x: number, z: number) => Math.floor(x / 12) * 65536 + Math.floor(z / 12);
  let n = 0;
  // By the whole streets: their places in the list are the seeds.
  const streets = wholeRoads(data.roads).list;
  await tick();
  const lane = lanes(streets);
  await tick();
  const field = fields(data);
  await tick();
  const driven = await swept(way.loops ?? [], tick);
  const put = (kind: Kind, color: string, x: number, z: number, yaw: number, gap = 0.4, sure = false, own?: string) => {
    const id = own ?? `p${n++}`;
    if (!border.contains(x, z, 6)) return false;
    const { at, r } = shapeOf(SPECS[kind]);
    const parts = at.map((f) => ({ x: x - Math.sin(yaw) * f, z: z - Math.cos(yaw) * f, r }));
    const y = ground.groundAt(x, z);
    if (!sure && way.fits && !way.fits(x, z, yaw, SPECS[kind].width / 2, SPECS[kind].length / 2)) return false;
    if (!sure) for (const p of parts) {
      if (toExit(p.x, p.z) < r + 2.4) return false;
      if (driven(p.x, p.z, r + BESIDE)) return false;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of taken.get(key(p.x + i * 12, p.z + j * 12)) ?? []) if (Math.hypot(o.x - p.x, o.z - p.z) < o.r + p.r + gap) return false;
      if (ground.collide(p.x, p.z, r + 0.05, y).hit) return false;
    }
    out.push({ id, kind, color, x, z, yaw });
    for (const p of parts) (taken.get(key(p.x, p.z)) ?? taken.set(key(p.x, p.z), []).get(key(p.x, p.z))!).push(p);
    return true;
  };

  // Village buses first: they need the most room. The world names their places; without them, side by side on their own yard.
  const small = KINDS.filter((k) => k !== 'otobus' && k !== 'belediye' && k !== VAN && k !== FRIEND && !isCoach(k));
  const lots = data.areas.filter((a) => a.kind === 'parking').map((a) => a.p);
  // Players appear at the spawns and on the squares with a name.
  const squares = data.areas.filter((a) => a.kind === 'plaza' && a.name).map(({ p }) => {
    const n = p.length / 2;
    return { x: p.reduce((s, v, i) => (i % 2 ? s : s + v / n), 0), z: p.reduce((s, v, i) => (i % 2 ? s + v / n : s), 0) };
  });
  const places = [...data.spawns, ...squares];
  const reserved = places.length * small.length;
  {
    const bus = 'otobus' as const;
    n = reserved;
    // White, as the real ones; the stripe follows from the id.
    const color = () => '#f1f1ec';
    const named = slots.filter((s) => s.kind === 'otobus').slice(0, BUSES);
    for (const s of named) put(bus, color(), s.x, s.z, s.yaw, 0, true);
    const yard = named.length ? undefined : data.areas.find((a) => /köy otobüs/i.test(a.name ?? ''));
    if (yard) {
      const { ux, uz, u0, u1, v0, v1, cx, cz } = frame(yard.p);
      const half = SPECS[bus].length / 2;
      let count = 0;
      for (let v = v0 + half + 1; v < v1 - half && count < 8; v += half * 2 + 7)
        for (let u = u0 + 2.2; u < u1 - 2 && count < 8; u += SPECS[bus].width + 1.1) {
          const x = cx + u * ux - v * uz;
          const z = cz + u * uz + v * ux;
          if (!inside(yard.p, x - uz * half, z + ux * half) || !inside(yard.p, x + uz * half, z - ux * half)) continue;
          n = reserved + count;
          if (put(bus, color(), x, z, yawOf(-uz, ux), 0.3)) count++;
        }
    }
  }

  /** Alandaki midibüsün çıkarken üstünden döndüğü yerler: oraya araç bırakılmaz. */
  const toTurn = (g: { x: number; z: number }) => LOT_FREE.some((q) => Math.hypot(g.x - q.x, g.z - q.z) < 1);
  // The midibuses of Biga Birlik; they have numbers of their own, so that all others keep theirs.
  for (const c of standing(data)) put(c.kind, COACH_WHITE, c.x, c.z, c.yaw, 0, true, c.id);
  for (const c of LOT_COACHES) {
    // Köy otobüslerinin alanında: kendi noktasına en yakın boş uzun yer.
    const from = (g: { x: number; z: number }) => Math.hypot(g.x - c.x, g.z - c.z);
    const bays = (way.gaps ?? []).filter((g) => g.hl > 3.5 && from(g) < 70 && !toTurn(g)).sort((a, b) => from(a) - from(b));
    const back = c.back ?? 0;
    for (const g of bays) if (put(c.kind, COACH_WHITE, g.x + Math.sin(g.yaw) * back, g.z + Math.cos(g.yaw) * back, g.yaw, 0.2, false, c.id)) break;
  }
  const coaches = out.filter((c) => isCoach(c.kind)).length;

  /** Is the ground there as high as the street beside it? Not down a bank, nor in the bed of the river. */
  const level = (x: number, z: number, p: { x: number; z: number }) => Math.abs(ground.groundAt(x, z) - ground.groundAt(p.x, p.z)) < 0.7;
  /** At the right-hand edge of a street, on one side only: the other one stays free to drive. */
  const p = { x: 0, z: 0, dx: 0, dz: 0 };
  const edge = (i: number, d: number, kind: Kind): Place | null => {
    const r = streets[i]!;
    const { width } = SPECS[kind];
    if (r.w < width + 2.9) return null;
    const side = r.oneway || (i % 2 ? 1 : -1);
    along(r.p, d, p);
    const off = r.w / 2 - width / 2 - 0.12;
    const [x, z] = [p.x - p.dz * off * side, p.z + p.dx * off * side];
    return lane(x, z, i) || !level(x, z, p) ? null : { x, z, yaw: yawOf(p.dx * side, p.dz * side) };
  };
  // Every place that may do, by squares: edges of streets nobody drives through, and free bays.
  const quiet = streets.map((r) => r.car && !r.bridge && !/motorway|trunk|primary|link|service|track/.test(r.cls));
  const spots = new Map<number, { x: number; z: number; at: (kind: Kind) => Place | null }[]>();
  const spot = (x: number, z: number, at: (kind: Kind) => Place | null) => {
    const k = key(x / 4, z / 4);
    (spots.get(k) ?? spots.set(k, []).get(k)!).push({ x, z, at });
  };
  for (const [i, r] of streets.entries()) {
    if (!quiet[i]) continue;
    await tick();
    for (let d = 9, len = lengthOf(r.p), k = 0; d < len - 9; d += 3.1) {
      if (++k % 8 === 0) await tick();
      const q = edge(i, d, 'motor');
      if (q && !driven(q.x, q.z, 1.2 + BESIDE)) spot(q.x, q.z, (kind) => edge(i, d, kind));
    }
  }
  for (const g of way.gaps ?? []) if (!toTurn(g)) spot(g.x, g.z, (kind) => (SPECS[kind].width / 2 + 0.05 < g.hw && SPECS[kind].length / 2 - 0.1 < g.hl ? g : null));
  /** The nearest good place, not closer than `from`. */
  const near = async (kind: Kind, color: string, x: number, z: number, reach: number, from = 0, gap = 0.6): Promise<boolean> => {
    const id = n;
    const list: { d: number; x: number; z: number; at: (kind: Kind) => Place | null }[] = [];
    const m = Math.ceil(reach / 48);
    for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) for (const o of spots.get(key(x / 4 + i * 12, z / 4 + j * 12)) ?? []) {
      const d = Math.hypot(o.x - x, o.z - z);
      if (d >= from && d < reach) list.push({ d, at: o.at, x: o.x, z: o.z });
    }
    for (const o of list.sort((a, b) => a.d - b.d)) {
      await tick();
      if (kind === 'traktor' && !field(o.x, o.z)) continue;
      const q = o.at(kind);
      n = id;
      if (q && (kind !== 'traktor' || field(q.x, q.z)) && put(kind, color, q.x, q.z, q.yaw, gap)) return true;
    }
    n = id + 1;
    return false;
  };

  // One municipal minibus waits for its driver near Köprübaşı.
  {
    const at = minibusHome();
    n = reserved + BUSES - 1;
    // Where the street is wide enough for its stop, exactly there; the lines pull in behind it.
    const wide = data.roads.some((r) => r.car && r.w >= 10 && r.name === 'İnönü Caddesi' && r.p.some((x, i) => i % 2 === 0 && Math.hypot(x - at.x, r.p[i + 1]! - at.z) < 12));
    if (!wide || !put('belediye', '#f2f3f1', at.x, at.z, at.yaw, 0, true)) await near('belediye', '#f2f3f1', at.x, at.z, 420);
  }
  // One delivery van of İkikapılı on the empty lot: where the world keeps a place, else wherever there is room.
  const kept = slots.find((s) => s.kind === VAN);
  if (kept) {
    n = reserved + BUSES - 2;
    put(VAN, VAN_WHITE, kept.x, kept.z, kept.yaw, 0, true);
  } else for (let q = 0, placed = false; q < 500 && !placed; q++) {
    const [a, d] = [q * 2.4, Math.sqrt(q) * 0.7];
    const [x, z] = [LOT.x + Math.cos(a) * d, LOT.z + Math.sin(a) * d];
    for (let k = 0; k < 4 && !placed; k++) {
      n = reserved + BUSES - 2;
      if (!lane(x, z, -1)) placed = put(VAN, VAN_WHITE, x, z, (k * Math.PI) / 4, 0.8);
    }
  }

  // The friend's car, in front of the shops.
  const car = friendPlace(data);
  if (car) {
    n = reserved + BUSES - 3;
    put(FRIEND, FRIEND_WHITE, car.x, car.z, car.yaw, 0, true);
  }

  // One of each kind close to every place where players appear, the nearest ones first.
  for (const [i, s] of places.entries()) {
    await tick();
    const rnd = random(900 + i);
    for (const [k] of small.entries()) {
      let kind: Kind = small[(k + i) % small.length]!;
      n = i * small.length + k;
      const color = paint(rnd, kind);
      if (kind === 'traktor' && !field(s.x, s.z)) kind = 'pikap';
      await near(kind, color, s.x, s.z, 260, 5, 1);
    }
  }
  n = reserved + BUSES;

  /** Would a car have found room here in that old reckoning? */
  const once = new Map<number, { x: number; z: number; r: number }[]>();
  const counted = (kind: Kind, x: number, z: number, yaw: number) => {
    if (!border.contains(x, z, 6)) return false;
    const { at, r } = shapeOf(SPECS[kind]);
    const y = ground.groundAt(x, z);
    const parts = at.map((f) => ({ x: x - Math.sin(yaw) * f, z: z - Math.cos(yaw) * f, r }));
    for (const q of parts) {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of once.get(key(q.x + i * 12, q.z + j * 12)) ?? []) if (Math.hypot(o.x - q.x, o.z - q.z) < o.r + q.r + 0.4) return false;
      if (ground.collide(q.x, q.z, r + 0.05, y).hit) return false;
    }
    for (const q of parts) (once.get(key(q.x, q.z)) ?? once.set(key(q.x, q.z), []).get(key(q.x, q.z))!).push(q);
    return true;
  };

  // The car parks themselves are filled by the world, with cars that only stand there.

  // Along the streets, never in the way of the traffic. One that finds no place is left out; no other takes its number.
  let homeless = 0;
  for (const [i, r] of streets.entries()) {
    if (!r.car || r.bridge || /motorway|trunk|primary|link/.test(r.cls)) continue;
    await tick();
    const len = lengthOf(r.p);
    const rnd = random(20000 + i);
    for (let d = 14; d < len - 14; d += 6.3) {
      const go = rnd();
      let kind: Kind = parked(rnd);
      const color = paint(rnd, kind);
      const coin = rnd() < 0.5;
      const side = r.oneway || (coin ? 1 : -1);
      along(r.p, d, p);
      // A tractor stands where there is work for one; elsewhere a pickup, in the same red.
      if (kind === 'traktor' && !field(p.x, p.z)) kind = 'pikap';
      const far = Math.hypot(p.x - center.x, p.z - center.z);
      if (go > (far < 450 ? 0.16 : far < 1100 ? 0.07 : 0.025) || out.length - coaches + homeless > 620) {
        n++;
        continue;
      }
      // Which places count was settled when cars still stood half on the sidewalk; it stays so, because the numbers of the cars follow from it.
      await tick();
      const off = clamp(r.w / 2 + 0.2, 2.6, 9);
      const [x, z] = [p.x - p.dz * off * side, p.z + p.dx * off * side];
      const id = n;
      if (lane(x, z, i) || !level(x, z, p) || lots.some((a) => inside(a, x, z)) || !counted(kind, x, z, yawOf(p.dx * side, p.dz * side))) {
        n++;
        continue;
      }
      let q = quiet[i] ? edge(i, d, kind) : null;
      // What counts is where it stands in the end: the edge may be close to a main road when the middle of the street is not.
      if (kind === 'traktor' && q && !field(q.x, q.z)) (kind = 'pikap'), (q = edge(i, d, kind));
      if (q && put(kind, color, q.x, q.z, q.yaw)) continue;
      n = id;
      if (!(await near(kind, color, x, z, 300))) homeless++;
    }
  }
  return out;
}

interface Place { x: number; z: number; yaw: number }
/** Half a bus and some air: so far from the line of the traffic nothing is parked. */
const BESIDE = 1.35;
/** Does traffic drive past closer than `m`? */
async function swept(loops: Loop[], tick: () => Promise<void> | undefined): Promise<(x: number, z: number, m: number) => boolean> {
  const S = 4;
  const grid = new Map<number, number[]>();
  const seen = new Set<number>();
  for (const l of loops) for (let i = 1; i < l.x.length; i++) {
    if (i % 250 === 1) await tick();
    const [ax, az, bx, bz] = [l.x[i - 1]!, l.z[i - 1]!, l.x[i]!, l.z[i]!];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az)));
    for (let k = 0; k < steps; k++) {
      const [x, z] = [ax + ((bx - ax) * k) / steps, az + ((bz - az) * k) / steps];
      // Many take the same way: one point for each half metre is enough.
      const at = Math.round(x * 2) * 65536 + Math.round(z * 2);
      if (seen.has(at)) continue;
      seen.add(at);
      const c = Math.floor(x / S) * 65536 + Math.floor(z / S);
      (grid.get(c) ?? grid.set(c, []).get(c)!).push(x, z);
    }
  }
  return (x, z, m) => {
    const n = Math.ceil(m / S);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
      const list = grid.get((Math.floor(x / S) + i) * 65536 + Math.floor(z / S) + j);
      if (list) for (let k = 0; k < list.length; k += 2) if (Math.hypot(list[k]! - x, list[k + 1]! - z) < m) return true;
    }
    return false;
  };
}
/** Room for ids of buses; their number may differ between worlds without moving the other ids. */
const BUSES = 24;

/** Coordinates along (u) and across (v) the longest side of an outline, measured from its first corner. */
function frame(p: number[]) {
  let best = 0;
  let ux = 1;
  let uz = 0;
  for (let k = 0; k < p.length; k += 2) {
    const j = (k + 2) % p.length;
    const dx = p[j]! - p[k]!;
    const dz = p[j + 1]! - p[k + 1]!;
    const l = Math.hypot(dx, dz);
    if (l > best) (best = l), (ux = dx / l), (uz = dz / l);
  }
  const cx = p[0]!;
  const cz = p[1]!;
  let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let k = 0; k < p.length; k += 2) {
    const x = p[k]! - cx;
    const z = p[k + 1]! - cz;
    const u = x * ux + z * uz;
    const v = -x * uz + z * ux;
    (u0 = Math.min(u0, u)), (u1 = Math.max(u1, u)), (v0 = Math.min(v0, v)), (v1 = Math.max(v1, v));
  }
  return { ux, uz, u0, u1, v0, v1, cx, cz };
}

const parked = (rnd: () => number) => pick(rnd, ['hatchback', 'hatchback', 'hatchback', 'sedan', 'sedan', 'sedan', 'suv', 'ticari', 'ticari', 'eski', 'eski', 'pikap', 'motor', 'traktor', 'minibus'] as const);

/** Is a place on the carriageway of a street other than `self`? */
function lanes(streets: readonly Road[]): (x: number, z: number, self: number) => boolean {
  const grid = new Map<number, [number, number, number, number, number, number][]>();
  const S = 24;
  streets.forEach((r, i) => {
    if (!r.car) return;
    for (let k = 0; k + 3 < r.p.length; k += 2) {
      const [ax, az, bx, bz] = [r.p[k]!, r.p[k + 1]!, r.p[k + 2]!, r.p[k + 3]!];
      const keys = new Set<number>();
      const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 10) + 1;
      for (let s = 0; s <= steps; s++) {
        const cx = Math.floor((ax + ((bx - ax) * s) / steps) / S);
        const cz = Math.floor((az + ((bz - az) * s) / steps) / S);
        for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) keys.add((cx + u) * 65536 + cz + v);
      }
      for (const q of keys) (grid.get(q) ?? grid.set(q, []).get(q)!).push([ax, az, bx, bz, r.w / 2 + 1.4, i]);
    }
  });
  return (x, z, self) =>
    (grid.get(Math.floor(x / S) * 65536 + Math.floor(z / S)) ?? []).some(([ax, az, bx, bz, w, i]) => {
      if (i === self) return false;
      const dx = bx - ax;
      const dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      return Math.hypot(x - ax - dx * t, z - az - dz * t) < w;
    });
}
