import type { Kerb } from '../approach';
import { sidestep, walls, type Step, type Threat } from '../sidestep';
import { kerb as kerbOf } from '../traffic';
import * as THREE from 'three';
import type { WorldData } from '@shared/world';
import { clamp, ease, lerpAngle, smooth, wrap, yawOf, slicer } from '../math';
import { stride } from '../models/human';
import { TEL } from '../../telefon/butce';
import type { Quality } from '../worldApi';
import { buildMeshes } from './body';
import type { NpcShape } from './cloth';
import { Furniture, type Piece } from './furniture';
import { Arrivals } from '../arrive';
import { Plan } from './ground';
import { share } from './hours';
import { arrange, whereAt, type Fitting, type Konu, type Person, type Scene, type Slot, type Thing, type Where } from './place';
import { CLIPS, SPEAKING, type Clip } from './poses';

export type { Fitting, Konu } from './place';
/** `y` is the height of the feet; for seated people so much lower that `y + 1.6` is just above the head for everybody. */
export interface Npc { id: number; x: number; y: number; z: number; konu: Konu; tur?: string; kadin: boolean; yasli: boolean }
/** Direction and size help, but `speed` is enough. */
export interface Car { x: number; z: number; speed: number; vx?: number; vz?: number; r?: number; /** 'belediye' = municipal minibus: people waiting for it turn to its door. */ kind?: string; /** While it moves: all of it, as approach.ts sees it. */ body?: Threat }
export interface Npcs {
  group: THREE.Group;
  near(x: number, z: number, r: number): Npc[];
  update(dt: number, serverTime: number, hour: number, camera: THREE.Camera, cars: Car[], players?: { x: number; z: number }[]): void;
  talking(id: number, sure: number): void;
  setQuality(q: Quality): void;
  dispose(): void;
  /** For tests and the statistics of the page. */
  readonly scene: Scene;
  readonly ready: boolean;
  stats(): { people: number; shown: number; triangles: number; calls: number; ms: number };
}

/** How many are drawn at which distance level, how far, and how many triangles tables and people may have together. */
const LEVEL = {
  dusuk: { near: 0, mid: 3, low: 14, far: 26, range: 46, things: 40, budget: 40_000 },
  orta: { near: 2, mid: 7, low: 24, far: 60, range: 68, things: 80, budget: 90_000 },
  yuksek: { near: 5, mid: 14, low: 40, far: 130, range: 92, things: 130, budget: 170_000 },
} as const;
const CELL = 32;
const key = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);

/** What only this screen knows about a person: how he moves out of the way and whom he looks at. */
interface Live { p: Person; w: Where; d: number; y: number; yx: number; yz: number; ox: number; oz: number; head: number; nod: number; yaw: number; fear: number; step: Step | null; talk: number; here: boolean; seen: number }

