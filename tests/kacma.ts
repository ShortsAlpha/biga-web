import { readFileSync } from 'node:fs';
import type { WorldData } from '@shared/world';
import { bodies } from '../client/src/world/bodies';
import { Collision } from '../client/src/world/collision';
import { kerbLine } from '../client/src/world/kerbline';
import { buildLayout, CARS, STRIDE, TREE_STRIDE } from '../client/src/world/layout';
import { Surface } from '../client/src/world/surface';
import { OPEN } from '../client/src/world/interiors/open';
import { OPEN_STANDS } from '../client/src/world/stadyum';
import { Approach, type Kerb, type Threat } from '../client/src/game/approach';
import { Border, heart, playArea } from '../client/src/game/border';
import { makeCar, shapeOf, stepCar } from '../client/src/game/car';
import { clamp, random, wrap, yawOf } from '../client/src/game/math';
import { Plan } from '../client/src/game/npc/ground';
import { share } from '../client/src/game/npc/hours';
import { onRoute } from '../client/src/game/npc/routes';
import { arrange, whereAt, type Person, type Scene, type Where } from '../client/src/game/npc/place';
import { buildPeople, strollerAt, type Stroller } from '../client/src/game/people';
import { sidestep, walls, type Step } from '../client/src/game/sidestep';
import { SPECS } from '../client/src/game/specs';

/** Cars drive through the real town past everybody who is there, and it is counted what the people do. Used by kacma.test.ts. */
const MAP = 'client/public/world/';
export const FPS = 60;
export const SEDAN = SPECS.sedan;

type Around = { kerb: Kerb; ahead: (t: number, out: { x: number; z: number }) => void; others: (x: number, z: number) => { x: number; z: number }[] };
/** Somebody's decision for one frame; so that an older version can be measured as well. */
export type Decide = (s: Step | null, x: number, z: number, vx: number, vz: number, dt: number, car: Threat, blocked: (x: number, z: number) => boolean, around: Around) => Step | null;
export const NEW: Decide = (s, x, z, vx, vz, dt, car, blocked, around) => sidestep(s, x, z, vx, vz, dt, [car], blocked, around);

export interface Town { data: WorldData; surface: Surface; solid: Collision; kerb: Kerb; floor: (x: number, z: number) => number; wall: (x: number, z: number) => boolean; strollers: Stroller[]; scene: Scene }
export async function town(): Promise<Town> {
  const data = JSON.parse(readFileSync(MAP + 'world.json', 'utf8')) as WorldData;
  const file = readFileSync(MAP + data.terrain.file);
  const surface = new Surface(data, new Int16Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer));
  const floor = (x: number, z: number) => surface.groundAt(x, z, surface.h(x, z) + 0.4);
  const solid = new Collision(surface);
  for (const q of bodies(data.buildings, [], floor, (id) => id in OPEN || OPEN_STANDS.includes(id))) solid.poly(...q);
  const layout = buildLayout(surface);
  for (const [k, it] of Object.entries(layout.items))
    for (let i = 0; i < it.length; i += STRIDE) {
      const [x, y, z, yaw] = [it[i]!, it[i + 1]!, it[i + 2]!, it[i + 3]!];
      if (k === 'saz') continue;
      if (k === 'midibus' || k === 'minibus') solid.box(x, z, yaw, 1.05, k === 'midibus' ? 3.6 : 2.9, y - 0.5, y + 2.6);
      else if (CARS.includes(k as never)) solid.box(x, z, yaw, 0.9, 2.2, y - 0.5, y + 1.45);
      else if (k === 'bank') solid.box(x, z, yaw, 0.85, 0.28, y - 0.5, y + 0.85);
      else if (k === 'cit' || k === 'parmaklik') solid.box(x, z, yaw, 0.75, k === 'cit' ? 0.28 : 0.04, y - 0.5, y + 0.7);
      else if (k === 'saksi') solid.box(x, z, yaw, 0.47, 0.47, y - 0.5, y + 0.8);
      else if (k !== 'kemer') solid.post(x, z, k === 'cop' ? 0.2 : 0.1, y - 0.5, y + 2);
    }
  for (let k = 0, t = layout.trees; k < t.length; k += TREE_STRIDE) solid.post(t[k + 1]!, t[k + 3]!, 0.07 + t[k + 4]! * 0.018, t[k + 2]! - 1, t[k + 2]! + 3);
  const collide = (x: number, z: number, r: number, y: number) => solid.collide(x, z, r, y);
  const { strollers } = await buildPeople(data, { groundAt: surface.groundAt.bind(surface), collide }, new Border(playArea(data)), heart(data), () => undefined);
  const scene: Scene = { people: [], things: [] };
  const slots = Array.from({ length: layout.slots.length / 3 }, (_, i) => ({ x: layout.slots[i * 3]!, z: layout.slots[i * 3 + 1]!, yaw: layout.slots[i * 3 + 2]! }));
  for (const _ of arrange({ data, plan: new Plan(data, collide, floor), slots, fittings: [], ...(process.env.SIVILSIZ ? {} : { road: kerbLine(surface) }) }, scene)) void _;
  // The people of the streets as they are together at five in the afternoon, when it is fullest: pupils of the morning and those who come from the noon prayer never meet.
  scene.people = scene.people.filter((p) => p.kind !== 'sivil' || share(p.curve, 17) > p.rank);
  return { data, surface, solid, kerb: kerbLine(surface), floor, wall: (x, z) => solid.collide(x, z, 0.25, floor(x, z)).hit, strollers, scene };
}

