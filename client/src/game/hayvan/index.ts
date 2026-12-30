import * as THREE from 'three';
import { courseOf, type Threat } from '../approach';
import { along, clamp, ease, lerpAngle, random, smooth, wrap, yawOf } from '../math';
import { sidestep, walls, type Step } from '../sidestep';
import { TEL } from '../../telefon/butce';
import { take } from '../../yukle';
import type { Quality } from '../worldApi';
import { AnimalMesh, BoneSheet, type Coat } from './cizim';
import { BARKS, stand, type Is, type Mood } from './durus';
import { BIRDS, FOURS, openBodies, type Bodies, type Cins } from './govde';
import file from './govde.bin?url';
import { mix, S, STANCE, TEXELS, type Stance } from './kemik';
import { birdOf, KTEXELS, pose } from './kuslar';
import { coatOf } from './renkler';
import { FLIGHT, glide, inAir, newFly, onFeet, turnOf, type Fly, type Way } from './suru';
import { turOf, type Dortayak } from './turler';
import { settle, type Around, type Flock, type Glider, type Walker, type Zoo } from './yerler';
import { at, change, nowhere, type Now } from './zaman';

export type { Around, Zoo } from './yerler';

/**
 * Animals of the town. Where each one is and what it does follows from the server's clock (yerler.ts, zaman.ts, suru.ts), as with the
 * people; what it does because of somebody (runs, comes, flies up, is stroked) happens on this screen only.
 */
export interface Body { x: number; z: number; y: number; /** Metres per second. */ v: number; own?: boolean }
export interface Cry { /** File or family in client/public/ses/. */ sound: string; x: number; y: number; z: number; volume: number; /** Metres at which it has half its loudness. */ ref: number; /** Fades in and out, s; for pieces cut out of a loop. */ fade?: number; echo?: number }
export interface Animals {
  group: THREE.Group;
  /** `threats`: vehicles that move, as people see them; `still`: vehicles somebody has left somewhere, as rounded boxes; `folk`: people near a place. */
  update(dt: number, serverTime: number, hour: number, camera: THREE.Camera, threats: readonly Threat[], still: readonly Threat[], players: readonly Body[], folk?: (x: number, z: number) => readonly { x: number; z: number }[]): void;
  /** The animal one can stroke from here. */
  reach(x: number, z: number, y: number): { id: number; d: number; cins: Dortayak } | null;
  pet(id: number): void;
  /** For the dark spots on the ground: x, y, z and size (1 = a person). */
  feet(add: (x: number, y: number, z: number, yaw: number, size: number) => void): void;
  setQuality(q: Quality): void;
  dispose(): void;
  readonly ready: boolean;
  readonly zoo: Zoo;
  /** For tests: everybody near the camera. */
  seen(): { id: number; cins: Cins; x: number; y: number; z: number; is: string }[];
  stats(): { animals: number; shown: number; triangles: number; calls: number; /** Usual and longest time of one frame since it was last asked, ms. */ ms: number; worst: number; placed: number };
}

const LEVEL = {
  dusuk: { near: 0, mid: 3, range: 45, birds: 45, close: 0 },
  orta: { near: 1, mid: 5, range: 65, birds: 70, close: 6 },
  yuksek: { near: 3, mid: 8, range: 95, birds: 110, close: 14 },
} as const;
/** Metres up to which the finest and the middle net are used. */
const FINE = { kedi: 6, kopek: 9, esek: 14 } as const;
const MID = { kedi: 17, kopek: 28, esek: 28 } as const;
const REACH = { kedi: 1.35, kopek: 1.6, esek: 1.9 } as const;
const GROWN = { kedi: 0.13, kopek: 0.3, esek: 0.5 } as const;
/** Things during which it is up and may simply walk away. */
const LAID = new Set<Is>(['uyu', 'yan', 'yat', 'top']);

type Mode = 'saat' | 'gel' | 'bekle' | 'kac' | 'sev' | 'don';
interface Live {
  w: Walker; now: Now; d: number; seen: number; shown: number;
  /** What one sees of it. */
  x: number; y: number; z: number; yaw: number; is: Is; since: number; way: number; v: number;
  last: Stance; from: Stance; blend: number; over: number;
  mode: Mode; until: number; gx: number; gz: number; pace: number; rest: number; still: number;
  step: Step | null; look: number; nod: number; fx: number; fz: number; fy: number; slope: number; coat: Coat; barks: number; purr: number; fright: number;
}
interface Band { f: Flock; coats: Coat[]; d: number; fly: { t0: number; ways: Way[]; total: number } | null; state: string; rest: number; song: number; fled: Float32Array | null; dark: boolean | null; }
const at2 = (a: number, b: number) => random(Math.imul(a | 0, 83492791) ^ Math.imul(b | 0, 2971215073))();