export function createNpcs(o: {
  data: WorldData; groundAt: (x: number, z: number, y?: number) => number; quality: Quality;
  /** World.collide: keeps people out of trees, benches and parked cars. */
  collide?: (x: number, z: number, r: number, y: number) => { x: number; z: number; hit: boolean };
  /** World.kerb: metres to the carriageway, negative on it. */
  kerb?: (x: number, z: number, y?: number) => number;
  /** Passers-by near a place. */
  others?: (x: number, z: number) => readonly { x: number; z: number }[];
  /** World.slots: the drivable village buses. */
  slots?: Slot[];
  fittings?: Fitting[];
  /** The people of the streets (siviller.ts) as well as those of shops, tables and stops. */
  streets?: boolean;
  /** Phones, where somebody walks already: the shapes and poses come ready made, and nobody appears right before his eyes. */
  made?: { shapes: Record<NpcShape | Piece, THREE.BufferGeometry>; bones: THREE.DataTexture };
}): Npcs {
  const group = new THREE.Group();
  group.name = 'insanlar';
  const scene: Scene = { people: [], things: [] };
  const work = (function* () {
    const plan = new Plan(o.data, o.collide, o.groundAt, true);
    yield* plan.fill();
    yield* arrange({ data: o.data, plan, slots: o.slots ?? [], fittings: o.fittings ?? [], ...(o.streets ? { road: o.kerb ?? kerbOf(o.data) } : {}) }, scene);
  })();
  const meshes = buildMeshes(o.made?.shapes, o.made?.bones);
  const goods = new Furniture(LEVEL.yuksek.things, o.made?.shapes);
  const arrive = o.made ? new Arrivals<object>() : null;
  const crowds = [meshes.men, meshes.women, meshes.mid, meshes.low, meshes.far];
  group.add(...crowds.map((q) => q.mesh), goods.mesh);

  let level: { near: number; mid: number; low: number; far: number; range: number; things: number; budget: number } = LEVEL[o.quality];
  let ready = false;
  let filed = 0;
  let filedThings = 0;
  const people = new Map<number, Live[]>();
  const byId = new Map<number, Live>();
  /** Those on their way are nowhere at home: few enough to ask every one where he is. */
  const walkers: Live[] = [];
  let seconds = 0;
  const things = new Map<number, (Thing & { y: number })[]>();
  let live: Live[] = [];
  let tick = 0;
  let lastHour = -1;
  let shown = 0;
  let furniture = 0;
  let ms = 0;
  let clock = 0;
  const eye = new THREE.Vector3(1e9, 0, 0);
  const at = new THREE.Vector3();
  const view = new THREE.Frustum();
  const m = new THREE.Matrix4();
  const ball = new THREE.Sphere(new THREE.Vector3(), 1.3);
  const facing = new THREE.Vector3();
  let threats: Threat[] = [];
  const road: NonNullable<typeof o.kerb> = o.kerb ?? kerbOf(o.data);
  let halted: { x: number; z: number }[] = [];
  let before: { x: number; z: number }[] = [];
  const guess: { x: number; z: number }[] = [{ x: 0, z: 0 }];

  /** Everybody has a place on the grid by where he belongs; rounds are short. */
  const file = () => {
    for (; filed < scene.people.length; filed++) {
      const p = scene.people[filed]!;
      const l: Live = { p, w: { x: p.x, z: p.z, yaw: p.yaw, clip: p.clip, walk: false, away: false }, d: 0, y: NaN, yx: 1e9, yz: 1e9, ox: 0, oz: 0, head: 0, nod: 0, yaw: p.yaw, fear: 0, step: null, talk: 0, here: false, seen: -1 };
      byId.set(p.id, l);
      if (p.walk) {
        walkers.push(l);
        continue;
      }
      const k = key(p.x, p.z);
      (people.get(k) ?? people.set(k, []).get(k)!).push(l);
    }
    for (; filedThings < scene.things.length; filedThings++) {
      const t = scene.things[filedThings]!;
      const k = key(t.x, t.z);
      (things.get(k) ?? things.set(k, []).get(k)!).push({ ...t, y: NaN });
    }
  };
  const build = (budget: number) => {
    const until = performance.now() + budget;
    while (!ready && performance.now() < until) if (work.next().done) ready = true;
    file();
  };

  // Placing goes on while the town loads, in slices, so that nobody is missing when the player comes in.
  let gone = false;
  void (async () => {
    const tick = slicer(8);
    while (!ready && !gone) {
      build(4);
      await tick();
    }
  })().catch((e: unknown) => console.error('İnsanlar yerleştirilemedi', e));

  /** Who is around, four times a second. */
  const gather = (hour: number) => {
    const jump = Math.abs(hour - lastHour) > 0.15;
    lastHour = hour;
    const next: Live[] = [];
    const list: (Thing & { y: number; d: number })[] = [];
    const [cx, cz] = [Math.floor(at.x / CELL), Math.floor(at.z / CELL)];
    const n = Math.ceil(level.range / CELL);
    const consider = (l: Live) => {
      if (l.d > level.range) return;
      const due = share(l.p.curve, hour) > l.p.rank;
      // Nobody appears or vanishes before one's eyes, unless the clock was set.
      if (due !== l.here && (jump || l.seen < 0 || clock - l.seen > 0.6 || l.d > 45)) l.here = due;
      if (l.here && !arrive?.hold(l, l.d, inView(l.w.x, l.w.z, l.d))) next.push(l);
    };
    const inView = (x: number, z: number, d: number) => (x - at.x) * facing.x + (z - at.z) * facing.z > d * 0.5;
    arrive?.begin(clock, at.x, at.z);
    for (const l of walkers) {
      whereAt(l.p, seconds, l.w);
      l.d = Math.hypot(l.w.x - at.x, l.w.z - at.z);
      // Gone from here and back some other time: he comes with the hour then.
      if (l.d > level.range + 12) l.seen = -1;
      consider(l);
    }
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++) {
        const k = (cx + i) * 65536 + cz + j;
        for (const l of people.get(k) ?? []) {
          l.d = Math.hypot(l.p.x - at.x, l.p.z - at.z);
          consider(l);
        }
        for (const t of things.get(k) ?? []) {
          const d = Math.hypot(t.x - at.x, t.z - at.z);
          if (d < level.range && (t.rank < 0 || share(t.curve, hour) > t.rank) && !arrive?.hold(t, d, inView(t.x, t.z, d))) list.push(Object.assign(t, { d }));
        }
      }
    arrive?.end();
    live = next.sort((a, b) => a.d - b.d);
    list.sort((a, b) => a.d - b.d).length = Math.min(list.length, level.things);
    furniture = 0;
    for (const t of list) {
      if (Number.isNaN(t.y)) t.y = o.groundAt(t.x, t.z);
      furniture += goods.triangles[t.piece];
    }
    goods.fill(list);
  };

  const height = (l: Live, x: number, z: number): number => {
    if (Math.abs(l.yx - x) + Math.abs(l.yz - z) > 0.04) (l.y = o.groundAt(x, z, Number.isNaN(l.y) ? undefined : l.y + 1)), (l.yx = x), (l.yz = z);
    return l.y;
  };

  const soon: Where = { x: 0, z: 0, yaw: 0, clip: 'dur', walk: false, away: false };
  /** Who else is near a place, and where those are about to stand who make way. */
  const beside = (x: number, z: number, not: Live) => {
    const out: { x: number; z: number }[] = [];
    for (const q of live) {
      if (q === not || q.w.away || Math.abs(q.w.x - x) > 9 || Math.abs(q.w.z - z) > 9) continue;
      out.push({ x: q.w.x + q.ox, z: q.w.z + q.oz });
      if (q.step) out.push({ x: q.w.x + q.step.lx + q.step.nx * q.step.want, z: q.w.z + q.step.lz + q.step.nz * q.step.want });
    }
    return out;
  };
  /** Makes way for cars and for players on foot; the decision itself, and that it is kept, is in sidestep.ts. */
  const dodge = (l: Live, seconds: number, dt: number, players: { x: number; z: number }[]) => {
    const about = (t: { x: number; z: number }) => Math.abs(t.x - l.w.x) < 45 && Math.abs(t.z - l.w.z) < 45;
    const list: Threat[] = threats.filter((t) => about(t) && (!l.p.sit || t.vx * t.vx + t.vz * t.vz > 0.7));
    if (!l.p.sit) for (const q of players) if (Math.abs(q.x - l.w.x) < 4 && Math.abs(q.z - l.w.z) < 4) list.push({ x: q.x, z: q.z, vx: 0, vz: 0, r: 0.3 });
    if (!list.length && !l.step) {
      l.ox = l.oz = 0;
      l.fear -= dt;
      return;
    }
    const v = l.w.walk ? (l.p.walk?.v ?? 1.05) : 0;
    l.step = sidestep(l.step, l.w.x, l.w.z, -Math.sin(l.w.yaw) * v, -Math.cos(l.w.yaw) * v, dt, list, !o.collide || Number.isNaN(l.y) ? () => false : walls(l.w.x, l.w.z, (x, z) => o.collide!(x, z, 0.24, l.y)), { kerb: ((x, z) => road(x, z, l.y)) satisfies Kerb, others: (x, z) => [...beside(x, z, l), ...(o.others?.(x, z) ?? [])], ...(l.w.walk ? { ahead: (t, out) => (whereAt(l.p, seconds + t, soon), (out.x = soon.x), (out.z = soon.z)) } : {}) });
    const s = l.step;
    l.ox = s?.x ?? 0;
    l.oz = s?.z ?? 0;
    l.fear = s?.car && s.hold > 0 ? Math.max(l.fear, 0.25) : l.fear - dt;
    if (l.fear > 0 && threats.length) {
      const t = threats.reduce((a, b) => (Math.hypot(a.x - l.w.x, a.z - l.w.z) < Math.hypot(b.x - l.w.x, b.z - l.w.z) ? a : b));
      l.yaw = lerpAngle(l.yaw, yawOf(t.x - l.w.x, t.z - l.w.z), ease(6, dt));
    }
  };

  const npcs: Npcs = {
    group,
    scene,
    get ready() {
      return ready;
    },
    near(x, z, r) {
      const out: { n: Npc; d: number }[] = [];
      for (const l of live) {
        if (l.w.away || Number.isNaN(l.y)) continue;
        const [px, pz] = [l.w.x + l.ox, l.w.z + l.oz];
        const d = Math.hypot(px - x, pz - z);
        if (d < r) out.push({ d, n: { id: l.p.id, x: px, y: l.y + (l.p.sit && !l.ox && !l.oz ? -0.4 : (l.p.body.h - 1) * 1.7), z: pz, konu: l.p.konu, tur: l.p.tur, kadin: l.p.kadin, yasli: l.p.yasli } });
      }
      return out.sort((a, b) => a.d - b.d).map((q) => q.n);
    },
    update(dt, serverTime, hour, camera, cars, players) {
      const start = performance.now();
      if (!ready) build(3);
      seconds = serverTime / 1000;
      clock += dt;
      camera.updateMatrixWorld();
      at.setFromMatrixPosition(camera.matrixWorld);
      camera.getWorldDirection(facing);
      if ((tick -= dt) <= 0 || at.distanceToSquared(eye) > 16 || Math.abs(hour - lastHour) > 0.15) {
        tick = 0.25;
        eye.copy(at);
        gather(hour);
      }
      if (!players) {
        // The camera follows a few metres behind the player.
        guess[0]!.x = at.x + facing.x * 4;
        guess[0]!.z = at.z + facing.z * 4;
        players = guess;
      }
      threats = [];
      halted = cars.filter((c) => c.kind === 'belediye' && Math.abs(c.speed) < 1);
      for (const c of cars) {
        if (Math.abs(c.x - at.x) > 95 || Math.abs(c.z - at.z) > 95) continue;
        if (c.body) {
          threats.push(c.body);
          continue;
        }
        let [vx, vz] = [c.vx ?? 0, c.vz ?? 0];
        if (c.vx === undefined && Math.abs(c.speed) > 0.5 && dt > 0) {
          // Only the speed is known: the way it goes follows from where it was a moment ago.
          let best = 4;
          for (const b of before) {
            const d = Math.hypot(b.x - c.x, b.z - c.z);
            if (d < best && d > 1e-4) (best = d), (vx = ((c.x - b.x) / d) * Math.abs(c.speed)), (vz = ((c.z - b.z) / d) * Math.abs(c.speed));
          }
        }
        threats.push({ x: c.x, z: c.z, vx, vz, r: c.r ?? 1.25 });
      }
      if (dt > 0) before = cars.map((c) => ({ x: c.x, z: c.z }));

      m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      view.setFromProjectionMatrix(m);
      for (const q of crowds) q.begin();
      let [near, mid, low, far] = [0, 0, 0, 0];
      // Whatever the tables and the people close by leave of the budget goes to those further away.
      let left = level.budget - furniture;
      for (const l of live) {
        whereAt(l.p, seconds, l.w);
        if (l.w.away) {
          l.ox = l.oz = l.fear = 0;
          l.step = null;
          l.yaw = l.w.yaw;
          continue;
        }
        if (l.d < 40) dodge(l, seconds, dt, players);
        const [x, z] = [l.w.x + l.ox, l.w.z + l.oz];
        const y = height(l, x, z);
        const talks = l.talk > clock;
        const off = Math.hypot(l.ox, l.oz);

        // Whom he looks at: the nearest player, longer and from further away while talking.
        let [head, nod] = [0, 0];
        if (l.d < 24) {
          let best = talks ? 14 : 4.6;
          for (const q of players) {
            const d = Math.hypot(q.x - x, q.z - z);
            if (d >= best || d < 0.3) continue;
            best = d;
            const a = wrap(yawOf(q.x - x, q.z - z) - l.yaw);
            const back = Math.abs(a) > 2.1 && !talks;
            head = back ? 0 : clamp(a, -1.15, 1.15);
            nod = back ? 0 : l.p.sit ? 0.12 : 0;
          }
          if (!talks) head *= smooth(4.6, 3.2, best);
        }
        l.head += (head - l.head) * ease(5, dt);
        l.nod += (nod - l.nod) * ease(5, dt);
        // Standing people turn their body to the one they talk to.
        const aside = l.step && Math.abs(l.step.s) > 0.25 ? yawOf(l.step.nx * l.step.s, l.step.nz * l.step.s) : null;
        const want = aside !== null ? aside : talks && !l.p.sit && !l.w.walk ? l.yaw + clamp(head, -1.2, 1.2) * 0.9 : l.w.yaw;
        const bus = l.p.kind === 'minibus' && !talks ? halted.find((c) => Math.hypot(c.x - x, c.z - z) < 14) : undefined;
        if (bus && l.fear <= 0) l.yaw = lerpAngle(l.yaw, yawOf(bus.x - x, bus.z - z), ease(2.5, dt));
        else if (l.fear <= 0) l.yaw = lerpAngle(l.yaw, want, ease(talks ? 2.5 : 6, dt));

        ball.center.set(x, y + 0.9, z);
        if (l.d < 0.7 || !view.intersectsSphere(ball)) continue;
        l.seen = clock;
        let clip: Clip = l.w.clip;
        let [mask, lift] = [l.p.body.mask, l.p.lift];
        if (l.fear > 0) (clip = 'elkaldir'), (lift = 0);
        else if (l.step && Math.abs(l.step.s) > 0.25) (clip = 'yuru'), (lift = 0);
        else if (l.w.walk) clip = l.p.walk ? l.p.clip : l.p.kind === 'cayci' ? 'tepsiYuru' : 'yuru';
        else if (off > 0.3 && l.p.sit) (clip = 'dur'), (lift = 0);
        else if (talks) clip = l.p.konu === 'muavin' ? 'cagir' : (SPEAKING[clip] ?? clip);
        // What belongs to an activity is put down with it.
        if (clip !== l.p.clip) mask &= ~(512 | 8192 | 16384 | (clip === 'otAnlat' || clip === 'konus' || clip === 'yuru' || clip === 'elkaldir' || clip === 'dur' ? 128 : 0));
        const body = mask === l.p.body.mask ? l.p.body : { ...l.p.body, mask };
        const pace = l.p.walk?.v ?? 1.05;
        const phase = l.w.walk ? (seconds * pace) / (stride(pace) * (l.p.walk ? body.h : 1)) + l.p.phase : seconds / CLIPS[clip].sec + l.p.phase * 7;
        const fine = l.p.kadin ? meshes.women : meshes.men;
        if (l.d < 9 && near < level.near) near++, (left -= fine.triangles), fine.add(x, y + lift, z, l.yaw, body, clip, phase, l.head, l.nod);
        else if (l.d < 24 && mid < level.mid && left > meshes.mid.triangles) mid++, (left -= meshes.mid.triangles), meshes.mid.add(x, y + lift, z, l.yaw, body, clip, phase, l.head, l.nod);
        else if (l.d < 46 && low < level.low && left > meshes.low.triangles) low++, (left -= meshes.low.triangles), meshes.low.add(x, y + lift, z, l.yaw, body, clip, phase, l.head, l.nod);
        else if (far < level.far && left > meshes.far.triangles) far++, (left -= meshes.far.triangles), meshes.far.add(x, y + lift, z, l.yaw, body, clip, phase, l.head, l.nod);
      }
      shown = 0;
      for (const q of crowds) shown += q.end();
      const took = performance.now() - start;
      if (ready) ms += (took - ms) * 0.02;
    },
    talking(id, sure) {
      const l = byId.get(id);
      if (l) l.talk = clock + sure;
    },
    setQuality(q) {
      const l = LEVEL[q], k = TEL.pay.yaya;
      level = k === 1 ? l : { near: l.near, mid: l.mid, low: Math.round(l.low * k), far: Math.round(l.far * k), range: l.range * k, things: Math.round(l.things * k), budget: l.budget * k };
      goods.mesh.userData.mayCast = true;
      tick = 0;
      for (const k of [meshes.men, meshes.women, meshes.mid]) k.mesh.castShadow = q !== 'dusuk';
      goods.mesh.castShadow = q === 'yuksek';
    },
    stats() {
      const all = crowds;
      return { people: scene.people.length, shown, triangles: all.reduce((a, q) => a + q.mesh.count * q.triangles, 0) + furniture, calls: all.filter((q) => q.mesh.visible).length + (goods.mesh.visible ? 1 : 0), ms };
    },
    dispose() {
      gone = true;
      for (const q of crowds) q.dispose();
      meshes.bones.dispose();
      goods.dispose();
      group.removeFromParent();
    },
  };
  npcs.setQuality(o.quality);
  return npcs;
}
