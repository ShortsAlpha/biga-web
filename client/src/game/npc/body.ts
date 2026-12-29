import * as THREE from 'three';
import { AREA, FACE, HIGH, STEP, WIDE } from '../models/body/paint';
import { BONES, MAP_GLSL, crowdGeometry, lampOnPeople, painted } from '../models/human';
import { bake, CLIPS, type Clip } from './poses';

/** The shared body plus what people of a trade wear and carry; each person shows the parts of his `mask`. */
export const PART = { onluk: 1, etek: 2, ceket: 4, yelek: 8, bone: 16, biyik: 32, sakal: 64, bardak: 128, tepsi: 256, supurge: 512, posetR: 1024, posetL: 2048, cuval: 4096, baston: 8192, gazete: 16384, havlu: 32768, gozluk: 65536, /** No garment: the painted face of an old person. */ yasli: 131072, /** Which cloth is drawn on shirt and trousers; plain shirt and pressed trousers without. */ kazak: 262144, mont: 524288, kot: 1048576, atki: 2097152, bere: 4194304, hasir: 8388608, /** From here on filed beside the head wear, see `add`. */ cantaSirt: 2 ** 24, telefon: 2 ** 25, puset: 2 ** 26, baret: 2 ** 27 } as const;
export interface Body { skin: number; top: number; bottom: number; hair: number; extra: number; style: 0 | 1 | 2 | 3 | 4; mask: number; h: number; w: number }

const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<(typeof BONES)[number], number>;
const [TOP, BOTTOM, SKIN, HAIR, EXTRA, FIXED] = [1, 2, 0, 4, 6, 7];
type W = [number, number, number];
type Ring = [y: number, rx: number, rz: number, w: W, x?: number, z?: number];
const on = (b: number): W => [b, b, 0];

