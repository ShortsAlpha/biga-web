import * as THREE from 'three';
import type { Building } from '@shared/world';
import type { World } from '../game/worldApi';
import { heightsOf, type Point } from './pick';

const AMBER = '#ffb020';

/** The glowing frame around the building, or the post on the spot, that a note is about. */
export class Outline {
  readonly group = new THREE.Group();
  private readonly frame: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** The same rods, faint, where something stands in front of them. */
  private readonly behind: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly walls: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private timer = 0;

  constructor() {
    // Brighter than white: the picture's own glow does the shining.
    const color = new THREE.Color(AMBER).multiplyScalar(1.7);
    const one = () => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
    this.frame = new THREE.Mesh(one(), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    this.behind = new THREE.Mesh(one(), new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.22, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    this.walls = new THREE.Mesh(one(), new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.2, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    this.frame.renderOrder = 20;
    this.behind.renderOrder = 19;
    this.walls.renderOrder = 18;
    for (const m of [this.walls, this.behind, this.frame]) m.frustumCulled = false;
    this.group.name = 'isaret';
    this.group.visible = false;
    this.group.add(this.walls, this.behind, this.frame);
  }
  hide(): void {
    clearTimeout(this.timer);
    this.group.visible = false;
  }
  /** `ms`: goes out by itself. */
  building(b: Building, world: World, ms = 0): void {
    const { low, top, eaves } = heightsOf(b, world);
    const y1 = b.roof === 'hip' ? eaves + 0.25 : top;
    const frame: number[] = [];
    const walls: number[] = [];
    const n = b.p.length / 2;
    let area = 0;
    for (let i = 0; i < n; i++) area += b.p[i * 2]! * b.p[((i + 1) % n) * 2 + 1]! - b.p[((i + 1) % n) * 2]! * b.p[i * 2 + 1]!;
    const out = (area < 0 ? -1 : 1) * 0.12;
    const size = Math.max(0.045, Math.min(0.14, Math.sqrt(Math.abs(area) / 2) * 0.0036));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      let [ax, az, bx, bz] = [b.p[i * 2]!, b.p[i * 2 + 1]!, b.p[j * 2]!, b.p[j * 2 + 1]!];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const [ox, oz] = [((bz - az) / l) * out, (-(bx - ax) / l) * out];
      (ax += ox), (bx += ox), (az += oz), (bz += oz);
      walls.push(ax, low, az, bx, low, bz, bx, y1, bz, ax, low, az, bx, y1, bz, ax, y1, az);
      bar(frame, [ax, y1, az], [bx, y1, bz], size);
      bar(frame, [ax, low + 0.05, az], [bx, low + 0.05, bz], size);
      bar(frame, [ax, low, az], [ax, y1, az], size);
    }
    this.show(frame, walls, ms);
  }
  spot(p: Point, ms = 0): void {
    const frame: number[] = [];
    for (let i = 0; i < 20; i++) {
      const [a, b] = [(i / 20) * Math.PI * 2, ((i + 1) / 20) * Math.PI * 2];
      bar(frame, [p.x + Math.cos(a) * 0.7, p.y + 0.06, p.z + Math.sin(a) * 0.7], [p.x + Math.cos(b) * 0.7, p.y + 0.06, p.z + Math.sin(b) * 0.7], 0.03);
    }
    bar(frame, [p.x, p.y, p.z], [p.x, p.y + 2.4, p.z], 0.03);
    this.show(frame, [], ms);
  }
  private show(frame: number[], walls: number[], ms: number): void {
    clearTimeout(this.timer);
    for (const [m, list] of [[this.frame, frame], [this.walls, walls]] as const) {
      m.geometry.dispose();
      m.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
      m.visible = list.length > 0;
    }
    this.behind.geometry = this.frame.geometry;
    this.group.visible = true;
    if (ms) this.timer = window.setTimeout(() => (this.group.visible = false), ms);
  }
}

type P3 = [number, number, number];
/** A square rod between two points, as triangles. */
function bar(out: number[], a: P3, b: P3, r: number): void {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  const u = new THREE.Vector3(0, 1, 0);
  if (Math.abs(d.y) > 0.9) u.set(1, 0, 0);
  const s = new THREE.Vector3().crossVectors(d, u).normalize().multiplyScalar(r);
  u.crossVectors(s, d).normalize().multiplyScalar(r);
  const ring = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => [s.x * i! + u.x * j!, s.y * i! + u.y * j!, s.z * i! + u.z * j!] as P3);
  for (let k = 0; k < 4; k++) {
    const [p, q] = [ring[k]!, ring[(k + 1) % 4]!];
    const v = (o: P3, e: P3) => out.push(o[0] + e[0], o[1] + e[1], o[2] + e[2]);
    v(a, p), v(b, p), v(b, q), v(a, p), v(b, q), v(a, q);
  }
}
