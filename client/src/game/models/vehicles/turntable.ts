// Yalnız araçları yakından denetlemek için sayfa (oyuna girmez). ?kind=&hour=&dist= ile elle, tools/shots.mjs ile toplu.
import * as THREE from 'three';
import { Sky } from '../../../world/sky';
import { U, lampLit } from '../../../world/shared';
import { SPECS, CAR_KINDS, type CarKind } from '../../specs';
import { VehicleMesh, type Drawn } from '../../vehicleMesh';
import { Avatar } from '../../avatar';
import type { Level } from './body';
import type { Parcel } from './model';
import { ParkedCars } from './parked';
import { stock } from './shop';
import { geometryOf, type Arrays } from '../shell';

type View = { yaw: number; pitch: number; dist?: number; fov?: number; at?: [number, number, number]; eye?: [number, number, number] };
interface Sheet { kind: CarKind; color?: string; hour?: number; lod?: Level; views?: View[]; cols?: number; people?: number; draw?: Partial<Drawn>; id?: string }

const q = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.info.autoReset = false;
document.body.append(renderer.domElement);
const scene = new THREE.Scene();
const sky = new Sky(scene, renderer);
sky.setQuality('yuksek');
scene.add(sky.group);
const road = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#6b6a68', roughness: 0.95 }));
road.receiveShadow = true;
scene.add(road);
// Models that were built beforehand by tools/shots.mjs; opened by hand the page builds them itself.
const ready = (q.get('hazir')?.split(',') ?? []) as CarKind[];
const types = { Float32Array, Int8Array, Uint8Array, Uint32Array };
await Promise.all(ready.flatMap((kind) => ([1, 2, 3] as const).map(async (level) => {
  const head = (await (await fetch(`/${kind}${level}.json`)).json()) as Omit<Parcel, 'body' | 'glass'> & { glass: boolean; arrays: [keyof typeof types, number][] };
  const raw = await (await fetch(`/${kind}${level}.bin`)).arrayBuffer();
  let at = 0;
  const list = head.arrays.map(([name, n]) => {
    const a = new types[name](raw, at, n);
    at += Math.ceil(a.byteLength / 4) * 4;
    return a;
  });
  const g = (o: number) => geometryOf(Object.fromEntries(['position', 'normal', 'aCol', 'aStuff', 'aMove', 'index'].map((k, i) => [k, list[o + i]])) as unknown as Arrays);
  stock(kind, level, { body: g(0), glass: head.glass ? g(6) : null, wheels: head.wheels, signs: head.signs });
})));
const cars = new VehicleMesh(ready.length ? ready : CAR_KINDS);
await cars.finish();
scene.add(cars.group);
const cam = new THREE.PerspectiveCamera(32, 1, 0.08, 600);
/** Distances at which the three levels are drawn. */
const AT = [1000, 38, 12, 0];
const TINT: Partial<Record<CarKind, string>> = { taksi: '#f2b705', traktor: '#b3261e', minibus: '#eceae4', otobus: '#f1f1ec', hatchback: '#a3202a', sedan: '#8d949b', suv: '#22364f', ticari: '#e9e8e3', eski: '#c9b98f', pikap: '#dfe1e0', motor: '#b02a22', belediye: '#f2f3f1', ikikapili: '#f1f2f1', golf8: '#f7f8f8', temsa: '#f5f6f6', otokar: '#f4f5f5' };
const AROUND: View[] = [{ yaw: 0.62, pitch: 0.16 }, { yaw: 2.5, pitch: 0.2 }, { yaw: Math.PI / 2, pitch: 0.06 }, { yaw: 0, pitch: 0.06 }, { yaw: Math.PI, pitch: 0.06 }, { yaw: -0.75, pitch: 0.75 }];

