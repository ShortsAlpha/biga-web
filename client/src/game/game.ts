import * as THREE from 'three';
// First of all: it changes three's fog and tone pieces, before any material is compiled.
import { createView, type View } from '../render/index';
import { programsOf, type Programs } from '../render/programs';
import { ANIMS, FLAG, STATE_HZ, bigaHour, cm, mil, type Kind, type PlayerInfo, type Pose, type ServerMsg, type VehicleInfo } from '@shared/protocol';
import { Net } from '../net/net';
import { photo, setPhotoKey } from '../net/photos';
import { Lag, Track, type State } from '../net/track';
import * as fixes from '../ui/fixes';
import { squareAt } from '../ui/names';
import { sharper } from '../ui/photo/formats';
import * as ui from '../ui/state';
import { Sound, type Heard } from './audio';
import { FRIEND } from './friend';
import { actors } from './actors';
import { Avatar } from './avatar';
import { Bird, streetNear, type Pose as View3 } from './bird';
import { Border, heart, playArea } from './border';
import { Rig, type Followed } from './camera';
import { PhotoCam } from './photocam';
import type { PoseName } from './pozlar';
import { STEP, forward, makeCar, shapeOf, stepCar, type Car, type Obstacle } from './car';
import { Crowd, type Seen } from './crowd';
import { Approach, type Threat } from './approach';
import { Footing, Marks, Smoke } from './effects';
import { buildFleet, type Home } from './fleet';
import { Input } from './input';
import type { Lines } from './lines';
import { clamp, ease, inside, lerp, lerpAngle, besides, inSteps, slicer, smooth, wrap, yawOf } from './math';
import { KAHVE_MASA } from '../world/places';
import { inQuiet } from '../world/sehitlik';
import { inHazire } from '../world/sehitlikmah';
import { atWheel, driverLook, seated } from './drivers';
import { type Look } from './models/human';
import { createAnimals, type Animals } from './hayvan';
import { createNpcs, type Npcs } from './npc';
import { oddHouses } from './npc/doors';
import { share } from './npc/hours';
import { baking } from './npc/poses';
import { shapes } from './npc/shapes';
import { buildPeople } from './people';
import { TOWN } from './models/shell';
import { lift } from './models/vehicles/sway';
import { letter } from './models/vehicles/signs';
import { asTown, placeCounts, readSeats, type Left } from './seats';
import { SPECS } from './specs';
import { Ride, River, Talk, whoIs, type Place3, type Topic } from './talk';
import { mend, outNow, type Loop, type Spot } from './traffic';
import { Lamps } from './lamps';
import { signalsOf } from './signals';
import { DRAWN, Flow, Street, atLight, type Blocker, type Eye, type Held } from './flow';
import { VehicleMesh, nameOf } from './vehicleMesh';
import { makeWalker, stepWalker, type Walker } from './walker';
import { TEL } from '../telefon/butce';
import { adim } from '../telefon/kutu';
import { goz } from '../telefon/goz';
import { BASAMAK, Yonetici } from '../telefon/yonetici';
import { took } from '../world/olcum';
import { pbrWorkers } from '../world/pbr';
import type { Chair, Quality, World } from './worldApi';

/** A vehicle that stands or is driven by a player. */
interface Veh {
  id: string;
  kind: Kind;
  color: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  vx: number;
  vz: number;
  steer: number;
  spin: number;
  leanP: number;
  leanR: number;
  heave: number;
  f: number;
  seats: number[];
  /** The server knows it: somebody has used it. */
  known: boolean;
  /** Height and tilt are taken from the ground once it is looked at. */
  settled: boolean;
  home: Home | null;
}
interface Taxi { loop: Loop; flow: Flow; spot: Spot; y: number; pitch: number; spin: number; steer: number; yaw: number; near: boolean; honk: number; /** Of a minibus at its stop, 0..1. */ door: number; /** Sits on a scooter. */ rider?: Look }
interface Friend { info: PlayerInfo; track: Track; s: State; shown: boolean; avatar: Avatar; speed: number }

const START: Omit<Veh, 'id' | 'kind' | 'color' | 'x' | 'z' | 'yaw'> = {
  y: 0, pitch: 0, roll: 0, vx: 0, vz: 0, steer: 0, spin: 0, leanP: 0, leanR: 0, heave: 0, f: 0, seats: [], known: false, settled: false, home: null,
};
/** Cats, dogs and birds (hayvan/); `?hayvan=0` leaves them out, for measuring. */
const ANIMALS = new URLSearchParams(location.search).get('hayvan') !== '0';
/** How long something may be missing from the picture because its shader is late, ms. */
const PATIENCE = 4000;
/** Pictures taken around the start square before the door opens. */
const LOOKS = 24;
/** Phones: so far around the start, metres, everything is there before one may enter. */
const SIGHT = 130;
const empty = (kind: Kind): number[] => Array<number>(SPECS[kind].seats.length).fill(0);

/** What the traffic worker delivers. */
export interface TrafficPlan { /** Worked out here because the published file could not be had: these cars are others than everybody else's. */ own?: boolean; loops: Promise<Loop[]>; lines(signs: { x: number; z: number }[]): Promise<Lines> }

