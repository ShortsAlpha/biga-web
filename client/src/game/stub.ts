import * as THREE from 'three';
import type { Building, Edge, Road, WorldData } from '@shared/world';
import { clamp, inside, lerp, random, smooth } from './math';
import type { CreateWorld, Push, World } from './worldApi';

/**
 * A stand-in for the real town with the same interface: five streets by five, boxes, a hill, a canal with a bridge.
 * `?stub=1` loads it. The tests use its data without a browser.
 */
const LINES = [-180, -90, 0, 90, 180];
const NAMES_X = ['Çınar Sokak', 'Işık Sokak', 'Şehit Er Sokak', 'Güneş Sokak', 'Dere Boyu Yolu'];
const NAMES_Z = ['Kuzey Caddesi', 'Çarşı Caddesi', 'Atatürk Caddesi', 'İstasyon Caddesi', 'Güney Caddesi'];
const CANAL = { x: 225, w: 14, depth: 3.2 };
const FAR = 330;

export function stubData(): WorldData {
  const rnd = random(17);
  const nodes: number[] = [];
  const node = (x: number, z: number) => nodes.push(x, z) / 2 - 1;
  const grid = LINES.map((x) => LINES.map((z) => node(x, z)));
  const roads: Road[] = [];
  const edges: Edge[] = [];
  const at = (i: number): [number, number] => [nodes[i * 2]!, nodes[i * 2 + 1]!];
  const street = (name: string, ids: number[], w: number, oneway: 0 | 1 | -1, speed: number, bridge = false) => {
    const p = ids.flatMap(at);
    roads.push({ id: `r${roads.length}`, p, w, cls: w > 8 ? 'secondary' : 'residential', name, oneway, lanes: w > 8 ? 2 : 1, sidewalk: 2, surface: 'asphalt', car: true, ...(bridge ? { bridge } : {}) });
    for (let i = 0; i + 1 < ids.length; i++) {
      const [ax, az] = at(ids[i]!);
      const [bx, bz] = at(ids[i + 1]!);
      edges.push({ a: ids[i]!, b: ids[i + 1]!, road: roads.length - 1, p: [ax, az, bx, bz], len: Math.hypot(bx - ax, bz - az), speed, oneway });
    }
  };
  LINES.forEach((_, i) => street(NAMES_X[i]!, LINES.map((_, j) => grid[i]![j]!), i === 2 ? 5 : 8, i === 1 ? 1 : i === 3 ? -1 : 0, 9));
  LINES.forEach((_, j) => street(NAMES_Z[j]!, LINES.map((_, i) => grid[i]![j]!), j === 2 ? 10 : 7.5, 0, j === 2 ? 14 : 10));
  // Over the canal and back by a second bridge, and a dead end.
  const e1 = node(270, 0);
  const e2 = node(270, 90);
  street('Köprü Caddesi', [grid[4]![2]!, e1], 10, 0, 12, true);
  street('Sahil Yolu', [e1, e2], 7, 0, 10);
  street('Eski Köprü', [e2, grid[4]![3]!], 6, 0, 8, true);
  street('Çıkmaz Sokak', [grid[0]![0]!, node(-180, -260)], 5, 0, 7);
  roads.push({ id: 'yaya', p: [-90, 45, 90, 45], w: 5, cls: 'pedestrian', name: 'Hamdibey Yaya Yolu', oneway: 0, lanes: 0, sidewalk: 0, surface: 'paving', car: false });

  const buildings: Building[] = [];
  const places: WorldData['places'] = [];
  const shopNames = ['Çarşı Fırını', 'Öz Biga Köftecisi', 'Işık Eczanesi', 'Güneş Kırtasiye', 'Şen Berber', 'Dostlar Kıraathanesi'];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++)
      for (const [ox, oz] of [[24, 24], [66, 24], [24, 67], [66, 67]] as const) {
        if (i === 3 && j === 3) continue;
        const x = LINES[i]! + ox;
        const z = LINES[j]! + oz;
        const w = 13 + rnd() * 3;
        const d = 12 + rnd() * 3;
        const f = 2 + Math.floor(rnd() * 5);
        const p = [x - w, z - d, x - w, z + d, x + w, z + d, x + w, z - d];
        buildings.push({
          id: `b${buildings.length}`, p, f, h: f * 3, kind: 'apt', roof: 'hip', rc: '#b5583a', wc: ['#e6d9c0', '#d9c9a8', '#cfd6d8', '#e3c9b4'][Math.floor(rnd() * 4)]!,
          zone: 'carsi', front: [0],
        });
        places.push({ name: shopNames[places.length % shopNames.length]!, cat: 'shop', x: x - w - 0.5, z, conf: 1 });
      }
  const trees = Array.from({ length: 40 }, () => [lerp(200, 212, rnd()), lerp(-200, 200, rnd())]).flat();
  return {
    meta: { bounds: { minX: -FAR, maxX: FAR, minZ: -FAR, maxZ: FAR }, generated: 'stub', attribution: [], play: [-240, -315, -310, -240, -310, 240, -240, 315, 240, 315, 315, 240, 315, -240, 240, -315] } as WorldData['meta'],
    terrain: { file: '', cols: 0, rows: 0, cell: 0, minX: -FAR, minZ: -FAR },
    sat: [], buildings, roads, trees, places,
    areas: [
      { kind: 'parking', p: [98, 98, 98, 172, 172, 172, 172, 98], name: 'Otopark' },
      { kind: 'park', p: [290, -200, 290, 200, 325, 200, 325, -200], name: 'Çay Parkı' },
    ],
    water: [{ p: [CANAL.x, -FAR, CANAL.x, FAR], w: CANAL.w, name: 'Kanal' }],
    graph: { nodes, edges },
    spawns: [{ x: 6.4, z: 30, yaw: 0, label: 'Meydan' }, { x: 120, z: 6.6, yaw: Math.PI / 2, label: 'Köprü başı' }],
  };
}