export interface Path { x: number; z: number; yaw: number }
/** A car on its way, frame by frame, and whether some of it is beside the carriageway. */
export interface Ride { at: (Path & { vx: number; vz: number; off: boolean })[]; street: string }

/** Middle of a lane along a line: every half metre, corners rounded. `side`: metres to the right of the line. */
export function lane(p: number[], side: number): Path[] {
  const pts: { x: number; z: number }[] = [];
  for (let i = 0; i + 3 < p.length; i += 2) {
    const l = Math.hypot(p[i + 2]! - p[i]!, p[i + 3]! - p[i + 1]!);
    for (let s = 0; s < l; s += 0.5) pts.push({ x: p[i]! + ((p[i + 2]! - p[i]!) * s) / l, z: p[i + 1]! + ((p[i + 3]! - p[i + 1]!) * s) / l });
  }
  const soft = pts.map((_, i) => {
    let [x, z, n] = [0, 0, 0];
    for (let k = -9; k <= 9; k++) {
      const q = pts[clamp(i + k, 0, pts.length - 1)]!;
      (x += q.x), (z += q.z), n++;
    }
    return { x: x / n, z: z / n };
  });
  return soft.map((q, i) => {
    const [a, b] = [soft[Math.max(0, i - 1)]!, soft[Math.min(soft.length - 1, i + 1)]!];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const [dx, dz] = [(b.x - a.x) / l, (b.z - a.z) / l];
    return { x: q.x - dz * side, z: q.z + dx * side, yaw: yawOf(dx, dz) };
  });
}
const corners = (T: Town, x: number, z: number, yaw: number) => {
  let k = -Infinity;
  const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
  for (const f of [-1, 0, 1]) for (const g of [-1, 1]) k = Math.max(k, T.kerb(x + (fx * f * SEDAN.length) / 2 - (fz * g * SEDAN.width) / 2, z + (fz * f * SEDAN.length) / 2 + (fx * g * SEDAN.width) / 2));
  return k;
};
/** What the tyres hold in a bend. */
const pace = (path: Path[], i: number, v: number) => {
  // The street ends there, and with it the ride: as slow as one comes to a junction.
  let most = Math.min(v, Math.sqrt(16 + 2 * 3.5 * Math.max(0, path.length - 14 - i) * 0.5));
  for (let k = i; k < Math.min(path.length - 6, i + 60); k += 3) {
    const turn = Math.abs(wrap(path[k + 5]!.yaw - path[k]!.yaw)) / 2.5;
    most = Math.min(most, Math.sqrt(5 / Math.max(1e-3, turn) + 2 * 4 * (k - i) * 0.5));
  }
  return most;
};
/** Exactly along a path, swaying from side to side by `sway` metres. */
export function glide(T: Town, street: string, path: Path[], v: number, sway = 0): Ride {
  const at: Ride['at'] = [];
  let s = 0;
  let old: Path | null = null;
  for (let f = 0; ; f++) {
    const i = Math.floor(s * 2);
    if (i + 2 >= path.length) break;
    const u = s * 2 - i;
    const [a, b] = [path[i]!, path[i + 1]!];
    const off = sway * Math.sin((f / FPS) * 2.4) + sway * 0.12 * Math.sin((f / FPS) * 4.7); // up to 3 m/s² sideways, 1.2 m/s towards the kerb
    const x = a.x + (b.x - a.x) * u + Math.cos(a.yaw) * off;
    const z = a.z + (b.z - a.z) * u - Math.sin(a.yaw) * off;
    if (old) {
      const [vx, vz] = [(x - old.x) * FPS, (z - old.z) * FPS];
      const yaw = yawOf(vx, vz);
      at.push({ x, z, yaw, vx, vz, off: corners(T, x, z, yaw) > 0 });
    }
    old = { x, z, yaw: a.yaw };
    s += pace(path, i, v) / FPS;
  }
  return { at, street };
}
/** Driven with the arrow keys: a key is down or it is not, and the eye follows a point ahead. */
export function drive(T: Town, street: string, path: Path[], v: number): Ride {
  const c = makeCar(SEDAN, path[0]!.x, T.floor(path[0]!.x, path[0]!.z), path[0]!.z, path[0]!.yaw);
  c.vx = -Math.sin(c.yaw) * v * 0.6;
  c.vz = -Math.cos(c.yaw) * v * 0.6;
  const ground = { collide: (x: number, z: number) => ({ x, z, hit: false, nx: 0, nz: 0 }), groundAt: () => c.y };
  const at: Ride['at'] = [];
  let i = 0;
  let key = 0;
  let held = 0;
  for (let f = 0; f < 60 * FPS; f++) {
    while (i + 1 < path.length && Math.hypot(path[i + 1]!.x - c.x, path[i + 1]!.z - c.z) <= Math.hypot(path[i]!.x - c.x, path[i]!.z - c.z)) i++;
    if (i + 12 >= path.length) break;
    const speed = Math.hypot(c.vx, c.vz);
    const q = path[Math.min(path.length - 1, i + Math.round(8 + speed * 1.3))]!;
    const miss = wrap(yawOf(q.x - c.x, q.z - c.z) - c.yaw) - c.w * 0.12;
    if ((held -= 1 / FPS) <= 0) {
      const want = Math.abs(miss) > (key ? 0.012 : 0.03) ? Math.sign(miss) : 0;
      if (want !== key) (key = want), (held = 0.07);
    }
    const top = pace(path, i, v);
    for (let k = 0; k < 2; k++) stepCar(c, { throttle: speed < top ? 1 : speed > top + 1 ? -1 : 0, steer: key, hand: false }, ground as never);
    at.push({ x: c.x, z: c.z, yaw: c.yaw, vx: c.vx, vz: c.vz, off: corners(T, c.x, c.z, c.yaw) > 0 });
  }
  return { at, street };
}