export function createAnimals(o: Omit<Around, 'taken'> & {
  quality: Quality;
  /** Asked once, when everybody else has found a place; null = not yet. */
  taken: () => Around['taken'] | null;
  /** For tests without a page: nothing is fetched or drawn. */
  unseen?: boolean;
  /** A voice, at this moment. */
  cry?: (c: Cry) => void;
}): Animals {
  const group = new THREE.Group();
  group.name = 'hayvanlar';
  const zoo: Zoo = { walkers: [], flocks: [], gliders: [] };
  const sheet = new BoneSheet();
  const meshes = new Map<string, AnimalMesh>();
  let level: { near: number; mid: number; range: number; birds: number; close: number } = LEVEL[o.quality];
  let quality = o.quality;
  let placed = false;
  let drawn = false;
  let gone = false;
  let took = 0;
  const cry = (c: Cry) => o.cry?.(c);

  const dress = (all: Bodies) => {
    const room: Record<string, number[]> = { kedi: [3, 8, 24], kopek: [3, 8, 20], esek: [1, 1, 1], guvercin: [14, 130], marti: [2, 26], serce: [6, 40], karga: [4, 20], tavuk: [4, 20], horoz: [2, 6] };
    for (const k of [...FOURS, ...BIRDS]) all[k]!.forEach((b, i) => {
      const m = new AnimalMesh(k, b, room[k]![i]!, sheet.texture);
      m.mesh.userData.mayCast = true;
      meshes.set(k + i, m);
      group.add(m.mesh);
    });
    shadows();
    drawn = true;
  };
  const shadows = () => { for (const [k, m] of meshes) m.mesh.castShadow = quality !== 'dusuk' && !(k.endsWith('2') || (k.endsWith('1') && !(k.startsWith('k') && !k.startsWith('karga')))) || (quality === 'yuksek' && (k === 'guvercin1' || k === 'esek1')); };
  let lives: Live[] = [];
  let bands: Band[] = [];
  const gather = () => {
    lives = zoo.walkers.map((w): Live => ({
      w, now: nowhere(), d: 1e9, seen: -1, shown: -1, x: 0, y: 0, z: 0, yaw: 0, is: 'dur', since: 0, way: 0, v: 0, last: new Float32Array(STANCE), from: new Float32Array(STANCE), blend: 1, over: 1,
      mode: 'saat', until: 0, gx: 0, gz: 0, pace: 0, rest: 0, still: 0, step: null, look: 0, nod: 0, fx: 1e9, fz: 0, fy: 0, slope: 0, coat: coatOf(w.cins, w.seed), barks: 0, purr: 0, fright: 0,
    }));
    bands = zoo.flocks.map((f): Band => ({ f, coats: Array.from({ length: f.n }, (_, i) => coatOf(f.cins, at2(f.id, i))), d: 1e9, fly: null, state: '', rest: 0, song: 5 + at2(f.id, 77) * 20, fled: null, dark: null }));
  };

  const eye = new THREE.Vector3();
  const view = new THREE.Frustum();
  const m4 = new THREE.Matrix4();
  const place = new THREE.Matrix4();
  const tilt = new THREE.Matrix4();
  const ball = new THREE.Sphere(new THREE.Vector3(), 0.6);
  let clock = 0;
  let sum = 0;
  let longest = 0;
  let shown = 0;
  let waiting = 0;
  let coming = 0;
  const out: { id: number; cins: Cins; x: number; y: number; z: number; is: string }[] = [];
  const stance = new Float32Array(STANCE);

  /** Straight there without a wall, a kerb or a drop in between? */
  const open = (l: Live, bx: number, bz: number, r: number, edge = 0.25): boolean => {
    const len = Math.hypot(bx - l.x, bz - l.z);
    let y = l.y;
    for (let s = 0.25; s < len + 0.25; s += 0.25) {
      const f = Math.min(1, s / len);
      const [x, z] = [l.x + (bx - l.x) * f, l.z + (bz - l.z) * f];
      const g = o.groundAt(x, z, y + 1);
      if (Math.abs(g - y) > 0.2 || o.collide(x, z, r, g).hit || (o.kerb(x, z, g) < edge && o.kerb(x, z, g) < o.kerb(l.x, l.z, l.y) + 0.02)) return false;
      y = g;
    }
    return true;
  };
  const go = (l: Live, mode: Mode, x: number, z: number, pace: number) => { l.mode = mode; l.gx = x; l.gz = z; l.pace = pace; };
  /** Somewhere else, away from a place; the freest of twelve directions. */
  const flee = (l: Live, x: number, z: number, far: number, pace: number): boolean => {
    const a0 = Math.atan2(l.z - z, l.x - x);
    for (const m of [far, far * 0.6]) for (const t of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6]) {
      const [gx, gz] = [l.x + Math.cos(a0 + t) * m, l.z + Math.sin(a0 + t) * m];
      if (!open(l, gx, gz, GROWN[l.w.cins] * 0.8)) continue;
      go(l, 'kac', gx, gz, pace);
      l.until = clock + 9 + l.w.seed * 8;
      return true;
    }
    return false;
  };

  /** What it does because of people; the clock's way is left and found again later. */
  const mind = (l: Live, dt: number, players: readonly Body[]) => {
    const { cins, where } = l.w;
    let [near, who]: [number, Body | null] = [1e9, null];
    for (const p of players) { const d = Math.hypot(p.x - l.x, p.z - l.z); if (d < near && Math.abs(p.y - l.y) < 2.4) (near = d), (who = p); }
    l.rest -= dt;
    const ground = where === 'yer';
    if (l.mode === 'sev') {
      if (clock > l.until || !who || near > 2.6) (l.mode = ground && l.x !== l.now.x ? 'bekle' : 'saat'), (l.until = clock + 12);
      return;
    }
    if (who && ground) {
      const shy = cins === 'kedi' && !l.w.tame;
      const quick = who.v > 3.2;
      if (l.mode !== 'kac' && cins === 'kedi' && (quick ? near < 2.8 : shy && who.v > 0.4 && near < 1.9) && flee(l, who.x, who.z, quick ? 5 : 3, quick ? 3.4 : 1.8)) { l.fright = 1; return; }
    }
    if (l.mode === 'saat') {
      l.still = who && who.v < 0.25 && near < 8 ? l.still + dt : 0;
      // Somebody stands there and waits: who feels like it comes nearer, two at most.
      if (ground && l.w.tame && l.still > 2.2 + l.w.seed * 5 && l.rest <= 0 && coming < 2 && !LAID.has(l.now.is) && l.now.v === 0 && who && near > 1.5) {
        const m = (near - (cins === 'kedi' ? 0.75 : 1.05)) / near;
        const [gx, gz] = [l.x + (who.x - l.x) * m, l.z + (who.z - l.z) * m];
        l.still = 0;
        if (open(l, gx, gz, GROWN[cins] * 0.8)) { go(l, 'gel', gx, gz, cins === 'kedi' ? 0.75 : 1.1); l.until = clock + 40; if (cins === 'kedi') speak(l, 'kedi-mirnav', 0.4, 4); }
        else l.rest = 20;
      }
    } else if (l.mode === 'bekle' || l.mode === 'gel') {
      if (!who || near > 6 || clock > l.until) go(l, 'don', 0, 0, cins === 'kedi' ? 0.8 : 1.1), (l.rest = 45);
    } else if (l.mode === 'kac') {
      const there = Math.hypot(l.gx - l.x, l.gz - l.z) < 0.1;
      if (there && (!who || near > 5) && clock > l.until) go(l, 'don', 0, 0, cins === 'kedi' ? 0.8 : 1.1), (l.rest = 25);
      else if (there && who && near < 1.6 && who.v > 0.4) flee(l, who.x, who.z, 4, 2.4);
    }
  };
  const speak = (l: Live, sound: string, volume: number, ref: number, fade?: number) => cry({ sound, x: l.x, y: l.y + 0.3, z: l.z, volume, ref, ...(fade ? { fade } : {}) });

  /** Goes on towards its goal; true when it has arrived. */
  const walk = (l: Live, dt: number, x: number, z: number): boolean => {
    const [dx, dz] = [x - l.x, z - l.z];
    const d = Math.hypot(dx, dz);
    const want = Math.min(l.pace, d * 2.5 + 0.12);
    l.v += clamp(want - l.v, -6 * dt, (l.pace > 2 ? 9 : 2.5) * dt);
    if (d < 0.04) return (l.v = 0), true;
    const m = Math.min(d, l.v * dt);
    const to = yawOf(dx, dz);
    const off = Math.abs(wrap(to - l.yaw));
    l.yaw = lerpAngle(l.yaw, to, ease(l.pace > 2 ? 14 : 7, dt));
    // Turns first, then goes.
    const f = off > 1.2 ? 0.25 : 1;
    l.x += (dx / d) * m * f;
    l.z += (dz / d) * m * f;
    l.way += m * f;
    return false;
  };
  const gaitOf = (cins: Dortayak, v: number): Is => { const f = v / Math.sqrt(9.8 * turOf(cins).high); return f < 0.75 ? 'yuru' : f < 1.75 ? 'tiris' : 'kos'; };

  const act = (l: Live, dt: number, seconds: number, dark: boolean, threats: readonly Threat[], still: readonly Threat[], players: readonly Body[], folk: ((x: number, z: number) => readonly { x: number; z: number }[]) | undefined) => {
    const { w, now } = l;
    at(w, seconds, now, dark);
    const fresh = l.seen < clock - 1.5;
    if (fresh) (l.mode = 'saat'), (l.step = null), (l.still = 0);
    if (l.d < 30) mind(l, dt, players);
    else if (l.mode !== 'saat') (l.mode = 'saat'), (l.step = null);
    let is: Is = now.is;
    let t = now.t;
    const ground = w.where === 'yer';
    if (l.mode === 'saat') {
      const [x, z] = [now.x, now.z];
      if (fresh) (l.x = x), (l.z = z), (l.yaw = now.yaw);
      l.x = x;
      l.z = z;
      l.yaw = lerpAngle(l.yaw, now.yaw, fresh ? 1 : ease(6, dt));
      l.way = now.way;
      l.v = now.v;
    } else if (l.mode === 'sev') {
      const p = players.reduce<Body | null>((a, b) => (!a || Math.hypot(b.x - l.x, b.z - l.z) < Math.hypot(a.x - l.x, a.z - l.z) ? b : a), null);
      is = LAID.has(l.is) || !ground ? (l.is === 'uyu' || l.is === 'yan' ? 'uyu' : w.cins === 'kedi' ? 'top' : 'yat') : 'sev';
      if (is === 'sev' && p) l.yaw = lerpAngle(l.yaw, yawOf(p.x - l.x, p.z - l.z) + (w.cins === 'kedi' ? 0.9 : 0.35), ease(3, dt));
      l.v = 0;
    } else {
      const [gx, gz] = l.mode === 'don' ? [now.x, now.z] : [l.gx, l.gz];
      const there = l.mode === 'bekle' || walk(l, dt, gx, gz);
      if (there) {
        if (l.mode === 'don') { l.mode = 'saat'; l.step = null; }
        else if (l.mode === 'gel') { l.mode = 'bekle'; if (w.cins === 'kedi') speak(l, 'kedi-miyav', 0.5, 5); else l.purr = 0; }
        is = l.mode === 'saat' ? now.is : l.mode === 'kac' ? 'dur' : 'otur';
      } else is = l.v < 0.04 ? 'dur' : gaitOf(w.cins, l.v);
      // The way home may lead round a corner: whoever cannot get there waits until nobody looks.
      if (l.mode === 'don' && ground && o.collide(l.x, l.z, GROWN[w.cins] * 0.6, l.y).hit) l.mode = 'saat';
    }
    // Out of the way of cars, players and passers-by: the same rules as for people (sidestep.ts).
    let [x, z] = [l.x, l.z];
    if (ground && l.d < 45) {
      const list = [...threats, ...still];
      const r = GROWN[w.cins];
      if (l.mode === 'saat' || l.mode === 'bekle') {
        for (const p of players) if (Math.abs(p.x - x) < 3 && Math.abs(p.z - z) < 3 && p.v > 0.3) list.push({ x: p.x, z: p.z, vx: 0, vz: 0, r: 0.12 + r * 0.6 });
        if (folk && l.d < 26) for (const p of folk(x, z)) if (Math.abs(p.x - x) < 2 && Math.abs(p.z - z) < 2) list.push({ x: p.x, z: p.z, vx: 0, vz: 0, r: 0.05 + r * 0.6 });
      }
      const go = now.v > 0 && l.mode === 'saat';
      const [vx, vz] = go ? [-Math.sin(now.yaw) * now.v, -Math.cos(now.yaw) * now.v] : [0, 0];
      const had = l.step;
      l.step = list.length || had ? sidestep(had, x, z, vx, vz, dt, list, walls(x, z, (px, pz) => o.collide(px, pz, r * 0.7, l.y) as { x: number; z: number; hit: boolean }), { kerb: (px, pz) => o.kerb(px, pz, l.y) }) : null;
      if (l.step) {
        x += l.step.x;
        z += l.step.z;
        const s = Math.abs(l.step.s);
        if (s > 0.15) {
          is = gaitOf(w.cins, Math.max(0.3, s + now.v));
          l.way += s * dt;
          l.v = s;
          l.yaw = lerpAngle(l.yaw, yawOf(l.step.nx * l.step.s, l.step.nz * l.step.s), ease(10, dt));
        } else if (Math.hypot(l.step.x, l.step.z) > 0.12 && LAID.has(is)) is = 'dur';
        if (l.step.car && !had?.car) l.fright = 1;
      }
      // Nothing is ever driven over: whatever comes this close pushes it along in front of its paint.
      for (const q of [...threats, ...still]) { const p = beside(q, x, z, r + 0.12); if (p) (x = p[0]), (z = p[1]); }
    }
    l.fright = Math.max(0, l.fright - dt * 0.5);
    if (Math.abs(l.fx - x) + Math.abs(l.fz - z) > (l.d < 20 ? 0.02 : 0.25) || fresh) {
      l.fx = x;
      l.fz = z;
      if (ground || (l.mode !== 'saat' && l.mode !== 'sev')) {
        const y = o.groundAt(x, z, (fresh ? now.y : l.y) + 1);
        l.fy = y;
        const h = turOf(w.cins).high * 0.45;
        const [sx, cz] = [Math.sin(l.yaw) * h, Math.cos(l.yaw) * h];
        l.slope = l.d < 25 ? clamp(Math.atan2(o.groundAt(x - sx, z - cz, y + 1) - o.groundAt(x + sx, z + cz, y + 1), 2 * h), -0.35, 0.35) : 0;
      } else (l.fy = now.y), (l.slope = 0);
    }
    l.y = fresh ? l.fy : l.y + (l.fy - l.y) * ease(16, dt);

    // From one stance into the next.
    if (is !== l.is) {
      if (!fresh) {
        l.from.set(l.last);
        l.blend = 0;
        l.over = is === 'kos' || is === 'tiris' || l.fright > 0.5 ? 0.22 : change(l.is, is);
      } else l.blend = 1;
      l.is = is;
      l.since = 0;
      l.barks = 0;
    } else l.since += dt;
    if (l.mode === 'saat' && !l.step && is === now.is) l.since = t;
    l.blend = Math.min(1, l.blend + dt / l.over);
    l.seen = clock;
    if (w.cins === 'esek' && l.d < 130 && (l.purr -= dt) <= 0) (l.purr = 70 + at2(w.id, Math.floor(clock)) * 150), speak(l, 'esek', 0.6, 24);
    // Voices follow what one sees.
    if (is === 'havla' && l.barks < BARKS.length && l.since >= BARKS[l.barks]!) { l.barks++; speak(l, 'kopek-hav', 0.75, 14); }
    if (is === 'ulu' && l.barks === 0 && l.since > 0.6) (l.barks = 1), speak(l, 'kopek-uluma', 0.7, 26);
    if (w.cins === 'kopek' && l.d < 7 && is === 'otur' && (l.purr -= dt) <= 0) (l.purr = 7 + at2(w.id, Math.floor(clock)) * 14), speak(l, 'kopek-soluk', 0.32, 2.5, 0.5);
    // Whom nobody sees need not be bent into shape.
    if (l.d > 9 && !inView(x, l.y + 0.3, z, turOf(w.cins).high * 2)) return [x, z] as const;
    if (l.shown < clock - 0.3) l.blend = 1;
    l.shown = clock;
    const mood: Mood = { t: l.since, clock: seconds % 86400 + w.seed * 100, way: l.way, v: Math.max(l.v, 0.2), seed: (w.seed * 7919) % 1 };
    stand(w.cins, is, mood, stance);
    // Looks at whoever is there.
    let [look, nod] = [0, 0];
    if (l.d < 16 && !LAID.has(is) || l.mode === 'bekle') {
      let best = l.mode === 'bekle' ? 8 : 4.5;
      for (const p of players) {
        const d = Math.hypot(p.x - x, p.z - z);
        const a = wrap(yawOf(p.x - x, p.z - z) - l.yaw);
        if (d >= best || Math.abs(a) > 2) continue;
        best = d;
        look = clamp(a, -1.25, 1.25);
        nod = clamp(Math.atan2(1.45 + p.y - l.y - turOf(w.cins).high, d), 0, 0.75) * (is === 'yuru' ? 0.4 : 1);
      }
      if (l.mode === 'bekle' && is === 'otur') l.yaw = lerpAngle(l.yaw, l.yaw + clamp(look, -0.6, 0.6), ease(1.2, dt));
    }
    if (is === 'yala' || is === 'kasin' || is === 'gerin' || is === 'kokla' || is === 'otla' || is === 'ulu') look = nod = 0;
    l.look += (look - l.look) * ease(4, dt);
    l.nod += (nod - l.nod) * ease(4, dt);
    stance[S.neckYaw]! += l.look * 0.5;
    stance[S.headYaw]! += l.look * 0.5;
    stance[S.neck]! += l.nod * 0.25;
    stance[S.head]! += l.nod * 0.75;
    if (l.mode === 'sev' && LAID.has(is)) (stance[S.eye] = 0.1), (stance[S.head]! += 0.12 * Math.sin(clock * 2.2)), (stance[S.tailYaw]! += w.cins === 'kopek' ? 0.42 * Math.sin(clock * 11) : 0);
    if (l.fright > 0) stance[S.earL] = stance[S.earR] = Math.max(stance[S.earL]!, l.fright);
    if (l.blend < 1) mix(l.from, stance, smooth(0, 1, l.blend), stance);
    l.last.set(stance);
    return [x, z] as const;
  };
  /** The nearest place outside a vehicle's outline, if (x, z) lies inside it. */
  const beside = (q: Threat, x: number, z: number, room: number): [number, number] | null => {
    const [dx, dz] = [x - q.x, z - q.z];
    if (!q.body) { const d = Math.hypot(dx, dz); const m = q.r + room; return d < m ? [q.x + (dx / (d || 1)) * m, q.z + (dz / (d || 1)) * m] : null; }
    const [ux, uz] = [-Math.sin(q.body.yaw), -Math.cos(q.body.yaw)];
    const a = dx * ux + dz * uz;
    const b = dz * ux - dx * uz;
    const [ha, hb] = [q.body.l + room, q.r + room];
    if (Math.abs(a) >= ha || Math.abs(b) >= hb) return null;
    // To the side it is nearer to, unless a wall is there; and never onto the carriageway if there is a choice.
    const y = o.groundAt(x, z);
    let best: [number, number] | null = null;
    let least = Infinity;
    for (const [na, nb] of [[a, b < 0 ? -hb : hb], [a, b < 0 ? hb : -hb], [a < 0 ? -ha : ha, b], [a < 0 ? ha : -ha, b]] as const) {
      const [px, pz] = [q.x + ux * na - uz * nb, q.z + uz * na + ux * nb];
      const cost = Math.hypot(px - x, pz - z) + (o.collide(px, pz, room * 0.6, y).hit ? 20 : 0) + (o.kerb(px, pz, y) < 0 ? 1.5 : 0);
      if (cost < least) (least = cost), (best = [px, pz]);
    }
    return best;
  };

  const fly = newFly();
  const fly2 = newFly();
  const spotOf = (b: Band, site: number, i: number, seconds: number, dark: boolean): Fly => {
    const s = b.f.sites[site]!;
    return onFeet(b.f, s, i, seconds, dark, fly2);
  };
  /** Where the clock has a bird at a moment. */
  const byClock = (b: Band, i: number, seconds: number, dark: boolean, o2: Fly): Fly => {
    const { f } = b;
    const roost = dark ? f.sites.findIndex((s) => s.kind === 'dam') : -1;
    if (roost >= 0) return onFeet(f, f.sites[roost]!, i, seconds, true, o2);
    const t = turnOf(f, seconds);
    if (t.t < 0) return onFeet(f, f.sites[t.site]!, i, seconds, false, o2);
    const start = seconds - t.t;
    return inAir(wayOf(b, i, t.site, t.next, start, FLIGHT[f.cins], at2(f.id, i + 900) * 1.1), t.t, o2);
  };
  const wayOf = (b: Band, i: number, a: number, c: number, start: number, total: number, late: number): Way => {
    const { f } = b;
    const p = spotOf(b, a, i, start, false);
    const from = [p.x, p.y, p.z, p.yaw] as const;
    const q = spotOf(b, c, i, start + total, false);
    return { from, to: [q.x, q.y, q.z, q.yaw], high: f.high, wide: f.wide, total, late, seed: at2(f.id, Math.floor(start / 7)), cins: f.cins };
  };
  /** Up they go, on this screen only, and later back to where the clock has them by then. */
  const startle = (b: Band, seconds: number, dark: boolean, x: number, z: number, quick: boolean, to: boolean) => {
    const { f } = b;
    let total = FLIGHT[f.cins];
    if (!dark) { const t = turnOf(f, seconds + total); if (t.t >= -0.5) total += FLIGHT[f.cins] - t.t + 0.5; }
    const seed = at2(f.id, Math.floor(seconds));
    const old = b.fly;
    const ways = Array.from({ length: f.n }, (_, i): Way => {
      const now = old ? inAir(old.ways[i]!, clock - old.t0, newFly()) : { ...byClock(b, i, seconds, to ? !dark : dark, newFly()) };
      const then = byClock(b, i, seconds + total, dark, newFly());
      const d = Math.hypot(now.x - x, now.z - z);
      return { from: [now.x, now.y, now.z, now.yaw], to: [then.x, then.y, then.z, then.yaw], high: f.high, wide: f.wide, total, late: now.up ? 0 : Math.min(quick ? 0.22 : 0.9, d * (quick ? 0.02 : 0.09)) + at2(i, f.id) * 0.12, seed, cins: f.cins };
    });
    b.fly = { t0: clock, ways, total };
    const s = f.sites[0]!;
    if (f.cins === 'guvercin') cry({ sound: f.n > 6 ? 'guvercin-suru' : 'kanat', x: ways[0]!.from[0], y: ways[0]!.from[1], z: ways[0]!.from[2], volume: f.n > 6 ? 0.6 : 0.4, ref: 12, echo: 0.15 });
    else cry({ sound: f.cins === 'karga' ? 'karga' : 'kanat', x: s.x, y: ways[0]!.from[1], z: s.z, volume: f.cins === 'karga' ? 0.5 : 0.22, ref: f.cins === 'karga' ? 16 : 5 });
  };

  const put = (k: Cins, lod: number, x: number, y: number, z: number, yaw: number, slope: number, texel: number, eyes: number, coat: Coat, size: number) => {
    const mesh = meshes.get(k + lod)!;
    place.makeRotationY(yaw);
    if (slope) place.multiply(tilt.makeRotationX(slope));
    if (size !== 1) place.scale(new THREE.Vector3(size, size, size));
    place.setPosition(x, y, z);
    mesh.add(place, texel, eyes, coat);
  };
  const inView = (x: number, y: number, z: number, r: number) => {
    ball.center.set(x, y, z);
    ball.radius = r;
    return view.intersectsSphere(ball);
  };

  const animals: Animals = {
    group, zoo,
    get ready() { return placed && drawn; },
    update(dt, serverTime, hour, camera, threats, still, players, folk) {
      if (!placed) return;
      const start = performance.now();
      const seconds = serverTime / 1000;
      clock += dt;
      camera.updateMatrixWorld();
      eye.setFromMatrixPosition(camera.matrixWorld);
      m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      view.setFromProjectionMatrix(m4);
      const dark = hour < 6.4 || hour > 19.3;
      sheet.begin();
      for (const m of meshes.values()) m.begin();
      out.length = 0;
      waiting = 0;
      let [fine, mid] = [level.near, level.mid] as [number, number];
      const near: Live[] = [];
      for (const l of lives) {
        l.d = Math.hypot((l.seen > clock - 1 ? l.x : l.w.spots[0]!.x) - eye.x, (l.seen > clock - 1 ? l.z : l.w.spots[0]!.z) - eye.z);
        if (l.d < level.range + 25) near.push(l);
      }
      near.sort((a, b) => a.d - b.d);
      for (const l of near) if (l.mode === 'gel' || l.mode === 'bekle') waiting++;
      coming = waiting;
      const close = threats.filter((t) => Math.abs(t.x - eye.x) < 80 && Math.abs(t.z - eye.z) < 80);
      for (const l of near) {
        const [x, z] = act(l, dt, seconds, dark, close, still, players, folk);
        const { cins } = l.w;
        if (l.d < 60) out.push({ id: l.w.id, cins, x, y: l.y, z, is: l.is });
        l.d = Math.hypot(x - eye.x, z - eye.z, l.y - eye.y);
        if (!drawn || l.shown !== clock || l.d > level.range * (cins === 'kedi' ? 0.75 : 1) || !inView(x, l.y + 0.3, z, turOf(cins).high * 1.6)) continue;
        const at = sheet.take(TEXELS);
        if (at < 0) continue;
        turOf(cins).bones.solve(l.last, sheet.data, at * 4);
        let lod = 2;
        if (l.d < FINE[cins] && fine > 0) (lod = 0), fine--;
        else if (l.d < MID[cins] && mid > 0) (lod = 1), mid--;
        while (lod < 2 && meshes.get(cins + lod)!.full) lod++;
        put(cins, lod, x, l.y, z, l.yaw, l.slope, at, l.last[S.eye]!, l.coat, 0.9 + ((l.w.seed * 613) % 1) * 0.2);
      }

      // Birds
      let detail: number = level.close;
      for (const b of bands) {
        const { f } = b;
        const s0 = f.sites[0]!;
        b.d = Math.hypot(s0.x - eye.x, s0.z - eye.z);
        if (b.d > level.birds + 85) { b.fly = null; b.dark = dark; continue; }
        // By night small birds are in the trees, hens in their coop; pigeons sleep on a roof.
        const roost = f.cins === 'guvercin' && f.sites.some((s) => s.kind === 'dam');
        if (dark && !roost) { b.dark = dark; continue; }
        if (b.dark !== null && b.dark !== dark && b.d < level.birds && f.sites.length > 1) startle(b, seconds, dark, s0.x, s0.z, false, true);
        b.dark = dark;
        const turn = turnOf(f, seconds);
        const site = f.sites[dark ? f.sites.findIndex((s) => s.kind === 'dam') : turn.site]!;
        const fowl = f.cins === 'tavuk' || f.cins === 'horoz';
        if (b.fly && clock - b.fly.t0 > b.fly.total) b.fly = null;
        const down = !b.fly && (dark || turn.t < 0);
        // Somebody of them still has, or has again, his feet on the ground.
        const low = b.fly ? clock - b.fly.t0 > b.fly.total - 4 : dark || turn.t < 1.4 || turn.t > FLIGHT[f.cins] - 4;
        // Alarm: somebody comes too close, or a car is about to.
        if (low && !fowl && b.d < 70) for (const site of b.fly || turn.t > 0 ? f.sites : [f.sites[turn.site]!]) {
          if (site.kind !== 'yer' || (b.fly && b.fly.t0 === clock)) continue;
          for (const p of players) {
            const d = Math.hypot(p.x - site.x, p.z - site.z) - site.r;
            if (d > 4) continue;
            // From the bird that is nearest.
            let least = 1e9;
            for (let i = 0; i < f.n; i++) least = Math.min(least, Math.hypot(p.x - site.at[i * 4]!, p.z - site.at[i * 4 + 2]!));
            if (least < (p.v > 3 ? 3.4 : p.v > 0.3 ? (f.cins === 'guvercin' ? 1.7 : 2.6) : 0.7)) { startle(b, seconds, dark, p.x, p.z, p.v > 3, false); break; }
          }
          if (b.fly?.t0 !== clock) for (const t of close) {
            const v = Math.hypot(t.vx, t.vz);
            if (v < 1.5 || Math.hypot(t.x - site.x, t.z - site.z) > site.r + 6 + v * 2) continue;
            if (courseOf(t).about(site.x, site.z, site.r + 0.4) && ahead(t, site.x, site.z, site.r + 0.8, 1.7)) { startle(b, seconds, dark, t.x, t.z, true, false); break; }
          }
        }
        if (b.state !== 'hava' && !down && !b.fly && b.state !== '' && b.d < 60) cry({ sound: f.n > 6 ? 'guvercin-suru' : f.cins === 'karga' ? 'karga' : 'kanat', x: site.x, y: s0.at[1]!, z: site.z, volume: f.cins === 'guvercin' ? 0.4 : 0.25, ref: 12, echo: 0.15 });
        b.state = down ? 'yer' : 'hava';
        if (fowl && b.d < 40 && !b.fled) b.fled = new Float32Array(f.n * 3);
        for (let i = 0; i < f.n; i++) {
          const q = b.fly ? inAir(b.fly.ways[i]!, clock - b.fly.t0, fly) : byClock(b, i, seconds, dark, fly);
          if (b.fled && b.d < 45) run(b, i, q, dt, players, threats);
          // The last one of a flock that is leaving anyway may still have his feet on the ground: beside the car, not under it.
          else if (!q.up && b.d < 70) for (const t of close) { const p = beside(t, q.x, q.z, 0.1); if (p) (q.x = p[0]), (q.z = p[1]); }
          const d = Math.hypot(q.x - eye.x, q.y - eye.y, q.z - eye.z);
          if (d < 60 && i < 40) out.push({ id: f.id * 100 + i, cins: f.cins, x: q.x, y: q.y, z: q.z, is: q.up ? 'ucuyor' : 'yerde' });
          const small = f.cins === 'serce' ? 0.45 : 1;
          if (!drawn || d > level.birds * small || !inView(q.x, q.y + 0.15, q.z, q.up ? 0.6 : 0.35)) continue;
          const at = sheet.take(KTEXELS);
          if (at < 0) break;
          pose(birdOf(f.cins), q.wing, sheet.data, at * 4);
          const size = birdOf(f.cins).high;
          let lod = 1;
          if (detail > 0 && d < 3 + size * 11 && !meshes.get(f.cins + 0)!.full) (lod = 0), detail--;
          put(f.cins, lod, q.x, q.y, q.z, q.yaw, 0, at, dark ? 0.05 : 0.95, b.coats[i]!, 0.93 + at2(i, f.id) * 0.14);
        }
        sing(b, dt, down, dark, hour, site);
      }
      if (!dark) for (const g of zoo.gliders) gull(g, seconds, dt);
      sheet.end();
      shown = 0;
      for (const m of meshes.values()) shown += m.end();
      const spent = performance.now() - start;
      sum += (spent - sum) * 0.03;
      longest = Math.max(longest, spent);
    },
    reach(x, z, y) {
      let best: { id: number; d: number; cins: Dortayak } | null = null;
      for (const l of lives) {
        if (l.seen < clock - 0.5 || l.w.where === 'alt' || l.mode === 'sev') continue;
        const d = Math.hypot(l.fx - x, l.fz - z);
        if (d < REACH[l.w.cins] && Math.abs(l.y - y) < 1.7 && (!best || d < best.d) && l.v < 0.4) best = { id: l.w.id, d, cins: l.w.cins };
      }
      return best;
    },
    pet(id) {
      const l = lives.find((q) => q.w.id === id);
      if (!l) return;
      l.mode = 'sev';
      l.until = clock + 5;
      if (l.step) (l.x += l.step.x), (l.z += l.step.z), (l.step = null);
      if (l.w.cins === 'kedi') {
        speak(l, 'kedi-mir', 0.6, 3, 0.6);
        if (at2(id, Math.floor(clock)) < 0.5) speak(l, 'kedi-miyav', 0.4, 4);
      } else if (l.w.cins === 'kopek') speak(l, at2(id, Math.floor(clock)) < 0.5 ? 'kopek-mir' : 'kopek-soluk', 0.4, 3, 0.4);
    },
    feet(add) {
      for (const l of lives) if (l.d < 22 && l.seen === clock && l.w.where === 'yer') add(l.fx, l.fy, l.fz, l.yaw, l.w.cins === 'kedi' ? 0.52 : l.w.cins === 'kopek' ? 1.15 : 1.9);
    },
    seen: () => [...out],
    setQuality(q) {
      quality = q;
      level = { ...LEVEL[q], range: Math.max(28, LEVEL[q].range * TEL.pay.yaya), birds: LEVEL[q].birds * TEL.pay.yaya };
      shadows();
    },
    stats() {
      let [triangles, calls] = [0, 0];
      const worst = longest;
      longest = 0;
      for (const m of meshes.values()) (triangles += m.count * m.triangles), (calls += m.count ? 1 : 0);
      return { animals: zoo.walkers.length + zoo.gliders.length + zoo.flocks.reduce((a, f) => a + f.n, 0), shown, triangles, calls, ms: sum, worst, placed: took };
    },
    dispose() {
      gone = true;
      for (const m of meshes.values()) m.dispose();
      sheet.texture.dispose();
      group.removeFromParent();
    },
  };

  /** Will a car be within `r` metres of a place in the next seconds? */
  const ahead = (t: Threat, x: number, z: number, r: number, secs: number): boolean => {
    const m = r + t.r + (t.body?.l ?? 0) * 0.5;
    for (let s = 0; s <= secs; s += 0.2) if (Math.hypot(t.x + t.vx * s - x, t.z + t.vz * s - z) < m) return true;
    return false;
  };
  /** Hens do not fly: they run a few steps from whoever comes, and stroll back. */
  const run = (b: Band, i: number, q: Fly, dt: number, players: readonly Body[], threats: readonly Threat[]) => {
    const e = b.fled!;
    const s = b.f.sites[0]!;
    let [x, z] = [q.x + e[i * 3]!, q.z + e[i * 3 + 1]!];
    let [fx, fz, w] = [0, 0, 0];
    const scare = (px: number, pz: number, r: number) => { const d = Math.hypot(x - px, z - pz); if (d < r) { const k = (1 - d / r) * 3.4; fx += ((x - px) / (d || 1)) * k; fz += ((z - pz) / (d || 1)) * k; w = Math.max(w, 1 - d / r); } };
    for (const p of players) scare(p.x, p.z, p.v > 3 ? 3.2 : 1.7);
    for (const t of threats) scare(t.x, t.z, t.r + (t.body?.l ?? 0) + 2);
    // Drawn home again, never out of the round place that is free of walls by more than its rim.
    const [hx, hz] = [q.x - x, q.z - z];
    const h = Math.hypot(hx, hz);
    if (w < 0.05 && h > 0.02) (fx += (hx / h) * Math.min(0.5, h * 2)), (fz += (hz / h) * Math.min(0.5, h * 2));
    const v = Math.min(3, Math.hypot(fx, fz));
    if (v > 0.02) {
      const k = (v / Math.hypot(fx, fz)) * dt;
      let [nx, nz] = [x + fx * k, z + fz * k];
      const d = Math.hypot(nx - s.x, nz - s.z);
      if (d > s.r) (nx = s.x + ((nx - s.x) * s.r) / d), (nz = s.z + ((nz - s.z) * s.r) / d);
      const went = Math.hypot(nx - x, nz - z);
      (x = nx), (z = nz);
      if (went > dt * 0.1) {
        e[i * 3 + 2]! += went;
        const p = (e[i * 3 + 2]! / (birdOf(b.f.cins).high * 0.3)) * Math.PI;
        q.yaw = yawOf(fx, fz);
        Object.assign(q.wing, { left: 0.75 * Math.sin(p), right: -0.75 * Math.sin(p), peck: 0, open: v > 1.6 ? 0.45 : 0, flap: v > 1.6 ? 0.5 * Math.sin(p * 3) : 0, push: 0.2 });
        if (w > 0.55 && b.song > 2) (b.song = 1.2), cry({ sound: 'tavuk', x, y: q.y, z, volume: 0.5, ref: 5, fade: 0.2 });
      }
    }
    // Faster than she can run: like the cats and dogs she ends up beside it, not under it.
    for (const t of threats) { const p = beside(t, x, z, 0.15); if (p) (x = p[0]), (z = p[1]); }
    e[i * 3] = x - q.x;
    e[i * 3 + 1] = z - q.z;
    q.x = x;
    q.z = z;
  };
  const calls = new Map<number, number>();
  const gull = (g: Glider, seconds: number, dt: number) => {
    // Its whole river may be far away: a rough look first.
    let best = 1e9;
    for (let i = 0; i < g.line.length; i += 8) best = Math.min(best, Math.hypot(g.line[i]! - eye.x, g.line[i + 1]! - eye.z));
    if (best > 260) return;
    const q = glide(g, along, g.floor, seconds, fly);
    const d = Math.hypot(q.x - eye.x, q.z - eye.z);
    if (d > 230) return;
    const c = (calls.get(g.id) ?? 6 + g.seed * 25) - dt;
    calls.set(g.id, c);
    if (c <= 0 && d < 90) calls.set(g.id, 11 + at2(g.id, Math.floor(seconds)) * 34), cry({ sound: 'marti', x: q.x, y: q.y, z: q.z, volume: 0.45, ref: 22, echo: 0.12 });
    if (d < 60) out.push({ id: g.id, cins: 'marti', x: q.x, y: q.y, z: q.z, is: 'ucuyor' });
    if (!drawn || !inView(q.x, q.y, q.z, 0.9)) return;
    const at = sheet.take(KTEXELS);
    if (at < 0) return;
    pose(birdOf('marti'), q.wing, sheet.data, at * 4);
    put('marti', d < 12 ? 0 : 1, q.x, q.y, q.z, q.yaw, 0, at, 0.95, coatOf('marti', g.seed), 1);
  };
  /** What a flock lets one hear while nothing happens. */
  const sing = (b: Band, dt: number, down: boolean, dark: boolean, hour: number, site: { x: number; z: number; at: Float32Array }) => {
    if ((b.song -= dt) > 0 || !down || dark) return;
    const { f } = b;
    const rest = at2(f.id, Math.floor(clock * 3));
    const y = site.at[1]!;
    if (f.cins === 'guvercin') { b.song = 9 + rest * 26; if (b.d < 30) cry({ sound: 'guvercin-gu', x: site.x, y, z: site.z, volume: 0.42, ref: 5 }); }
    else if (f.cins === 'serce') { b.song = 13 + rest * 24; if (b.d < 24) cry({ sound: 'serce', x: site.x, y, z: site.z, volume: 0.5, ref: 5, fade: 1.2 }); }
    else if (f.cins === 'karga') { b.song = 14 + rest * 40; if (b.d < 90) cry({ sound: 'karga', x: site.x, y, z: site.z, volume: 0.5, ref: 18, echo: 0.15 }); }
    else if (f.cins === 'tavuk') { b.song = 12 + rest * 16; if (b.d < 30) cry({ sound: 'tavuk', x: site.x, y, z: site.z, volume: 0.45, ref: 5, fade: 1 }); }
    else if (f.cins === 'horoz') { b.song = hour < 10 ? 22 + rest * 50 : 90 + rest * 200; if (b.d < 160 && rest < (hour < 10 ? 1 : 0.6)) cry({ sound: 'horoz-yakin', x: site.x, y, z: site.z, volume: 0.65, ref: 26, echo: 0.1 }); }
  };
  void (async () => {
    const around: Around = { ...o, taken: [] };
    const work = settle(around, zoo);
    // The map in the form in which places are looked for: in one piece, while the entry screen is still up.
    work.next();
    // Everybody else first: animals sit where nobody has a place.
    let taken: Around['taken'] | null = null;
    while (!gone && !(taken = o.taken() ?? null)) await new Promise((r) => setTimeout(r, 120));
    if (gone) return;
    let busy = 0;
    around.taken = taken!;
    for (let done = false; !done && !gone; ) {
      // Somebody may be playing already: a few milliseconds, then a real pause.
      const t = performance.now();
      while (!done && performance.now() - t < 4) done = !!work.next().done;
      busy += performance.now() - t;
      await new Promise((r) => setTimeout(r, o.unseen ? 0 : 5));
    }
    took = Math.round(busy);
    gather();
    placed = true;
    if (o.unseen) return;
    const r = await take(file, { priority: 'low' } as RequestInit);
    if (!r.ok) throw new Error(`hayvan gövdeleri: ${r.status}`);
    const bodies = openBodies(await r.arrayBuffer());
    if (!gone) dress(bodies);
  })().catch((e: unknown) => console.error('Hayvanlar yerleştirilemedi', e));
  return animals;
}