const avatars: Avatar[] = [];
const crew = (kind: CarKind, n: number, steer = 0) => {
  const s = SPECS[kind];
  while (avatars.length < 8) {
    const a = new Avatar(['Ali', 'Ece', 'Can', 'Naz', 'Efe', 'Su', 'Mert', 'Ada'][avatars.length]!, ['#c0392b', '#2471a3', '#239b56', '#d4ac0d', '#7d3c98', '#d35400', '#17a589', '#5d6d7e'][avatars.length]!);
    avatars.push(a);
    scene.add(a.group);
  }
  avatars.forEach((a, i) => {
    a.group.visible = i < n && i < s.seats.length;
    a.tag.visible = false;
    if (!a.group.visible) return;
    a.group.position.set(...s.seats[i]!);
    a.sit(true);
    a.update(5, s.rider ? (i ? 'arkada' : 'binek') : i ? 'otur' : 'sur', 0, steer);
  });
};
{
  // One street lamp, so that the night pictures show what a street does.
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(20, 24, 2, 20, 24, 40);
  r.addColorStop(0, '#fff');
  r.addColorStop(1, '#000');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  U.uLamp.value = new THREE.CanvasTexture(c);
  U.uLampBox.value.set(-14, -14, 1 / 28, 1 / 28);
  road.material.onBeforeCompile = (s) => lampLit(s, 0.9);
}
const setHour = (h: number) => {
  sky.update(cam, h);
  sky.sun.target.position.set(0, 0, 0);
};