/** Plain cloth in the picture that the bodies share. */
const PLAIN = [(AREA.plain.x + 60) / WIDE, (AREA.plain.y + 60) / HIGH] as const;
/** Triangles with colour slot, hair style, part and bones per corner. */
class Cloth {
  pos: number[] = [];
  nor: number[] = [];
  slot: number[] = [];
  bone: number[] = [];
  uv: number[] = [];
  /** `from..to` leaves the tube open (radians, 0 = right, −π/2 = front). */
  tube(rings: Ring[], sides: number, slot: number, part = 0, o: { style?: number; colour?: number; from?: number; to?: number; caps?: boolean; fit?: number; w?: (x: number, y: number, w: W) => W } = {}): this {
    const [from, to] = [o.from ?? 0, o.to ?? Math.PI * 2];
    const all: Ring[] = o.caps === false ? rings : [[rings[0]![0], 1e-4, 1e-4, ...rings[0]!.slice(3)] as unknown as Ring, ...rings, [rings.at(-1)![0], 1e-4, 1e-4, ...rings.at(-1)!.slice(3)] as unknown as Ring];
    const up = all.at(-1)![0] >= all[0]![0];
    const at = (k: number, i: number) => {
      const [y, rx, rz, w, x = 0, z = 0] = all[k]!;
      const a = from + ((to - from) * i) / sides;
      // Clothes follow the trunk of human.ts, whose section is a rounded box, a finger's breadth outside it.
      const [co, si] = part ? [Math.cos(a), Math.sin(a)].map((v) => Math.sign(v) * Math.abs(v) ** 0.85) as [number, number] : [Math.cos(a), Math.sin(a)];
      const px = x + co * (rx + (o.fit ?? 0));
      return { p: [px, y, z + si * (rz + (o.fit ?? 0))], n: [Math.cos(a) * rz, 0, Math.sin(a) * rx], w: o.w ? o.w(px, y, w) : w };
    };
    for (let k = 0; k + 1 < all.length; k++)
      for (let i = 0; i < sides; i++) {
        const [a, b, c, d] = [at(k, i), at(k + 1, i), at(k + 1, i + 1), at(k, i + 1)];
        for (const t of up ? [a, b, d, d, b, c] : [a, d, b, d, c, b]) this.corner(t.p, this.slant(all, k, t.n), slot, part, t.w, o);
      }
    return this;
  }
  private slant(all: Ring[], k: number, n: number[]): number[] {
    const [a, b] = [all[k]!, all[k + 1]!];
    const dy = b[0] - a[0];
    const dr = (b[1] + b[2] - a[1] - a[2]) / 2;
    const l = Math.hypot(n[0]!, n[2]!) || 1;
    const q = Math.hypot(dy, dr) || 1;
    return [(n[0]! / l) * Math.abs(dy / q), (-dr / q) * (dy < 0 ? -1 : 1) || (Math.abs(dy) < 1e-5 ? 1 : 0), (n[2]! / l) * Math.abs(dy / q)];
  }
  box(c: [number, number, number], s: [number, number, number], slot: number, part: number, bone: number, colour = 0, turn?: THREE.Euler): this {
    const g = new THREE.BoxGeometry(...s).toNonIndexed();
    if (turn) g.applyQuaternion(new THREE.Quaternion().setFromEuler(turn));
    const [p, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    for (let i = 0; i < p.count; i++) this.corner([p.getX(i) + c[0], p.getY(i) + c[1], p.getZ(i) + c[2]], [n.getX(i), n.getY(i), n.getZ(i)], slot, part, on(bone), { colour });
    return this;
  }
  /** Straight rod between two points. */
  rod(a: [number, number, number], b: [number, number, number], r: number, slot: number, part: number, bone: number, colour: number, r2 = r, sides = 5): this {
    const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const g = new THREE.CylinderGeometry(r2, r, p.distanceTo(q), sides).toNonIndexed();
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()));
    const m = p.add(q).multiplyScalar(0.5);
    const [v, n] = [g.getAttribute('position'), g.getAttribute('normal')];
    for (let i = 0; i < v.count; i++) this.corner([v.getX(i) + m.x, v.getY(i) + m.y, v.getZ(i) + m.z], [n.getX(i), n.getY(i), n.getZ(i)], slot, part, on(bone), { colour });
    return this;
  }
  private corner(p: number[], n: number[], slot: number, part: number, w: W, o: { style?: number; colour?: number }): void {
    this.pos.push(p[0]!, p[1]!, p[2]!);
    this.nor.push(n[0]!, n[1]!, n[2]!);
    this.slot.push(slot, o.style ?? -1, part ? Math.log2(part) + 1 : 0, o.colour ?? 0);
    this.bone.push(...w);
    this.uv.push(...PLAIN);
  }
  /** How far the skin of the head lies from its axis, looking out at angle `a` (0 = front) from height `y`. */
  private skinAt(a: number, y: number): number {
    const [dx, dz] = [Math.sin(a), -Math.cos(a)];
    let far = 0;
    for (let t = 0; t < this.pos.length / 3; t += 3) {
      if (this.slot[t * 4] !== SKIN || this.slot[t * 4 + 2]) continue;
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = this.pos.slice(t * 3, t * 3 + 9) as [number, number, number, number, number, number, number, number, number];
      if (Math.min(ay, by, cy) > y || Math.max(ay, by, cy) < y || Math.min(ay, by, cy) < 1.5) continue;
      // Across the ray the triangle is cut in the plane of height y.
      const cut: [number, number][] = [];
      for (const [px, py, pz, qx, qy, qz] of [[ax, ay, az, bx, by, bz], [bx, by, bz, cx, cy, cz], [cx, cy, cz, ax, ay, az]] as const)
        if (py <= y !== qy <= y) { const k = (y - py) / (qy - py); cut.push([px + (qx - px) * k, pz + (qz - pz) * k]); }
      if (cut.length < 2) continue;
      const [[x0, z0], [x1, z1]] = cut as [[number, number], [number, number]];
      const [s0, s1] = [x0 * dz - z0 * dx, x1 * dz - z1 * dx];
      if (s0 > 0 === s1 > 0) continue;
      const k = s0 / (s0 - s1);
      far = Math.max(far, (x0 + (x1 - x0) * k) * dx + (z0 + (z1 - z0) * k) * dz);
    }
    return far;
  }
  /** A thin piece on the skin of the head; `f` gives angle, height and how far it stands off for a place 0..1 across and up. */
  patch(cols: number, rows: number, part: number, colour: number, f: (i: number, j: number) => { a: number; y: number; out: number }): this {
    const grid = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => {
      const { a, y, out } = f(i / cols, j / rows);
      const r = (this.skinAt(a, y) || 0.08) + out;
      return [Math.sin(a) * r, y, -Math.cos(a) * r];
    }));
    const at = (i: number, j: number) => grid[Math.min(rows, Math.max(0, j))]![Math.min(cols, Math.max(0, i))]!;
    const normal = (i: number, j: number) => {
      const [l, r, d, u] = [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)];
      const [x, y, z] = [r[0]! - l[0]!, r[1]! - l[1]!, r[2]! - l[2]!];
      const [p, q, s] = [u[0]! - d[0]!, u[1]! - d[1]!, u[2]! - d[2]!];
      // Up times right looks out of the face.
      const n = [q * z - s * y, s * x - p * z, p * y - q * x];
      const k = Math.hypot(...n) || 1;
      return n.map((v) => v / k);
    };
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++)
        for (const [a, b] of [[i, j], [i, j + 1], [i + 1, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]] as const) this.corner(at(a, b), normal(a, b), FIXED, part, on(B.head), { colour });
    return this;
  }
  /** Takes over a body made by human.ts, for the given hair styles only. */
  take(g: THREE.BufferGeometry, styles: number[]): this {
    const [p, n, s, b, uv] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('aSlot'), g.getAttribute('aBone'), g.getAttribute('uv')];
    for (let i = 0; i < p.count; i++) {
      const st = s.getY(i);
      if (st >= 0 && !styles.includes(st)) continue;
      this.pos.push(p.getX(i), p.getY(i), p.getZ(i));
      this.nor.push(n.getX(i), n.getY(i), n.getZ(i));
      this.slot.push(s.getX(i), st, 0, 0);
      this.bone.push(b.getX(i), b.getY(i), b.getZ(i));
      this.uv.push(uv.getX(i), uv.getY(i));
    }
    g.dispose();
    return this;
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aSlot', new THREE.Float32BufferAttribute(this.slot, 4));
    g.setAttribute('aBone', new THREE.Float32BufferAttribute(this.bone, 3));
    return g;
  }
}

/** Skirts hang between both legs. */
const skirt = (x: number, y: number, w: W): W => (y > 0.86 ? w : [B.legL, B.legR, Math.min(1, Math.max(0, x / 0.22 + 0.5))]);
const FRONT = { from: -Math.PI * 0.94, to: -Math.PI * 0.06, caps: false } as const;

