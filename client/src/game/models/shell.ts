import { karli } from '../../render/kar';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { LAMP_GLSL, U } from '../../world/shared';

/**
 * What a surface is made of. `paint` surfaces take the colour of the instance, `trim` ones its second colour (stripes), `light`
 * ones glow with its lamps: headlights, tail and brake, reversing, lamps inside (own colour), indicators (blink while a door is open), and `oda`,
 * what stands in the light of the cabin lamps; `kapali` is inside too, but dark: no dust or rain gets there. `lens` is a clear or
 * coloured cover, for the glass.
 */
export interface Stuff { color: string; paint?: boolean; trim?: boolean; rough?: number; metal?: number; light?: 'far' | 'stop' | 'geri' | 'ic' | 'sinyal' | 'oda' | 'kapali' | 'lens' }
export const STUFF = {
  paint: { color: '#ffffff', paint: true, rough: 0.38, metal: 1 },
  /** Paint in the door openings and under lids: the same colour, in the shade. */
  shade: { color: '#6f6f6f', paint: true, rough: 0.6 },
  trim: { color: '#ffffff', trim: true, rough: 0.32 },
  /** Grained plastic of bumpers and sills. */
  black: { color: '#26272a', rough: 0.72 },
  /** Rubber around windows and in the gaps between panels. */
  seal: { color: '#101112', rough: 0.55 },
  gloss: { color: '#0c0d0e', rough: 0.12 },
  dark: { color: '#070808', rough: 0.95 },
  cloth: { color: '#34373c', rough: 0.95 },
  lining: { color: '#9a9890', rough: 0.95, light: 'oda' },
  dash: { color: '#2b2d30', rough: 0.78 },
  chrome: { color: '#dfe3e6', rough: 0.09, metal: 0.98 },
  steel: { color: '#94999d', rough: 0.36, metal: 0.8 },
  glass: { color: '#0d1417', rough: 0.03 },
  tyre: { color: '#1f1f20', rough: 0.9 },
  rim: { color: '#c2c7cb', rough: 0.24, metal: 0.85 },
  far: { color: '#f4f8fa', rough: 0.08, metal: 0.1, light: 'far' },
  /** Dark, shiny housing of a lamp. */
  lens: { color: '#2c3135', rough: 0.14, metal: 0.55 },
  /** Mirror bowl of a lamp. */
  bowl: { color: '#e4e8ea', rough: 0.13, metal: 0.96 },
  clear: { color: '#dfe8ec', rough: 0.03, light: 'lens' },
  red: { color: '#8e070c', rough: 0.05, light: 'lens' },
  orange: { color: '#e06a08', rough: 0.05, light: 'lens' },
  stop: { color: '#8c0a0e', rough: 0.14, light: 'stop' },
  geri: { color: '#e6e8e8', rough: 0.16, light: 'geri' },
  amber: { color: '#e08412', rough: 0.18, light: 'sinyal' },
  plate: { color: '#eef0f0', rough: 0.45 },
} satisfies Record<string, Stuff>;

const LIGHT = { far: 1, stop: 2, geri: 3, ic: 4, sinyal: 5, oda: 6, kapali: 7, lens: 8 };

/**
 * Parts that move on their own, done by the vertex shader so that the vehicle stays one draw call.
 * `kapi`: the first leaf of a folding door, hinged at x, z; `kanat`: the second one, y is the width of the first.
 * `salla`: nods and swings around a point, `much` 0..1 of it; `direksiyon`: turns with the steering around an axis tilted by `tilt`.
 */
export type Motion =
  | { do: 'kapi'; at: [number, number, number] }
  | { do: 'kanat'; at: [number, number, number] }
  | { do: 'salla'; at: [number, number, number]; much?: number }
  | { do: 'direksiyon'; at: [number, number, number]; tilt: number }
  | { do: 'gidon'; at: [number, number, number]; tilt: number };