export class Game {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.12, 4000);
  readonly renderer: THREE.WebGLRenderer;
  private readonly view: View;
  private readonly programs: Programs;
  readonly input: Input;
  readonly sound = new Sound();
  readonly net: Net;
  world!: World;
  border!: Border;
  playing = false;

  private rig = new Rig(this.camera);
  /** The camera of the photo mode, while that is open. */
  photo: PhotoCam | null = null;
  /** The camera over the roofs: the map, and the way down into a street. */
  bird!: Bird;
  private me = makeWalker(0, 0, 0, 0);
  private was = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  private avatar: Avatar | null = null;
  private myId = 0;
  private seat = -1;
  private ride: Veh | null = null;
  private car: Car | null = null;
  private pending: { id: string; until: number } | null = null;
  private leaving = false;
  /** Sitting on a chair or bench, and where one stood before. */
  private chair: { at: Chair; from: { x: number; y: number; z: number } } | null = null;
  private chairs: Chair[] = [];
  private left = 0;
  /** Hardest knock of the own car since the bus passengers were last asked. */
  private bump = 0;
  private jump = false;
  /** For the friend's car, known only inside the room. */
  private plate: string | undefined;
  /** Seconds one has pushed without moving, and seconds one may still pass through chairs. */
  private held = 0;
  private slip = 0;
  private sitters = new Set<number>();
  private horn = false;
  private lamps: boolean | null = null;
  private sinceState = 0;
  private lastSent = '';
  private lastSentAt = 0;
  private jumped = false;
  private lastRoad = 0;
  /** The car just left: until the server confirms, its list may still have us in it. */
  private outOf: Left | null = null;
  private readonly lag = new Lag();
  /** Moment at which friends are drawn, server clock. */
  private shownAt = 0;

  private readonly vehs = new Map<string, Veh>();
  private readonly friends = new Map<number, Friend>();
  private taxis: Taxi[] = [];
  /** See TrafficPlan.own. */
  private ownCars = false;
  private street = new Street([]);
  private signals: Lamps | null = null;
  private trafficAt = 0;
  private crowd: Crowd | null = null;
  private readonly approach = new Approach();
  private readonly cars = new VehicleMesh();
  private readonly marks = new Marks();
  private readonly smoke = new Smoke();
  private readonly footing = new Footing();
  private readonly head = new THREE.SpotLight('#ffeccc', 0, 60, 0.62, 0.55, 1.1);
  private readonly beacon: THREE.Mesh;
  private readonly look = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private readonly talk = new Talk(this.sound);
  private river: River | null = null;
  /** People who belong to a place: at shop doors, tea-house tables, buses. */
  private npcs: Npcs | null = null;
  private animals: Animals | null = null;
  private bus: { v: Veh; ride: Ride } | null = null;
  private greeted = new Set<object>();
  private passed = new Set<number>();
  private slides = new Map<string, number>();
  private honked = new Set<string>();
  private wet = new Set<string>();
  private crashes: { x: number; z: number }[] = [];
  private talkAt = 0;
  private last = 0;
  private hudAt = 0;
  private flyT = 0;
  /** Pictures drawn so far from the start square while the entry screen is still up; null outside of that. */
  private showing: number | null = null;
  private prepared = false;
  private holding = false;
  private center = { x: 0, z: 0 };
  private scale = 1;
  private frames: number[] = [];
  /** Milliseconds from the finished world to each step of the preparation. */
  private readonly took: Record<string, number> = {};
  /** Longest time each part of a frame has taken since it was last asked, ms. */
  private readonly worst: Record<string, number> = {};
  private lap(name: string, since: number): number {
    const t = performance.now();
    this.worst[name] = Math.max(this.worst[name] ?? 0, Math.round((t - since) * 10) / 10);
    return t;
  }
  private measured = { fps: 0, calls: 0, triangles: 0, cpu: 0 };
  private slow = 0;
  /** Phones: watches the pace and makes the picture lighter or richer. */
  private tempo: Yonetici | null = null;
  /** Called before every picture while somebody plays: the fingers on the screen hand in what they do. */
  before: (() => void) | null = null;
  private tried = 0;
  private trials: number[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: TEL.aa, powerPreference: 'high-performance' });
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false;
    // Asking whether a shader is fine makes the page wait for it; programs.ts asks when it is finished anyway.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.programs = programsOf(this.renderer);
    this.programs.patience = Infinity;
    // Before the world is built, so that its programs are compiled for the final picture at once.
    this.view = createView({ renderer: this.renderer, scene: this.scene, camera: this.camera, quality: ui.settings.value.quality });
    this.input = new Input(canvas);
    this.net = new Net({
      message: (m) => this.receive(m),
      status: (s, why) => {
        ui.net.value = s;
        // Not his fault, and nothing he has to do: the game goes on as for everybody without an invitation.
        if (why === 'davet') ui.friend.value = false;
        else if (why) ui.netError.value = why;
        if (s === 'koptu') this.pending = null;
        if (s === 'yalniz') this.alone();
      },
      pose: () => (this.world ? this.myPose() : undefined),
    });
    // It stays where it is; what moves in it still says so for itself.
    this.scene.matrixAutoUpdate = false;
    this.head.target.position.set(0, 0, -1);
    this.scene.add(this.head, this.head.target);
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 160, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#ffb020', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.beacon.visible = false;
    this.scene.add(this.beacon, this.cars.group, this.marks.mesh, this.smoke.mesh, this.footing.mesh);
    const size = () => this.resize();
    addEventListener('resize', size);
    size();
    canvas.addEventListener('click', (e) => {
      if (!this.playing) return;
      this.sound.start();
      if ((e as PointerEvent).pointerType === 'touch') return;
      if (ui.panel.value === 'yok') this.input.lock();
    });
    document.addEventListener('pointerlockchange', () => {
      // Granted late, when a window is open already or somebody has gone elsewhere: give it back at once.
      if (this.input.locked && (this.input.busy || !document.hasFocus())) this.input.unlock();
      ui.locked.value = this.input.locked;
    });
    if (this.input.free) ui.locked.value = true;
    document.addEventListener('visibilitychange', () => this.visibility());
  }

  /** Before the world is built, so that the shaders of people are translated beside those of the town. */
  cast(): void {
    this.scene.add(actors(ui.settings.value.quality !== 'dusuk'));
  }

  /** Everything that follows from the world; runs behind the entry screen in small slices. */
  async load(world: World, traffic: () => Promise<TrafficPlan>, onProgress: (p: number, text?: string) => void = () => {}, start: { x: number; z: number; yaw?: number | undefined } | null = null): Promise<void> {
    const t0 = performance.now();
    let from = t0;
    const step = (name: string) => {
      took(`oyun: ${name}`, from);
      from = performance.now();
      this.took[name] = Math.round(from - t0);
    };
    this.world = world;
    ui.town.value = world.data;
    this.border = new Border(playArea(world.data));
    this.bird = new Bird(this.camera, world, this.border);
    this.center = heart(world.data);
    this.quality(ui.settings.value.quality);
    this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
    // Phones: behind the player's back, when he is in the street already.
    const later = this.streetFirst;
    const populate = async (): Promise<void> => {
      onProgress(0, 'Arabalar yola çıkıyor');
      // Nobody plays yet, so the pieces may be longer than a frame.
      const tick = later ? besides() : slicer(24);
      // Made in a worker while the cars are placed here.
      const bodies = later ? shapes(tick) : null;
      if (!later) await world.late?.(tick);
      await this.cars.models(tick);
      const plan = await traffic();
      await letter(tick);
      const signs = (world.fittings ?? []).filter((f) => f.kind === 'minibus');
      const [loops, lines] = await Promise.all([plan.loops, plan.lines(signs.map(({ x, z }) => ({ x, z })))]);
      ui.lines2.value = lines.lines;
      this.ownCars = !!plan.own;
      adim('+park');
      // Cars are left where no traffic comes by.
      for (const h of await buildFleet(world.data, world, this.border, this.center, world.slots, tick, { ...world.parking, loops: [...lines.loops, ...loops] })) this.vehs.set(h.id, { ...START, ...h, seats: empty(h.kind), home: h });
      step('park');
      step('trafik');
      onProgress(0.15, 'Biga’lılar sokağa çıkıyor');
      const mended: Loop[] = [];
      for (const l of [...lines.loops, ...loops]) {
        mended.push(mend(l));
        await tick();
      }
      this.taxis = mended.map((loop) => ({ loop, flow: new Flow(), spot: { x: 0, z: 0, yaw: 0, v: 0, bridge: false }, y: 0, pitch: 0, spin: 0, steer: 0, yaw: 0, near: false, honk: 0, door: 0 }));
      adim('+yayalar');
      const lights = signalsOf(world.data);
      this.street = new Street(this.taxis, lights);
      this.signals = world.signals ? new Lamps(world.signals, lights) : null;
      const people = await buildPeople(world.data, world, this.border, this.center, tick);
      const made = bodies && (await bodies);
      this.crowd = new Crowd(people, world, made ? { near: TEL.insan ? made.crowdNear : made.crowdFar.clone(), far: made.crowdFar } : undefined);
      await tick();
      const poses = made && TEL.insan ? await inSteps(baking(), tick) : null;
      adim('+insanlar');
      await tick();
      if (TEL.insan) this.npcs = createNpcs({ ...(made && poses ? { made: { shapes: made, bones: poses } } : {}), streets: true, data: world.data, groundAt: world.groundAt, collide: world.collide, ...(world.kerb ? { kerb: world.kerb } : {}), others: (x, z) => this.crowd?.beside(x, z) ?? [], quality: ui.settings.value.quality, ...(world.slots ? { slots: world.slots } : {}), ...(world.fittings || lines.lines.length ? { fittings: [...(world.fittings ?? []).filter((f) => f.kind !== 'minibus' || !lines.lines.length), ...stops(lines)] } : {}) });
      if (this.npcs) this.scene.add(this.npcs.group);
      this.crowd.others = (x, z) => this.npcs?.near(x, z, 5) ?? [];
      this.crowd.riders = (add) => {
        // Whoever is drawn has a driver; phones draw fewer, and from high above nobody would see him.
        const { x, z, up, drawn } = this.stage;
        if (up > 200) return;
        for (const t of this.taxis) {
          const { kind, id } = t.loop;
          const clip = t.near && !Number.isNaN(t.y) && Math.hypot(t.spot.x - x, t.spot.z - z) < drawn ? atWheel(kind, this.cars.clear.has(id)) : null;
          if (!clip) continue;
          const l = (t.rider ??= driverLook(kind, id));
          const p = seated(kind, { x: t.spot.x, y: t.y, z: t.spot.z, yaw: t.yaw, pitch: t.pitch }, l.size);
          add(p.x, p.y, p.z, t.yaw, l, clip);
        }
      };
      adim('+hayvanlar');
      await tick();
      if (ANIMALS && TEL.hayvan) this.animals = this.zoo();
      step('yaya');
      this.scene.add(this.crowd.group);
      this.quality(ui.settings.value.quality);
      step('hepsi');
    };
    if (!later) await populate();
    this.river = new River(world.data);
    this.chairs = [...(world.seats ?? [])];
    // Two people fit on a bench.
    for (const b of world.fittings ?? []) if (b.kind === 'bank') for (const m of [-0.41, 0.41]) {
      const [x, z] = [b.x + Math.cos(b.yaw) * m, b.z - Math.sin(b.yaw) * m];
      this.chairs.push({ x, y: world.groundAt(x, z) + 0.45, z, yaw: b.yaw });
    }
    // The coffee house in the yard off Kasaplar Sokak: four chairs at every table; those with a guest on them are refused by freeChair.
    for (const [tx, tz, turn] of KAHVE_MASA) for (let q = 0; q < 4; q++) {
      const w = turn + (q * Math.PI) / 2, [x, z] = [tx + Math.cos(w) * 0.66, tz + Math.sin(w) * 0.66];
      this.chairs.push({ x, y: world.groundAt(x, z) + 0.45, z, yaw: yawOf(tx - x, tz - z) });
    }
    if (world.stream) world.stream.clock = () => this.net.now();
    if (world.rooms) {
      world.rooms.clock = () => this.net.now();
      void world.rooms.photos(photo);
    }
    // Phones: the page may answer a finger between the pieces.
    const breath = () => (TEL.on ? new Promise<void>((r) => setTimeout(r)) : undefined);
    await breath();
    this.sound.town(world.data, world.slots);
    this.sound.time(() => this.net.now());
    await breath();
    if (later) {
      this.quality(ui.settings.value.quality);
      const far = await this.front(onProgress, start);
      step('ilk sokak');
      ui.ready.value = true;
      void this.follow(populate, far).catch((e: unknown) => {
        adim(`arkadan gelen kaldı: ${String(e).slice(0, 100)}`);
        console.error('Arabalar ve insanlar gelemedi', e);
      }).finally(() => ((this.programs.patience = PATIENCE), (this.programs.sealed = true)));
      return;
    }
    await this.rehearse(onProgress, start);
    step('prova');
    this.programs.patience = PATIENCE;
    this.programs.sealed = true;
    pbrWorkers(2);
    ui.ready.value = true;
  }

  /** Phones, alone in the town: into the street as soon as it stands; what is further away and everybody else comes while one walks. */
  get streetFirst(): boolean {
    return TEL.on && !ui.friend.peek();
  }
  /** The street one starts in: its programs, its pieces, its houses. Returns what is not needed for it, the nearest first. */
  private async front(onProgress: (p: number, text?: string) => void, start: { x: number; z: number; yaw?: number | undefined } | null): Promise<THREE.Object3D[]> {
    onProgress(0.2, 'Başlangıç sokağı hazırlanıyor');
    if (start) {
      this.prepared = true;
      this.teleport(start.x, start.z, start.yaw);
    } else this.prepare();
    const { x, z } = this.me, ball = new THREE.Sphere();
    const near: THREE.Object3D[] = [], far: { o: THREE.Object3D; d: number }[] = [];
    this.scene.updateMatrixWorld();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh & { isPoints?: boolean; isSprite?: boolean };
      if (!(m.isMesh || m.isPoints || m.isSprite) || o.layers.mask !== 1) return;
      o.layers.mask = 2;
      // Copies choose for themselves what is near; for all else its size and place decide.
      let d = 0;
      if (m.isMesh && m.frustumCulled && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && m.geometry.boundingSphere) {
        ball.copy(m.geometry.boundingSphere).applyMatrix4(m.matrixWorld);
        d = Math.max(0, Math.hypot(ball.center.x - x, ball.center.z - z) - ball.radius);
      }
      if (d < SIGHT) near.push(o);
      else far.push({ o, d });
    });
    // The own figure is drawn by the program of the one that waits in the wings.
    const self: THREE.Object3D[] = [];
    this.scene.getObjectByName('prova')?.traverse((o) => (o as THREE.SkinnedMesh).isSkinnedMesh && self.push(o));
    const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
    const first = [...near.filter(shown), ...self];
    adim('+programlar');
    await this.view.warm((p) => onProgress(0.25 + p * 0.5), first);
    adim('-programlar');
    await this.unwrap(near);
    this.showing = 0;
    const late = performance.now() + 4000;
    while (this.showing !== null && !document.hidden && (this.showing < 8 || (performance.now() < late && this.world.here?.() === false))) {
      onProgress(0.8 + 0.2 * Math.min(1, this.showing / 8));
      await new Promise((r) => setTimeout(r, 30));
    }
    this.showing = null;
    adim('-ilk kareler');
    return far.sort((a, b) => a.d - b.d).map((q) => q.o);
  }
  /** While he walks: the pieces further away with every picture a few, the other programs one by one, then traffic, cars and people. */
  private async follow(populate: () => Promise<void>, far: THREE.Object3D[]): Promise<void> {
    const picture = () => new Promise<void>((r) => {
      const end = setTimeout(r, 200);
      requestAnimationFrame(() => (clearTimeout(end), r()));
    });
    const uncover = async () => {
      // Drawn only once he is in the street; before that they would all go to the graphics card with the first picture.
      while (!this.playing) await new Promise((r) => setTimeout(r, 100));
      adim(`+uzak parçalar ${far.length}`);
      while (far.length) {
        for (const o of far.splice(0, 3)) o.layers.mask = 1;
        await picture();
        await picture();
      }
      adim('-uzak parçalar');
    };
    const pieces = uncover();
    // His first steps belong to him.
    await new Promise((r) => setTimeout(r, 1200));
    adim('+geç gelenler');
    await this.cars.models(besides());
    await this.world.late?.(besides());
    adim('-geç gelenler');
    adim('+öteki programlar');
    await this.view.warm();
    adim('-öteki programlar');
    await populate();
    // Something may have been parked where he stands.
    if (this.playing && !this.ride && !this.chair) {
      const { v, d } = this.closest();
      if (v && d < 0.4) this.teleport(this.me.x, this.me.z, this.me.yaw);
    }
    pbrWorkers(2);
    await pieces;
    // Its shaders are there and stay; the figures themselves, with all their bones, need no place in every picture any more.
    this.scene.getObjectByName('prova')?.removeFromParent();
    adim('her şey geldi');
  }

  /**
   * Everything that appears only after joining is made ready behind the entry screen: the shaders of players and people, and the
   * houses, trees and textures around the place where one starts.
   */
  private async rehearse(onProgress: (p: number, text?: string) => void, start: { x: number; z: number; yaw?: number | undefined } | null): Promise<void> {
    onProgress(0.3, 'Işık ve gölgeler hazırlanıyor');
    adim('+programlar');
    await this.view.warm((p) => onProgress(0.3 + p * 0.5));
    adim('-programlar');
    onProgress(0.8, 'Başlangıç sokağı hazırlanıyor');
    // Where the entry screen would send the player if he changed nothing.
    if (start) {
      this.prepared = true;
      this.teleport(start.x, start.z, start.yaw);
    } else this.prepare();
    if (TEL.on) await this.unwrap();
    // From the start square in every direction, as somebody would who looks around there.
    this.showing = 0;
    const late = performance.now() + 5000;
    // And until the houses around it are there, if that does not take long.
    while (this.showing !== null && !document.hidden && (this.showing < LOOKS || (performance.now() < late && this.world.here?.() === false))) {
      onProgress(0.8 + 0.2 * Math.min(1, this.showing / LOOKS));
      await new Promise((r) => setTimeout(r, 30));
    }
    this.showing = null;
    adim('-ilk kareler');
  }
  /**
   * Phones: the first picture would send the whole town to the graphics card at one stroke, some hundred megabytes that lie in the page
   * a second time meanwhile. So it is uncovered a few pieces at a time, and after each the card is waited for.
   */
  private async unwrap(some_?: THREE.Object3D[]): Promise<void> {
    const covered: THREE.Object3D[] = some_ ?? [];
    if (!some_) this.scene.traverse((o) => {
      const m = o as THREE.Mesh & { isPoints?: boolean; isSprite?: boolean };
      if ((m.isMesh || m.isPoints || m.isSprite) && o.layers.mask === 1) (o.layers.mask = 2), covered.push(o);
    });
    const gl = this.renderer.getContext();
    const nameOfPiece = (o: THREE.Object3D | null): string => (o ? o.name || nameOfPiece(o.parent) : 'sahne');
    let last = '';
    while (covered.length) {
      const some = covered.splice(0, TEL.parca);
      const names = [...new Set(some.map(nameOfPiece))].join(',').slice(0, 60);
      if (names !== last) adim(`kare: ${(last = names)}`);
      for (const o of some) o.layers.mask = 1;
      this.showing = 0;
      // Drawn by the usual loop; a hidden page draws nothing and must not wait for ever.
      const end = performance.now() + 400;
      while (this.showing === 0 && !document.hidden && performance.now() < end) await new Promise((r) => setTimeout(r, 8));
      gl.finish();
    }
    adim('+ilk kareler');
  }

  /** A place to start from, before the server is told where we are. */
  prepare(): void {
    if (this.playing) return;
    // Chosen while the town was loading; somebody may have parked there since.
    if (this.prepared) return this.teleport(this.me.x, this.me.z, this.me.yaw);
    this.prepared = true;
    // One of the squares everybody knows, another one every day, so that friends who come one after the other meet at once.
    const { data } = this.world;
    const squares = data.areas.filter((a) => a.kind === 'plaza' && a.name);
    const day = Math.floor(Date.now() / 8.64e7);
    for (let i = 0; i < squares.length; i++) {
      const s = this.openSpot(squares[(day + i) % squares.length]!.p);
      if (!s) continue;
      const a = Math.random() * 6.28;
      this.teleport(s.x + Math.cos(a) * 1.2, s.z + Math.sin(a) * 1.2, s.yaw);
      return;
    }
    const s = data.spawns[0] ?? { x: this.center.x, z: this.center.z, yaw: 0 };
    this.teleport(s.x, s.z, s.yaw);
  }
  /** The roomiest place on a square, looking at the best known building beside it. */
  private openSpot(p: number[]): { x: number; z: number; yaw: number } | null {
    const { data } = this.world;
    const middle = (q: number[]) => {
      let x = 0;
      let z = 0;
      for (let i = 0; i < q.length; i += 2) (x += q[i]! / (q.length / 2)), (z += q[i + 1]! / (q.length / 2));
      return { x, z };
    };
    const c = middle(p);
    const sight = data.buildings
      .filter((b) => b.name && (b.kind === 'mosque' || b.kind === 'public'))
      .map((b) => ({ ...middle(b.p), h: b.h }))
      .map((b) => ({ ...b, d: Math.hypot(b.x - c.x, b.z - c.z) }))
      .sort((u, v) => u.d - v.d)[0];
    const xs = p.filter((_, i) => i % 2 === 0);
    const zs = p.filter((_, i) => i % 2 === 1);
    const eye = new THREE.Vector3();
    const to = new THREE.Vector3();
    let best: { x: number; z: number; yaw: number } | null = null;
    let most = 0;
    for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 2.5)
      for (let z = Math.min(...zs) + 1; z < Math.max(...zs); z += 2.5) {
        if (!inside(p, x, z) || !this.border.contains(x, z, 10)) continue;
        const y = this.world.groundAt(x, z);
        if (this.world.collide(x, z, 2.2, y).hit) continue;
        const parked = [...this.vehs.values()].some((v) => Math.hypot(v.x - x, v.z - z) < 5);
        if (parked) continue;
        eye.set(x, y + 1.7, z);
        let room = 0;
        for (let k = 0; k < 12; k++) room += Math.min(1, this.world.clearance(eye, to.set(x - Math.sin(k * 0.5236) * 22, y + 2.2, z - Math.cos(k * 0.5236) * 22)));
        let yaw = 0;
        if (sight) {
          yaw = yawOf(sight.x - x, sight.z - z);
          // Far enough to see it whole, with nothing in between for the first half of the way, and room for the camera behind.
          const d = Math.hypot(sight.x - x, sight.z - z);
          room += 4 * this.world.clearance(eye, to.set(x + (sight.x - x) * 0.5, y + 3, z + (sight.z - z) * 0.5)) + 3 * smooth(12, 34, d) - 3 * smooth(60, 110, d);
        }
        room += 3 * this.world.clearance(eye, to.set(x + Math.sin(yaw) * 6, y + 2.4, z + Math.cos(yaw) * 6));
        if (room > most) (most = room), (best = { x, z, yaw });
      }
    return best;
  }
  chairsNear(x: number, z: number, r: number): Chair[] {
    return this.chairs.filter((c) => Math.hypot(c.x - x, c.z - z) < r).map((c) => ({ x: c.x, y: c.y, z: c.z, yaw: c.yaw, ...(c.out ? { out: c.out } : {}), ...(c.kind ? { kind: c.kind } : {}) }));
  }
  /** For tests: passers-by and place-bound people around the camera, with a number that stays the same. */
  folkNear(): [number, number, number][] {
    const c = this.camera.position;
    return [
      ...(this.crowd?.seen ?? []).map((q): [number, number, number] => {
        if (!this.folkIds.has(q.id)) this.folkIds.set(q.id, 1e6 + ++this.folkCount);
        return [this.folkIds.get(q.id)!, q.x, q.z];
      }),
      ...(this.npcs?.near(c.x, c.z, 30) ?? []).map((q): [number, number, number] => [q.id, q.x, q.z]),
    ];
  }
  /** For tests: the animals and what they cost. */
  get wild(): Animals | null {
    return this.animals;
  }
  private readonly folkIds = new WeakMap<object, number>();
  private folkCount = 0;
  fixedRounds(): { id: string; kind: Kind; x: number; z: number; wait: boolean }[] {
    return this.taxis.filter((t) => t.loop.fixed).map((t) => ({ id: t.loop.id, kind: t.loop.kind, x: Math.round(t.spot.x), z: Math.round(t.spot.z), wait: t.spot.v < 0.3 }));
  }
  /** For tests: where the ground is for the feet, and where it is drawn. */
  probe(x: number, z: number): { feet: number; seen: number | null; what: string } {
    const feet = this.world.groundAt(x, z);
    const ray = new THREE.Raycaster(new THREE.Vector3(x, feet + 1.2, z), new THREE.Vector3(0, -1, 0), 0, 4);
    const own = new Set<THREE.Object3D>([this.cars.group, this.marks.mesh, this.smoke.mesh, this.footing.mesh, this.beacon]);
    if (this.avatar) own.add(this.avatar.group);
    if (this.crowd) own.add(this.crowd.group);
    if (this.npcs) own.add(this.npcs.group);
    if (this.animals) own.add(this.animals.group);
    const hits = ray.intersectObjects(this.scene.children.filter((o) => !own.has(o)), true).filter((h) => h.object.visible);
    return { feet, seen: hits[0]?.point.y ?? null, what: hits[0]?.object.name || hits[0]?.object.parent?.name || '' };
  }
  private expected: { who: string; avatar: Avatar } | null = null;
  /** Phones: he has knocked; his figure is made while the town is still on its way, not when the door opens. */
  expect(name: string, color: string, woman: boolean, look?: string): void {
    const who = String([name, color, woman, look]);
    if (this.playing || this.expected?.who === who) return;
    this.expected?.avatar.dispose();
    this.expected = { who, avatar: new Avatar(name, color, woman, look, (m) => this.world?.rooms?.litInside(m)) };
  }
  /** From the entry screen into the town. */
  enter(name: string, color: string, woman: boolean, look?: string): void {
    this.playing = true;
    if (ui.solo.value) this.myId = 1;
    this.avatar?.dispose();
    const ready = this.expected?.who === String([name, color, woman, look]) ? this.expected.avatar : null;
    if (!ready) this.expected?.avatar.dispose();
    else if (this.world.rooms) this.world.rooms.litInside(ready.material);
    this.expected = null;
    this.avatar = ready ?? new Avatar(name, color, woman, look, (m) => this.world.rooms?.litInside(m));
    this.scene.add(this.avatar.group);
    this.view.skip([this.avatar.group]);
    ui.phase.value = 'oyun';
  }
  /** Other clothes while playing, for everybody. */
  setLook(look: string): void {
    void this.avatar?.dress(look);
    this.net.dress(look);
  }

  /** The lowest level is drawn by other shaders. The last picture stays, and nobody moves, until they are there. */
  private async hold(): Promise<void> {
    if (this.holding) return;
    this.holding = true;
    this.programs.patience = Infinity;
    ui.say('', '', 'Görüntü ayarlanıyor, birkaç saniye', true);
    try {
      await this.view.warm();
    } finally {
      this.programs.patience = PATIENCE;
      this.holding = false;
    }
  }
  /** Phones: how the player wants the picture; called again whenever he changes his mind. */
  pace(how: 'kendi' | 'hafif' | 'guzel'): void {
    if (!TEL.on) return;
    this.tempo = how === 'hafif' ? new Yonetici(4, 4) : how === 'guzel' && TEL.kademe > 1 ? new Yonetici(0, 0, 1) : new Yonetici(TEL.ilk, TEL.enIyi);
    this.stride();
  }
  get step_(): number {
    return this.tempo?.basamak ?? -1;
  }
  private stride(): void {
    Object.assign(TEL.pay, BASAMAK[this.tempo!.basamak]);
    this.quality(ui.settings.value.quality);
  }
  quality(q: Quality): void {
    if (this.playing && (q === 'dusuk') !== !this.renderer.shadowMap.enabled) void Promise.resolve().then(() => this.hold());
    this.scale = 1;
    this.renderer.shadowMap.enabled = q !== 'dusuk';
    this.view.setQuality(q);
    // The view brings a street for the paint to mirror; only without it the painted outline of one is needed.
    TOWN.value = q === 'dusuk' ? 1 : 0;
    this.world?.setQuality(q);
    this.npcs?.setQuality(q);
    this.animals?.setQuality(q);
    this.cars.detailRange = q === 'dusuk' ? 26 : q === 'orta' ? 45 : 65;
    this.cars.setShadows(q !== 'dusuk');
    this.cars.best = q !== 'dusuk';
    if (this.crowd) {
      this.crowd.range = (q === 'dusuk' ? 48 : q === 'orta' ? 75 : 100) * TEL.pay.yaya;
      this.crowd.shadows(q !== 'dusuk');
    }
    this.resize();
  }
  private resize(): void {
    const q = ui.settings.value.quality;
    const most = q === 'dusuk' ? 0.8 : q === 'orta' ? 1 : 1.5;
    // In the photo mode the canvas is the picture, not the window.
    const { w, h } = this.photo?.frame ?? { w: innerWidth, h: innerHeight };
    // Phones have so many pixels that not the ratio but their number counts.
    this.view.setSize(w, h, TEL.on ? Math.min(devicePixelRatio, Math.sqrt((TEL.piksel * TEL.pay.piksel * 1e6) / Math.max(1, w * h))) : Math.min(devicePixelRatio, most) * this.scale);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- messages

  private receive(m: ServerMsg): void {
    switch (m.t) {
      case 'welcome': {
        this.myId = m.you;
        ui.solo.value = false;
        ui.shift.value = m.shift;
        setPhotoKey(m.key);
        this.plate = m.plate || undefined;
        for (const f of this.friends.values()) f.avatar.dispose();
        this.friends.clear();
        for (const p of m.players) if (p.id !== m.you) this.meet(p);
        // The server's list replaces what was known before the line broke.
        const kept = new Set(m.vehicles.map((v) => v.id));
        for (const v of [...this.vehs.values()]) if (v.known && !kept.has(v.id) && v !== this.ride) this.forget(v);
        // Keeps the own seat through the list, in which it may be empty; it is asked for below.
        if (this.ride) this.pending = { id: this.ride.id, until: performance.now() + 4000 };
        for (const v of m.vehicles) this.know(v, true);
        if (!ui.lines.value.length) for (const c of m.chat.slice(-6)) ui.say(c.n, c.c, c.x);
        // The room's own list counts: whoever played alone has a number of his own that may be the same.
        if (this.ride && !m.vehicles.some((v) => v.id === this.ride!.id && v.seats.includes(m.you))) {
          // The seat was given up while the line was down; ask for it again.
          const v = this.ride;
          this.net.send({ t: 'in', id: v.id, seat: this.car ? 'surucu' : 'yolcu', kind: v.kind, color: v.color, p: poseOfVeh(v), back: 1 });
        } else this.pending = null;
        this.lastSent = '';
        // The room knows a newcomer only as somebody in the street.
        if (this.aloft) this.net.send({ t: 'map', on: true });
        fixes.online((x) => this.net.send(x));
        break;
      }
      case 'join':
        if (!this.friends.has(m.p.id)) {
          ui.say('', '', `${m.p.name} geldi`, true);
          this.sound.ui('katildi');
        }
        this.friends.get(m.p.id)?.avatar.dispose();
        this.meet(m.p);
        break;
      case 'leave': {
        const f = this.friends.get(m.i);
        if (!f) return;
        ui.say('', '', `${f.info.name} ayrıldı`, true);
        this.sound.ui('ayrildi');
        f.avatar.dispose();
        this.friends.delete(m.i);
        break;
      }
      case 's': {
        const f = this.friends.get(m.i);
        if (!f) return;
        f.info.p = m.p;
        if (m.v[0] || m.v[1]) this.lag.note(this.net.now() - m.k);
        f.track.push({ k: m.k, x: m.p[0], y: m.p[1], z: m.p[2], yaw: m.p[3], pitch: 0, roll: 0, vx: m.v[0], vz: m.v[1], steer: 0, a: m.a, f: 0, v: '' }, !!m.tp);
        break;
      }
      case 'd': {
        const f = this.friends.get(m.i);
        if (!f) return;
        const d = m.d;
        if (d[6] || d[7]) this.lag.note(this.net.now() - m.k);
        f.info.p = [d[0], d[1], d[2], d[3]];
        f.track.push({ k: m.k, x: d[0], y: d[1], z: d[2], yaw: d[3], pitch: d[4], roll: d[5], vx: d[6], vz: d[7], steer: d[8], a: 0, f: m.f, v: m.v }, !!m.tp);
        break;
      }
      case 'veh':
        this.know(m.v);
        break;
      case 'fix':
      case 'fixes':
      case 'fixdel':
      case 'fixno':
        fixes.receive(m);
        break;
      case 'gone': {
        const v = this.vehs.get(m.id);
        if (v && v !== this.ride) this.forget(v);
        break;
      }
      case 'deny':
        this.pending = null;
        this.sound.ui('hata');
        ui.tell(m.why === 'dolu' ? 'Araçta yer yok' : m.why === 'uzak' ? 'Araç uzakta' : 'Bu araca binilemiyor');
        if (this.ride?.id === m.id && !this.ride.seats.includes(this.myId)) this.stepOut(false);
        break;
      case 'q':
        if (!this.ownCars) {
          const f = this.friends.get(m.i);
          const at = this.seatOf(m.i) ?? f?.s;
          this.street.hear(m.k / 1000, m.l as Held[], f?.shown && at ? { id: m.i, x: at.x, z: at.z } : null);
        }
        break;
      case 'hour':
        ui.shift.value = m.shift;
        ui.say('', '', m.h === null ? `${m.n} saati Biga’daki gerçek saate döndürdü` : `${m.n} saati ${clockText(m.h)} yaptı`, true);
        break;
      case 'back':
        this.moveTo(m.p[0], m.p[1], m.p[2], m.p[3]);
        break;
      case 'chat':
        ui.say(m.n, m.c, m.x);
        if (m.i !== this.myId) this.sound.ui('mesaj');
        break;
      case 'map': {
        const f = this.friends.get(m.i);
        if (f) f.info.map = m.on;
        break;
      }
      case 'away': {
        const f = this.friends.get(m.i);
        if (f) f.info.away = m.on;
        break;
      }
      case 'look': {
        const f = this.friends.get(m.i);
        if (f) (f.info.look = m.x), void f.avatar.dress(m.x);
        break;
      }
    }
  }
  /** Nobody answers: the others are gone, the town lives on. As soon as there is a line again, `welcome` comes. */
  private alone(): void {
    if (!this.world) return;
    ui.solo.value = true;
    this.pending = null;
    for (const f of this.friends.values()) f.avatar.dispose();
    this.friends.clear();
    this.myId ||= 1;
    for (const v of this.vehs.values()) {
      if (!v.seats.some((i) => i && i !== this.myId)) continue;
      v.seats = v.seats.map((i) => (i === this.myId ? i : 0));
      if (!v.seats[0]) v.vx = v.vz = 0;
    }
  }
  private meet(p: PlayerInfo): void {
    const avatar = new Avatar(p.name, p.color, p.woman, p.look, (m) => this.world?.rooms?.litInside(m));
    this.scene.add(avatar.group);
    const track = new Track();
    track.push({ k: this.net.now() - 1000, x: p.p[0], y: p.p[1], z: p.p[2], yaw: p.p[3], pitch: 0, roll: 0, vx: 0, vz: 0, steer: 0, a: p.a, f: 0, v: '' });
    this.friends.set(p.id, { info: p, track, avatar, shown: false, speed: 0, s: { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, vx: 0, vz: 0, steer: 0, a: 0, f: 0, v: '' } });
  }
  /** `all`: from the full list after connecting, where a driver who sends nothing at the moment is not going to correct it. */
  private know(i: VehicleInfo, all = false): void {
    const read = readSeats(i, this.myId, this.outOf, performance.now());
    i = read.info;
    this.outOf = read.left;
    let v = this.vehs.get(i.id);
    // The room believes whoever takes a car first; the town knows better which one it is and where it stood.
    const real = asTown(i, v?.home ?? this.taxis.find((t) => t.loop.id === i.id)?.loop, !all && !!v && !v.known);
    if (!real) return;
    i = real;
    if (!v) this.vehs.set(i.id, (v = { ...START, id: i.id, kind: i.kind, color: i.color, x: i.p[0], z: i.p[2], yaw: i.p[3], y: i.p[1], seats: [] }));
    const mine = i.seats.indexOf(this.myId);
    if (!all && v.seats.join() !== i.seats.join()) this.cars.door(i.id);
    const driver = v.seats[0];
    v.known = true;
    v.kind = i.kind;
    v.color = i.color;
    v.seats = [...i.seats];
    if (placeCounts(i, { all, mine: v === this.ride, driving: this.seat === 0 })) {
      if (all || Math.hypot(v.x - i.p[0], v.z - i.p[2]) > 0.02) (v.x = i.p[0]), (v.z = i.p[2]), (v.yaw = i.p[3]);
      v.y = i.p[1];
      v.vx = v.vz = 0;
      v.f = 0;
      v.settled = false;
    }
    if (mine >= 0 && this.ride !== v) this.getIn(v, mine);
    else if (mine >= 0 && this.ride === v && mine !== this.seat) this.getIn(v, mine);
    else if (mine < 0 && this.ride === v && !this.pending && driver !== undefined) this.stepOut(false);
    if (this.pending?.id === v.id && mine >= 0) this.pending = null;
  }
  private forget(v: Veh): void {
    if (v.home) Object.assign(v, START, v.home, { seats: empty(v.home.kind), home: v.home });
    else this.vehs.delete(v.id);
  }

  // ---------------------------------------------------------------- getting in and out

  /** The nearest seat nobody sits on. */
  private freeChair(): { at: Chair; d: number } | null {
    let best: { at: Chair; d: number } | null = null;
    const w = this.me;
    for (const at of this.chairs) {
      const d = Math.hypot(at.x - w.x, at.z - w.z);
      if (d > 1.25 || Math.abs(at.y - w.y - 0.45) > 0.8 || (best && d >= best.d)) continue;
      const taken = (x: number, z: number) => Math.hypot(x - at.x, z - at.z) < 0.4;
      if ([...this.friends.values()].some((f) => f.shown && taken(f.s.x, f.s.z)) || this.npcs?.near(at.x, at.z, 0.4).length) continue;
      best = { at, d };
    }
    return best;
  }
  private sitDown(at: Chair): void {
    const { x, y, z } = this.me;
    this.chair = { at, from: { x, y, z } };
    this.me = makeWalker(at.x, at.y, at.z, at.yaw);
    this.keep();
  }
  private standUp(): void {
    if (!this.chair) return;
    const { from, at } = this.chair;
    this.chair = null;
    const [x, z] = at.out ?? [from.x, from.z];
    this.me = makeWalker(x, this.world.groundAt(x, z, from.y + 0.5), z, at.yaw);
    this.push();
    this.keep();
  }

  /** The nearest vehicle within reach, measured to its outline. */
  private closest(): { v: Veh | null; taxi: Taxi | null; d: number } {
    const best = { v: null as Veh | null, taxi: null as Taxi | null, d: 1.9 };
    const w = this.me;
    const gap = (x: number, z: number, yaw: number, kind: Kind) => outline(w.x, w.z, x, z, yaw, kind);
    for (const v of this.vehs.values()) {
      const near = SPECS[v.kind].length / 2 + 3.5;
      if (Math.abs(v.x - w.x) > near || Math.abs(v.z - w.z) > near || Math.abs(v.y - w.y) > 2.5) continue;
      const d = gap(v.x, v.z, v.yaw, v.kind);
      if (d < best.d) Object.assign(best, { v, taxi: null, d });
    }
    for (const t of this.taxis) {
      if (!t.near || Math.abs(t.spot.x - w.x) > 7 || Math.abs(t.spot.z - w.z) > 7 || t.spot.v * t.flow.rate > 5) continue;
      const d = gap(t.spot.x, t.spot.z, t.yaw, t.loop.kind);
      if (d < best.d) Object.assign(best, { v: null, taxi: t, d });
    }
    return best;
  }
  private ask(seat: 'surucu' | 'yolcu'): void {
    if (this.pending) return;
    this.outOf = null;
    const c = this.ride && this.seat > 0 ? { v: this.ride, taxi: null } : this.closest();
    if (!c.v && !c.taxi) return;
    const v = c.v;
    const t = c.taxi;
    const id = v?.id ?? t!.loop.id;
    const kind = v?.kind ?? t!.loop.kind;
    const color = v?.color ?? t!.loop.color;
    const p: Pose = v ? poseOfVeh(v) : [cm(t!.spot.x), cm(t!.y), cm(t!.spot.z), mil(wrap(t!.yaw))];
    if (this.net.open_) {
      this.pending = { id, until: performance.now() + 2500 };
      this.net.send({ t: 's', k: Math.round(this.net.now()), p: this.myPose(), a: 0, v: [0, 0] });
      this.net.send({ t: 'in', id, seat, kind, color, p });
    } else if (ui.solo.value) {
      const seats = [...(v?.seats ?? empty(kind))].map((i) => (i === this.myId ? 0 : i));
      const free = seat === 'surucu' && !seats[0] ? 0 : seats.findIndex((s, i) => i > 0 && !s);
      if (free < 0) return ui.tell('Araçta yer yok');
      seats[free] = this.myId;
      this.know({ id, kind, color, p, seats });
    } else ui.tell('Bağlantı yok, yeniden bağlanılıyor');
  }
  private getIn(v: Veh, seat: number): void {
    const fresh = this.ride !== v;
    this.ride = v;
    this.seat = seat;
    this.leaving = false;
    if (seat === 0) {
      this.settle(v);
      this.car = makeCar(SPECS[v.kind], v.x, v.y, v.z, v.yaw);
      this.car.pitch = v.pitch;
      this.car.roll = v.roll;
      this.keep();
    } else this.car = null;
    if (fresh) {
      adim(`bindi ${v.kind}, koltuk ${seat}: ${this.nowLine()}`);
      this.sound.door(SPECS[v.kind]);
      ui.vehicle.value = nameOf(v.kind, v.id);
    }
  }
  /** On foot again, beside the car on the first side where there is room. */
  private stepOut(tell = true): void {
    const v = this.ride;
    if (!v) return;
    adim(`indi ${v.kind}`);
    if (this.car) this.sendState(true);
    this.ride = null;
    this.car = null;
    this.leaving = false;
    ui.vehicle.value = '';
    const s = SPECS[v.kind];
    const sin = Math.sin(v.yaw);
    const cos = Math.cos(v.yaw);
    const left = (s.seats[this.seat]?.[0] ?? -1) > 0 ? 1 : -1;
    const side = s.width / 2 + 0.45;
    const end = s.length / 2 + 0.5;
    const door = s.seats[this.seat]?.[2] ?? 0;
    const tries: [number, number][] = [...(s.door ? [s.door] : []), [left * side, door], [-left * side, door], [left * side, 1.4], [0, end], [0, -end], [-left * side, -1.4]];
    let spot: [number, number] | null = null;
    for (const [r, b] of tries) {
      const x = v.x + r * cos + b * sin;
      const z = v.z - r * sin + b * cos;
      if (this.world.collide(x, z, 0.3, v.y).hit || Math.abs(this.world.groundAt(x, z, v.y + 0.5) - v.y) > 1.2) continue;
      if (this.world.clearance(this.tmp.set(v.x, v.y + 1, v.z).clone(), new THREE.Vector3(x, v.y + 1, z)) < 0.99) continue;
      spot = [x, z];
      break;
    }
    // Walled in on all sides: wait on the roof, one can jump down from there.
    const [x, z] = spot ?? [v.x, v.z];
    this.me = makeWalker(x, spot ? this.world.groundAt(x, z, v.y + 0.5) : v.y + s.height, z, v.yaw);
    if (!spot) this.push();
    this.seat = -1;
    this.keep();
    if (!tell) return;
    v.vx = v.vz = 0;
    v.seats = v.seats.map((i) => (i === this.myId ? 0 : i));
    v.f = 0;
    v.leanP = v.leanR = 0;
    this.sound.door(SPECS[v.kind]);
    if (this.net.send({ t: 'out', p: this.myPose() })) this.outOf = { id: v.id, until: performance.now() + 3000 };
  }
  /** Moves the walker out of walls and cars. */
  private push(): void {
    for (let i = 0; i < 20; i++) {
      const c = this.world.collide(this.me.x, this.me.z, 0.32, this.me.y);
      if (!c.hit) return;
      this.me.x = c.x;
      this.me.z = c.z;
    }
  }

  // ---------------------------------------------------------------- moving somewhere else

  /** Jump to a place on the map: never outside the play area, never into or right against a wall, and with room for the camera. */
  teleport(x: number, z: number, yaw?: number): void {
    for (let i = 0; i < 4; i++) {
      const b = this.border.at(x, z);
      if (b.d >= 8) break;
      x += b.nx * (8.5 - b.d);
      z += b.nz * (8.5 - b.d);
    }
    if (this.ride && !this.car) this.stepOut();
    const want = yaw ?? (this.car?.yaw ?? this.me.yaw);
    const to = this.roomFor(x, z, want, yaw === undefined);
    this.moveTo(to.x, this.world.groundAt(to.x, to.z), to.z, to.yaw);
    this.jumped = true;
    this.sinceState = 1;
  }
  /**
   * The nearest free ground, looking around in growing circles, with a view: nobody arrives with his nose at a wall. `turn`: any
   * direction will do; otherwise another one is only taken if there is no view that way close by.
   */
  private roomFor(x: number, z: number, yaw: number, turn: boolean): { x: number; z: number; yaw: number } {
    const w = this.world;
    const spec = this.car?.spec;
    const eye = new THREE.Vector3();
    /** Is a vehicle there, parked or in traffic? */
    const full = (px: number, pz: number, gap: number) =>
      [...this.vehs.values()].some((v) => v !== this.ride && Math.abs(v.x - px) < 12 && Math.abs(v.z - pz) < 12 && outline(px, pz, v.x, v.z, v.yaw, v.kind) < gap) ||
      this.taxis.some((t) => outline(px, pz, t.spot.x, t.spot.z, t.yaw, t.loop.kind) < gap);
    /** Free way for the camera behind somebody who looks along `a`, 0..1. */
    const behind = (px: number, y: number, pz: number, a: number) => full(px + Math.sin(a) * 3.3, pz + Math.cos(a) * 3.3, 0.6) ? 0 : w.clearance(eye.set(px, y + 1.6, pz), this.tmp.set(px + Math.sin(a) * 4, y + 2.1, pz + Math.cos(a) * 4));
    /** The same ahead, over 24 m. */
    const view = (px: number, y: number, pz: number, a: number) => w.clearance(eye.set(px, y + 1.6, pz), this.tmp.set(px - Math.sin(a) * 24, y + 1.9, pz - Math.cos(a) * 24));
    let second: { x: number; z: number; yaw: number } | null = null;
    let turned: { x: number; z: number; yaw: number } | null = null;
    // Somebody who wants into a shop gets there; it is narrow by nature.
    if (!spec && w.indoors?.(x, z, w.groundAt(x, z)) && !w.collide(x, z, 0.32, w.groundAt(x, z)).hit) return { x, z, yaw };
    for (let i = 0; i < 260; i++) {
      const d = Math.sqrt(i) * 1.1;
      const px = x + Math.cos(i * 2.4) * d;
      const pz = z + Math.sin(i * 2.4) * d;
      const y = w.groundAt(px, pz);
      if (!this.border.contains(px, pz, 6) || w.indoors?.(px, pz, y) || (spec ? inQuiet(px, pz, 2) : inHazire(px, pz, 0.4))) continue; // the old graveyard has no gate: nobody is put down in there
      const free = spec
        ? shapeOf(spec).at.every((f) => !w.collide(px - Math.sin(yaw) * f, pz - Math.cos(yaw) * f, shapeOf(spec).r + 0.15, y).hit)
        : !w.collide(px, pz, i ? 0.8 : 0.5, y).hit;
      if (!free || full(px, pz, spec ? spec.length / 2 + 0.3 : 0.4)) continue;
      if (spec) return { x: px, z: pz, yaw };
      second ??= { x: px, z: pz, yaw };
      if (behind(px, y, pz, yaw) > 0.95 && view(px, y, pz, yaw) * 24 > (turn ? 9 : 5.5)) return { x: px, z: pz, yaw };
      if (!turned) {
        let far = 9 / 24;
        for (let k = 1; k < 8; k++) {
          const a = yaw + (k * Math.PI) / 4;
          const v = behind(px, y, pz, a) > 0.95 ? view(px, y, pz, a) : 0;
          if (v > far) (far = v), (turned = { x: px, z: pz, yaw: wrap(a) });
        }
      }
      if (turned && (turn || i > 30)) return turned;
    }
    // Nothing free around: out of the wall at least.
    if (!second)
      for (let i = 0; i < 30; i++) {
        const c = w.collide(x, z, spec ? 1.6 : 0.4, w.groundAt(x, z));
        if (!c.hit) break;
        x = c.x + c.nx * 0.05;
        z = c.z + c.nz * 0.05;
      }
    return turned ?? second ?? { x, z, yaw };
  }
  private moveTo(x: number, y: number, z: number, yaw: number): void {
    this.chair = null;
    if (this.car) {
      const c = makeCar(this.car.spec, x, y, z, yaw);
      this.car = c;
      this.copyCar();
    } else {
      this.me = makeWalker(x, y, z, yaw);
    }
    this.keep();
    this.rig.cut(yaw);
    this.tempo?.bekle();
  }
  /** Nearest lane, in driving direction; on foot the nearest pavement. */
  private toRoad(): void {
    const now = performance.now();
    if (now - this.lastRoad < 3000) return ui.tell('Birkaç saniye bekle');
    this.lastRoad = now;
    const to = this.roadside(this.car ?? this.me, !!this.car);
    if (to) this.teleport(to.x, to.z, to.yaw);
  }
  private roadside(o: { x: number; z: number; yaw: number }, lane: boolean): { x: number; z: number; yaw: number } | null {
    let best = Infinity;
    let to: { x: number; z: number; yaw: number } | null = null;
    for (const e of this.world.data.graph.edges) {
      const w = this.world.data.roads[e.road]?.w ?? 6;
      for (let i = 0; i + 3 < e.p.length; i += 2) {
        const ax = e.p[i]!;
        const az = e.p[i + 1]!;
        const dx = e.p[i + 2]! - ax;
        const dz = e.p[i + 3]! - az;
        const l = Math.hypot(dx, dz);
        if (l < 0.5) continue;
        const t = clamp(((o.x - ax) * dx + (o.z - az) * dz) / (l * l), 0, 1);
        const x = ax + dx * t;
        const z = az + dz * t;
        const d = Math.hypot(o.x - x, o.z - z);
        if (d >= best || !this.border.contains(x, z, 8)) continue;
        best = d;
        const way = e.oneway || (Math.cos(yawOf(dx, dz) - o.yaw) >= 0 ? 1 : -1);
        const off = (lane ? w / 4 : w / 2 + 0.8) * way;
        to = { x: x - (dz / l) * off, z: z + (dx / l) * off, yaw: yawOf(dx * way, dz * way) };
      }
    }
    return to;
  }
  // ---------------------------------------------------------------- frame

  private frame(): void {
    const now = performance.now();
    // Screens with 90 or 120 pictures a second would only make the phone hot.
    if (TEL.on && ui.ready.value && now - this.last < (ui.settings.value.kare30 ? 30 : 14)) return;
    // Phones keep the picture of the entry screen until one is in the street; the turn over the roofs behind it would want the whole town.
    if (TEL.on && !this.playing && this.showing === null) {
      this.last = now;
      if (!ui.ready.value) this.cars.flush();
      return;
    }
    // While the town is being prepared the entry screen hides it: nothing is drawn, only the models that arrive are put in place.
    if (!ui.ready.value && this.showing === null) {
      this.last = now;
      this.cars.flush();
      return;
    }
    if (this.holding) {
      this.last = now;
      this.input.clear();
      return;
    }
    const real = (now - this.last) / 1000;
    this.last = now;
    const dt = clamp(real, 0.001, 0.1);
    const server = this.net.now();
    const hour = this.hour;
    const night = 1 - smooth(6, 7.6, hour) * (1 - smooth(17.6, 19.2, hour));

    let t = performance.now();
    if (this.playing) {
      this.before?.();
      this.keys();
      this.simulate(dt);
      t = this.lap('hareket', t);
    }
    this.meetFriends(dt, server);
    this.moveTraffic(dt, server);
    t = this.lap('trafik', t);
    const f = this.followed();
    if (this.playing || this.bird?.on) this.rig.update(dt, f, this.input, this.world);
    else this.fly(dt);
    this.soar(dt);
    if (this.photo) this.pose(this.photo.update(dt, this.whoShot(f)));
    this.camera.updateMatrixWorld();
    this.camera.getWorldDirection(this.look);
    t = this.lap('kamera', t);
    this.people(dt, server, hour);
    if (this.playing) this.chatter(dt, server);
    t = this.lap('insanlar', t);
    this.draw(dt, night);
    this.talk.show = ui.settings.value.bubbles && !this.bird?.on && !this.photo;
    this.talk.update(this.camera, innerWidth, innerHeight);
    t = this.lap('araclar', t);
    this.world.update(dt, this.camera, hour);
    t = this.lap('dunya', t);
    this.sounds(dt, night, hour);
    this.smoke.update(dt, lerp(1, 0.25, night), this.renderer.domElement.height);
    this.lap('ses', t);
    if (this.playing) this.report(dt);
    if (now > this.hudAt) {
      this.hudAt = now + 120;
      this.hud(hour);
    }
    this.input.clear();
    this.renderer.info.reset();
    const drawn = performance.now();
    const o = this.ride ?? this.me;
    this.view.render(dt, { simdi: this.net.now(), icerde: !!this.world.indoors?.(this.camera.position.x, this.camera.position.z, this.camera.position.y - 1.2), hour, night: this.world.night?.() ?? night, speed: this.bird?.on ? this.bird.rush * 30 : Math.hypot(o.vx, o.vz), flight: this.bird?.rush ?? 0, soft: this.bird?.share ?? 0 });
    this.lap('cizim', drawn);
    this.measure(real, performance.now() - now);
  }

  /** What the sign says where somebody stands: the square, else the street. */
  private nameAt(x: number, z: number): string | null {
    return squareAt(this.world.data, x, z) ?? this.world.roadNameAt(x, z);
  }

  // ---------------------------------------------------------------- the photo mode

  /** What the picture is about: the head of the player, or the middle of the car he sits in. */
  private whoShot(f: Followed) {
    return { x: f.x, y: f.y + (f.car ? f.car.height * 0.55 : (f.up ?? 1.5) - 0.12), z: f.z };
  }
  /** Opens the photo mode where the camera is, or closes it. While it is open the time of day is that of the picture, on this screen only. */
  shoot(on: boolean): PhotoCam | null {
    if (on === !!this.photo || (on && (!this.playing || this.bird.on))) return this.photo;
    this.photo = on ? new PhotoCam(this.world, this.bird.pose(), this.ride ? SPECS[this.ride.kind].length : 0) : null;
    this.view.tune.photo = on;
    if (!on) this.strike(null);
    this.resize();
    return this.photo;
  }
  /** Size of the preview on the screen, CSS pixels. */
  frameShot(w: number, h: number): void {
    if (!this.photo || (this.photo.frame?.w === w && this.photo.frame.h === h)) return;
    this.photo.frame = { w, h };
    this.resize();
  }
  /** Moves the camera of the photo mode: metres to the right, up, ahead. */
  step(right: number, up: number, ahead: number): void {
    this.photo?.move(right, up, ahead, this.whoShot(this.followed()));
  }
  nearer(steps: number): void {
    this.photo?.zoom(steps, this.whoShot(this.followed()));
  }
  /** The own figure holds a pose and turns to the camera; nobody else sees it. */
  strike(name: PoseName | null): void {
    if (!this.avatar) return;
    this.avatar.posing = name;
    if (name && this.photo && !this.ride && !this.chair) this.me.yaw = this.was.yaw = wrap(this.photo.yaw + Math.PI);
  }
  get canPose(): boolean {
    return !this.ride && !this.chair;
  }
  /** One picture of the town in any size, without anything of the interface. Null when the graphics chip refuses. */
  snap(w: number, h: number): HTMLCanvasElement | null {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    const gl = this.renderer.getContext();
    if (!g || gl.isContextLost()) return null;
    const { hour } = this;
    const over = TEL.on ? (TEL.aa ? 1 : 1.25) /* more would be 150 MB at a stroke */ : sharper(w, h, ui.settings.value.quality === 'dusuk', Math.min(4096, this.renderer.capabilities.maxTextureSize));
    this.view.setSize(w, h, over);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.view.render(0.016, { hour, night: this.world.night?.() ?? 1 - smooth(6, 7.6, hour) * (1 - smooth(17.6, 19.2, hour)) });
    g.imageSmoothingQuality = 'high';
    // In the same breath: afterwards the browser may throw the drawing away.
    g.drawImage(this.renderer.domElement, 0, 0, w, h);
    this.resize();
    return gl.isContextLost() ? null : c;
  }
  private pose(p: View3): void {
    const c = this.camera;
    c.position.set(p.x, p.y, p.z);
    c.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    c.fov = p.fov;
    c.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- the map

  /** Up out of the street. */
  rise(): void {
    if (!this.playing || this.bird.on || TEL.on) return;
    const o = this.ride ?? this.me;
    this.bird.rise(o);
    // The way back stays ready.
    this.world.aim?.({ x: o.x, z: o.z });
    ui.air.value = true;
    this.aloft = true;
    this.net.send({ t: 'map', on: true });
  }
  /** Down to where one stands. */
  settleDown(title = ''): void {
    if (!this.bird.on) return;
    const o = this.ride ?? this.me;
    this.descend(o.x, o.z, () => {}, title);
  }
  /** Down into the street nearest to a place on the map; with `yaw` exactly there, looking that way, as in front of a shop. */
  drop(x: number, z: number, title = '', yaw?: number): void {
    if (this.bird.mode !== 'harita') return;
    const at = yaw === undefined || this.car ? this.streetAt(x, z) : { x, z, yaw, side: 0 };
    this.descend(at.x, at.z, () => {
      this.teleport(at.x, at.z, at.yaw);
      const { x, z } = this.ride ?? this.me;
      return { x, z, side: at.side };
    }, title);
  }
  /** The click before was not meant. */
  stay(): boolean {
    if (!this.bird.stay()) return false;
    const o = this.ride ?? this.me;
    this.world.aim?.({ x: o.x, z: o.z });
    return true;
  }
  /** From the entry screen: over the chosen place, and down as soon as the room has let us in. */
  dropIn(title: string): void {
    // No flight on phones: from the air everything in sight is wanted at once, on top of the street one comes down to. `arrive` follows.
    if (TEL.on) return void (this.landed = title);
    this.descend(this.me.x, this.me.z, () => {}, title, () => !this.playing);
  }
  /** Phones: in the street at once, behind a curtain until the ground and the houses around are there. */
  async arrive(title = this.landed): Promise<void> {
    ui.perde.value = true;
    adim(`+varış ${ui.phase.peek()}`);
    const from = performance.now();
    await new Promise((r) => setTimeout(r, 350));
    while (this.world.here?.() === false && performance.now() - from < 7000) await new Promise((r) => setTimeout(r, 60));
    await new Promise((r) => setTimeout(r, 120));
    adim('-varış');
    ui.perde.value = false;
    const o = this.ride ?? this.me;
    ui.arrival.value = title || this.nameAt(o.x, o.z) || '';
  }
  /** Phones: to a place on the map, without a flight. */
  async hop(x: number, z: number, title = ''): Promise<void> {
    ui.perde.value = true;
    await new Promise((r) => setTimeout(r, 260));
    const at = this.streetAt(x, z);
    this.teleport(at.x, at.z, at.yaw);
    await this.arrive(title);
  }
  /** The room did not let us in: back to the slow turn over the town. */
  stayOut(): void {
    if (!this.bird?.on) return;
    this.bird.end();
    this.world.aim?.(null);
    this.aloft = false;
    ui.air.value = false;
  }
  private descend(x: number, z: number, go: () => { x: number; z: number; side?: number } | void, title: string, hold: () => boolean = () => false): void {
    this.landed = title;
    this.world.aim?.({ x, z });
    this.bird.land(x, z, () => {
      const at = go();
      if (at) this.world.aim?.({ x: at.x, z: at.z });
      return at;
    }, () => this.world.there?.(x, z) ?? true, hold);
    ui.air.value = true;
  }
  private landed = '';
  /** The others are told that one looks at the map; the flight in at the start does not count. */
  private aloft = false;
  /** Beside the street, or on its lane in a vehicle; in the open where one has pointed. */
  private streetAt(x: number, z: number): { x: number; z: number; yaw: number | undefined; side: number } {
    const yaw = this.bird.yaw;
    if (!this.car) return streetNear(this.world.data, x, z, yaw) ?? { x, z, yaw: undefined, side: 0 };
    const lane = this.roadside({ x, z, yaw }, true);
    return lane ? { ...lane, side: 1.5 } : { x, z, yaw: undefined, side: 0 };
  }
  /** After the game has placed its own camera: the bird may have it instead. */
  private soar(dt: number): void {
    const b = this.bird;
    if (!b?.on) return;
    const c = this.camera;
    const street: View3 = { ...b.pose(), fov: goz(60, c.aspect) };
    b.update(dt, street);
    const m = b.middle;
    this.world.above?.(b.on && m.h > 70 ? m : null);
    const show = b.mode === 'suzul' ? 0 : b.share;
    if (Math.abs(show - ui.above.value) > 0.02 || (show === 0 && ui.above.value) || (show === 1 && ui.above.value !== 1)) ui.above.value = show;
    if (b.on) return;
    // Down again: the picture is the street camera's own from the next frame on.
    c.position.set(street.x, street.y, street.z);
    this.world.aim?.(null);
    ui.air.value = false;
    this.aloft = false;
    this.net.send({ t: 'map', on: false });
    ui.arrival.value = this.landed || this.nameAt(street.x, street.z) || '';
    this.input.lock();
  }

  private keys(): void {
    const i = this.input;
    if (i.pressed('KeyF')) {
      if (this.ride) this.leaving = !this.leaving;
      else if (this.chair) this.standUp();
      else {
        const s = this.freeChair();
        const pet = this.pet();
        if (pet) this.animals!.pet(pet.id);
        else if (s && s.d < this.closest().d) this.sitDown(s.at);
        else this.ask('surucu');
      }
    }
    if (i.pressed('KeyG')) {
      if (!this.ride) this.ask('yolcu');
      else if (this.seat > 0 && !this.ride.seats[0]) this.ask('surucu');
    }
    if (i.pressed('KeyC')) this.rig.next();
    if (i.pressed('KeyL') && this.car) this.lamps = !(this.car && this.lampsOn());
    if (i.pressed('KeyR')) this.toRoad();
    if (i.pressed('Space')) this.jump = true;
    if (i.pressed('KeyM')) {
      ui.panel.value = 'harita';
      this.sound.ui('harita');
    }
    if (ui.friend.value && (i.pressed('KeyT') || i.pressed('Enter'))) ui.panel.value = 'sohbet';
    if (i.pressed('KeyP')) ui.panel.value = 'ayar';
    if (i.pressed('F1')) ui.panel.value = 'yardim';
    if (i.pressed('KeyK')) ui.panel.value = 'karakter';
    if (i.pressed('KeyV')) ui.panel.value = 'foto';
    if (i.pressed('KeyB')) ui.panel.value = 'duzelt';
    if (this.pending && performance.now() > this.pending.until) this.pending = null;
    this.horn = i.is('KeyH') && !!this.car;
    if (this.leaving && this.ride) {
      const v = this.car ? Math.hypot(this.car.vx, this.car.vz) : Math.hypot(this.ride.vx, this.ride.vz);
      if (v < 2.5) this.stepOut();
    }
  }
  /** Time of day in the room, or the one of the picture that is being taken. */
  private get hour(): number {
    return this.photo?.hour ?? (bigaHour(this.net.now()) + ui.shift.value) % 24;
  }
  /** For everybody in the room; null is the real time. */
  setHour(h: number | null): void {
    if (this.net.open_) this.net.send({ t: 'hour', h });
    else if (ui.solo.value) ui.shift.value = h === null ? 0 : (((h - bigaHour(this.net.now())) % 24) + 24) % 24;
    else ui.tell('Bağlantı yok, saat değişmedi');
  }
  private lampsOn(): boolean {
    const { hour } = this;
    return this.lamps ?? (hour < 7 || hour > 18);
  }

  private keep(): void {
    const o = this.car ?? this.me;
    this.was = { x: o.x, y: o.y, z: o.z, yaw: o.yaw, pitch: this.car?.pitch ?? 0, roll: this.car?.roll ?? 0 };
    this.left = 0;
  }
  private simulate(dt: number): void {
    const i = this.input;
    this.left += dt;
    const car = this.car;
    if (car) {
      const input = {
        throttle: this.leaving ? (forward(car) > 0.6 ? -1 : 0) : i.axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']),
        steer: i.axis(['KeyA', 'ArrowLeft'], ['KeyD', 'ArrowRight']), hand: i.is('Space') || this.bird.on,
      };
      const near = this.obstacles(car.x, car.z, 16, this.ride);
      let edge = false;
      while (this.left >= STEP) {
        this.left -= STEP;
        this.was = { x: car.x, y: car.y, z: car.z, yaw: car.yaw, pitch: car.pitch, roll: car.roll };
        stepCar(car, input.throttle > 0 && this.border.pull < 1 ? { ...input, throttle: input.throttle * this.border.pull } : input, this.world, near);
        edge = this.border.hold(car, STEP) || edge;
      }
      ui.border.value = edge;
      this.jump = false;
      if (car.hit > 1.2) {
        this.sound.thud(car.hit);
        if (car.hit > 3.5) this.crashes.push({ x: car.x, z: car.z });
        this.bump = Math.max(this.bump, car.hit);
        this.rig.jolt(car.hit / 14);
        const t = car.hitId[0] === 't' ? this.taxis.find((x) => x.loop.id === car.hitId) : undefined;
        if (t) (t.flow.stun = 2.5), (t.honk = 0.7);
      }
      car.hit = 0;
      if (car.land > 2.5) {
        this.sound.bump(car.land);
        this.rig.jolt(car.land / 12);
      }
      car.land = 0;
      this.copyCar();
    } else if (this.chair) {
      this.left = 0;
      ui.border.value = false;
      // Whoever wants to go gets up first.
      if (this.jump || i.is('KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight')) this.standUp();
      this.jump = false;
    } else if (!this.ride) {
      const f = i.axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
      const r = i.axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']);
      const l = Math.hypot(f, r) || 1;
      const s = Math.sin(this.rig.yaw);
      const c = Math.cos(this.rig.yaw);
      const input = { dx: (-s * f + c * r) / l, dz: (-c * f - s * r) / l, run: i.is('ShiftLeft', 'ShiftRight'), jump: this.jump };
      if (inQuiet(this.me.x, this.me.z)) input.run = input.jump = false; // one walks there
      const near = this.obstacles(this.me.x, this.me.z, 8, null);
      for (const p of this.world.rooms?.people() ?? []) if (Math.abs(p.x - this.me.x) < 4 && Math.abs(p.z - this.me.z) < 4 && Math.abs(p.y - this.me.y) < 1.5) near.push({ id: p.id, x: p.x, z: p.z, r: p.r, vx: p.vx, vz: p.vz });
      // Seated people and their tables are in the way, but never a trap: whoever gets nowhere for a moment slips through.
      const going = f !== 0 || r !== 0;
      this.held = going && Math.hypot(this.me.vx, this.me.vz) < 0.35 ? this.held + dt : Math.max(0, this.held - dt * 0.5);
      if (this.held > 0.8) (this.slip = 1.4), (this.held = 0);
      this.slip = Math.max(0, this.slip - dt);
      if (!this.slip) near.push(...this.seatedNear());
      while (this.left >= STEP) {
        this.left -= STEP;
        const w: Walker = this.me;
        this.was = { x: w.x, y: w.y, z: w.z, yaw: w.yaw, pitch: 0, roll: 0 };
        stepWalker(w, input, this.world, near, this.border, STEP);
        if (!w.grounded && input.jump) {
          input.jump = false;
          this.sound.jump();
        }
        this.jump = false;
      }
      ui.border.value = this.me.border;
      if (this.me.land > 0.35) this.sound.thud(this.me.land * 2.5);
      this.me.land = 0;
    } else {
      this.left = 0;
      ui.border.value = false;
    }
  }
  /** Own car's numbers into the record that is drawn, between the last two steps. */
  private copyCar(): void {
    const c = this.car!;
    const v = this.ride!;
    const t = clamp(this.left / STEP, 0, 1);
    v.x = lerp(this.was.x, c.x, t);
    v.y = lerp(this.was.y, c.y, t);
    v.z = lerp(this.was.z, c.z, t);
    v.yaw = lerpAngle(this.was.yaw, c.yaw, t);
    v.pitch = lerp(this.was.pitch, c.pitch, t);
    v.roll = lerp(this.was.roll, c.roll, t);
    // On two wheels the whole vehicle rises on its outer ones; the others get to see that too.
    v.y += lift(c.spec, c.tip);
    v.roll += c.tip;
    Object.assign(v, { vx: c.vx, vz: c.vz, steer: c.steer, leanP: c.leanP, leanR: c.leanR, heave: c.heave, settled: true });
    v.f = this.flags();
  }
  private flags(): number {
    const c = this.car!;
    return (c.brake ? FLAG.brake : 0) | (this.input.is('Space') ? FLAG.hand : 0) | (this.horn ? FLAG.horn : 0) | (this.lampsOn() ? FLAG.lights : 0) | (c.reverse ? FLAG.reverse : 0) | (c.skid > 0.25 ? FLAG.skid : 0);
  }

  /** People on chairs, tables and stalls within reach of a step, as far as they are out at this hour. */
  private seatedNear(): Obstacle[] {
    const n = this.npcs;
    if (!n?.ready) return [];
    if (!this.sitters.size) this.sitters = new Set(n.scene.people.filter((p) => p.sit).map((p) => p.id));
    const { x, z } = this.me;
    const out: Obstacle[] = [];
    const add = (id: string, px: number, pz: number, r: number) => {
      // Starts beside them, for instance after getting up: no push.
      if (Math.hypot(px - x, pz - z) > r * 0.6) out.push({ id, x: px, z: pz, r, vx: 0, vz: 0 });
    };
    for (const p of n.near(x, z, 2.2)) if (this.sitters.has(p.id)) add('oturan', p.x, p.z, 0.24);
    const { hour } = this;
    for (const t of n.scene.things) {
      if (Math.abs(t.x - x) > 2.4 || Math.abs(t.z - z) > 2.4 || (t.rank >= 0 && share(t.curve, hour) <= t.rank)) continue;
      if (t.piece === 'bank') for (const m of [-0.45, 0.45]) add('bank', t.x + Math.cos(t.yaw) * m, t.z - Math.sin(t.yaw) * m, 0.26);
      else add(t.piece, t.x, t.z, t.piece === 'tabure' ? 0.18 : t.piece === 'simit' || t.piece === 'sergi' ? 0.55 : 0.4);
    }
    return out;
  }
  /** Round pieces of all vehicles nearby, for physics. */
  private obstacles(x: number, z: number, reach: number, but: Veh | null): Obstacle[] {
    const out: Obstacle[] = [];
    const add = (id: string, kind: Kind, ox: number, oz: number, yaw: number, vx: number, vz: number) => {
      const { at, r } = shapeOf(SPECS[kind]);
      for (const f of at) out.push({ id, x: ox - Math.sin(yaw) * f, z: oz - Math.cos(yaw) * f, r: r - 0.03, vx, vz });
    };
    for (const v of this.vehs.values()) if (v !== but && Math.abs(v.x - x) < reach && Math.abs(v.z - z) < reach) add(v.id, v.kind, v.x, v.z, v.yaw, v.vx, v.vz);
    for (const t of this.taxis) {
      if (!t.near || Math.abs(t.spot.x - x) > reach || Math.abs(t.spot.z - z) > reach) continue;
      const v = t.spot.v * t.flow.rate;
      add(t.loop.id, t.loop.kind, t.spot.x, t.spot.z, t.yaw, -Math.sin(t.yaw) * v, -Math.cos(t.yaw) * v);
    }
    return out;
  }

  private meetFriends(dt: number, server: number): void {
    this.shownAt = server - this.lag.ms(dt);
    for (const f of this.friends.values()) {
      f.shown = f.track.at(this.shownAt, f.s);
      if (!f.shown || !f.s.v) {
        const v = f.track.last;
        const near = v ? Math.hypot(f.s.x - f.avatar.group.position.x, f.s.z - f.avatar.group.position.z) / dt : 0;
        f.speed = lerp(f.speed, Math.min(near, 9), ease(12, dt));
        continue;
      }
      const v = this.vehs.get(f.s.v);
      if (!v || v.seats[0] !== f.info.id || v === this.ride && this.seat === 0) continue;
      Object.assign(v, { x: f.s.x, y: f.s.y, z: f.s.z, yaw: f.s.yaw, pitch: f.s.pitch, roll: f.s.roll, settled: true, f: f.s.f });
      // Lean from the change of speed, as the driver's own car has it.
      const ax = -((f.s.vx - v.vx) * Math.sin(v.yaw) + (f.s.vz - v.vz) * Math.cos(v.yaw)) / dt;
      const ay = ((f.s.vx - v.vx) * Math.cos(v.yaw) - (f.s.vz - v.vz) * Math.sin(v.yaw)) / dt;
      // Nothing brakes like this but a wall.
      if (Math.hypot(ax, ay) > 45 && Math.hypot(v.vx, v.vz) > 5) this.crashes.push({ x: v.x, z: v.z });
      const soft = SPECS[v.kind].soft;
      v.leanP += (clamp(ax, -9, 9) * soft - v.leanP) * ease(5, dt);
      v.leanR += (clamp(ay, -9, 9) * soft - v.leanR) * ease(5, dt);
      v.vx = f.s.vx;
      v.vz = f.s.vz;
      v.steer = f.s.steer;
    }
    for (const v of this.vehs.values()) if (v.vx || v.vz) v.spin += (-v.vx * Math.sin(v.yaw) - v.vz * Math.cos(v.yaw)) * dt;
  }

  /** What vehicles are kept moving and drawn around: the camera; from above the middle of the picture, and further out. */
  private get stage(): { x: number; z: number; up: number; moving: number; drawn: number } {
    const c = this.camera.position;
    const drawn = (ui.settings.value.quality === 'dusuk' ? 170 : 280) * TEL.pay.trafik;
    const b = this.bird;
    if (!b?.on) return { x: c.x, z: c.z, up: 0, moving: DRAWN, drawn };
    const { x, z, h } = b.middle;
    const reach = clamp(h * 1.5, drawn, ui.settings.value.quality === 'dusuk' ? 500 : 1300);
    return { x, z, up: h, moving: Math.max(DRAWN, reach + 40), drawn: reach };
  }
  private moveTraffic(dt: number, server: number): void {
    const t = (this.trafficAt = server / 1000);
    const buses = this.taxis.findIndex((x) => !x.loop.fixed);
    const out = Math.max(0, buses) + outNow(this.taxis.length - Math.max(0, buses), server + ui.shift.peek() * 3.6e6);
    const c = this.stage;
    // People and vehicles of players: these stop the traffic.
    const block: Blocker[] = [];
    const eyes: Eye[] = [{ id: this.playing ? this.myId : 0, ...(this.playing ? { x: this.me.x, z: this.me.z } : { x: c.x, z: c.z }) }];
    if (this.playing && this.ride) (eyes[0]!.x = this.ride.x), (eyes[0]!.z = this.ride.z);
    if (this.playing && !this.ride) block.push({ x: this.me.x, z: this.me.z, r: 0.45, vx: this.me.vx, vz: this.me.vz, still: false });
    for (const f of this.friends.values()) {
      if (!f.shown) continue;
      const seat = this.seatOf(f.info.id);
      eyes.push({ id: f.info.id, x: seat?.x ?? f.s.x, z: seat?.z ?? f.s.z });
      if (!f.s.v && !seat) block.push({ x: f.s.x, z: f.s.z, r: 0.45, vx: f.s.vx, vz: f.s.vz, still: f.info.away });
    }
    for (const v of this.vehs.values()) {
      // Untouched parked cars stand beside the lanes by construction.
      if (!v.known) continue;
      const { at, r } = shapeOf(SPECS[v.kind]);
      for (const f of at) block.push({ x: v.x - Math.sin(v.yaw) * f, z: v.z - Math.cos(v.yaw) * f, r: r * 0.8, vx: v.vx, vz: v.vz, still: !v.seats.some(Boolean) });
    }
    this.signals?.update(t);
    const waited = this.taxis.map((x) => x.flow.wait);
    // Asked for three times in a picture.
    const gone = this.taxis.map((x, i) => i >= out || this.vehs.has(x.loop.id));
    this.street.thin = TEL.on && !this.bird?.on && !this.net.open_;
    this.street.step(t, dt, eyes[0]!.id, eyes, block, (i) => gone[i]!);
    // Numbers of other cars would hold up the wrong ones at everybody's.
    if (!this.ownCars && this.net.open_ && this.playing) {
      const held = this.street.news(t);
      if (held) this.net.send({ t: 'q', k: Math.round(server), l: held });
    }
    this.taxis.forEach((x, i) => {
      if (gone[i]) {
        x.near = false;
        return;
      }
      const s = x.spot;
      const d = Math.hypot(s.x - c.x, s.z - c.z);
      const near = d < c.moving;
      if (near) {
        const v = s.v * x.flow.rate;
        const last = x.yaw;
        if (!x.near) (x.y = NaN), (x.yaw = s.yaw);
        // Swinging out turns the nose with it.
        const swing = x.flow.side < -0.05 && x.flow.side > -2.8 ? (x.flow.wait > 2 ? 0.3 : -0.2) : 0;
        x.yaw = lerpAngle(x.yaw, s.yaw + swing, ease(12, dt));
        const rate = x.near ? wrap(x.yaw - last) / dt : 0;
        x.steer = lerp(x.steer, v > 0.5 ? clamp(Math.atan((rate * 2.6) / v), -0.6, 0.6) : x.steer, ease(8, dt));
        x.spin += v * dt;
        if (x.loop.line !== undefined) x.door = clamp(x.door + (s.v < 0.02 && x.flow.rate > 0 && !atLight(x.loop, t - x.flow.lag) ? dt * 1.4 : -dt * 1.8), 0, 1);
      }
      x.near = near;
    });
    for (const [i, x] of this.taxis.entries()) {
      if (!x.near) continue;
      const s = x.spot;
      const d = Math.hypot(s.x - c.x, s.z - c.z);
      if (waited[i]! < 2.2 && x.flow.wait >= 2.2 && x.flow.odd && d < 60) {
        x.honk = 0.45;
        this.talk.say('surucu', () => (x.near ? { x: x.spot.x, y: x.y + 1.4, z: x.spot.z } : null), { id: x.loop.id }, i);
      }
      x.honk = Math.max(0, x.honk - dt);
      // Phones do not ask for the ground under cars they do not draw.
      if (TEL.on && d > c.drawn + 25 && !c.up) {
        x.y = NaN;
        continue;
      }
      const g = this.world.groundAt(s.x, s.z, Number.isNaN(x.y) ? (s.bridge ? 1000 : -1000) : x.y + 1);
      const y = Number.isNaN(x.y) ? (g > -900 ? g : this.world.groundAt(s.x, s.z)) : lerp(x.y, g, ease(12, dt));
      x.y = y;
      if (d < 90) {
        const fx = -Math.sin(x.yaw) * 1.4;
        const fz = -Math.cos(x.yaw) * 1.4;
        const p = Math.atan2(this.world.groundAt(s.x + fx, s.z + fz, y + 1) - this.world.groundAt(s.x - fx, s.z - fz, y + 1), 2.8);
        x.pitch = lerp(x.pitch, clamp(p, -0.4, 0.4), ease(8, dt));
      }
    }
  }
  private seatOf(id: number): Veh | null {
    for (const v of this.vehs.values()) if (v.known && v.seats.includes(id)) return v;
    return null;
  }

  /** Animals find a place once everybody else has one: people, tables and the vehicles one may take. */
  private zoo(): Animals {
    const w = this.world;
    const animals = createAnimals({
      data: w.data, groundAt: w.groundAt, collide: w.collide, kerb: w.kerb ?? (() => 9), center: this.center, quality: ui.settings.value.quality,
      ...(w.stand ? { cars: w.stand.cars, trees: w.stand.trees, yards: w.stand.yards } : {}), benches: (w.fittings ?? []).filter((f) => f.kind === 'bank'), odd: oddHouses(),
      taken: () => (this.npcs?.ready ? [...this.npcs.scene.people.map((p) => ({ x: p.x, z: p.z, r: 0.5 })), ...this.npcs.scene.things.map((t) => ({ x: t.x, z: t.z, r: 0.75 })), ...[...this.vehs.values()].flatMap((v) => (v.home ? shapeOf(SPECS[v.kind]).at.map((f) => ({ x: v.home!.x - Math.sin(v.home!.yaw) * f, z: v.home!.z - Math.cos(v.home!.yaw) * f, r: SPECS[v.kind].width / 2 + 0.3 })) : []))] : null),
      cry: (c) => this.sound.animal(c),
    });
    this.scene.add(animals.group);
    this.sound.wild = true;
    return animals;
  }
  /** An animal one stands beside, if no seat and no car is nearer. */
  private pet() {
    const a = this.animals?.reach(this.me.x, this.me.z, this.me.y) ?? null;
    return a && a.d < this.closest().d + 0.3 && a.d < (this.freeChair()?.d ?? 9) ? a : null;
  }
  private moveAnimals(dt: number, server: number, hour: number, coming: ReadonlyMap<object, Threat>): void {
    if (!this.animals) return;
    const c = this.camera.position;
    const near = (v: { x: number; z: number }) => Math.abs(v.x - c.x) < 45 && Math.abs(v.z - c.z) < 45;
    const still: Threat[] = [];
    for (const v of this.vehs.values()) if (near(v) && !coming.has(v)) still.push({ x: v.x, z: v.z, vx: 0, vz: 0, r: SPECS[v.kind].width / 2, body: { id: v, yaw: v.yaw, l: SPECS[v.kind].length / 2, w: 0 } });
    for (const t of this.taxis) if (t.near && near(t.spot) && !coming.has(t)) still.push({ x: t.spot.x, z: t.spot.z, vx: 0, vz: 0, r: SPECS[t.loop.kind].width / 2, body: { id: t, yaw: t.yaw, l: SPECS[t.loop.kind].length / 2, w: 0 } });
    const people = this.playing && !this.ride ? [{ x: this.me.x, y: this.me.y, z: this.me.z, v: Math.hypot(this.me.vx, this.me.vz), own: true }] : [];
    for (const f of this.friends.values()) if (f.shown && !this.seatOf(f.info.id)) people.push({ x: f.s.x, y: f.s.y, z: f.s.z, v: f.speed, own: false });
    this.animals.update(dt, server, hour, this.camera, [...coming.values()], still, people, (x, z) => [...(this.crowd?.beside(x, z) ?? []), ...(this.npcs?.near(x, z, 2) ?? [])]);
  }
  private people(dt: number, server: number, hour: number): void {
    const c = this.camera.position;
    // What drives, seen as a whole; both kinds of people look at the same.
    const coming = new Map<object, Threat>();
    const comes = (who: object, kind: Kind, x: number, z: number, yaw: number, vx: number, vz: number) => {
      if (Math.hypot(vx, vz) >= 0.8 && Math.abs(x - c.x) < 95 && Math.abs(z - c.z) < 95) coming.set(who, this.approach.of(who, x, z, yaw, vx, vz, SPECS[kind].width, SPECS[kind].length, dt));
    };
    for (const v of this.vehs.values()) if (v.known) comes(v, v.kind, v.x, v.z, v.yaw, v.vx, v.vz);
    for (const t of this.taxis) if (t.near) comes(t, t.loop.kind, t.spot.x, t.spot.z, t.yaw, -Math.sin(t.yaw) * t.spot.v * t.flow.rate, -Math.cos(t.yaw) * t.spot.v * t.flow.rate);
    const bodyOf = (who: object) => (coming.has(who) ? { body: coming.get(who)! } : {});
    if (this.npcs) {
      const near = (x: number, z: number) => Math.abs(x - c.x) < 95 && Math.abs(z - c.z) < 95;
      const cars = [];
      for (const v of this.vehs.values()) if (v.known && near(v.x, v.z)) cars.push({ x: v.x, z: v.z, speed: Math.hypot(v.vx, v.vz), vx: v.vx, vz: v.vz, r: SPECS[v.kind].width / 2 + 0.3, ...bodyOf(v) });
      for (const t of this.taxis) {
        if (!t.near || !near(t.spot.x, t.spot.z)) continue;
        const speed = t.spot.v * t.flow.rate;
        cars.push({ ...(t.loop.line === undefined ? {} : { kind: 'belediye' }), x: t.spot.x, z: t.spot.z, speed, vx: -Math.sin(t.yaw) * speed, vz: -Math.cos(t.yaw) * speed, r: SPECS[t.loop.kind].width / 2, ...bodyOf(t) });
      }
      const walkers = this.playing && !this.ride ? [{ x: this.me.x, z: this.me.z }] : [];
      for (const f of this.friends.values()) if (f.shown && !this.seatOf(f.info.id)) walkers.push({ x: f.s.x, z: f.s.z });
      this.npcs.update(dt, server, hour, this.camera, cars, walkers);
    }
    if (this.playing) {
      const guests = this.ride ? [] : [{ id: this.myId, x: this.me.x, z: this.me.z }];
      for (const f of this.friends.values()) if (f.shown && !this.seatOf(f.info.id)) guests.push({ id: f.info.id, x: f.s.x, z: f.s.z });
      this.world.rooms?.visitors(guests);
    }
    this.moveAnimals(dt, server, hour, coming);
    if (!this.crowd) return;
    const threats: Threat[] = [...coming.values()];
    if (this.playing && !this.ride) threats.push({ x: this.me.x, z: this.me.z, vx: 0, vz: 0, r: 0.28 });
    for (const v of this.vehs.values()) {
      if (!v.known || coming.has(v)) continue;
      const moving = Math.hypot(v.vx, v.vz) > 0.5;
      const { at, r } = shapeOf(SPECS[v.kind]);
      if (moving || v.seats[0]) for (const f of at) threats.push({ x: v.x - Math.sin(v.yaw) * f, z: v.z - Math.cos(v.yaw) * f, vx: v.vx, vz: v.vz, r: r + 0.12 });
    }
    const h = this.hour;
    this.crowd.update(dt, server / 1000, h < 6 || h > 22.5, this.camera.position, this.look, threats);
  }

  /** Reports what happens around the player to the people who might comment on it. How often they do is not decided here. */
  private chatter(dt: number, server: number): void {
    const o = this.ride ?? this.me;
    const seen = this.crowd?.seen ?? [];
    const second = Math.floor(server / 1000);
    const by = (s: Seen) => {
      const id = s.id;
      let last: Place3 = { x: s.x, y: s.y + 1.6, z: s.z };
      // Follows the speaker for as long as he is around.
      return () => {
        const n = this.crowd?.seen.find((q) => q.id === id);
        if (n) last = { x: n.x, y: n.y + 1.6, z: n.z };
        return last;
      };
    };
    const nearest = (x: number, z: number, r: number) => {
      let best: Seen | null = null;
      let most = r;
      for (const s of seen) {
        const d = Math.hypot(s.x - x, s.z - z);
        if (d < most) (most = d), (best = s);
      }
      return best;
    };
    const comment = (topic: Topic, x: number, z: number, r: number) => {
      const s = nearest(x, z, r);
      if (s) this.talk.say(topic, by(s), { ...whoIs(s.look), id: s.id }, second);
    };

    for (const s of seen) if (s.fled) this.talk.say('kacis', by(s), { ...whoIs(s.look), id: s.id }, second);
    if (!this.ride) {
      const now = new Set<object>();
      for (const s of seen) {
        if (Math.hypot(s.x - o.x, s.z - o.z) > (this.greeted.has(s.id) ? 4 : 2.6)) continue;
        now.add(s.id);
        if (!this.greeted.has(s.id)) this.talk.say('selam', by(s), { ...whoIs(s.look), id: s.id }, second);
      }
      this.greeted = now;
    }
    for (const c of this.crashes.splice(0)) comment('kaza', c.x, c.z, 22);

    for (const v of this.vehs.values()) {
      if (!v.known || Math.abs(v.x - o.x) > 60 || Math.abs(v.z - o.z) > 60) continue;
      const horn = !!(v.f & FLAG.horn) && !!v.seats[0];
      if (horn && !this.honked.has(v.id)) {
        comment('korna', v.x, v.z, 14);
        this.world.rooms?.honk(v.x, v.z);
      }
      if (horn) this.honked.add(v.id);
      else this.honked.delete(v.id);
      const slide = v.f & FLAG.skid && Math.hypot(v.vx, v.vz) > 4 ? (this.slides.get(v.id) ?? 0) + dt : 0;
      if (slide > 1.4) comment('drift', v.x, v.z, 28);
      this.slides.set(v.id, slide > 1.4 ? -3 : slide);
    }

    // The rest is slow enough to be looked at four times a second.
    if (server - this.talkAt >= 250 || server < this.talkAt) {
      this.talkAt = server;
      const bodies = [{ id: 'ben', x: o.x, y: o.y, z: o.z }, ...[...this.friends.values()].map((f) => ({ id: String(f.info.id), ...this.whereIs(f), y: this.seatOf(f.info.id)?.y ?? f.s.y }))];
      for (const b of bodies) {
        // On a bridge the bed lies well below.
        const wet = Math.hypot(b.x - o.x, b.z - o.z) < 60 && !!this.river?.wet(b.x, b.z) && b.y - this.world.groundAt(b.x, b.z, -1000) < 1;
        if (wet && !this.wet.has(b.id)) comment('cay', b.x, b.z, 40);
        if (wet) this.wet.add(b.id);
        else this.wet.delete(b.id);
      }
      const now = new Set<number>();
      for (const n of this.npcs?.near(o.x, o.z, 19) ?? []) {
        const d = Math.hypot(n.x - o.x, n.z - o.z);
        const fresh = !this.passed.has(n.id);
        // Shops and greetings once per visit, to somebody on foot; tea houses, taxis and buses keep calling, and the sound
        // layer spaces that out by the server's clock.
        const once = n.konu === 'esnaf' || n.konu === 'selam';
        // Waiting passengers speak up when a minibus stands at their stop.
        if (n.konu === 'minibus' && !this.taxis.some((t) => t.near && t.loop.line !== undefined && t.spot.v < 0.3 && Math.hypot(t.spot.x - n.x, t.spot.z - n.z) < 14)) continue;
        if (once && (this.ride || d > (fresh ? 1 : 1.5) * (n.konu === 'esnaf' ? 3.4 : 2.6))) continue;
        now.add(n.id);
        if (once ? !fresh : second % 2) continue;
        let last: Place3 = { x: n.x, y: n.y + 1.6, z: n.z };
        this.talk.say(n.konu, () => {
          const q = this.npcs?.near(last.x, last.z, 3).find((p) => p.id === n.id);
          if (q) last = { x: q.x, y: q.y + 1.6, z: q.z };
          return last;
        }, { kadin: n.kadin, yasli: n.yasli, id: `npc${n.id}`, ...(n.tur ? { tur: n.tur } : {}) }, n.id, (sure) => this.npcs?.talking(n.id, sure));
      }
      this.passed = now;
    }

    // Aboard a village bus that a player drives.
    const v = this.ride;
    if (!v || v.kind !== 'otobus' || !v.seats[0]) this.bus = null;
    else {
      if (this.bus?.v !== v) this.bus = { v, ride: new Ride() };
      for (const topic of this.bus.ride.feel(dt, v, this.bump)) {
        const seats = SPECS[v.kind].seats;
        const seat = seats[1 + ((second >> 2) % (seats.length - 1))]!;
        this.talk.say(topic, () => {
          if (this.ride !== v) return null;
          const [s, c] = [Math.sin(v.yaw), Math.cos(v.yaw)];
          return { x: v.x + seat[0] * c + seat[2] * s, y: v.y + seat[1] + 0.6, z: v.z - seat[0] * s + seat[2] * c };
        }, {}, second >> 2);
      }
    }
    this.bump = 0;
  }

  private settle(v: Veh): void {
    if (v.settled) return;
    const s = SPECS[v.kind];
    const g = (f: number, r: number) => this.world.groundAt(v.x - Math.sin(v.yaw) * f + Math.cos(v.yaw) * r, v.z - Math.cos(v.yaw) * f - Math.sin(v.yaw) * r, v.known ? v.y + 1.5 : undefined);
    const [fl, fr, rl, rr] = [g(s.a, -s.track / 2), g(s.a, s.track / 2), g(-s.b, -s.track / 2), g(-s.b, s.track / 2)];
    v.y = ((fl + fr) * s.b + (rl + rr) * s.a) / 2 / (s.a + s.b);
    v.pitch = clamp(Math.atan2((fl + fr - rl - rr) / 2, s.a + s.b), -0.5, 0.5);
    v.roll = clamp(Math.atan2((fr + rr - fl - rl) / 2, s.track), -0.5, 0.5);
    v.settled = true;
  }

  private draw(dt: number, night: number): void {
    const c = this.camera.position;
    const stage = this.stage;
    const reach = stage.drawn;
    const above = stage.up > 0;
    const hidden = this.rig.view === 'on' && this.car ? this.ride : null;
    const behind = (x: number, z: number, d: number) => !above && d > 30 && (x - c.x) * this.look.x + (z - c.z) * this.look.z < -12;
    for (const v of this.vehs.values()) {
      if (Math.abs(v.x - stage.x) > reach || Math.abs(v.z - stage.z) > reach) continue;
      const d = Math.hypot(v.x - c.x, v.z - c.z, stage.up);
      if (behind(v.x, v.z, d) && v !== this.ride) continue;
      this.settle(v);
      const on = !!v.seats[0];
      const lights = on && v.f & FLAG.lights ? 1 : 0;
      this.cars.add({
        kind: v.kind, color: v.color, x: v.x, y: v.y, z: v.z, yaw: v.yaw, pitch: v.pitch, roll: v.roll, leanP: v.leanP, leanR: v.leanR, heave: v.heave, spin: v.spin, steer: v.steer,
        far: lights, stop: on && v.f & (FLAG.brake | FLAG.hand) ? 1 : lights * 0.3, back: on && v.f & FLAG.reverse ? 1 : 0, id: v.id, busy: v.seats.some(Boolean), plate: v.kind === FRIEND ? this.plate : undefined,
      }, v === this.ride ? 0 : d);
      if (on && v.f & FLAG.skid && d < 120) this.skid(v, 1);
      else if (on) this.skid(v, 0);
    }
    for (const t of this.taxis) {
      if (!t.near) continue;
      const s = t.spot;
      const d = Math.hypot(s.x - c.x, s.z - c.z, stage.up);
      if (Math.hypot(s.x - stage.x, s.z - stage.z) > reach || behind(s.x, s.z, d)) continue;
      this.cars.add({
        kind: t.loop.kind, color: t.loop.color, x: s.x, y: t.y, z: s.z, yaw: t.yaw, pitch: t.pitch, roll: 0, spin: t.spin, steer: t.steer,
        far: night > 0.5 ? 1 : 0, stop: t.flow.braking || t.spot.v < 0.3 ? 1 : night > 0.5 ? 0.3 : 0, back: 0, id: t.loop.id, ...(t.loop.line === undefined ? {} : { line: t.loop.line, door: t.door, busy: d < 40 }),
      }, d);
    }
    this.cars.flush();

    // The own person.
    const a = this.avatar;
    if (a && this.playing) {
      if (this.ride) this.seatAvatar(a, this.ride, this.seat, dt);
      else {
        const w = this.me;
        const t = clamp(this.left / STEP, 0, 1);
        a.group.position.set(lerp(this.was.x, w.x, t), lerp(this.was.y, w.y, t), lerp(this.was.z, w.z, t));
        a.group.rotation.set(0, lerpAngle(this.was.yaw, w.yaw, t), 0);
        const v = Math.hypot(w.vx, w.vz);
        a.sit(false);
        if (this.chair) {
          a.group.position.y = this.floorBelow(this.chair.at);
          a.chair(dt, this.chair.at.kind === 'tabure');
        } else a.update(dt, ANIM_MOVE[this.anim()]!, v);
        if (a.stepped && w.grounded) this.sound.step(v > 4, { x: w.x, z: w.z });
      }
      if (!this.ride && !this.chair && (this.photo ? this.photo.figure : !this.rig.tight)) this.underfoot(a.group.position);
      a.tag.visible = false;
      a.body(this.photo ? this.photo.figure : (!hidden && !this.rig.tight) || this.bird.on);
    }
    for (const f of this.friends.values()) {
      const v = this.seatOf(f.info.id);
      if (v) this.seatAvatar(f.avatar, v, v.seats.indexOf(f.info.id), dt);
      else if (f.shown) {
        f.avatar.group.position.set(f.s.x, f.s.y, f.s.z);
        f.avatar.group.rotation.set(0, f.s.yaw, 0);
        if (f.s.a !== 4 && Math.abs(f.s.x - c.x) + Math.abs(f.s.z - c.z) < 60) this.underfoot(f.avatar.group.position);
        f.avatar.sit(false);
        const chair = f.s.a === 4 ? this.chairs.find((q) => Math.hypot(q.x - f.s.x, q.z - f.s.z) < 0.3) : undefined;
        if (chair) {
          f.avatar.group.position.y = this.floorBelow(chair);
          f.avatar.chair(dt, chair.kind === 'tabure');
        } else {
          const move = ANIM_MOVE[f.s.a] ?? 'dur';
          f.avatar.update(dt, move === 'dur' && f.speed > 0.6 ? 'yuru' : move, f.speed);
        }
        if (f.avatar.stepped) this.sound.step(f.speed > 4, { x: f.s.x, z: f.s.z });
      }
      const p = f.avatar.group.position;
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      f.avatar.group.visible = d < 400;
      f.avatar.body(d < 160);
      f.avatar.shadow(d < 50);
      f.avatar.label(d, !this.bird.on && !this.photo);
    }

    for (const q of this.crowd?.seen ?? []) if (q.d < 24) this.footing.add(q.x, q.y, q.z, 0);
    for (const q of this.npcs?.near(c.x, c.z, 24) ?? []) this.footing.add(q.x, q.y, q.z, 0);
    this.animals?.feet((x, y, z, yaw, size) => this.footing.add(x, y, z, yaw, 0, size));
    this.footing.flush();

    // Own headlights are a real lamp, the others' only draw their light on the road.
    const mine = this.car && this.ride && this.ride.f & FLAG.lights ? this.ride : null;
    const want = mine ? lerp(4, 85, night) : 0;
    this.head.intensity = want;
    if (mine) {
      const s = SPECS[mine.kind];
      const fx = -Math.sin(mine.yaw);
      const fz = -Math.cos(mine.yaw);
      this.head.position.set(mine.x + fx * s.length * 0.45, mine.y + 0.8, mine.z + fz * s.length * 0.45);
      this.head.target.position.set(mine.x + fx * 16, mine.y + 0.8 + Math.sin(mine.pitch) * 14 - 1.4, mine.z + fz * 16);
      this.head.target.updateMatrixWorld();
    }
    const m = ui.mark.value;
    this.beacon.visible = !!m;
    if (m) this.beacon.position.set(m.x, this.world.groundAt(m.x, m.z) + 78, m.z);
  }
  /** The floor a chair stands on. */
  private floorBelow(c: Chair): number {
    return this.world.groundAt(c.x, c.z, c.y);
  }
  private underfoot(p: THREE.Vector3): void {
    const y = this.world.groundAt(p.x, p.z, p.y + 0.5);
    this.footing.add(p.x, y, p.z, 0, Math.max(0, p.y - y));
  }
  private skid(v: Veh, on: number): void {
    const s = SPECS[v.kind];
    for (const side of [-1, 1]) {
      const x = v.x + Math.sin(v.yaw) * s.b + (Math.cos(v.yaw) * side * s.track) / 2;
      const z = v.z + Math.cos(v.yaw) * s.b - (Math.sin(v.yaw) * side * s.track) / 2;
      const k = v === this.ride && this.car ? (this.car.grounded ? this.car.skid : 0) : on;
      this.marks.put(v.id + side, x, v.y, z, k);
      if (k > 0.4 && Math.random() < 0.35) this.smoke.puff(x, v.y, z, v.vx * 0.25, v.vz * 0.25);
    }
  }
  private seatAvatar(a: Avatar, v: Veh, seat: number, dt: number): void {
    const p = SPECS[v.kind].seats[clamp(seat, 0, SPECS[v.kind].seats.length - 1)]!;
    a.group.rotation.set(v.pitch + v.leanP, v.yaw, v.roll + v.leanR, 'YXZ');
    this.tmp.set(p[0], p[1] + v.heave, p[2]).applyEuler(a.group.rotation);
    a.group.position.set(v.x + this.tmp.x, v.y + this.tmp.y, v.z + this.tmp.z);
    a.sit(true);
    a.update(dt, SPECS[v.kind].rider ? (seat ? 'arkada' : 'binek') : seat ? 'otur' : 'sur', 0, seat ? 0 : v.steer * 2);
  }

  private anim(): number {
    if (this.chair) return 4;
    const w = this.me;
    const v = Math.hypot(w.vx, w.vz);
    return !w.grounded && w.air > 0.12 ? 3 : v > 3.6 ? 2 : v > 0.35 ? 1 : 0;
  }
  private followed(): Followed {
    const v = this.ride;
    if (v) {
      if (this.car) this.copyCar();
      const s = SPECS[v.kind];
      const seat = s.seats[Math.max(0, this.seat)]!;
      return { x: v.x, y: v.y, z: v.z, yaw: v.yaw, vx: v.vx, vz: v.vz, car: { length: s.length, height: s.height, eye: [seat[0], seat[1] + 0.68, seat[2] - 0.06], pitch: v.pitch + v.leanP, roll: v.roll + v.leanR } };
    }
    const w = this.me;
    const t = clamp(this.left / STEP, 0, 1);
    return { x: lerp(this.was.x, w.x, t), y: lerp(this.was.y, w.y, t), z: lerp(this.was.z, w.z, t), yaw: w.yaw, vx: w.vx, vz: w.vz, ...(this.chair ? { up: 0.72 } : {}), car: null };
  }
  /** Behind the entry screen: a slow turn over the middle of the town. */
  private fly(dt: number): void {
    if (this.showing !== null) {
      const a = this.me.yaw + (this.showing++ / LOOKS) * Math.PI * 2;
      this.camera.position.set(this.me.x + Math.sin(a) * 3.4, this.me.y + 2.2, this.me.z + Math.cos(a) * 3.4);
      this.camera.lookAt(this.me.x, this.me.y + 1.5, this.me.z);
      return;
    }
    this.flyT += dt * 0.045;
    const r = 150;
    const x = this.center.x + Math.cos(this.flyT) * r;
    const z = this.center.z + Math.sin(this.flyT) * r;
    this.camera.position.set(x, this.world.groundAt(this.center.x, this.center.z) + 62, z);
    this.camera.lookAt(this.center.x, this.world.groundAt(this.center.x, this.center.z) + 4, this.center.z);
  }

  private sounds(dt: number, night: number, hour: number): void {
    const c = this.car;
    const heard: Heard[] = [];
    for (const v of this.vehs.values()) if (v.seats[0] && v !== this.ride) heard.push({ who: v, x: v.x, z: v.z, speed: Math.hypot(v.vx, v.vz), spec: SPECS[v.kind], horn: !!(v.f & FLAG.horn), skid: !!(v.f & FLAG.skid) });
    for (const t of this.taxis) if (t.near && Math.abs(t.spot.x - this.camera.position.x) < 140 && Math.abs(t.spot.z - this.camera.position.z) < 140) heard.push({ who: t, x: t.spot.x, z: t.spot.z, speed: t.spot.v * t.flow.rate, spec: SPECS[t.loop.kind], horn: t.honk > 0, skid: false });
    const ride = this.ride;
    const own = c
      ? { spec: c.spec, speed: forward(c), throttle: this.input.axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), skid: c.grounded ? c.skid : 0, horn: this.horn, inside: this.rig.view === 'on', x: c.x, z: c.z, wet: this.wet.has('ben') }
      : ride?.seats[0] ? { spec: SPECS[ride.kind], speed: Math.hypot(ride.vx, ride.vz), throttle: 0.4, skid: ride.f & FLAG.skid ? 0.7 : 0, horn: !!(ride.f & FLAG.horn), inside: this.rig.view === 'on', x: ride.x, z: ride.z, wet: this.wet.has('ben') } : null;
    this.sound.update(dt, own, heard, { x: this.camera.position.x, z: this.camera.position.z, yaw: this.rig.yaw }, 1 - night, hour);
  }

  // ---------------------------------------------------------------- telling the others

  private myPose(): Pose {
    const o = this.ride ?? this.me;
    return [cm(o.x), cm(o.y), cm(o.z), mil(wrap(o.yaw))];
  }
  private report(dt: number): void {
    this.sinceState += dt;
    if (this.sinceState < 1 / STATE_HZ) return;
    this.sinceState = Math.min(this.sinceState - 1 / STATE_HZ, 1 / STATE_HZ);
    this.sendState(false);
  }
  private sendState(final: boolean): void {
    if (!this.net.open_) return;
    const now = performance.now();
    const k = Math.round(this.net.now());
    const tp = this.jumped ? { tp: 1 as const } : {};
    if (this.car) {
      const c = this.car;
      const d = [cm(c.x), cm(c.y + lift(c.spec, c.tip)), cm(c.z), mil(wrap(c.yaw)), mil(c.pitch), mil(c.roll + c.tip), final ? 0 : cm(c.vx), final ? 0 : cm(c.vz), mil(clamp(c.steer, -1, 1))] as const;
      const f = final ? 0 : this.flags();
      const text = d.join() + f;
      // Standing still costs one message in two seconds instead of twelve in one.
      if (!final && !this.jumped && text === this.lastSent && now - this.lastSentAt < 2000) return;
      if (this.net.send({ t: 'd', k, d: [...d], f, ...tp })) (this.lastSent = text), (this.lastSentAt = now), (this.jumped = false);
      return;
    }
    // A passenger is where the car is; the server knows.
    if (this.ride) return;
    const p = this.myPose();
    const a = this.anim();
    const text = p.join() + ANIMS[a];
    if (!this.jumped && text === this.lastSent && now - this.lastSentAt < 5000) return;
    const { vx, vz } = this.me;
    const moving = Math.hypot(vx, vz) > 0.3;
    if (this.net.send({ t: 's', k, p, a, v: moving ? [cm(vx), cm(vz)] : [0, 0], ...tp })) (this.lastSent = text), (this.lastSentAt = now), (this.jumped = false);
  }
  private visibility(): void {
    if (document.hidden) {
      this.input.release();
      if (this.car) {
        // Nobody holds the wheel: the car stands still for the others too.
        this.car.vx = this.car.vz = this.car.w = 0;
        this.sendState(true);
      } else if (!this.ride) {
        this.me.vx = this.me.vz = 0;
        this.lastSent = '';
        this.sendState(false);
      }
      this.sound.mute();
    } else {
      this.last = performance.now();
      this.tempo?.bekle(4);
      if (this.playing) this.sound.start();
    }
    this.net.send({ t: 'away', on: document.hidden });
  }
  chat(text: string): void {
    if (this.net.open_) this.net.send({ t: 'chat', x: text });
    else if (ui.solo.value) ui.say(ui.me.value.name || 'Sen', ui.me.value.color, text);
    else ui.tell('Bağlantı yok, mesaj gitmedi');
  }

  // ---------------------------------------------------------------- interface and numbers

  private hud(hour: number): void {
    ui.clock.value = clockText(hour);
    if (!this.playing) return;
    const o = this.ride ?? this.me;
    ui.street.value = this.nameAt(o.x, o.z) ?? '';
    ui.speed.value = this.ride ? Math.round(Math.hypot(this.ride.vx, this.ride.vz) * 3.6) : null;
    ui.halim.value = this.car ? 'surucu' : this.ride ? 'yolcu' : this.chair ? 'oturan' : 'yaya';
    let hint = '';
    if (this.ride) {
      if (this.seat > 0) hint = this.ride.seats[0] ? 'F  İn' : 'F  İn     G  Direksiyona geç';
    } else if (this.chair) hint = 'F  Kalk';
    else {
      const c = this.closest();
      const kind = c.v?.kind ?? c.taxi?.loop.kind;
      if (kind) {
        const name = nameOf(kind, c.v?.id ?? c.taxi!.loop.id);
        hint = c.v?.seats[0] ? `F  ${name}: yolcu ol` : `F  ${name}: bin     G  Yolcu koltuğu`;
      }
      const s = this.freeChair();
      if (s && s.d < c.d) hint = 'F  Otur';
      const pet = this.pet();
      if (pet) hint = `F  ${pet.cins === 'kedi' ? 'Kediyi' : pet.cins === 'kopek' ? 'Köpeği' : 'Eşeği'} sev`;
    }
    ui.hint.value = hint;
    const far = (x: number, z: number) => Math.round(Math.hypot(x - o.x, z - o.z));
    const list: ui.Person[] = [{ id: this.myId, name: ui.me.value.name, color: ui.me.value.color, away: false, me: true, where: this.ride ? nameOf(this.ride.kind, this.ride.id) : 'Yürüyor', far: 0 }];
    for (const f of this.friends.values()) {
      const v = this.seatOf(f.info.id);
      const p = this.whereIs(f);
      list.push({ id: f.info.id, name: f.info.name, color: f.info.color, away: f.info.away, me: false, where: f.info.map ? 'Haritada' : v ? nameOf(v.kind, v.id) : 'Yürüyor', far: far(p.x, p.z) });
    }
    if (JSON.stringify(list) !== JSON.stringify(ui.people.value)) ui.people.value = list;
    const m = ui.mark.value;
    if (m) {
      ui.markFar.value = far(m.x, m.z);
      if (ui.markFar.value < 12) {
        ui.mark.value = null;
        ui.tell('Vardın');
      }
    }
  }
  private whereIs(f: Friend): { x: number; z: number; yaw: number } {
    const v = this.seatOf(f.info.id);
    return v ?? (f.shown ? f.s : { x: f.info.p[0], z: f.info.p[2], yaw: f.info.p[3] });
  }
  /** For the maps: everybody with place and direction, the own player first. */
  dots(): { x: number; z: number; yaw: number; color: string; name: string; me: boolean }[] {
    const o = this.ride ?? this.me;
    return [
      { x: o.x, z: o.z, yaw: o.yaw, color: ui.me.value.color, name: ui.me.value.name, me: true },
      ...[...this.friends.values()].map((f) => ({ ...this.whereIs(f), color: f.info.color, name: f.info.name, me: false })),
    ];
  }
  /** Where one stands and looks: x, y, z, yaw, pitch. */
  standing(): [number, number, number, number, number] {
    const o = this.ride ?? this.me;
    return [cm(o.x), cm(o.y), cm(o.z), mil(wrap(this.rig.yaw)), mil(this.rig.pitch)];
  }
  get heading(): number {
    return this.rig.yaw;
  }
  goTo(id: number): void {
    const f = this.friends.get(id);
    if (!f) return;
    const p = this.whereIs(f);
    if (TEL.on) return void this.hop(p.x, p.z, f.info.name);
    // Beside the friend, not on him.
    this.teleport(p.x + Math.cos(p.yaw) * 2.4, p.z - Math.sin(p.yaw) * 2.4, p.yaw);
  }
  set streaks(on: boolean) {
    this.view.motion(on);
  }
  set mouse(v: number) {
    this.rig.sensitivity = v;
  }

  /** The first seconds in the town decide the quality, unless the player already has. */
  private trial(mid: number): void {
    if (!ui.settings.value.auto || !this.playing || document.hidden) return;
    const { quality } = ui.settings.value;
    this.tried += mid * 45;
    if (this.tried < (quality === 'orta' ? 7 : 5)) {
      this.trials.push(mid);
      return;
    }
    // Without the first ones, in which the town is still arriving.
    const list = this.trials.slice(1).sort((a, b) => a - b);
    const typical = list[list.length >> 1] ?? mid;
    this.tried = 0;
    this.trials = [];
    if (quality === 'orta' && typical < 1 / 56) ui.change({ quality: 'yuksek' });
    else if (quality === 'orta' && typical > 1 / 36) ui.change({ quality: 'dusuk', auto: false });
    else if (quality === 'yuksek' && typical > 1 / 52) ui.change({ quality: 'orta', auto: false });
    else ui.change({ auto: false });
  }

  private measure(real: number, cpu: number): void {
    // From above and in the photo mode the picture is another one; it says nothing about the street.
    if (this.tempo && this.playing) {
      if (this.bird.on || this.photo) this.tempo.bekle();
      else if (this.tempo.gecen(real)) this.stride();
    }
    this.frames.push(real);
    this.measured.cpu += (cpu - this.measured.cpu) * 0.05;
    if (this.frames.length < 45) return;
    // The middle frame, so that one hiccup does not count.
    const sorted = [...this.frames].sort((a, b) => a - b);
    const mid = sorted[sorted.length >> 1]!;
    this.frames = [];
    this.measured.fps = Math.round(1 / mid);
    this.measured.calls = this.renderer.info.render.calls;
    this.measured.triangles = this.renderer.info.render.triangles;
    this.trial(mid);
    if (ui.settings.value.auto || TEL.on) return;
    // Fewer pixels when the graphics card cannot keep up, more again when it can.
    const goal = ui.settings.value.quality === 'dusuk' ? 1 / 33 : 1 / 52;
    this.slow = mid > goal ? this.slow + 1 : mid < goal * 0.88 ? this.slow - 0.34 : this.slow;
    if (this.slow > 2.5 && this.scale > 0.6) (this.scale = Math.max(0.6, this.scale - 0.12)), (this.slow = 0), this.resize();
    else if (this.slow < -3 && this.scale < 1) (this.scale = Math.min(1, this.scale + 0.08)), (this.slow = 0), this.resize();
    this.slow = clamp(this.slow, -4, 4);
  }
  /** The longest times per part, then starts counting anew. */
  hitches(): Record<string, number> {
    const r = { ...this.worst };
    for (const k of Object.keys(this.worst)) delete this.worst[k];
    return r;
  }
  /** `late`: shaders that were not ordered while loading; `missing`: draws left out because of one. */
  /** What the page and the card hold at the moment, for the phone's diary: one short line. */
  nowLine(): string {
    const { memory, programs } = this.renderer.info;
    const o = this.ride ?? this.me;
    const v = Math.hypot(o.vx, o.vz) * 3.6;
    return `${this.world?.roadNameAt(o.x, o.z) ?? 'yol dışı'} ${Math.round(o.x)},${Math.round(o.z)} ${this.ride ? this.ride.kind : 'yaya'} ${v.toFixed(0)} km/sa, ${this.measured.fps} kare, basamak ${this.step_}, ağ ${memory.geometries} doku ${memory.textures} program ${programs?.length ?? 0} (geç ${this.programs.late.length}), ses ${this.sound.stats()?.unpackedMB ?? 0}`;
  }
  stats(): { fps: number; calls: number; triangles: number; cpu: number; scale: number; took: Record<string, number>; late: string[]; missing: number } {
    return { late: this.programs.late, missing: this.programs.missing, took: this.took, ...this.measured, cpu: Math.round(this.measured.cpu * 100) / 100, scale: this.scale };
  }
  state(): object {
    const o = this.ride ?? this.me;
    return {
      id: this.myId, x: o.x, y: o.y, z: o.z, yaw: o.yaw, vx: o.vx, vz: o.vz, quality: ui.settings.value.quality, lag: Math.round(this.net.now() - this.shownAt), speed: Math.hypot(o.vx, o.vz), grounded: this.car?.grounded ?? this.me.grounded,
      vehicle: this.ride?.id ?? null, kind: this.ride?.kind ?? null, seat: this.seat, border: this.border.at(o.x, o.z).d, net: ui.net.value, ping: this.net.ping, clock: this.net.now(),
      camera: this.camera.position.toArray(), street: ui.street.value,
      friends: [...this.friends.values()].map((f) => ({ id: f.info.id, name: f.info.name, away: f.info.away, vehicle: this.seatOf(f.info.id)?.id ?? null, seat: this.seatOf(f.info.id)?.seats.indexOf(f.info.id) ?? -1, ...this.whereIsPlain(f) })),
      /** Server time of the last picture, s. */
      at: this.trafficAt,
      lamps: this.signals?.shown ?? {},
      traffic: this.taxis.filter((t) => t.near).map((t) => ({ id: t.loop.id, x: t.spot.x, z: t.spot.z, lag: t.flow.lag })),
      fleet: [...this.vehs.values()].filter((v) => Math.hypot(v.x - o.x, v.z - o.z) < 60).map((v) => ({ id: v.id, kind: v.kind, x: v.x, z: v.z, yaw: v.yaw })),
      counts: { fleet: this.vehs.size, traffic: this.taxis.length, ...this.crowd?.counts },
    };
  }
  private whereIsPlain(f: Friend) {
    const { x, z, yaw } = this.whereIs(f);
    return { x, z, yaw };
  }
}