/** Moustache and beard grow on the very face they are on: each point is found on its skin and stands off a few millimetres; the edges end in it. */
function beards(c: Cloth, fine: 1 | 2): void {
  const [cols, rows] = [fine * 6, fine * 3];
  const mouth = 0.4;
  for (const [part, colour] of [[PART.biyik, 0x1d1613], [PART.sakal, 0xb9b4ab]] as const)
    c.patch(cols, 2 * fine, part, colour, (i, j) => {
      const q = i * 2 - 1;
      const v = j * 2 - 1;
      // Droops a little and thins out towards the corners of the mouth.
      const y = 1.6085 - 0.0062 * q * q + v * 0.0056 * (1 - 0.75 * q ** 4);
      return { a: q * mouth, y, out: 0.0034 * (1 - v * v) * (1 - 0.6 * q ** 4) - 0.0008 };
    });
  // From ear to ear under the lower lip, fullest at the chin.
  c.patch(cols * 2, rows, PART.sakal, 0xb9b4ab, (i, j) => {
    const a = (i * 2 - 1) * 1.5;
    const w = Math.abs(a);
    const rise = (from: number, to: number) => { const t = Math.min(1, Math.max(0, (w - from) / (to - from))); return t * t * (3 - 2 * t); };
    const upper = 1.5865 + 0.021 * rise(0.2, 0.46) + 0.034 * rise(0.75, 1.5);
    const lower = 1.5535 + 0.04 * rise(0.55, 1.5);
    return { a, y: lower + (upper - lower) * j, out: Math.sin(Math.min(1, j * 1.15 + 0.06) * Math.PI) ** 0.6 * (0.0062 - 0.003 * rise(0.5, 1.4)) - 0.0008 };
  });
}

