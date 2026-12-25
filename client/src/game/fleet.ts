import type { WorldData } from '@shared/world';
import { KINDS, type Kind } from '@shared/protocol';
import { along, clamp, inside, lengthOf, pick, random, yawOf } from './math';
import { paint } from './traffic';
import type { Border } from './border';
import { shapeOf } from './car';
import { FRIEND, FRIEND_WHITE, friendPlace } from './friend';
import { LOT, VAN, VAN_WHITE, minibusHome } from './lines';
import { SPECS } from './specs';
import type { Ground, Slot } from './worldApi';

export interface Home { id: string; kind: Kind; color: string; x: number; z: number; yaw: number }

/**
 * The parked cars everybody may take. The list follows from the world and a seed, so the server only needs to know the ones
 * somebody has moved.
 */
export async function buildFleet(data: WorldData, ground: Ground, border: Border, center: { x: number; z: number }, slots: Slot[] = [], tick: () => Promise<void> | undefined = () => undefined): Promise<Home[]> {
  const out: Home[] = [];
  /** Pieces of the cars placed so far: a bus is as long as three cars. */
  const taken = new Map<number, { x: number; z: number; r: number }[]>();
  const key = (x: number, z: number) => Math.floor(x / 12) * 65536 + Math.floor(z / 12);
  let n = 0;
  const lane = lanes(data);
  const put = (kind: Kind, color: string, x: number, z: number, yaw: number, gap = 0.4, sure = false) => {
    const id = `p${n++}`;
    if (!border.contains(x, z, 6)) return false;
    const { at, r } = shapeOf(SPECS[kind]);
    const parts = at.map((f) => ({ x: x - Math.sin(yaw) * f, z: z - Math.cos(yaw) * f, r }));
    const y = ground.groundAt(x, z);
    if (!sure) for (const p of parts) {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of taken.get(key(p.x + i * 12, p.z + j * 12)) ?? []) if (Math.hypot(o.x - p.x, o.z - p.z) < o.r + p.r + gap) return false;
      if (ground.collide(p.x, p.z, r + 0.05, y).hit) return false;
    }
    out.push({ id, kind, color, x, z, yaw });
    for (const p of parts) (taken.get(key(p.x, p.z)) ?? taken.set(key(p.x, p.z), []).get(key(p.x, p.z))!).push(p);
    return true;
  };

  const lots = data.areas.filter((a) => a.kind === 'parking').map((a) => a.p);
  // Village buses first: they need the most room. The world names their places; without them, side by side on their own yard.
  const small = KINDS.filter((k) => k !== 'otobus' && k !== 'belediye' && k !== VAN && k !== FRIEND);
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

  // One municipal minibus waits for its driver near Köprübaşı.
  {
    const at = minibusHome();
    let placed = false;
    for (const gap of [0.9, 0.2])
      for (const r of nearRoads(data, at.x, at.z, 130)) {
        const p = { x: 0, z: 0, dx: 0, dz: 0 };
        for (let d = 9, l = lengthOf(r.p); d < l - 9 && !placed; d += 2)
          for (const side of r.oneway ? [r.oneway] : [1, -1]) {
            along(r.p, d, p);
            const off = r.w / 2 + SPECS.belediye.width / 2 + 0.2;
            const [x, z] = [p.x - p.dz * off * side, p.z + p.dx * off * side];
            if (placed || Math.hypot(x - at.x, z - at.z) > 130 || lane(x, z, data.roads.indexOf(r))) continue;
            n = reserved + BUSES - 1;
            placed = put('belediye', '#f2f3f1', x, z, yawOf(p.dx * side, p.dz * side), gap);
          }
      }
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

  /** Is the ground there as high as the street beside it? Not down a bank, nor in the bed of the river. */
  const level = (x: number, z: number, p: { x: number; z: number }) => Math.abs(ground.groundAt(x, z) - ground.groundAt(p.x, p.z)) < 0.7;

  // One of each kind close to every place where players appear, always at the edge of a street, the nearest ones first.
  for (const [i, s] of places.entries()) {
    await tick();
    const rnd = random(900 + i);
    let k = 0;
    const next = (x: number, z: number, yaw: number) => {
      const kind = small[(k + i) % small.length]!;
      n = i * small.length + k;
      if (lane(x, z, -1) || lots.some((a) => inside(a, x, z)) || !put(kind, paint(rnd, kind), x, z, yaw, 2.4)) return;
      k++;
    };
    const p = { x: 0, z: 0, dx: 0, dz: 0 };
    for (const reach of [45, 110, 190]) for (const r of nearRoads(data, s.x, s.z, reach + 25)) {
      const len = lengthOf(r.p);
      const off = Math.max(r.w / 2 + 1.6, 2.6);
      for (let d = 8; d < len - 8 && k < small.length; d += 3.5) {
        along(r.p, d, p);
        const far = Math.hypot(p.x - s.x, p.z - s.z);
        const [x, z] = [p.x - p.dz * off, p.z + p.dx * off];
        if (far < reach && far > 4 && level(x, z, p)) next(x, z, yawOf(p.dx, p.dz));
      }
    }
  }
  n = reserved + BUSES;

  // The car parks themselves are filled by the world, with cars that only stand there.

  // Along the streets, half on the pavement as in every small town, but never in the way of the traffic.
  const p = { x: 0, z: 0, dx: 0, dz: 0 };
  for (const [i, r] of data.roads.entries()) {
    if (!r.car || r.bridge || /motorway|trunk|primary|link/.test(r.cls)) continue;
    await tick();
    const len = lengthOf(r.p);
    const rnd = random(20000 + i);
    for (let d = 14; d < len - 14; d += 6.3) {
      const go = rnd();
      const kind = parked(rnd);
      const color = paint(rnd, kind);
      const side = rnd() < 0.5 || r.oneway ? 1 : -1;
      along(r.p, d, p);
      const far = Math.hypot(p.x - center.x, p.z - center.z);
      if (go > (far < 450 ? 0.16 : far < 1100 ? 0.07 : 0.025) || out.length > 620) {
        n++;
        continue;
      }
      const off = clamp(r.w / 2 + 0.2, 2.6, 9);
      const x = p.x - p.dz * off * side;
      const z = p.z + p.dx * off * side;
      if (lane(x, z, i) || !level(x, z, p) || lots.some((a) => inside(a, x, z))) n++;
      else put(kind, color, x, z, yawOf(p.dx * side, p.dz * side));
    }
  }
  return out;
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

function nearRoads(data: WorldData, x: number, z: number, reach: number) {
  const p = { x: 0, z: 0, dx: 0, dz: 0 };
  return data.roads
    .filter((r) => r.car && !r.bridge && lengthOf(r.p) > 24)
    .map((r) => {
      let d = Infinity;
      for (let s = 0, l = lengthOf(r.p); s < l; s += 8) if (along(r.p, s, p) || true) d = Math.min(d, Math.hypot(p.x - x, p.z - z));
      return { r, d };
    })
    .filter((o) => o.d < reach)
    .sort((a, b) => a.d - b.d)
    .slice(0, 8)
    .map((o) => o.r);
}

/** Is a place on the carriageway of a street other than `self`? */
function lanes(data: WorldData): (x: number, z: number, self: number) => boolean {
  const grid = new Map<number, [number, number, number, number, number, number][]>();
  const S = 24;
  data.roads.forEach((r, i) => {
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