/** Somebody: where he would be at a time, and what the car makes of it. */
export interface Human { way: (t: number, out: Where) => void; step: Step | null; out: { x: number; z: number }; walls: boolean; /** Sits or stands; the shops' people do not count walls of their own furniture. */ kind: string }
const place = (): Where => ({ x: 0, z: 0, yaw: 0, clip: 'dur', walk: false, away: false }) as Where;
export function townsfolk(T: Town, path: { x: number; z: number }[], seconds: number, extra = true): Human[] {
  const out: Human[] = [];
  const cells = new Set(path.map((p) => `${Math.round(p.x / 16)},${Math.round(p.z / 16)}`));
  const near = (x: number, z: number) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (cells.has(`${Math.round(x / 16) + i},${Math.round(z / 16) + j}`)) return true; return false; };
  const add = (kind: string, way: Human['way']) => out.push({ way, step: null, out: { x: 0, z: 0 }, walls: true, kind });
  const f = { x: 0, z: 0, yaw: 0, v: 0 };
  for (const s of T.strollers) {
    let is = false;
    for (let t = 0; t < 40 && !is; t += 8) is = near(strollerAt(s, seconds + t, f).x, f.z);
    if (is) add('yaya', (t, o) => { const q = strollerAt(s, seconds + t, f); (o.x = q.x), (o.z = q.z), (o.yaw = q.yaw), (o.walk = q.v > 0), ((o as { v?: number }).v = q.v); });
  }
  const at = place();
  const passes = (p: Person) => { for (let t = 0; t < 16; t += 4) if ((whereAt(p, seconds + t, at), near(at.x, at.z))) return true; return false; };
  for (const p of T.scene.people as Person[]) if (p.walk ? passes(p) : near(p.x, p.z)) add(p.sit ? 'oturan' : p.kind, (t, o) => { whereAt(p, seconds + t, o); (o as { v?: number }).v = o.walk ? (p.walk?.v ?? 1.05) : 0; });
  if (!extra) return out;
  // And, so that every metre of the kerb is watched, one more every few metres: close to it, in the middle and at the wall.
  const rnd = random(path.length);
  for (let i = 8; i + 8 < path.length; i += 7) {
    const [a, b] = [path[i]!, path[i + 1]!];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const [dx, dz] = [(b.x - a.x) / l, (b.z - a.z) / l];
    for (const g of [-1, 1]) {
      const want = [0.3, 0.7, 1.2, 1.9][Math.floor(rnd() * 4)]!;
      let r = 0;
      while (r < 14 && T.kerb(a.x - dz * g * r, a.z + dx * g * r) < want) r += 0.1;
      const [x, z] = [a.x - dz * g * r, a.z + dx * g * r];
      if (r >= 14 || T.wall(x, z)) continue;
      const v = rnd() < 0.5 ? 0 : (rnd() < 0.5 ? -1 : 1) * (1 + rnd() * 0.5);
      // Walks to and fro beside the kerb, as far as that is free.
      let far = 0;
      for (; v && far < 5; far += 0.5) if (T.kerb(x + dx * Math.sign(v) * (far + 0.5), z + dz * Math.sign(v) * (far + 0.5)) < 0.2 || T.wall(x + dx * Math.sign(v) * (far + 0.5), z + dz * Math.sign(v) * (far + 0.5))) break;
      const lap = far / Math.abs(v || 1);
      const start = rnd() * lap * 2;
      add('dizili', (t, o) => {
        const u = lap > 0.5 ? (t + start) % (2 * lap) : 0;
        const go = v && lap > 0.5 ? (u < lap ? u : 2 * lap - u) * v : 0;
        const w = lap > 0.5 ? (u < lap ? v : -v) : 0;
        (o.x = x + dx * go), (o.z = z + dz * go), (o.yaw = yawOf(dx * Math.sign(w || 1), dz * Math.sign(w || 1))), (o.walk = w !== 0), (o.away = false);
        (o as { v?: number }).v = Math.abs(w);
      });
    }
  }
  return out;
}