function wear(c: Cloth, n: number, women: boolean, men: boolean): Cloth {
  const [h, t] = [on(B.hips), on(B.torso)];
  c.tube([[0.5, 0.215, 0.185, h], [0.72, 0.2, 0.165, h], [0.9, 0.185, 0.135, h], [0.98, 0.178, 0.127, [B.hips, B.torso, 0.25]], [1.08, 0.166, 0.118, [B.hips, B.torso, 0.75]]], n, EXTRA, PART.etek, { caps: false, fit: 0.008, w: skirt });
  {
    // Apron: bib and skirt in front, a band around the waist.
    c.tube([[0.56, 0.2, 0.18, h], [0.8, 0.192, 0.16, h], [0.95, 0.182, 0.136, [B.hips, B.torso, 0.15]], [1.1, 0.17, 0.128, [B.hips, B.torso, 0.8]]], n, EXTRA, PART.onluk, { ...FRONT, fit: 0.012, w: skirt });
    c.tube([[1.1, 0.17, 0.128, [B.hips, B.torso, 0.8]], [1.22, 0.183, 0.134, t], [1.34, 0.19, 0.134, t]], n >> 1, EXTRA, PART.onluk, { from: -Math.PI * 0.8, to: -Math.PI * 0.2, caps: false, fit: 0.012 });
    c.tube([[1.02, 0.174, 0.125, [B.hips, B.torso, 0.5]], [1.055, 0.172, 0.123, [B.hips, B.torso, 0.6]]], n, EXTRA, PART.onluk, { caps: false, fit: 0.014 });
  }
  if (men) {
    c.tube([[0.8, 0.198, 0.145, h], [0.93, 0.185, 0.13, h], [1.02, 0.175, 0.125, [B.hips, B.torso, 0.4]], [1.12, 0.168, 0.12, [B.hips, B.torso, 0.85]]], n, TOP, PART.ceket, { caps: false, fit: 0.008, w: skirt });
    c.tube([[0.94, 0.182, 0.128, [B.hips, B.torso, 0.15]], [1.1, 0.168, 0.12, [B.hips, B.torso, 0.8]], [1.22, 0.181, 0.13, t], [1.33, 0.19, 0.13, t], [1.4, 0.172, 0.113, t]], n, EXTRA, PART.yelek, { from: -Math.PI * 0.42, to: Math.PI * 1.42, caps: false, fit: 0.011 });
    c.tube([[1.7, 0.09, 0.108, on(B.head)], [1.775, 0.094, 0.112, on(B.head)], [1.8, 0.07, 0.088, on(B.head)]], n, FIXED, PART.bone, { colour: 0xf4f3ee });
    beards(c, n > 10 ? 2 : 1);
    c.box([-0.14, 1.462, -0.02], [0.07, 0.02, 0.24], FIXED, PART.havlu, B.torso, 0xf2f1ec).box([-0.145, 1.36, -0.132], [0.075, 0.2, 0.014], FIXED, PART.havlu, B.torso, 0xf2f1ec);
    // Serving tray with tea, carried in front of the left shoulder.
    c.tube([[1.262, 0.15, 0.15, t, -0.21, -0.33], [1.28, 0.165, 0.165, t, -0.21, -0.33]], n, FIXED, PART.tepsi, { colour: 0xc9ccd0 });
    for (const [x, z] of [[-0.28, -0.29], [-0.15, -0.28], [-0.21, -0.41]] as const) c.tube([[1.282, 0.02, 0.02, t, x, z], [1.35, 0.026, 0.026, t, x, z]], 5, FIXED, PART.tepsi, { colour: 0xa63a14 });
    // Broom: held by both hands, its foot follows the turning trunk.
    c.rod([0.06, 1.34, -0.24], [0.28, 0.3, -0.82], 0.013, FIXED, PART.supurge, B.torso, 0xb98a4e);
    c.rod([0.27, 0.34, -0.8], [0.31, 0.12, -0.9], 0.035, FIXED, PART.supurge, B.torso, 0xcaa24a, 0.13);
    // Cane between the knees of a seated man, newspaper in front of him.
    c.rod([0, 1.25, -0.37], [0, 0.38, -0.5], 0.012, FIXED, PART.baston, B.torso, 0x5a3a22).box([0, 1.255, -0.385], [0.03, 0.028, 0.12], FIXED, PART.baston, B.torso, 0x5a3a22);
    for (const m of [-1, 1]) c.box([m * 0.12, 1.3, -0.345], [0.245, 0.36, 0.006], FIXED, PART.gazete, B.torso, 0xd9d6cc, new THREE.Euler(0.12, m * 0.22, 0));
    for (const [y, w2, col] of [[1.42, 0.17, 0x8e1f1f], [1.33, 0.18, 0x77756f], [1.24, 0.15, 0x77756f]] as const) c.box([-0.12, y, -0.356 - (1.3 - y) * 0.1], [w2, 0.03, 0.004], FIXED, PART.gazete, B.torso, col, new THREE.Euler(0.12, -0.22, 0));
  }
  {
    const head = on(B.head);
    // Scarf around the neck with one end in front, woollen hat, straw hat.
    c.tube([[1.44, 0.098, 0.088, t, 0, 0.01], [1.462, 0.112, 0.103, t, 0, 0.008], [1.492, 0.106, 0.098, [B.torso, B.head, 0.3], 0, 0.006], [1.512, 0.082, 0.078, [B.torso, B.head, 0.5], 0, 0.006]], n, EXTRA, PART.atki);
    c.box([0.036, 1.345, -0.139], [0.07, 0.22, 0.012], EXTRA, PART.atki, B.torso, 0, new THREE.Euler(-0.08, 0, 0));
    c.tube([[1.682, 0.093, 0.108, head, 0, 0.006], [1.69, 0.101, 0.118, head, 0, 0.006], [1.722, 0.101, 0.118, head, 0, 0.006], [1.728, 0.095, 0.111, head, 0, 0.006], [1.768, 0.088, 0.103, head, 0, 0.007], [1.793, 0.062, 0.072, head, 0, 0.008], [1.803, 0.02, 0.022, head, 0, 0.009]], n, EXTRA, PART.bere);
    c.tube([[1.7, 0.095, 0.112, head, 0, 0.004], [1.701, 0.2, 0.214, head, 0, 0.004], [1.7055, 0.201, 0.215, head, 0, 0.004], [1.712, 0.095, 0.113, head, 0, 0.004], [1.79, 0.084, 0.1, head, 0, 0.004], [1.802, 0.062, 0.076, head, 0, 0.004]], n, FIXED, PART.hasir, { colour: 0xcdb27a });
    c.tube([[1.713, 0.0965, 0.1145, head, 0, 0.004], [1.732, 0.094, 0.1115, head, 0, 0.004]], n, FIXED, PART.hasir, { colour: 0x2a2623, caps: false });
  }
  if (women || men) {
    for (const [m, p, a, b] of [[1, PART.posetR, 0xe7e4dc, 0xb8342c], [-1, PART.posetL, 0x3f6f9e, 0xe7e4dc]] as const) {
      const f = m > 0 ? B.foreR : B.foreL;
      c.box([m * 0.27, 0.7, 0], [0.012, 0.16, 0.12], FIXED, p, f, a).tube([[0.36, 0.05, 0.13, on(f), m * 0.275], [0.42, 0.075, 0.165, on(f), m * 0.275], [0.6, 0.06, 0.15, on(f), m * 0.275], [0.66, 0.02, 0.1, on(f), m * 0.275]], 6, FIXED, p, { colour: a });
      c.tube([[0.47, 0.079, 0.168, on(f), m * 0.275], [0.54, 0.074, 0.163, on(f), m * 0.275]], 6, FIXED, p, { colour: b, caps: false });
    }
    c.tube([[0.005, 0.17, 0.15, on(B.footL), -0.42], [0.18, 0.21, 0.19, on(B.footL), -0.42], [0.42, 0.18, 0.16, on(B.footL), -0.42], [0.52, 0.05, 0.05, on(B.footL), -0.42], [0.58, 0.09, 0.08, on(B.footL), -0.42]], 7, FIXED, PART.cuval, { colour: 0xcdbd97 });
    c.box([0.03, 1.664, -0.098], [0.036, 0.026, 0.006], FIXED, PART.gozluk, B.head, 0x23272b).box([-0.03, 1.664, -0.098], [0.036, 0.026, 0.006], FIXED, PART.gozluk, B.head, 0x23272b).box([0, 1.668, -0.097], [0.155, 0.005, 0.006], FIXED, PART.gozluk, B.head, 0x23272b);
    // Tea glass, upright when the forearm points forwards.
    c.rod([0.262, 0.785, -0.015], [0.262, 0.785, -0.085], 0.02, FIXED, PART.bardak, B.foreR, 0xa63a14, 0.027, 6).rod([0.262, 0.785, -0.012], [0.262, 0.785, -0.02], 0.045, FIXED, PART.bardak, B.foreR, 0xf1efe8, 0.045, 7);
  }
  {
    // Rucksack with its two straps, telephone in the right hand, hard hat, pram.
    const t2 = on(B.torso);
    c.tube([[1.0, 0.115, 0.05, t2, 0, 0.17], [1.03, 0.14, 0.082, t2, 0, 0.175], [1.3, 0.135, 0.08, t2, 0, 0.172], [1.41, 0.095, 0.05, t2, 0, 0.15]], n > 10 ? 10 : 7, EXTRA, PART.cantaSirt);
    c.box([0, 1.12, 0.262], [0.17, 0.14, 0.035], EXTRA, PART.cantaSirt, B.torso);
    for (const m of [-1, 1]) c.box([m * 0.1, 1.3, -0.118], [0.032, 0.26, 0.014], FIXED, PART.cantaSirt, B.torso, 0x2b2d31, new THREE.Euler(-0.16, 0, m * 0.07));
    c.box([0.272, 0.775, -0.03], [0.014, 0.075, 0.145], FIXED, PART.telefon, B.foreR, 0x16181c);
    const head = on(B.head);
    c.tube([[1.7, 0.118, 0.145, head, 0, -0.006], [1.708, 0.118, 0.145, head, 0, -0.006], [1.71, 0.1, 0.12, head], [1.77, 0.09, 0.108, head], [1.812, 0.045, 0.055, head]], n, FIXED, PART.baret, { colour: 0xe8b21e });
    pram(c, n > 10 ? 8 : 6);
  }
  return c;
}
/** Pushed at arm's length; it hangs on the hips, which keep still while somebody pushes. */
function pram(c: Cloth, n: number): void {
  const h = on(B.hips);
  c.tube([[0.5, 0.15, 0.24, h, 0, -0.82], [0.56, 0.2, 0.33, h, 0, -0.82], [0.78, 0.215, 0.36, h, 0, -0.82], [0.79, 0.19, 0.33, h, 0, -0.82]], n, EXTRA, PART.puset);
  // Hood over the head end, towards whoever pushes.
  c.tube([[0.78, 0.216, 0.2, h, 0, -0.65], [0.93, 0.205, 0.19, h, 0, -0.65], [1.03, 0.12, 0.11, h, 0, -0.63]], n, EXTRA, PART.puset);
  c.box([0, 0.8, -0.98], [0.3, 0.05, 0.34], FIXED, PART.puset, B.hips, 0xe9e4d8);
  for (const m of [-1, 1]) {
    c.rod([m * 0.2, 0.62, -0.56], [m * 0.2, 1.0, -0.4], 0.011, FIXED, PART.puset, B.hips, 0x3a3d40, 0.011, 4);
    c.rod([m * 0.19, 0.55, -0.6], [m * 0.19, 0.13, -1.06], 0.011, FIXED, PART.puset, B.hips, 0x3a3d40, 0.011, 4);
    c.rod([m * 0.19, 0.55, -1.02], [m * 0.19, 0.13, -0.56], 0.011, FIXED, PART.puset, B.hips, 0x3a3d40, 0.011, 4);
    for (const z of [-1.06, -0.56]) c.rod([m * 0.185, 0.115, z], [m * 0.225, 0.115, z], 0.11, FIXED, PART.puset, B.hips, 0x24262a, 0.11, n);
  }
  c.rod([-0.2, 1.0, -0.4], [0.2, 1.0, -0.4], 0.013, FIXED, PART.puset, B.hips, 0x24262a, 0.013, 4);
}
/** A person at a distance: about 500 triangles with everything he might wear. */
function small(): Cloth {
  const c = new Cloth();
  const [h, t, d] = [on(B.hips), on(B.torso), on(B.head)];
  c.tube([[0.84, 0.12, 0.085, h], [0.98, 0.166, 0.112, h]], 6, BOTTOM);
  c.tube([[0.955, 0.174, 0.12, h], [1.1, 0.16, 0.112, [B.hips, B.torso, 0.8]], [1.34, 0.19, 0.124, t], [1.47, 0.08, 0.07, t]], 6, TOP);
  for (const m of [-1, 1]) {
    const [l, s, f, a, e] = m < 0 ? [B.legL, B.shinL, B.footL, B.armL, B.foreL] : [B.legR, B.shinR, B.footR, B.armR, B.foreR];
    c.tube([[0.92, 0.085, 0.1, [B.hips, l, 0.4], m * 0.086], [0.5, 0.06, 0.066, [l, s, 0.5], m * 0.093], [0.07, 0.052, 0.06, on(s), m * 0.095]], 4, BOTTOM, 0, { caps: false });
    c.tube([[0, 0.046, 0.125, on(f), m * 0.098, -0.05], [0.09, 0.04, 0.09, on(f), m * 0.098, -0.02]], 4, 3);
    c.tube([[1.43, 0.045, 0.055, [B.torso, a, 0.6], m * 0.17, 0.01], [1.135, 0.043, 0.047, [a, e, 0.5], m * 0.234, 0.015], [0.88, 0.034, 0.037, on(e), m * 0.256, 0]], 4, TOP, 0, { caps: false });
    c.tube([[0.88, 0.026, 0.034, on(e), m * 0.258], [0.78, 0.022, 0.032, on(e), m * 0.262], [0.765, 1e-4, 1e-4, on(e), m * 0.262]], 4, SKIN, 0, { caps: false });
  }
  c.tube([[1.45, 0.05, 0.054, t], [1.56, 0.05, 0.06, d, 0, -0.01], [1.64, 0.072, 0.092, d], [1.76, 0.04, 0.05, d]], 6, SKIN, 0, { caps: false });
  const hair = (style: number, r: Ring[]) => c.tube([...r, [r.at(-1)![0] + 0.004, 1e-4, 1e-4, on(B.head)]], 5, HAIR, 0, { style, caps: false });
  hair(0, [[1.62, 0.07, 0.06, d, 0, 0.05], [1.71, 0.086, 0.1, d, 0, 0.014], [1.785, 0.045, 0.055, d]]);
  hair(1, [[1.38, 0.08, 0.035, t, 0, 0.1], [1.6, 0.09, 0.07, d, 0, 0.05], [1.71, 0.09, 0.106, d, 0, 0.012], [1.79, 0.045, 0.055, d]]);
  // Around the head behind the face, then closed below the chin.
  for (const style of [2, 4]) hair(style, [[1.39, 0.16, 0.118, t], [1.5, 0.078, 0.078, d, 0, 0.004], [1.62, 0.084, 0.07, d, 0, 0.036], [1.7, 0.089, 0.085, d, 0, 0.026], [1.745, 0.078, 0.092, d, 0, 0.006], [1.785, 0.042, 0.05, d]]);
  hair(3, [[1.7, 0.1, 0.135, d, 0, -0.02], [1.78, 0.07, 0.09, d]]);
  c.tube([[0.5, 0.215, 0.185, h], [1.06, 0.17, 0.121, [B.hips, B.torso, 0.5]]], 6, EXTRA, PART.etek, { caps: false, fit: 0.008, w: skirt });
  c.tube([[0.56, 0.2, 0.185, h], [1.02, 0.178, 0.135, h], [1.33, 0.18, 0.14, t]], 4, EXTRA, PART.onluk, { ...FRONT, fit: 0.012, w: skirt });
  c.tube([[1.7, 0.092, 0.11, d], [1.8, 0.075, 0.09, d]], 5, FIXED, PART.bone, { colour: 0xf4f3ee });
  c.tube([[1.685, 0.1, 0.118, d], [1.75, 0.095, 0.11, d], [1.8, 0.03, 0.03, d]], 5, EXTRA, PART.bere, { caps: false });
  c.tube([[1.7, 0.2, 0.215, d], [1.705, 0.095, 0.112, d], [1.795, 0.08, 0.095, d], [1.8, 1e-4, 1e-4, d]], 6, FIXED, PART.hasir, { colour: 0xcdb27a, caps: false });
  c.tube([[1.262, 0.15, 0.15, t, -0.21, -0.33], [1.33, 1e-4, 1e-4, t, -0.21, -0.33]], 5, FIXED, PART.tepsi, { colour: 0xc9b8a8, caps: false });
  c.rod([0.06, 1.34, -0.24], [0.31, 0.12, -0.9], 0.016, FIXED, PART.supurge, B.torso, 0xb98a4e, 0.08, 3);
  c.box([0.275, 0.52, 0], [0.12, 0.3, 0.28], FIXED, PART.posetR, B.foreR, 0xe7e4dc).box([-0.275, 0.52, 0], [0.12, 0.3, 0.28], FIXED, PART.posetL, B.foreL, 0x3f6f9e);
  c.box([-0.42, 0.24, 0], [0.32, 0.48, 0.3], FIXED, PART.cuval, B.footL, 0xcdbd97).box([0, 1.3, -0.345], [0.47, 0.36, 0.01], FIXED, PART.gazete, B.torso, 0xd9d6cc);
  c.box([0, 1.2, 0.18], [0.27, 0.38, 0.16], EXTRA, PART.cantaSirt, B.torso);
  c.tube([[1.7, 0.115, 0.14, d], [1.72, 0.095, 0.115, d], [1.81, 0.04, 0.05, d]], 5, FIXED, PART.baret, { colour: 0xe8b21e, caps: false });
  cot(c);
  return c;
}
function cot(c: Cloth): void {
  c.box([0, 0.66, -0.82], [0.4, 0.26, 0.68], EXTRA, PART.puset, B.hips).box([0, 0.9, -0.64], [0.4, 0.24, 0.3], EXTRA, PART.puset, B.hips).box([0, 0.28, -0.82], [0.4, 0.34, 0.5], FIXED, PART.puset, B.hips, 0x2b2d31);
}
/** Far down the street: about 200 triangles, what one still recognises there. */
function tiny(): Cloth {
  const c = new Cloth();
  const [h, t, d] = [on(B.hips), on(B.torso), on(B.head)];
  c.tube([[0.9, 0.17, 0.115, h], [1.36, 0.185, 0.122, t], [1.48, 0.06, 0.06, t]], 5, TOP, 0, { caps: false });
  for (const m of [-1, 1]) {
    const [l, s, f, a, e] = m < 0 ? [B.legL, B.shinL, B.footL, B.armL, B.foreL] : [B.legR, B.shinR, B.footR, B.armR, B.foreR];
    c.tube([[0.95, 0.088, 0.1, [B.hips, l, 0.4], m * 0.086], [0.5, 0.062, 0.068, [l, s, 0.5], m * 0.093], [0.06, 0.054, 0.062, on(s), m * 0.095]], 3, BOTTOM, 0, { caps: false });
    c.box([m * 0.098, 0.04, -0.04], [0.085, 0.08, 0.24], 3, 0, f);
    c.tube([[1.43, 0.046, 0.055, [B.torso, a, 0.6], m * 0.17, 0.01], [1.135, 0.044, 0.048, [a, e, 0.5], m * 0.234, 0.015], [0.86, 0.034, 0.037, on(e), m * 0.256, 0]], 3, TOP, 0, { caps: false });
  }
  c.tube([[1.46, 0.05, 0.054, t], [1.6, 0.068, 0.086, d], [1.76, 0.045, 0.055, d]], 5, SKIN, 0, { caps: false });
  const hair = (style: number, r: Ring[]) => c.tube([...r, [r.at(-1)![0] + 0.004, 1e-4, 1e-4, d]], 4, HAIR, 0, { style, caps: false });
  hair(0, [[1.62, 0.072, 0.062, d, 0, 0.05], [1.72, 0.09, 0.104, d, 0, 0.012], [1.785, 0.045, 0.055, d]]);
  hair(1, [[1.4, 0.082, 0.036, t, 0, 0.1], [1.7, 0.094, 0.1, d, 0, 0.018], [1.79, 0.045, 0.055, d]]);
  for (const style of [2, 4]) hair(style, [[1.39, 0.16, 0.118, t], [1.52, 0.082, 0.08, d, 0, 0.008], [1.7, 0.092, 0.09, d, 0, 0.024], [1.785, 0.042, 0.05, d]]);
  hair(3, [[1.7, 0.1, 0.135, d, 0, -0.02], [1.78, 0.07, 0.09, d]]);
  c.tube([[0.5, 0.215, 0.185, h], [1.06, 0.17, 0.121, [B.hips, B.torso, 0.5]]], 5, EXTRA, PART.etek, { caps: false, fit: 0.008, w: skirt });
  c.box([0, 1.2, 0.18], [0.27, 0.38, 0.16], EXTRA, PART.cantaSirt, B.torso);
  c.box([0.275, 0.52, 0], [0.12, 0.3, 0.28], FIXED, PART.posetR, B.foreR, 0xe7e4dc);
  cot(c);
  return c;
}