const terrain = (x: number, z: number) => {
  const canal = Math.abs(x - CANAL.x);
  const hill = 14 * smooth(-60, -330, z) + 0.25 * Math.sin(x * 0.03) * Math.cos(z * 0.03);
  return hill - CANAL.depth * (1 - smooth(CANAL.w / 2 - 1.5, CANAL.w / 2 + 1, canal));
};
const DECKS = [{ z: 0, w: 5 }, { z: 90, w: 3 }].map((d) => ({ ...d, x0: 214, x1: 236 }));

export function stubGround(data: WorldData): Pick<World, 'groundAt' | 'collide' | 'clearance' | 'roadNameAt'> {
  const boxes = data.buildings.map((b) => ({ x0: b.p[0]!, z0: b.p[1]!, x1: b.p[4]!, z1: b.p[3]!, h: b.h }));
  const groundAt = (x: number, z: number, y?: number) => {
    const t = terrain(x, z);
    for (const d of DECKS) {
      if (x < d.x0 || x > d.x1 || Math.abs(z - d.z) > d.w + 1.2) continue;
      const deck = lerp(terrain(d.x0, d.z), terrain(d.x1, d.z), (x - d.x0) / (d.x1 - d.x0)) + 0.05;
      if (y === undefined || y > deck - 1) return Math.max(deck, t);
    }
    return t;
  };
  const collide = (x: number, z: number, r: number, _y: number): Push => {
    const out: Push = { x, z, hit: false, nx: 0, nz: 0 };
    for (const b of boxes) {
      if (out.x < b.x0 - r || out.x > b.x1 + r || out.z < b.z0 - r || out.z > b.z1 + r) continue;
      const qx = clamp(out.x, b.x0, b.x1);
      const qz = clamp(out.z, b.z0, b.z1);
      let nx = out.x - qx;
      let nz = out.z - qz;
      let d = Math.hypot(nx, nz);
      if (d >= r) continue;
      if (d > 1e-6) {
        nx /= d;
        nz /= d;
      } else {
        const sides = [out.x - b.x0, b.x1 - out.x, out.z - b.z0, b.z1 - out.z];
        const k = sides.indexOf(Math.min(...sides));
        [nx, nz] = [[-1, 0], [1, 0], [0, -1], [0, 1]][k] as [number, number];
        d = -sides[k]!;
      }
      out.x += nx * (r - d);
      out.z += nz * (r - d);
      Object.assign(out, { hit: true, nx, nz });
    }
    return out;
  };
  return {
    groundAt, collide,
    clearance(from, to) {
      for (let i = 1; i <= 24; i++) {
        const t = i / 24;
        const x = lerp(from.x, to.x, t);
        const y = lerp(from.y, to.y, t);
        const z = lerp(from.z, to.z, t);
        if (y < groundAt(x, z, from.y) + 0.1 || boxes.some((b) => x > b.x0 - 0.2 && x < b.x1 + 0.2 && z > b.z0 - 0.2 && z < b.z1 + 0.2 && y < b.h + groundAt(x, z))) return (i - 1) / 24;
      }
      return 1;
    },
    roadNameAt(x, z) {
      for (const r of data.roads)
        for (let i = 0; i + 3 < r.p.length; i += 2) {
          const [ax, az, bx, bz] = r.p.slice(i, i + 4) as [number, number, number, number];
          const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
          if (Math.hypot(x - lerp(ax, bx, t), z - lerp(az, bz, t)) < r.w / 2 + r.sidewalk) return r.name ?? null;
        }
      return null;
    },
  };
}