const code = (m: Motion | null): number =>
  !m ? 0 : m.do === 'kapi' ? 1 : m.do === 'kanat' ? 2 : m.do === 'salla' ? 3 + ((m.much ?? 1) - 0.5) * 0.9 : (m.do === 'direksiyon' ? 5 : 7) + m.tilt / Math.PI;

type P3 = [number, number, number];
const STRIDE = 14;
const tints = new Map<string, THREE.Color>();
const tint = (color: string) => {
  let c = tints.get(color);
  if (!c) tints.set(color, (c = new THREE.Color(color)));
  return c;
};

/** Collects triangles with colour and material per vertex, so that a whole vehicle is one draw call. */
export class Shell {
  /** 14 numbers per vertex: place, normal, colour, material, light and motion, variants. */
  private v = new Float32Array(STRIDE * 6000);
  private n = 0;
  private readonly motions: [number, number, number, number][] = [[0, 0, 0, 0]];
  private last: Motion | null = null;
  /** Everything added while this is set moves with it. */
  motion: Motion | null = null;
  /** While set, surfaces are inside: lit by the cabin lamps or dark. */
  room: false | 'oda' | 'kapali' = false;
  /** While set, only cars of these variants have what is added: bit 0 for variant 0 and so on. 0 = all. */
  only = 0;
  /** Rounds the edges of small boxes too; off for cars that are not right beside the camera. */
  fine = true;

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color, s: Stuff): void {
    if (this.motion && this.motion !== this.last) {
      this.last = this.motion;
      this.motions.push([...this.motion.at, code(this.motion)]);
    }
    let v = this.v;
    const o = this.n++ * STRIDE;
    if (o + STRIDE > v.length) (v = new Float32Array(v.length * 2)).set(this.v), (this.v = v);
    v[o] = x;
    v[o + 1] = y;
    v[o + 2] = z;
    v[o + 3] = nx;
    v[o + 4] = ny;
    v[o + 5] = nz;
    v[o + 6] = c.r;
    v[o + 7] = c.g;
    v[o + 8] = c.b;
    v[o + 9] = s.paint ? 1 : s.trim ? 0.5 : 0;
    v[o + 10] = s.rough ?? 0.8;
    v[o + 11] = s.metal ?? 0;
    v[o + 12] = (s.light ? LIGHT[s.light] : this.room ? LIGHT[this.room] : 0) + (this.motion ? (this.motions.length - 1) * 16 : 0);
    v[o + 13] = this.only;
  }

  add(geo: THREE.BufferGeometry, stuff: Stuff, m?: THREE.Matrix4): this {
    const p = geo.getAttribute('position').array;
    const n = geo.getAttribute('normal').array;
    const at = geo.index?.array;
    const count = at ? at.length : p.length / 3;
    const c = tint(stuff.color);
    // Only turns and moves come here, so normals need no inverse.
    const e = m?.elements;
    for (let i = 0; i < count; i++) {
      const k = (at ? at[i]! : i) * 3;
      const [x, y, z, a, b, d] = [p[k]!, p[k + 1]!, p[k + 2]!, n[k]!, n[k + 1]!, n[k + 2]!];
      if (e)
        this.vertex(
          e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!,
          e[0]! * a + e[4]! * b + e[8]! * d, e[1]! * a + e[5]! * b + e[9]! * d, e[2]! * a + e[6]! * b + e[10]! * d, c, stuff,
        );
      else this.vertex(x, y, z, a, b, d, c, stuff);
    }
    return this;
  }

  /** Box by centre and size, with softened edges when `round` is given. */
  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, stuff: Stuff, o: { round?: number; rx?: number; ry?: number; rz?: number } = {}): this {
    const small = Math.min(sx, sy, sz);
    const r = this.fine || small > 0.11 ? Math.min(o.round ?? 0, small * 0.49) : 0;
    const g = r > 0 ? new RoundedBoxGeometry(sx, sy, sz, 1, r) : new THREE.BoxGeometry(sx, sy, sz);
    return this.add(g, stuff, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)).setPosition(x, y, z));
  }
  /** Cylinder; `axis` is the direction of its length. */
  rod(x: number, y: number, z: number, r: number, len: number, axis: 'x' | 'y' | 'z', stuff: Stuff, sides = 12, r2 = r): this {
    const g = new THREE.CylinderGeometry(r2, r, len, sides);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    return this.add(g, stuff, new THREE.Matrix4().makeTranslation(x, y, z));
  }
  /** Round bar from one point to the next. */
  pipe(pts: P3[], r: number, stuff: Stuff, sides = 6): this {
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = new THREE.Vector3(...pts[i]!);
      const d = new THREE.Vector3(...pts[i + 1]!).sub(a);
      const len = d.length();
      const g = new THREE.CylinderGeometry(r, r, len, sides, 1, i > 0 && i + 2 < pts.length);
      this.add(g, stuff, new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize())).setPosition(a.addScaledVector(d, 0.5)));
    }
    return this;
  }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, stuff: Stuff, sides = 8): this {
    return this.add(new THREE.SphereGeometry(1, sides, Math.max(3, Math.round(sides * 0.7))).scale(rx, ry, rz), stuff, new THREE.Matrix4().makeTranslation(x, y, z));
  }
  /** A convex outline of [z, y] points, drawn out from x0 to x1. */
  prism(line: [number, number][], x0: number, x1: number, stuff: Stuff): this {
    let area = 0;
    line.forEach(([z, y], i) => {
      const [z2, y2] = line[(i + 1) % line.length]!;
      area += z * y2 - z2 * y;
    });
    const l = area > 0 ? line : [...line].reverse();
    const v: number[] = [];
    const [a, b] = x0 < x1 ? [x0, x1] : [x1, x0];
    for (let i = 0; i < l.length; i++) {
      const p = l[i]!;
      const q = l[(i + 1) % l.length]!;
      v.push(a, p[1], p[0], a, q[1], q[0], b, p[1], p[0], b, p[1], p[0], a, q[1], q[0], b, q[1], q[0]);
      if (i > 0 && i + 1 < l.length) v.push(b, l[0]![1], l[0]![0], b, p[1], p[0], b, q[1], q[0], a, l[0]![1], l[0]![0], a, q[1], q[0], a, p[1], p[0]);
    }
    // The outline runs from z to y, seen from +x that is clockwise.
    for (let i = 0; i < v.length; i += 9) for (let k = 0; k < 3; k++) [v[i + 3 + k], v[i + 6 + k]] = [v[i + 6 + k]!, v[i + 3 + k]!];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return this.add(g, stuff);
  }
  /** A flat strip along points, `n` is where it faces: panel gaps, mouldings. */
  ribbon(pts: P3[], n: P3, width: number, stuff: Stuff): this {
    const N = new THREE.Vector3(...n).normalize();
    const v: number[] = [];
    const edge = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)]!;
      const b = pts[Math.min(pts.length - 1, i + 1)]!;
      const t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      const s = N.clone().cross(t).normalize().multiplyScalar(width / 2);
      return [p[0] + s.x, p[1] + s.y, p[2] + s.z, p[0] - s.x, p[1] - s.y, p[2] - s.z];
    });
    for (let i = 0; i + 1 < edge.length; i++) {
      const a = edge[i]!;
      const b = edge[i + 1]!;
      v.push(a[3]!, a[4]!, a[5]!, b[0]!, b[1]!, b[2]!, a[0]!, a[1]!, a[2]!, a[3]!, a[4]!, a[5]!, b[3]!, b[4]!, b[5]!, b[0]!, b[1]!, b[2]!);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return this.add(g, stuff);
  }

  /**
   * A smooth surface through rows of points. `stuff` picks the material per patch; null leaves a hole. Rows go front to back
   * and points right to left as seen from outside above, which makes the outside the front face. `flip` turns it over; `back`
   * is the material of the inside, where there is one; `normals` replaces the ones that follow from the points.
   */
  sheet(
    rows: P3[][], stuff: (row: number, col: number) => Stuff | null, into: (s: Stuff) => Shell = () => this,
    o: { flip?: boolean; back?: (row: number, col: number, s: Stuff) => Stuff | null; normals?: P3[][] } = {},
  ): this {
    const w = rows[0]!.length;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
    const index: number[] = [];
    for (let i = 0; i + 1 < rows.length; i++)
      for (let j = 0; j + 1 < w; j++) {
        const a = i * w + j;
        if (o.flip) index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
        else index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
      }
    g.setIndex(index);
    if (o.normals) g.setAttribute('normal', new THREE.Float32BufferAttribute(o.normals.flat(2), 3));
    else g.computeVertexNormals();
    const n = g.getAttribute('normal');
    const p = g.getAttribute('position');
    const flat = (k: number) => {
      const [a, b, c] = [index[k]!, index[k + 1]!, index[k + 2]!];
      const same = (i: number, j: number) => Math.abs(p.getX(i) - p.getX(j)) + Math.abs(p.getY(i) - p.getY(j)) + Math.abs(p.getZ(i) - p.getZ(j)) < 1e-5;
      return same(a, b) || same(b, c) || same(a, c);
    };
    for (let i = 0, k = 0; i + 1 < rows.length; i++)
      for (let j = 0; j + 1 < w; j++, k += 6) {
        const s = stuff(i, j);
        if (!s) continue;
        const to = into(s);
        to.motion = this.motion;
        to.only = this.only;
        const c = tint(s.color);
        const inner = o.back?.(i, j, s);
        const ci = inner && tint(inner.color);
        for (const t of [0, 3]) {
          if (flat(k + t)) continue;
          for (let q = 0; q < 3; q++) {
            const v = index[k + t + q]!;
            to.vertex(p.getX(v), p.getY(v), p.getZ(v), n.getX(v), n.getY(v), n.getZ(v), c, s);
          }
          if (inner && ci)
            for (let q = 2; q >= 0; q--) {
              const v = index[k + t + q]!;
              // Both sides may share the place: only one of them ever faces the camera.
              this.vertex(p.getX(v), p.getY(v), p.getZ(v), -n.getX(v), -n.getY(v), -n.getZ(v), ci, inner);
            }
        }
      }
    return this;
  }
  /** Flat face through a ring of points, seen from the side its normal points to. */
  cap(ring: P3[], stuff: Stuff, front: boolean): this {
    const c = ring.reduce((a, p) => [a[0]! + p[0] / ring.length, a[1]! + p[1] / ring.length, a[2]! + p[2] / ring.length], [0, 0, 0]);
    const pts: number[] = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!;
      const b = ring[(i + 1) % ring.length]!;
      pts.push(...c, ...(front ? [...b, ...a] : [...a, ...b]));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.computeVertexNormals();
    return this.add(g, stuff);
  }

  /**
   * 40 bytes per vertex, equal ones shared. Colours are stored as square roots, so that dark ones survive the 8 bits; their
   * fourth byte is how open the place is to the sky and surroundings. The last byte of the material is light + 16 * variants.
   */
  build(open?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number): THREE.BufferGeometry {
    const { n, v } = this;
    const raw = new ArrayBuffer(n * 40);
    const f = new Float32Array(raw);
    const i8 = new Int8Array(raw);
    const u8 = new Uint8Array(raw);
    const w = new Int32Array(raw);
    for (let i = 0; i < n; i++) {
      const s = i * STRIDE;
      const d = i * 40;
      for (let k = 0; k < 3; k++) {
        f[i * 10 + k] = Math.round(v[s + k]! * 8192) / 8192 + 0;
        i8[d + 12 + k] = Math.round(v[s + 3 + k]! * 127);
        u8[d + 16 + k] = Math.round(Math.sqrt(v[s + 6 + k]!) * 255);
        u8[d + 20 + k] = Math.round(v[s + 9 + k]! * 255);
      }
      u8[d + 19] = 255;
      const last = v[s + 12]!;
      u8[d + 23] = (last % 16) + v[s + 13]! * 16;
      if (last >= 16) f.set(this.motions[last >> 4]!, i * 10 + 6);
    }
    // Equal corners become one vertex: a table with open addressing over the ten words.
    let size = 1024;
    while (size < n * 2) size *= 2;
    const table = new Int32Array(size).fill(-1);
    const index = new Uint32Array(n);
    let m = 0;
    for (let i = 0; i < n; i++) {
      let h = 2166136261;
      for (let k = 0; k < 10; k++) {
        h = Math.imul(h ^ w[i * 10 + k]!, 16777619);
        h ^= h >>> 15;
      }
      for (let q = (h >>> 0) & (size - 1); ; q = (q + 1) & (size - 1)) {
        const t = table[q]!;
        if (t < 0) {
          table[q] = m;
          if (m !== i) w.copyWithin(m * 10, i * 10, i * 10 + 10);
          index[i] = m++;
          break;
        }
        let same = true;
        for (let k = 0; k < 10 && same; k++) same = w[t * 10 + k] === w[i * 10 + k];
        if (same) {
          index[i] = t;
          break;
        }
      }
    }
    const pos = new Float32Array(m * 3);
    const nor = new Int8Array(m * 4);
    const col = new Uint8Array(m * 4);
    const mat = new Uint8Array(m * 4);
    const mov = new Float32Array(m * 4);
    for (let i = 0; i < m; i++) {
      const d = i * 40;
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = f[i * 10 + k]!;
      for (let k = 0; k < 4; k++) {
        nor[i * 4 + k] = i8[d + 12 + k]!;
        col[i * 4 + k] = u8[d + 16 + k]!;
        mat[i * 4 + k] = u8[d + 20 + k]!;
        mov[i * 4 + k] = f[i * 10 + 6 + k]!;
      }
      if (open) col[i * 4 + 3] = Math.round(255 * open(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!, nor[i * 4]! / 127, nor[i * 4 + 1]! / 127, nor[i * 4 + 2]! / 127));
    }
    return geometryOf({ position: pos, normal: nor, aCol: col, aStuff: mat, aMove: mov, index });
  }
  /** Calls `f` for points all over the surface, no further apart than `step`. */
  points(step: number, f: (x: number, y: number, z: number) => void): void {
    const { v } = this;
    for (let i = 0; i + 2 < this.n; i += 3) {
      const [a, b, c] = [i * STRIDE, (i + 1) * STRIDE, (i + 2) * STRIDE];
      // Neither what moves nor what only some variants carry.
      if (v[a + 12]! >= 16 || v[a + 13]) continue;
      const len = (p: number, q: number) => Math.hypot(v[p]! - v[q]!, v[p + 1]! - v[q + 1]!, v[p + 2]! - v[q + 2]!);
      const n = Math.max(1, Math.ceil(Math.max(len(a, b), len(b, c), len(a, c)) / step));
      for (let j = 0; j <= n; j++)
        for (let k = 0; k <= n - j; k++) {
          const [s, t] = [j / n, k / n];
          const r = 1 - s - t;
          f(v[a]! * r + v[b]! * s + v[c]! * t, v[a + 1]! * r + v[b + 1]! * s + v[c + 1]! * t, v[a + 2]! * r + v[b + 2]! * s + v[c + 2]! * t);
        }
    }
  }
  get empty(): boolean {
    return this.n === 0;
  }
}