const HEAD = `
attribute vec4 aSlot; attribute vec3 aBone; attribute vec4 iAnim; attribute vec4 iCol; attribute vec4 iMore;
uniform sampler2D uBones; uniform float uWoman; varying vec3 vNpc;
vec3 unpackRgb(float c) { float r = floor(c / 65536.0), g = floor((c - r * 65536.0) / 256.0); return pow(vec3(r, g, c - r * 65536.0 - g * 256.0) / 255.0, vec3(2.2)); }
mat4 boneAt(float b, float row) {
  int x = int(b + 0.5) * 3; int y = int(row + 0.5);
  vec4 a = texelFetch(uBones, ivec2(x, y), 0), c = texelFetch(uBones, ivec2(x + 1, y), 0), d = texelFetch(uBones, ivec2(x + 2, y), 0);
  return transpose(mat4(a, c, d, vec4(0.0, 0.0, 0.0, 1.0)));
}
mat4 npcPose() {
  float f = fract(iAnim.z) * iAnim.y, i = floor(f), t = f - i;
  float r0 = iAnim.x + i, r1 = iAnim.x + mod(i + 1.0, iAnim.y);
  return (boneAt(aBone.x, r0) * (1.0 - t) + boneAt(aBone.x, r1) * t) * (1.0 - aBone.z) + (boneAt(aBone.y, r0) * (1.0 - t) + boneAt(aBone.y, r1) * t) * aBone.z;
}
// Children have larger heads for their size; grown-up people are 1.
float npcSmall() {
#ifdef USE_INSTANCING
  return max(0.0, 0.86 - length(instanceMatrix[1].xyz)) * 0.75;
#else
  return 0.0;
#endif
}
// The head looks at somebody: turned about the neck before the pose is applied.
mat3 npcLook() {
  float w = (abs(aBone.x - ${B.head}.0) < 0.5 ? 1.0 - aBone.z : 0.0) + (abs(aBone.y - ${B.head}.0) < 0.5 ? aBone.z : 0.0);
  float a = iMore.z * w, p = iMore.w * w, c = cos(a), s = sin(a), d = cos(p), e = sin(p);
  return (1.0 + w * npcSmall()) * mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c) * mat3(1.0, 0.0, 0.0, 0.0, d, e, 0.0, -e, d);
}
// Head wear in the low three bits, the parts for which the mask has no room above them.
float npcStyle() { return mod(floor(iAnim.w + 0.5), 8.0); }
bool npcHidden() {
  if (aSlot.y > -0.5 && abs(aSlot.y - npcStyle()) > 0.5) return true;
  if (aSlot.z < 0.5) return false;
  int part = int(aSlot.z - 0.5);
  return ((part < 24 ? int(iMore.y + 0.5) >> part : int(iAnim.w + 0.5) >> (part - 21)) & 1) == 0;
}`;
const NECK = 'vec3(0.0, 1.49, 0.005)';

