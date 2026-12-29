import * as THREE from 'three';
import { lampLit } from '../../world/shared';

/** Tables, stools, carts and stalls: all in one draw call, vertex coloured. Fronts look towards -z like people do. */
export type Piece = 'kare' | 'tavla' | 'okey' | 'caylar' | 'tabure' | 'bank' | 'simit' | 'sergi' | 'boya';
class Wood {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  private readonly c = new THREE.Color();
  add(g: THREE.BufferGeometry, colour: number, x: number, y: number, z: number, e?: THREE.Euler): this {
    const q = g.index ? g.toNonIndexed() : g;
    if (e) q.applyQuaternion(new THREE.Quaternion().setFromEuler(e));
    q.translate(x, y, z);
    this.pos.push(...q.getAttribute('position').array);
    this.nor.push(...q.getAttribute('normal').array);
    this.c.set(colour);
    for (let i = q.getAttribute('position').count; i--; ) this.col.push(this.c.r, this.c.g, this.c.b);
    return this;
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, colour: number, e?: THREE.Euler): this {
    return this.add(new THREE.BoxGeometry(w, h, d), colour, x, y, z, e);
  }
  drum(x: number, y: number, z: number, r: number, h: number, colour: number, top = r, sides = 7, e?: THREE.Euler): this {
    return this.add(new THREE.CylinderGeometry(top, r, h, sides), colour, x, y, z, e);
  }
  legs(w: number, d: number, h: number, colour: number, t = 0.03, x = 0, z = 0): this {
    for (const a of [-1, 1]) for (const b of [-1, 1]) this.box(x + a * w, h / 2, z + b * d, t, h, t, colour);
    return this;
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}
const [OAK, DARK, TEA, SAUCER, IRON] = [0x9a6b3f, 0x5b3a22, 0xa63a14, 0xf1efe8, 0x3a3d40];
const T = 0.72;
const table = (w: Wood, top = OAK) => w.box(0, T - 0.02, 0, 0.72, 0.04, 0.72, top).legs(0.31, 0.31, T - 0.04, DARK, 0.04);
const tea = (w: Wood, x: number, z: number, y = T) => w.drum(x, y + 0.006, z, 0.045, 0.012, SAUCER, 0.05, 6).drum(x, y + 0.05, z, 0.02, 0.075, TEA, 0.028, 6);

const MAKE: Record<Piece, () => Wood> = {
  kare: () => table(new Wood()),
  caylar: () => {
    const w = new Wood();
    for (const [x, z] of [[-0.2, 0.1], [0.22, -0.08], [0.02, 0.24]] as const) tea(w, x, z);
    return w.drum(0.02, T + 0.03, -0.02, 0.05, 0.06, 0xd9d6cc, 0.06, 6);
  },
  tavla: () => {
    const w = new Wood().box(0, T + 0.03, 0, 0.5, 0.05, 0.44, DARK).box(0, T + 0.056, 0, 0.44, 0.004, 0.38, 0xc79a62);
    for (let i = 0; i < 6; i++) for (const m of [-1, 1]) w.box(m * 0.13, T + 0.06, -0.155 + i * 0.062, 0.14, 0.004, 0.024, i % 2 ? 0x4a2c1a : 0xe6d3ae);
    for (const [x, z, c] of [[-0.18, -0.15, 0], [-0.14, -0.15, 0], [-0.18, 0.1, 1], [0.18, 0.15, 1], [0.14, 0.15, 1], [0.18, -0.03, 0], [0.18, -0.09, 0]] as const) w.drum(x, T + 0.068, z, 0.018, 0.014, c ? 0xf0ead8 : 0x201713, 0.018, 6);
    return tea(tea(w, -0.3, 0.24), 0.3, -0.24);
  },
  okey: () => {
    const w = new Wood().box(0, T + 0.002, 0, 0.7, 0.006, 0.7, 0x2f6b4a);
    for (let q = 0; q < 4; q++) {
      const [c, s] = [Math.cos((q * Math.PI) / 2), Math.sin((q * Math.PI) / 2)];
      const e = new THREE.Euler(0, (q * Math.PI) / 2, 0);
      w.box(s * 0.26, T + 0.03, c * 0.26, 0.36, 0.05, 0.05, DARK, e).box(s * 0.245, T + 0.065, c * 0.245, 0.32, 0.035, 0.012, 0xf3efe2, e);
    }
    for (const [x, z] of [[0, 0], [0.06, 0.02], [-0.07, 0.04], [0.02, -0.08]] as const) w.box(x, T + 0.02, z, 0.03, 0.03, 0.045, 0xf3efe2);
    return tea(tea(w, 0.3, 0.3), -0.3, -0.3);
  },
  tabure: () => new Wood().box(0, 0.435, 0, 0.32, 0.035, 0.32, OAK).legs(0.13, 0.13, 0.42, DARK).box(0, 0.16, 0, 0.27, 0.025, 0.025, DARK).box(0, 0.16, 0, 0.025, 0.025, 0.27, DARK),
  bank: () => new Wood().box(0, 0.435, 0, 1.6, 0.035, 0.4, OAK).box(0, 0.72, 0.21, 1.6, 0.2, 0.03, OAK).legs(0.72, 0.17, 0.42, IRON, 0.045).box(0.72, 0.62, 0.2, 0.045, 0.42, 0.03, IRON).box(-0.72, 0.62, 0.2, 0.045, 0.42, 0.03, IRON),
  simit: () => {
    const w = new Wood().box(0, 0.62, 0, 1.25, 0.42, 0.62, 0xb3261e).box(0, 0.86, 0, 1.3, 0.05, 0.68, 0xf0e6cf).box(0, 1.5, 0, 1.3, 0.04, 0.68, 0xb3261e).box(0, 1.18, 0.01, 1.2, 0.02, 0.5, 0xe9e4d6);
    for (const a of [-1, 1]) {
      for (const b of [-1, 1]) w.box(a * 0.62, 1.18, b * 0.31, 0.025, 0.62, 0.025, 0xd9b45a);
      w.drum(a * 0.42, 0.24, 0.34, 0.24, 0.05, IRON, 0.24, 10, new THREE.Euler(Math.PI / 2, 0, 0)).drum(a * 0.42, 0.24, -0.34, 0.24, 0.05, IRON, 0.24, 10, new THREE.Euler(Math.PI / 2, 0, 0));
    }
    // Simit piled up in two rows on two shelves.
    for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) w.add(new THREE.TorusGeometry(0.052, 0.017, 4, 7), (i + j + k) % 3 ? 0xb8692a : 0xa3571f, -0.52 + i * 0.13, (k ? 1.2 : 0.9) + j * 0.03, j * 0.05 - 0.12 + k * 0.05, new THREE.Euler(Math.PI / 2 - 0.35, 0, 0));
    return w.box(0, 1.6, -0.3, 0.9, 0.16, 0.02, 0xb3261e).box(0, 1.6, -0.312, 0.6, 0.05, 0.005, 0xf0e6cf);
  },
  sergi: () => {
    const w = new Wood();
    const kinds = [0xc93a28, 0xd8a62a, 0x4f8a35, 0x7a2f58, 0xe07b1f, 0xc93a28, 0x88a83c, 0xe2c94a];
    for (let i = 0; i < 4; i++)
      for (let k = 0; k < 2; k++) {
        const [x, y, z] = [-0.93 + i * 0.62, k ? 0.72 : 0.42, k ? 0.24 : -0.26];
        const c = kinds[i + k * 4]!;
        const e = new THREE.Euler(-0.28, 0, 0);
        w.box(x, y, z, 0.58, 0.16, 0.44, 0xc49a62, e);
        for (let a = 0; a < 4; a++) for (let b = 0; b < 3; b++) w.add(new THREE.IcosahedronGeometry(0.066, 0), c, x - 0.2 + a * 0.133, y + 0.1 + (b - 1) * 0.04, z - 0.13 + b * 0.13);
        w.box(x, y + 0.2, z + 0.2, 0.15, 0.1, 0.008, 0xf5f2e6);
      }
    w.box(0, 0.17, -0.26, 2.45, 0.34, 0.4, 0x8a6a44).box(0, 0.32, 0.24, 2.45, 0.64, 0.4, 0x8a6a44);
    for (const a of [-1, 1]) w.box(a * 1.25, 1.1, 0.5, 0.04, 2.2, 0.04, IRON).box(a * 1.25, 1.0, -0.6, 0.04, 2.0, 0.04, IRON);
    for (let i = 0; i < 6; i++) w.box(-1.1 + i * 0.44, 2.12, -0.05, 0.44, 0.02, 1.35, i % 2 ? 0xf1efe6 : 0x2f6b3f, new THREE.Euler(-0.17, 0, 0));
    return w.drum(1.55, 0.18, -0.1, 0.2, 0.32, 0x3f7a35, 0.12, 7).drum(1.6, 0.17, 0.35, 0.2, 0.3, 0x4c8a3c, 0.12, 7);
  },
  boya: () => {
    const w = new Wood().box(0, 0.17, 0, 0.46, 0.26, 0.24, 0xc79a3a).box(0, 0.31, 0, 0.5, 0.025, 0.28, 0xe2c15a).box(0, 0.36, 0, 0.09, 0.07, 0.2, DARK).box(0, 0.12, 0.46, 0.32, 0.24, 0.28, DARK);
    for (let i = 0; i < 4; i++) w.drum(-0.17 + i * 0.11, 0.35, 0.09, 0.025, 0.06, [0x1b1a19, 0x6b3a1e, 0x8e1f1f, 0xe9e4d6][i]!, 0.025, 6);
    return w;
  },
};
export const PIECES = Object.keys(MAKE) as Piece[];
export const shapeOf = (k: Piece): THREE.BufferGeometry => MAKE[k]().done();