/** The arrays of a model, as they travel from the worker. */
export interface Arrays { position: Float32Array; normal: Int8Array; aCol: Uint8Array; aStuff: Uint8Array; aMove: Float32Array; index: Uint32Array }
export function geometryOf(a: Arrays): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 4, true));
  g.setAttribute('aCol', new THREE.BufferAttribute(a.aCol, 4, true));
  g.setAttribute('aStuff', new THREE.BufferAttribute(a.aStuff, 4, true));
  g.setAttribute('aMove', new THREE.BufferAttribute(a.aMove, 4));
  g.setIndex(new THREE.BufferAttribute(a.index, 1));
  return g;
}

/** Seconds, for the indicators. */
export const CLOCK = { value: 0 };
/** 1 while the scene's environment is only a sky: the material then adds the ground and a row of houses to what it reflects. */
export const TOWN = { value: 1 };

const VERTEX = /* glsl */ `
attribute vec4 aCol; attribute vec4 aStuff; attribute vec4 aMove; attribute vec3 aLamp; attribute vec4 aAnim; attribute vec4 aTrim;
varying vec4 vStuff; varying vec3 vLamp; varying vec3 vOwn; varying vec4 vObj; varying vec3 vWp;
mat3 turnX(float a){ float s=sin(a), c=cos(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 turnY(float a){ float s=sin(a), c=cos(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 turnZ(float a){ float s=sin(a), c=cos(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
// aAnim: door 0..1, nod, swing, steering angle
void moving(inout vec3 p, inout vec3 n){
  float t=aMove.w; if(t<.5) return;
  vec3 a=aMove.xyz;
  if(t<2.5){ float o=aAnim.x*1.42;
    // The hinge is at the front edge, or at the rear one when the leaf's width is negative.
    float d=a.y<0.?-1.:1.;
    if(t>1.5){ vec3 h=vec3(a.x,0.,a.z+a.y); mat3 r=turnY(-2.*o*d); p=r*(p-h)+h; n=r*n; }
    vec3 h=vec3(a.x,0.,a.z); mat3 r=turnY(o*d); p=r*(p-h)+h; n=r*n;
  } else if(t<3.5){ float g=(t-3.)/.9+.5; mat3 r=turnZ(aAnim.z*g)*turnX(aAnim.y*g); p=r*(p-a)+a; n=r*n; }
  else { float b=t<6.5?5.:7.; mat3 k=turnX((t-b)*3.14159265); mat3 r=k*(b<6.?turnZ(aAnim.w*6.):turnY(aAnim.w))*transpose(k); p=r*(p-a)+a; n=r*n; }
}
// Parts of other variants shrink to nothing.
float mine(float w){ int m=int(aStuff.w*255.+.5)/16; return m==0 || ((m>>int(w))&1)==1 ? 1. : 0.; }`;