export const createStub: CreateWorld = async ({ scene, renderer, quality, onProgress }) => {
  const data = stubData();
  const ground = stubGround(data);
  const group = new THREE.Group();
  scene.add(group);

  // The ground picture: streets, pavements, parks.
  const size = quality === 'dusuk' ? 1024 : 2048;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const k = size / (FAR * 2);
  g.setTransform(k, 0, 0, k, size / 2, size / 2);
  g.fillStyle = '#8b9a68';
  g.fillRect(-FAR, -FAR, FAR * 2, FAR * 2);
  g.fillStyle = '#a7a295';
  g.fillRect(-190, -190, 385, 385);
  const poly = (p: number[]) => {
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
  };
  for (const a of data.areas) {
    g.fillStyle = a.kind === 'parking' ? '#6f7073' : '#6f8f4e';
    poly(a.p);
    g.fill();
  }
  g.lineCap = 'round';
  for (const [extra, colour] of [[4, '#bdb8ad'], [0, '#55575b']] as const)
    for (const r of data.roads) {
      g.strokeStyle = r.car ? colour : '#b9a58c';
      g.lineWidth = r.w + (r.car ? extra : 0);
      poly(r.p);
      g.stroke();
    }
  g.strokeStyle = '#e8e6da';
  g.lineWidth = 0.18;
  g.setLineDash([3, 4]);
  for (const r of data.roads) if (r.car && r.w > 7) (poly(r.p), g.stroke());
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const plane = new THREE.PlaneGeometry(FAR * 2, FAR * 2, 220, 220).rotateX(-Math.PI / 2);
  const pos = plane.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, terrain(pos.getX(i), pos.getZ(i)) - 0.01);
  plane.computeVertexNormals();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  };
  add(plane, new THREE.MeshStandardMaterial({ map, roughness: 0.95 })).castShadow = false;
  for (const d of DECKS)
    add(new THREE.BoxGeometry(d.x1 - d.x0, 0.6, d.w * 2 + 2.4), new THREE.MeshStandardMaterial({ color: '#8d8c88', roughness: 0.9 })).position.set((d.x0 + d.x1) / 2, ground.groundAt(CANAL.x, d.z) - 0.3, d.z);
  const water = add(new THREE.PlaneGeometry(CANAL.w, FAR * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#3f6f73', roughness: 0.15 }));
  water.position.set(CANAL.x, -1.6, 0);
  water.castShadow = false;

  const win = document.createElement('canvas');
  win.width = win.height = 64;
  const w = win.getContext('2d')!;
  w.fillStyle = '#fff';
  w.fillRect(0, 0, 64, 64);
  w.fillStyle = '#4a5664';
  w.fillRect(16, 14, 32, 34);
  const tile = new THREE.CanvasTexture(win);
  tile.colorSpace = THREE.SRGBColorSpace;
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  for (const b of data.buildings) {
    const bw = b.p[4]! - b.p[0]!;
    const bd = b.p[3]! - b.p[1]!;
    const geo = new THREE.BoxGeometry(bw, b.h + 2, bd);
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.round((i < 8 ? bd : bw) / 3), uv.getY(i) * b.f);
    const x = (b.p[0]! + b.p[4]!) / 2;
    const z = (b.p[1]! + b.p[3]!) / 2;
    add(geo, new THREE.MeshStandardMaterial({ color: b.wc, map: tile, roughness: 0.9 })).position.set(x, terrain(x, z) + b.h / 2 - 1, z);
    const roof = add(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ color: b.rc, roughness: 0.9 }));
    roof.scale.set(bw + 1, 3.5, bd + 1);
    roof.position.set(x, terrain(x, z) + b.h + 1.7, z);
  }

  const hemi = new THREE.HemisphereLight('#cfe2ff', '#8a7f68', 1.4);
  const sun = new THREE.DirectionalLight('#fff2dc', 3);
  sun.castShadow = quality !== 'dusuk';
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, top: 60, bottom: -60, far: 300 });
  sun.shadow.normalBias = 0.04;
  group.add(hemi, sun, sun.target);
  renderer.shadowMap.enabled = true;
  scene.fog = new THREE.Fog('#bcd3e6', 120, 420);
  scene.background = new THREE.Color();
  onProgress?.(1);

  return {
    data, ...ground,
    update(_dt, camera, hour) {
      const day = smooth(5.5, 7.5, hour) * (1 - smooth(18, 20, hour));
      const sky = new THREE.Color('#0b1526').lerp(new THREE.Color('#a9c9e6'), day);
      (scene.background as THREE.Color).copy(sky);
      scene.fog!.color.copy(sky);
      hemi.intensity = 0.25 + 1.2 * day;
      sun.intensity = 0.2 + 2.8 * day;
      const a = ((hour - 6) / 12) * Math.PI;
      const dir = day > 0.05 ? new THREE.Vector3(Math.cos(a), Math.max(0.35, Math.sin(a)), 0.45) : new THREE.Vector3(0.3, 1, 0.2);
      sun.target.position.copy(camera.position).setY(0);
      sun.position.copy(sun.target.position).addScaledVector(dir.normalize(), 140);
    },
    setQuality(q) {
      sun.castShadow = q !== 'dusuk';
    },
    dispose() {
      scene.remove(group);
      group.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
    },
  };
};

/** For tests: is the point inside a building? */
export const blocked = (data: WorldData, x: number, z: number) => data.buildings.some((b) => inside(b.p, x, z));