/** A fixed pool of places in one batch; the nearest pieces are put into it. */
export class Furniture {
  readonly mesh: THREE.BatchedMesh;
  private readonly ids = {} as Record<Piece, number>;
  readonly triangles = {} as Record<Piece, number>;
  private readonly slots: number[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly one = new THREE.Vector3(1, 1, 1);
  /** `shapes`: made elsewhere already. */
  constructor(readonly max: number, shapes?: Record<Piece, THREE.BufferGeometry>) {
    const made = PIECES.map((k) => [k, shapes?.[k] ?? shapeOf(k)] as const);
    const total = made.reduce((a, [, g]) => a + g.getAttribute('position').count, 0);
    this.mesh = new THREE.BatchedMesh(max, total, 1, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
    const mat = this.mesh.material as THREE.MeshStandardMaterial;
    mat.onBeforeCompile = (s) => {
      lampLit(s, 0.9);
      s.vertexShader = s.vertexShader.replace('vWp=(modelMatrix*q).xyz;', '\n#ifdef USE_BATCHING\n q=batchingMatrix*q;\n#endif\n vWp=(modelMatrix*q).xyz;');
    };
    mat.customProgramCacheKey = () => 'npc-esya';
    for (const [k, g] of made) {
      this.ids[k] = this.mesh.addGeometry(g);
      this.triangles[k] = g.getAttribute('position').count / 3;
      g.dispose();
    }
    for (let i = 0; i < max; i++) this.slots.push(this.mesh.addInstance(this.ids.kare));
    this.mesh.sortObjects = false;
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.fill([]);
  }
  fill(list: { piece: Piece; x: number; y: number; z: number; yaw: number }[]): void {
    this.slots.forEach((s, i) => {
      const f = list[i];
      this.mesh.setVisibleAt(s, !!f);
      if (!f) return;
      this.mesh.setGeometryIdAt(s, this.ids[f.piece]);
      this.mesh.setMatrixAt(s, this.m.compose(this.v.set(f.x, f.y, f.z), this.q.setFromEuler(this.e.set(0, f.yaw, 0)), this.one));
    });
    this.mesh.visible = list.length > 0;
  }
  dispose(): void {
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