function view(v: View, kind: CarKind, x: number, y: number, w: number, h: number): void {
  const s = SPECS[kind];
  cam.aspect = w / h;
  cam.fov = v.fov ?? (v.eye ? 70 : 32);
  cam.updateProjectionMatrix();
  if (v.eye) {
    cam.position.set(...v.eye);
    cam.rotation.set(v.pitch, v.yaw, 0, 'YXZ');
  } else {
    const at = v.at ?? [0, s.height * 0.46, 0];
    const size = Math.max(s.height * 1.1, (Math.abs(Math.sin(v.yaw)) * s.length + Math.abs(Math.cos(v.yaw)) * (s.width + 0.4)) / cam.aspect + s.height * 0.15);
    const d = v.dist ?? (size / 2 / Math.tan((cam.fov * Math.PI) / 360)) * 1.02 + Math.abs(Math.cos(v.yaw)) * s.length / 2 + Math.abs(Math.sin(v.yaw)) * s.width / 2;
    cam.position.set(at[0] - Math.sin(v.yaw) * Math.cos(v.pitch) * d, at[1] + Math.sin(v.pitch) * d, at[2] - Math.cos(v.yaw) * Math.cos(v.pitch) * d);
    cam.lookAt(...at);
  }
  cam.updateMatrixWorld();
  setHour(hour);
  renderer.setViewport(x, y, w, h);
  renderer.setScissor(x, y, w, h);
  renderer.setScissorTest(true);
  renderer.render(scene, cam);
}
let hour = 11;
function sheet(o: Sheet): object {
  hour = o.hour ?? 11;
  const night = hour < 6 || hour > 19;
  const views = o.views ?? AROUND;
  const cols = o.cols ?? Math.min(3, views.length);
  const rows = Math.ceil(views.length / cols);
  const w = Math.floor(innerWidth / cols);
  const h = Math.floor(innerHeight / rows);
  crew(o.kind, o.people ?? 0, (o.draw?.steer ?? 0) * 2);
  renderer.info.reset();
  views.forEach((v, i) => {
    cars.add({ kind: o.kind as Drawn['kind'], color: o.color ?? TINT[o.kind] ?? '#999999', x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, spin: 0.4, steer: 0, far: night ? 1 : 0, stop: night ? 0.3 : 0, back: 0, id: o.id ?? 'p7', ...o.draw }, AT[o.lod ?? 3]!);
    cars.flush();
    view(v, o.kind, (i % cols) * w, innerHeight - (Math.floor(i / cols) + 1) * h, w, h);
  });
  const c = cars.counts()[o.kind];
  document.getElementById('t')!.textContent = `${SPECS[o.kind].label}  ${JSON.stringify(c)}`;
  return c;
}
/** All kinds side by side, as on a car park. */
function lineup(o: { hour?: number; lod?: Level; yaw?: number; kinds?: CarKind[]; dist?: number; pitch?: number } = {}): void {
  hour = o.hour ?? 11;
  const night = hour < 6 || hour > 19;
  crew('sedan', 0);
  const list = o.kinds ?? CAR_KINDS;
  const total = list.reduce((a, k) => a + SPECS[k].width + 1.1, 0);
  let x = -total / 2;
  for (const kind of list) {
    x += (SPECS[kind].width + 1.1) / 2;
    cars.add({ kind: kind as Drawn['kind'], color: TINT[kind] ?? '#999999', x, y: 0, z: SPECS[kind].length / 2, yaw: 0, pitch: 0, roll: 0, spin: 0, steer: 0, far: night ? 1 : 0, stop: night ? 0.3 : 0, back: 0, id: 'p3' }, AT[o.lod ?? 2]!);
    x += (SPECS[kind].width + 1.1) / 2;
  }
  cars.flush();
  view({ yaw: o.yaw ?? 0.35, pitch: o.pitch ?? 0.2, dist: o.dist ?? total * 1.12, fov: 30, at: [0, 0.4, 2] }, 'sedan', 0, 0, innerWidth, innerHeight);
}
/** The parked ones of the ground: a car park of 400, 3.4 m apart. */
let lot: ParkedCars | null = null;
async function park(o: { hour?: number; x?: number; z?: number; yaw?: number } = {}): Promise<object> {
  hour = o.hour ?? 11;
  crew('sedan', 0);
  const names = ['sedan', 'hatch', 'suv', 'kamyonet', 'minibus', 'midibus', 'moto'] as const;
  const paint = [0xe9e8e3, 0x8d949b, 0x22364f, 0xa3202a, 0x2b2d30, 0xc9b98f];
  if (!lot) {
    const items = Object.fromEntries(names.map((n) => [n, [] as number[]])) as Record<(typeof names)[number], number[]>;
    for (let i = 0; i < 400; i++) {
      const n = names[(i * 7 + Math.floor(i / 20)) % (i % 5 ? 4 : 7)]!;
      items[n].push(((i % 20) - 9.5) * 3.4, 0, -Math.floor(i / 20) * 11, i % 3 ? 0 : Math.PI, 1, n === 'midibus' || n === 'minibus' ? 0xf4f4f2 : paint[(i * 5) % 6]!);
    }
    lot = new ParkedCars(items);
    scene.add(lot.group);
    await lot.finish();
  }
  lot.group.visible = true;
  cars.flush();
  const eye: [number, number, number] = [o.x ?? 3, 1.8, o.z ?? 9];
  cam.position.set(...eye);
  cam.rotation.set(-0.06, o.yaw ?? 0.2, 0, 'YXZ');
  cam.aspect = innerWidth / innerHeight;
  cam.fov = 60;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  let ms = 0;
  for (let i = 0; i < 24; i++) {
    const t = performance.now();
    lot.update(cam.position, f, 1, 25);
    ms = performance.now() - t;
  }
  const shoot = () => view({ eye, yaw: o.yaw ?? 0.2, pitch: -0.06, fov: 60 }, 'sedan', 0, 0, innerWidth, innerHeight);
  // Without the cars and with them: the sky and the ground are not theirs.
  shoot();
  lot.group.visible = false;
  renderer.info.reset();
  shoot();
  const bare = { ...renderer.info.render };
  lot.group.visible = true;
  renderer.info.reset();
  shoot();
  const { calls, triangles } = renderer.info.render;
  lot.group.visible = false;
  return { count: lot.count, calls: calls - bare.calls, triangles: triangles - bare.triangles, updateMs: Math.round(ms * 100) / 100 };
}
Object.assign(window, { __v: { ready: true, sheet, lineup, park, AROUND, SPECS, KINDS: CAR_KINDS, counts: () => cars.counts(), cars } });
if (!q.has('auto')) {
  let t = 0;
  const loop = () => {
    t += 0.006;
    sheet({ kind: (q.get('kind') ?? 'otobus') as CarKind, hour: Number(q.get('hour') ?? 11), views: [{ yaw: t, pitch: 0.18 }] });
    requestAnimationFrame(loop);
  };
  loop();
}