const FRAGMENT = /* glsl */ `
varying vec4 vStuff; varying vec3 vLamp; varying vec3 vOwn; varying vec4 vObj; varying vec3 vWp;
uniform float uClock, uTown;
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float n13(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
// What a street shows of itself in a car: dark ground, a skyline of houses, then the sky.
float town(vec3 v, vec3 n, float rough){
  vec3 r=inverseTransformDirection(reflect(-v,n),viewMatrix);
  float a=atan(r.z,r.x)*3.2+20., k=floor(a);
  float top=.13+.17*h13(vec3(k,3.,7.)), next=.13+.17*h13(vec3(k+1.,3.,7.));
  float line=mix(top,next,smoothstep(.93,1.,fract(a)));
  float soft=.012+rough*.5;
  float wall=.44+.22*h13(vec3(k,9.,1.));
  float seen=mix(mix(.3,wall,smoothstep(-soft,soft,r.y)),1.,smoothstep(line-soft,line+soft,r.y));
  return mix(1.,seen,uTown);
}`;

/**
 * Reads the attributes above. Instances bring `instanceColor`, `aTrim` (second colour; fourth number: variant 0..3 + dirt
 * 0..1), `aLamp` (headlights, tail and brake lights, reversing light) and `aAnim` (door, nod, swing, steering). `parked` is
 * for a BatchedMesh of cars that never move: lamps off, nothing swings; stripe, variant and dirt follow from the number.
 */