export interface Count { people: number; /** Beside the carriageway, and left their way. */ left: number; ran: number; /** From beside it onto it. */ onto: number; /** Beside the carriageway and in the way of a car that has left it: knocked down if he stayed on his own way. */ due: number; /** Knocked down. */ hit: number; /** Of those in its way: reached sooner after it left the carriageway than anybody can start. */ soon: number; inWall: number; inOther: number; /** Most changes of direction of anybody. */ turns: number; crossing: number; crossingHit: number; crossingMoved: number; jumps: number; who: string[]; /** Everything that should not happen, for a closer look. */ bad: string[]; ms: number }
export const none = (): Count => ({ people: 0, left: 0, ran: 0, onto: 0, due: 0, hit: 0, soon: 0, inWall: 0, inOther: 0, turns: 0, crossing: 0, crossingHit: 0, crossingMoved: 0, jumps: 0, who: [], bad: [], ms: 0 });
export const plus = (a: Count, b: Count): Count => ({ ...(Object.fromEntries((Object.keys(a) as (keyof Count)[]).map((k) => [k, k === 'turns' ? Math.max(a.turns, b.turns) : k === 'who' || k === 'bad' ? [...a[k], ...b[k]] : (a[k] as number) + (b[k] as number)])) as unknown as Count) });