const clockText = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60 + 1e-6)).padStart(2, '0')}`;
const ANIM_MOVE = ['dur', 'yuru', 'kos', 'zipla', 'otur'] as const;
/** Where people wait for the minibuses, once per place. */
function stops(l: Lines): { kind: 'minibus'; x: number; z: number; yaw: number }[] {
  const out: { kind: 'minibus'; x: number; z: number; yaw: number }[] = [];
  for (const { stops: list } of l.lines) for (const s of list) if (!out.some((o) => Math.hypot(o.x - s.x, o.z - s.z) < 6)) out.push({ kind: 'minibus', x: s.x, z: s.z, yaw: s.yaw });
  return out;
}
/** Distance from a point to the outline of a vehicle, 0 inside. */
function outline(px: number, pz: number, x: number, z: number, yaw: number, kind: Kind): number {
  const s = SPECS[kind];
  const [dx, dz] = [px - x, pz - z];
  const along = Math.abs(-dx * Math.sin(yaw) - dz * Math.cos(yaw)) - s.length / 2;
  const across = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) - s.width / 2;
  return Math.hypot(Math.max(0, along), Math.max(0, across));
}
const poseOfVeh = (v: Veh): Pose => [cm(v.x), cm(v.y), cm(v.z), mil(wrap(v.yaw))];