export function shellMaterial(o: { glass?: boolean; parked?: boolean } = {}): THREE.MeshStandardMaterial {
  const m = o.glass
    ? new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.42, depthWrite: false })
    : new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.03 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uClock: CLOCK, uTown: TOWN, uNight: U.uNight, uLamp: U.uLamp, uLampBox: U.uLampBox, uLampColor: U.uLampColor });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>${VERTEX}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=normal; vec3 movedP=position*mine(aTrim.w); moving(movedP, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed=movedP;')
      .replace('#include <color_vertex>', `vColor = vec4(1.0);
        vec3 own=aCol.rgb*aCol.rgb;
        vColor.rgb = own * (aStuff.x>.75 ? instanceColor : aStuff.x>.25 ? aTrim.rgb : vec3(1.0));
        vStuff = vec4(aStuff.xyz, mod(floor(aStuff.w*255.+.5),16.)); vLamp = aLamp; vOwn = vec3(aAnim.x, fract(aTrim.w), aStuff.x); vObj = vec4(position, aCol.a);`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWp=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;');
    if (o.parked)
      s.vertexShader = s.vertexShader
        .replace('attribute vec4 aMove; attribute vec3 aLamp; attribute vec4 aAnim; attribute vec4 aTrim;', 'const vec4 aMove=vec4(0.); const vec3 aLamp=vec3(0.); const vec4 aAnim=vec4(0.); vec4 aTrim;')
        .replace('moving(movedP, objectNormal);', '')
        // The colour chunk runs first: the car's own number is known from there on.
        .replace('vec3 own=', `float who=getIndirectIndex(gl_DrawID); aTrim=parkedTrim(who); vec3 own=`)
        .replace('// Parts of other', `${PARKED_TRIM}\n// Parts of other`)
        .replace('? instanceColor :', '? getBatchingColor(who).rgb :')
        .replace('modelMatrix*instanceMatrix*', 'modelMatrix*batchingMatrix*');
    s.fragmentShader = (o.glass ? s.fragmentShader : karli(s.fragmentShader, 'room=.85*(1.-inside)*(1.-.8*pane)*smoothstep(.35,.8,open); kp=vObj.xyz*1.7+vOwn.y*31.;'))
      .replace('#include <common>', `#include <common>${FRAGMENT}${LAMP_GLSL}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined(USE_ENVMAP) && defined(RE_IndirectSpecular)
          radiance *= town(geometryViewDir, geometryNormal, material.roughness);
          #ifdef USE_CLEARCOAT
            clearcoatRadiance *= town(geometryViewDir, geometryClearcoatNormal, .02);
          #endif
        #endif`)
      .replace('#include <emissivemap_fragment>', `
        totalEmissiveRadiance += diffuseColor.rgb*lampLight(vWp, .9)*(1.-.7*metalnessFactor)*open;
        if (vStuff.w > .5) totalEmissiveRadiance += vStuff.w < 1.5 ? vec3(1.0, .93, .78)*vLamp.x*3.0
          : vStuff.w < 2.5 ? vec3(1.0, .015, .01)*vLamp.y*1.4 : vStuff.w < 3.5 ? vec3(.9)*vLamp.z
          : vStuff.w < 4.5 ? diffuseColor.rgb*(vLamp.x*2.2) : vStuff.w < 5.5 ? vec3(1.,.36,.02)*step(.04,vOwn.x)*step(.5,fract(uClock*1.5))*2.2
          : vStuff.w < 6.5 ? diffuseColor.rgb*vec3(1.,.86,.66)*max(vLamp.x*uNight,step(.04,vOwn.x)*uNight)*.55 : vec3(0.);`);
    if (o.glass)
      s.fragmentShader = s.fragmentShader
        .replace('#include <roughnessmap_fragment>', `float open=1.; float cover=step(7.5,vStuff.w);
          float dust=vOwn.y*(.2+.8*n13(vObj.xyz*9.))*smoothstep(1.8,.7,vObj.y);
          float roughnessFactor=vStuff.y+dust*.25;`)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=0.;')
        .replace('#include <opaque_fragment>', `
          float edge=1.-abs(dot(normalize(vViewPosition), normal));
          // The pane tints what lies behind; what it mirrors comes on top, however clear it is.
          float shine=min(1.,max(totalSpecular.r,max(totalSpecular.g,totalSpecular.b)));
          float body=mix(opacity+.3*edge*edge*edge, diffuseColor.g<.4 ? .72 : .07, cover)+dust*.22;
          outgoingLight=(totalDiffuse+vec3(.32,.28,.22)*dust*.3*(1.-uNight))*body+totalSpecular;
          float alpha=clamp(body+shine,0.,1.); outgoingLight/=max(alpha,.02); diffuseColor.a=alpha;
          #include <opaque_fragment>`);
    else
      s.fragmentShader = s.fragmentShader
        .replace('#include <roughnessmap_fragment>', `
          float open=vObj.a, inside=step(5.5,vStuff.w), paint=step(.2,vOwn.z)*(1.-inside);
          // Windows of the simpler bodies: closed, but one still feels seats and the light of the far side behind them.
          float pane=step(vStuff.y,.05)*step(vStuff.z,.3)*(1.-step(.5,vStuff.w));
          if(pane>.5){ float far=n13(vec3(vObj.x*.4,vObj.y*3.1,vObj.z*1.9)); diffuseColor.rgb=mix(vec3(.006,.008,.01),vec3(.075,.085,.092),smoothstep(.35,.8,far)); }
          float hi=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)), lo=min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));
          // Silver, grey, blue and dark colours are metallic paints; white, beige, yellow and red ones are not.
          float flaky=paint*step(.9,vStuff.z)*(1.-smoothstep(.45,.62,hi))*(1.-smoothstep(.02,.1,diffuseColor.r-diffuseColor.b));
          // Dust settles low, behind the wheels and where rain does not reach.
          float grain=n13(vObj.xyz*6.)*.55+n13(vObj.xyz*21.)*.3+n13(vObj.xyz*70.)*.15;
          float low=smoothstep(.95,.15,vObj.y);
          float dirt=(1.-inside)*clamp((low*low*1.25+.1+.35*(1.-open))*vOwn.y*1.25*smoothstep(.15,.9,grain+low*.25),0.,.78)*(1.-.7*pane);
          diffuseColor.rgb=mix(diffuseColor.rgb, vec3(.21,.175,.13)*(.75+.5*grain), dirt*.8);
          float roughnessFactor=mix(vStuff.y,.95,dirt);`)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=(paint>.5 ? flaky*.3 : vStuff.z)*(1.-dirt);')
        .replace('#include <normal_fragment_maps>', `
          if(flaky>.01){ float near=1.-smoothstep(.0006,.0032,length(fwidth(vObj.xyz)));
            if(near>0.){ vec3 c=floor(vObj.xyz*1100.); normal=normalize(normal+(vec3(h13(c),h13(c+7.),h13(c+13.))-.5)*.34*near*flaky); } }`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          material.clearcoat=max(paint,pane)*(1.-dirt);`)
        .replace('#include <aomap_fragment>', `
          reflectedLight.indirectDiffuse*=open; reflectedLight.directDiffuse*=mix(1.,open,.45);
          float so=clamp(pow(saturate(dot(geometryNormal,geometryViewDir))+open, exp2(-16.*material.roughness-1.))-1.+open,0.,1.);
          reflectedLight.indirectSpecular*=so; reflectedLight.directSpecular*=mix(1.,open,.5);
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect*=so;
          #endif`);
  };
  m.customProgramCacheKey = () => `shell7${o.glass ? 'g' : ''}${o.parked ? 'p' : ''}`;
  return m;
}
/** Stripe, variant and dirt of the parked car with a number; `parkedVariant` is the same for the signs. */
const PARKED_TRIM = /* glsl */ `vec4 parkedTrim(float who){ float dice=fract(who*.37);
  vec3 c=dice<.6 ? vec3(.015,.115,.42) : dice<.8 ? vec3(.88,.88,.84) : vec3(.03,.2,.07);
  return vec4(c, mod(who*7.+floor(who/5.),4.)+fract(who*.618034)*.98); }`;
export const parkedVariant = (who: number) => (who * 7 + Math.floor(who / 5)) % 4;