/** Seconds from the kerb within which nobody gets going. */
const START = 0.7;
/** One car goes by. `stays`: only counts what happens while it has been on the carriageway for the last and the next second and a half. */
export function pass(T: Town, ride: Ride, folk: Human[], decide: Decide, stays: boolean): Count {
  const c = none();
  const approach = new Approach();
  const { at } = ride;
  const strays = (f: number) => { for (let k = Math.max(0, f - 90); k <= Math.min(at.length - 1, f + 90); k += 3) if (at[k]!.off) return true; return false; };
  /** Since when the car is beside the carriageway. */
  let out = Infinity;
  const tell = (what: string, f: number, h: Human) => {
    const s = h.step;
    c.bad.push(`${what} ${ride.street} ${h.kind} ${h.out.x.toFixed(1)},${h.out.z.toFixed(1)} kaldırım ${T.kerb(h.out.x, h.out.z).toFixed(2)} kare ${f} (araç ${out === Infinity ? 'yolda' : `${((f - out) / FPS).toFixed(2)} sn'dir kaldırımda`}) hız ${w.v.toFixed(1)}${s ? ` gitti ${Math.hypot(s.x, s.z).toFixed(2)} yön ${s.nx.toFixed(2)},${s.nz.toFixed(2)} ${s.o.toFixed(2)}/${s.want.toFixed(2)} tempo ${s.pace} kaldı ${s.hold.toFixed(2)} dönüş ${s.turns}` : ' kıpırdamadı'}`);
  };
  const w = place() as Where & { v: number };
  const w2 = place() as Where & { v: number };
  const met = folk.map(() => ({ seen: false, left: false, ran: false, onto: false, due: false, hit: false, soon: false, wall: false, other: false, cross: false, crossMoved: false, turns: 0, idle: 0, /** Whether he crosses a carriageway just now; not known yet. */ ways: -1, dx: 0, dz: 0, was: null as { x: number; z: number } | null }));
  const id = {};
  const until = at.length + 4 * FPS;
  for (let f = 0; f < until; f++) {
    const p = at[Math.min(f, at.length - 1)]!;
    const gone = f >= at.length;
    if (p.off) out = Math.min(out, f);
    const car = approach.of(id, p.x, p.z, p.yaw, p.vx, p.vz, SEDAN.width, SEDAN.length, 1 / FPS);
    const [ux, uz] = [-Math.sin(p.yaw), -Math.cos(p.yaw)];
    for (let i = 0; i < folk.length; i++) {
      const h = folk[i]!;
      const m = met[i]!;
      if (f < m.idle) continue;
      h.way(f / FPS, w);
      // Far away nothing can happen for a while.
      if (!h.step && Math.hypot(w.x - p.x, w.z - p.z) > 62) m.idle = f + 25;
      if (w.away || (Math.hypot(w.x - p.x, w.z - p.z) > 50 && !h.step)) {
        m.was = null;
        continue;
      }
      if (gone) car.x = 1e6;
      const [vx, vz] = [-Math.sin(w.yaw) * w.v, -Math.cos(w.yaw) * w.v];
      let floor = NaN;
      const y = () => (Number.isNaN(floor) ? (floor = T.floor(w.x, w.z)) : floor);
      const t0 = performance.now();
      h.step = decide(h.step, w.x, w.z, vx, vz, 1 / FPS, car, walls(w.x, w.z, (x, z) => T.solid.collide(x, z, 0.25, y())), {
        kerb: T.kerb,
        ahead: (t, o) => { h.way(f / FPS + t, w2); (o.x = w2.x), (o.z = w2.z); },
        others: (x, z) => {
          const o: { x: number; z: number }[] = [];
          for (const q of folk) if (q !== h && Math.abs(q.out.x - x) < 5 && Math.abs(q.out.z - z) < 5) o.push(q.out, ...(q.step ? [{ x: q.out.x - q.step.x + q.step.lx + q.step.nx * q.step.want, z: q.out.z - q.step.z + q.step.lz + q.step.nz * q.step.want }] : []));
          return o;
        },
      });
      c.ms += performance.now() - t0;
      const s = h.step;
      const [x, z] = [w.x + (s?.x ?? 0), w.z + (s?.z ?? 0)];
      // The way itself has corners; what is asked is whether making way makes any.
      const off = s ? { x: s.x, z: s.z } : { x: 0, z: 0 };
      if (m.was && Math.hypot(off.x - m.was.x, off.z - m.was.z) > (5.4 + w.v) / FPS) c.jumps++;
      // The way he makes room, seen from his own: another direction is another decision.
      if (s && s.hold > 0 && Math.abs(s.s) > 0.3) {
        if ((m.dx || m.dz) && m.dx * s.nx + m.dz * s.nz < 0.5) m.turns++, tell('döndü', f, h);
        (m.dx = s.nx), (m.dz = s.nz);
      } else if (!s || s.hold <= 0) m.dx = m.dz = 0;
      m.was = off;
      h.out.x = x;
      h.out.z = z;
      if (Math.hypot(w.x - p.x, w.z - p.z) > 45) continue;
      m.seen = true;
      // Ten times a second is often enough to know whether his way leads over the carriageway, and this is most of the work.
      if (f % 6 === i % 6 || m.ways < 0) {
        const beside = T.kerb(w.x, w.z) > 0;
        let crosses = !beside;
        if (beside && w.v) for (let t = 0.3; t <= 2.7 && !crosses; t += 0.3) h.way(f / FPS + t, w2), (crosses = T.kerb(w2.x, w2.z) < 0);
        m.ways = +crosses;
      }
      const crosses = m.ways > 0;
      if (!gone) {
        const touched = (x: number, z: number) => {
          const [dx, dz] = [x - p.x, z - p.z];
          const [a, b] = [Math.abs(dx * ux + dz * uz), Math.abs(-dx * uz + dz * ux)];
          return Math.hypot(Math.max(0, a - SEDAN.length / 2), Math.max(0, b - SEDAN.width / 2)) < 0.12;
        };
        if (!m.due && touched(w.x, w.z)) m.due = true;
        if (touched(x, z)) {
          if (!m.hit) tell('çarptı', f, h), (m.soon = (f - out) / FPS < START);
          (m.hit = true), (m.cross ||= crosses);
        }
      }
      if (crosses) {
        m.cross = true;
        if (Math.hypot(off.x, off.z) > 0.05) m.crossMoved = true;
        continue;
      }
      if (!s || m.cross) continue;
      const moved = Math.hypot(s.x, s.z);
      if (stays && !m.left && strays(f)) {
        if (moved > 0.02) m.cross = true; // the car had left the road: not what is asked here
        continue;
      }
      if (moved > 0.05 && !m.left) {
        m.left = true;
        if (c.who.length < 6) c.who.push(`${ride.street} kare ${f}: ${h.kind} ${w.x.toFixed(1)},${w.z.toFixed(1)} kaldırım ${T.kerb(w.x, w.z).toFixed(2)} araca ${Math.hypot(w.x - p.x, w.z - p.z).toFixed(0)} m`);
      }
      if (s.car) m.ran = true;
      if (moved > 0.05 && T.kerb(x, z) < 0) {
        if (!m.onto) tell('yola', f, h);
        m.onto = true;
      }
      // Some ways brush past a wall as it is: so do walls() in sidestep.ts, by three centimetres.
      const deep = (x: number, z: number) => { const q = T.solid.collide(x, z, 0.2, y()); return q.hit ? Math.hypot(q.x - x, q.z - z) : 0; };
      if (moved > 0.05 && deep(x, z) > 0.04 && deep(w.x, w.z) < 0.01) {
        if (!m.wall) tell('duvarda', f, h);
        m.wall = true;
      }
    }
    if (f % 10 === 0) for (let i = 0; i < folk.length; i++) {
      const a = folk[i]!;
      if (!a.step || a.step.hold <= 0 || Math.abs(a.step.s) > 0.05 || Math.hypot(a.step.x, a.step.z) < 0.1) continue;
      a.way(f / FPS, w);
      if (w.v) continue;
      for (let j = 0; j < folk.length; j++) {
        const b = folk[j]!;
        if (i === j || Math.hypot(a.out.x - b.out.x, a.out.z - b.out.z) > 0.35) continue;
        b.way(f / FPS, w2);
        if (!w2.away && !w2.v && Math.hypot(w.x - w2.x, w.z - w2.z) > 0.45) met[i]!.other = true;
      }
    }
  }
  for (const m of met) {
    if (!m.seen) continue;
    c.people++;
    c.turns = Math.max(c.turns, m.turns);
    if (m.cross) c.crossing++, (c.crossingHit += +m.hit), (c.crossingMoved += +m.crossMoved);
    else (c.left += +m.left), (c.ran += +m.ran), (c.onto += +m.onto), (c.due += +(m.due && !m.soon)), (c.hit += +(m.hit && !m.soon)), (c.soon += +m.soon);
    c.inWall += +m.wall;
    c.inOther += +m.other;
  }
  return c;
}
export const circlesOf = (car: Threat): Threat[] => {
  const { at, r } = shapeOf(SEDAN);
  return at.map((f) => ({ x: car.x - Math.sin(car.body!.yaw) * f, z: car.z - Math.cos(car.body!.yaw) * f, vx: car.vx, vz: car.vz, r: r + 0.12 }));
};

/** A street of the town: the piece of that name that begins closest to a place. */
const PIECES: Record<string, [name: string, x: number, z: number]> = {
  İstiklal: ['İstiklal Caddesi', -337, -541], 'İstiklal güney': ['İstiklal Caddesi', -41, -169], 'Kıbrıs Şehitleri': ['Kıbrıs Şehitleri Caddesi', 171, 74],
  'Çan Caddesi': ['Çan Caddesi', -26, 249], İnönü: ['İnönü Caddesi', -304, -671], 'Kevser Özengil': ['Kevser Özengil Caddesi', 109, -369],
};
const long = (p: number[]) => { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!); return l; };
export function roadFor(T: Town, street: string): { p: number[]; w: number; oneway: number } {
  const cars = T.data.roads.filter((r) => r.car && !r.bridge && long(r.p) > 60 && !/trunk|motorway|service|track/.test(r.cls));
  const q = PIECES[street];
  const best = (f: (r: (typeof cars)[number]) => number) => cars.reduce((a, b) => (f(b) > f(a) ? b : a));
  const seats = T.scene.people.filter((p) => p.kind === 'kafe' || p.kind === 'cayevi');
  const by = (r: (typeof cars)[number], list: { x: number; z: number }[], reach: number) => list.filter((s) => { for (let i = 0; i < r.p.length; i += 2) if (Math.hypot(r.p[i]! - s.x, r.p[i + 1]! - s.z) < reach) return true; return false; }).length / long(r.p);
  if (q) return best((r) => (r.name === q[0] ? -Math.hypot(r.p[0]! - q[1], r.p[1]! - q[2]) : -1e9));
  if (street === 'dar sokak') return best((r) => (r.w <= 4.5 && long(r.p) > 90 && Math.hypot(r.p[0]!, r.p[1]!) < 450 ? by(r, T.scene.people, 9) : -1));
  // Where most of the people walk who belong to no shop (npc/siviller.ts): in rows, families and pairs.
  if (street === 'kalabalık') return best((r) => (r.w >= 4 ? by(r, folkAt(T), 9) : -1));
  // The street with the most seats before its cafés, and the two after it: with every map it is another one that is the narrowest.
  const cafe = ['kafeler', 'kafeler 2', 'kafeler 3'].indexOf(street);
  if (cafe >= 0) {
    const taken: (typeof cars)[number][] = [];
    for (let k = 0; ; k++) {
      const r = best((q) => (q.w > 4.5 && !taken.some((t) => Math.hypot(t.p[0]! - q.p[0]!, t.p[1]! - q.p[1]!) < 60) ? by(q, seats, 12) : -1));
      if (k === cafe) return r;
      taken.push(r);
    }
  }
  // The most turning within one street near the centre.
  return best((r) => {
    if (r.w < 5 || r.sidewalk < 1 || Math.hypot(r.p[0]!, r.p[1]!) > 900) return -1;
    const l = lane(r.p, 0);
    let most = 0;
    for (let i = 20; i + 40 < l.length; i += 4) most = Math.max(most, Math.abs(wrap(l[i + 20]!.yaw - l[i]!.yaw)));
    return most > 1.4 ? -1 : most;
  });
}
/** The civilians where they are when the car comes; those who walk have no place of their own. */
const folkAt = (T: Town) => (T.scene.people as Person[]).filter((p) => p.kind === 'sivil').map((p) => { const w = place(); whereAt(p, 5000, w); return { x: w.x, z: w.z }; });
/** In the lane, along the kerb, swaying, and by hand with the keys. */
export function rides(T: Town, street: string, v: number): Ride[] {
  if (street === 'göbek') {
    const c = { x: 373.3, z: 64.8 };
    const round = (r: number) => Array.from({ length: Math.round(4 * Math.PI * r * 2) }, (_, i) => { const a = -i / 2 / r; return { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r, yaw: yawOf(Math.sin(a), -Math.cos(a)) }; });
    const s = Math.min(v, 7.5);
    return [glide(T, street, round(9.4), s), glide(T, street, round(13.4 - SEDAN.width / 2 - 0.15), s), glide(T, street, round(9.4), s, 0.4), drive(T, street, round(9), s)];
  }
  const r = roadFor(T, street);
  let p = r.oneway < 0 ? r.p.reduceRight<number[]>((a, _, i) => (i % 2 ? a : [...a, r.p[i]!, r.p[i + 1]!]), []) : r.p;
  for (let l = 0, i = 2; i < p.length; i += 2) if ((l += Math.hypot(p[i]! - p[i - 2]!, p[i + 1]! - p[i - 1]!)) > 240) p = p.slice(0, i + 2);
  const edge = r.w / 2 - SEDAN.width / 2 - 0.2;
  const mid = Math.min(r.w / 4, edge);
  return [glide(T, street, lane(p, mid), v), glide(T, street, lane(p, edge), v), glide(T, street, lane(p, Math.max(0, edge - 0.45)), v, 0.4), drive(T, street, lane(p, mid), v)];
}
/** From the lane over the kerb onto the sidewalk, along it for a while: at many places where people are, at three angles. */
export function offRoad(T: Town, v: number): Ride[] {
  const out: Ride[] = [];
  for (const street of ['İstiklal', 'İstiklal güney', 'Kıbrıs Şehitleri', 'Çan Caddesi', 'İnönü', 'Kevser Özengil', 'kafeler', 'kafeler 2', 'kafeler 3', 'kalabalık']) {
    const r = roadFor(T, street);
    const path = lane(r.p, r.w / 4);
    [0.2, 0.45, 0.8].forEach((turn, k) => {
      // Where the run-up is on the carriageway.
      const clear = (i: number) => { const q = path[i]!; for (let s = 0; s <= 14; s += 2) if (corners(T, q.x + Math.sin(q.yaw) * s, q.z + Math.cos(q.yaw) * s, q.yaw) > 0) return false; return true; };
      let i = Math.round(path.length * (0.3 + 0.2 * k));
      while (i < path.length - 1 && !clear(i)) i++;
      if (!clear(i)) return;
      const a = path[i]!;
      // Straight up to there, then a bend as tight as the tyres allow, then straight on.
      const line: Path[] = [];
      let [x, z, yaw] = [a.x + Math.sin(a.yaw) * 14, a.z + Math.cos(a.yaw) * 14, a.yaw];
      const bend = Math.min(6 / (v * v), 0.18);
      for (let s = 0; s < 14 + turn / bend + 14; s += 0.5) {
        line.push({ x, z, yaw });
        if (s > 14 && a.yaw - yaw < turn) yaw -= bend * 0.5;
        x -= Math.sin(yaw) * 0.5;
        z -= Math.cos(yaw) * 0.5;
      }
      // Walls end it.
      const stop = line.findIndex((q, n) => n > 28 && T.solid.collide(q.x, q.z, 0.9, T.floor(q.x, q.z)).hit);
      out.push(glide(T, `${street} ${turn}`, stop > 0 ? line.slice(0, stop) : line, v));
    });
  }
  return out;
}
/**
 * Along the pavement and the pedestrian streets, against the stream of those who walk there in rows and pairs: the fullest pieces of 40 m that
 * are wide enough for a car. Here people are in each other's way.
 */