/** One draw call for up to `max` people. */
export class NpcMesh {
  readonly mesh: THREE.InstancedMesh;
  readonly triangles: number;
  private readonly attr: Record<'iAnim' | 'iCol' | 'iMore', THREE.InstancedBufferAttribute>;
  private readonly depth: THREE.MeshDepthMaterial;
  private n = 0;
  private readonly m = new THREE.Matrix4();
  constructor(readonly max: number, geometry: THREE.BufferGeometry, bones: THREE.DataTexture, woman = false) {
    const make = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.attr = { iAnim: make(), iCol: make(), iMore: make() };
    for (const [k, a] of Object.entries(this.attr)) geometry.setAttribute(k, a);
    this.triangles = geometry.getAttribute('position').count / 3;
    const patch = (depth: boolean) => (s: THREE.WebGLProgramParametersWithUniforms) => {
      s.uniforms.uBones = { value: bones };
      s.uniforms.uWoman = { value: woman ? 1 : 0 };
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <begin_vertex>', `
        ${depth ? 'mat4 npcM = npcPose(); mat3 npcL = npcLook();' : ''}
        vec3 transformed = (npcM * vec4(npcL * (position - ${NECK}) + ${NECK}, 1.0)).xyz;
        if (npcHidden()) transformed = vec3(0.0, 1.0, 0.0);
        vNpc = aSlot.x < 0.5 ? unpackRgb(iCol.x) : aSlot.x < 1.5 ? unpackRgb(iCol.y) : aSlot.x < 2.5 ? unpackRgb(iCol.z) : aSlot.x < 3.5 ? unpackRgb(iCol.z) * 0.35 : aSlot.x < 4.5 ? unpackRgb(iCol.w) : aSlot.x < 5.5 ? vec3(0.012, 0.008, 0.006) : aSlot.x < 6.5 ? unpackRgb(iMore.x) : unpackRgb(aSlot.w);`);
      if (depth) return;
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'mat4 npcM = npcPose(); mat3 npcL = npcLook();\nvec3 objectNormal = mat3(npcM) * (npcL * normal);');
      // The face of a man, a woman or somebody old: neighbours in the picture.
      s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
        if (aSlot.x < 0.5 && uv.y > ${(1024 / HIGH).toFixed(6)}) {
          float face = ((int(iMore.y + 0.5) >> 17) & 1) == 1 ? ${FACE.yasli}.0 : (npcStyle() > 0.5 && npcStyle() < 2.5) || npcStyle() > 3.5 ? ${FACE.kadin}.0 : ${FACE.erkek}.0;
          vMapUv.x += (face - (uWoman > 0.5 ? ${FACE.kadin}.0 : ${FACE.erkek}.0)) * ${(STEP.face / WIDE).toFixed(6)};
          vNormalMapUv = vMapUv;
        }
        // Jumper, jacket and jeans are neighbours of shirt and trousers in the picture.
        if (aSlot.x > 0.5 && aSlot.x < 1.5 && uv.y < ${(1024 / HIGH).toFixed(6)}) {
          float worn = float((int(iMore.y + 0.5) >> 18) & 3);
          if (uv.y < ${(512 / HIGH).toFixed(6)} && uv.x < ${(1280 / WIDE).toFixed(6)}) vMapUv.x += worn * ${(STEP.top / WIDE).toFixed(6)};
          else if (uv.x < ${(640 / WIDE).toFixed(6)}) vMapUv.x += worn * ${(STEP.sleeve / WIDE).toFixed(6)};
          vNormalMapUv = vMapUv;
        } else if (aSlot.x > 1.5 && aSlot.x < 2.5 && uv.x < ${(1408 / WIDE).toFixed(6)} && ((int(iMore.y + 0.5) >> 20) & 1) == 1) {
          vMapUv.x -= ${(STEP.leg / WIDE).toFixed(6)};
          vNormalMapUv = vMapUv;
        }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vNpc;').replace('#include <map_fragment>', `diffuseColor.rgb *= vNpc; ${MAP_GLSL}`);
      // Street lamps reach people as they reach the pavement.
      lampOnPeople(s);
    };
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
    // Tests run without a page to draw on.
    if (typeof document !== 'undefined') painted(mat);
    mat.onBeforeCompile = patch(false);
    mat.customProgramCacheKey = () => 'npc';
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    this.depth.onBeforeCompile = patch(true);
    this.depth.customProgramCacheKey = () => 'npc-golge';
    this.mesh = new THREE.InstancedMesh(geometry, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = this.depth;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = this.mesh.matrixAutoUpdate = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
  begin(): void {
    this.n = 0;
  }
  add(x: number, y: number, z: number, yaw: number, b: Body, clip: Clip, phase: number, head: number, nod: number): void {
    if (this.n >= this.max) return;
    const i = this.n++;
    const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
    const w = b.h * b.w;
    this.m.set(c * w, 0, s * w, x, 0, b.h, 0, y, -s * w, 0, c * w, z, 0, 0, 0, 1).toArray(this.mesh.instanceMatrix.array, i * 16);
    const k = CLIPS[clip];
    this.attr.iAnim.setXYZW(i, k.start, k.n, phase - Math.floor(phase), b.style + (b.mask >>> 24) * 8);
    this.attr.iCol.setXYZW(i, b.skin, b.top, b.bottom, b.hair);
    this.attr.iMore.setXYZW(i, b.extra, b.mask & 0xffffff, head, nod);
  }
  end(): number {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n)
      for (const a of [this.mesh.instanceMatrix, this.attr.iAnim, this.attr.iCol, this.attr.iMore]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.n * a.itemSize);
        a.needsUpdate = true;
      }
    return this.n;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.depth.dispose();
    this.mesh.dispose();
  }
}

/** Close by men and women apart, so that nobody carries the other's hair; then a middle and a small figure. */
export function buildMeshes(): { men: NpcMesh; women: NpcMesh; mid: NpcMesh; low: NpcMesh; far: NpcMesh; bones: THREE.DataTexture } {
  const bones = bake();
  return {
    bones,
    men: new NpcMesh(6, wear(new Cloth().take(crowdGeometry(true), [0, 3]), 14, false, true).done(), bones),
    women: new NpcMesh(6, wear(new Cloth().take(crowdGeometry(true, true), [1, 2, 4]), 14, true, false).done(), bones, true),
    mid: new NpcMesh(16, wear(new Cloth().take(crowdGeometry(false), [0, 1, 2, 3, 4]), 8, true, true).done(), bones),
    low: new NpcMesh(60, small().done(), bones),
    far: new NpcMesh(140, tiny().done(), bones),
  };
}