export function through(T: Town, v: number, many = 8): Ride[] {
  const walkers = (T.scene.people as Person[]).filter((p) => p.walk);
  const found: { n: number; path: Path[] }[] = [];
  const w = place();
  for (const r of new Set(walkers.map((p) => p.walk!.r))) {
    const here = walkers.filter((p) => p.walk!.r === r).map((p) => (whereAt(p, 5002, w), { x: w.x, z: w.z }));
    for (let s = 0; s < r.len; s += 12) {
      const line: number[] = [];
      for (let k = 0; k <= 40; k += 2) onRoute(r, s + 40 - k, 0, w), line.push(w.x, w.z);
      const path = lane(line, 0);
      // Where a route turns round no car can follow it.
      if (path.some((q, i) => i > 9 && Math.abs(wrap(q.yaw - path[i - 10]!.yaw)) > 0.8)) continue;
      if (path.some((q, i) => i % 3 === 0 && T.solid.collide(q.x, q.z, 0.95, T.floor(q.x, q.z)).hit)) continue;
      // Whoever has a wall behind him and the car beside him can go nowhere: that is no fault of his.
      const room = (q: Path): boolean => [1, -1].some((g) => { const [x, z] = [q.x + Math.cos(q.yaw) * 1.75 * g, q.z - Math.sin(q.yaw) * 1.75 * g]; return T.surface.near(x, z).c > 0.1 && !T.solid.collide(x, z, 0.3, T.floor(x, z)).hit; });
      if (path.filter((q, i) => i % 4 === 0 && !room(q)).length > path.length / 4 / 3) continue;
      const n = here.filter((h) => path.some((q, i) => i > 20 && i % 4 === 0 && Math.hypot(q.x - h.x, q.z - h.z) < 1.5)).length;
      found.push({ n, path });
    }
  }
  const out: Ride[] = [];
  const taken: Path[] = [];
  for (const q of found.sort((a, b) => b.n - a.n)) {
    const mid = q.path[q.path.length >> 1]!;
    if (out.length >= many) break;
    if (taken.some((t) => Math.hypot(t.x - mid.x, t.z - mid.z) < 30)) continue;
    taken.push(mid);
    out.push(glide(T, `kalabalık ${mid.x.toFixed(0)},${mid.z.toFixed(0)}`, q.path, v));
  }
  return out;
}
/** Without those in front of whom a car would appear out of nothing. */
export function notAtOnce(ride: Ride, folk: Human[]): Human[] {
  const [a, w] = [ride.at[0]!, place()];
  const r = 4 + 1.5 * Math.hypot(a.vx, a.vz);
  return folk.filter((h) => (h.way(0, w), Math.hypot(w.x - a.x, w.z - a.z) > r));
}
