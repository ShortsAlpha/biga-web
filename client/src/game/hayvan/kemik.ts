/** Bones of animals: a stance (a list of numbers that may be mixed with another one) becomes one matrix per bone. */
export type V3 = readonly [number, number, number];

/** Numbers of a stance. Slopes are against the level ground, not against the bone before: so stances mix without knots. */
export const S = {
  x: 0, y: 1, z: 2, roll: 3, yaw: 4,
  /** Slope of rump and chest (nose up is positive), and how far the back bends sideways. */
  rump: 5, chest: 6, bend: 7,
  neck: 8, neckYaw: 9, head: 10, headYaw: 11, headRoll: 12, jaw: 13, tongue: 14,
  /** Tail: slope of its root (down is positive), more per joint, the same sideways. */
  tail: 15, curl: 16, tailYaw: 17, tailBend: 18,
  earL: 19, earR: 20, eye: 21,
  /** Then five numbers per leg (front left, front right, hind left, hind right): place of the toes, slope of the foot, slope of the toes. */
  legs: 22,
} as const;
export const LEG = 5;
export const STANCE = S.legs + 4 * LEG;
export type Stance = Float32Array;

/** Joints of a standing animal that looks along -z; metres. */
export interface Joints {
  rump: V3; loin: V3; chest: V3; neck: V3; head: V3; jaw: V3; ear: V3; tail: V3;
  /** Length of one of the five joints of the tail, and its slope at rest. */
  tailStep: number; tailDrop: number;
  /** Front leg and hind leg of the right side (x > 0): shoulder or hip, elbow or knee, wrist or heel, toes. */
  front: readonly [V3, V3, V3, V3];
  hind: readonly [V3, V3, V3, V3];
}
export const B = { rump: 0, loin: 1, chest: 2, neck: 3, head: 4, jaw: 5, earL: 6, earR: 7, tail: 8, legs: 13 } as const;
export const BONES = B.legs + 16;
/** Every bone is a 3×4 matrix: three texels. */
export const TEXELS = BONES * 3;

type M3 = Float64Array;
const m3 = (): M3 => new Float64Array(9);
function mul(a: M3, b: M3, o: M3): M3 {
  for (let r = 0; r < 3; r++) {
    const [x, y, z] = [a[r * 3]!, a[r * 3 + 1]!, a[r * 3 + 2]!];
    o[r * 3] = x * b[0]! + y * b[3]! + z * b[6]!;
    o[r * 3 + 1] = x * b[1]! + y * b[4]! + z * b[7]!;
    o[r * 3 + 2] = x * b[2]! + y * b[5]! + z * b[8]!;
  }
  return o;
}
function set(o: M3, ...v: number[]): M3 {
  for (let i = 0; i < 9; i++) o[i] = v[i]!;
  return o;
}
const rx = (o: M3, a: number) => { const [c, s] = [Math.cos(a), Math.sin(a)]; return set(o, 1, 0, 0, 0, c, -s, 0, s, c); };
const ry = (o: M3, a: number) => { const [c, s] = [Math.cos(a), Math.sin(a)]; return set(o, c, 0, s, 0, 1, 0, -s, 0, c); };
const rz = (o: M3, a: number) => { const [c, s] = [Math.cos(a), Math.sin(a)]; return set(o, c, -s, 0, s, c, 0, 0, 0, 1); };

/** Skeleton of one kind of animal on four legs. */
export class Bones {
  private readonly at = new Float64Array(BONES * 3);
  private readonly rot: M3[] = Array.from({ length: BONES }, m3);
  private readonly pos = new Float64Array(BONES * 3);
  private readonly t = Array.from({ length: 8 }, m3);
  /** Slope of each foot at rest, from upright towards the back. */
  readonly foot: number[] = [];
  private readonly len: { u: number; l: number; ub: V3; lb: V3 }[] = [];
  constructor(readonly j: Joints) {
    const put = (b: number, p: V3) => this.at.set(p, b * 3);
    put(B.rump, j.rump);
    put(B.loin, j.loin);
    put(B.chest, j.chest);
    put(B.neck, j.neck);
    put(B.head, j.head);
    put(B.jaw, j.jaw);
    put(B.earL, [-j.ear[0], j.ear[1], j.ear[2]]);
    put(B.earR, j.ear);
    for (let i = 0; i < 5; i++) put(B.tail + i, this.tailAt(i));
    for (let l = 0; l < 4; l++) {
      const q = l < 2 ? j.front : j.hind;
      const side = l % 2 ? 1 : -1;
      const p = q.map((v): V3 => [v[0] * side, v[1], v[2]]);
      p.forEach((v, i) => put(B.legs + l * 4 + i, v));
      const [a, b, c, d] = p as [V3, V3, V3, V3];
      const u = Math.hypot(b[1] - a[1], b[2] - a[2]);
      const w = Math.hypot(c[1] - b[1], c[2] - b[2]);
      this.len.push({ u, l: w, ub: [0, (b[1] - a[1]) / u, (b[2] - a[2]) / u], lb: [0, (c[1] - b[1]) / w, (c[2] - b[2]) / w] });
      this.foot.push(Math.atan2(c[2] - d[2], c[1] - d[1]));
    }
  }
  tailAt(i: number): V3 {
    const { tail, tailStep, tailDrop } = this.j;
    return [0, tail[1] - Math.sin(tailDrop) * tailStep * i, tail[2] + Math.cos(tailDrop) * tailStep * i];
  }
  toe(l: number): V3 {
    const i = (B.legs + l * 4 + 3) * 3;
    return [this.at[i]!, this.at[i + 1]!, this.at[i + 2]!];
  }
  /** Standing still. */
  rest(o: Stance = new Float32Array(STANCE)): Stance {
    o.fill(0);
    o[S.eye] = 0.74;
    for (let l = 0; l < 4; l++) {
      const [x, y, z] = this.toe(l);
      o.set([x, y, z, this.foot[l]!, 0], S.legs + l * LEG);
    }
    return o;
  }
  /** Where a bone sits in a stance that was solved last; for tests and for things that hang on it. */
  joint(b: number): V3 {
    return [this.pos[b * 3]!, this.pos[b * 3 + 1]!, this.pos[b * 3 + 2]!];
  }
  /** Direction of an axis of a bone (0 = right, 1 = up, 2 = back) in the stance that was solved last. */
  axis(b: number, a: number): V3 {
    const r = this.rot[b]!;
    return [r[a]!, r[3 + a]!, r[6 + a]!];
  }
  private hangOn(b: number, parent: number): void {
    const [r, p, a] = [this.rot[parent]!, this.pos, this.at];
    const [x, y, z] = [a[b * 3]! - a[parent * 3]!, a[b * 3 + 1]! - a[parent * 3 + 1]!, a[b * 3 + 2]! - a[parent * 3 + 2]!];
    for (let i = 0; i < 3; i++) p[b * 3 + i] = p[parent * 3 + i]! + r[i * 3]! * x + r[i * 3 + 1]! * y + r[i * 3 + 2]! * z;
  }

  /** Writes BONES matrices, three rows of four numbers each. */
  solve(s: Stance, out: Float32Array, from = 0): void {
    const { rot, pos, at, t } = this;
    const [a, b, frame, front] = [t[0]!, t[1]!, t[2]!, t[3]!];
    mul(ry(a, s[S.yaw]!), rz(b, s[S.roll]!), frame);
    pos[0] = at[0]! + s[S.x]!;
    pos[1] = at[1]! + s[S.y]!;
    pos[2] = at[2]! + s[S.z]!;
    mul(frame, rx(a, s[S.rump]!), rot[B.rump]!);
    mul(frame, mul(ry(a, s[S.bend]! / 2), rx(b, (s[S.rump]! + s[S.chest]!) / 2), t[4]!), rot[B.loin]!);
    mul(frame, ry(a, s[S.bend]!), front);
    mul(front, rx(a, s[S.chest]!), rot[B.chest]!);
    mul(front, mul(ry(a, s[S.neckYaw]!), rx(b, s[S.neck]!), t[4]!), rot[B.neck]!);
    mul(mul(front, ry(a, s[S.neckYaw]! + s[S.headYaw]!), t[4]!), mul(rx(a, s[S.head]!), rz(b, s[S.headRoll]!), t[5]!), rot[B.head]!);
    mul(rot[B.head]!, rx(a, -s[S.jaw]!), rot[B.jaw]!);
    // Ears turn outwards and back.
    for (const [e, q, side] of [[B.earL, S.earL, -1], [B.earR, S.earR, 1]] as const) mul(rot[B.head]!, mul(rz(a, -side * s[q]! * 0.8), rx(b, s[q]! * 0.7), t[4]!), rot[e]!);
    this.hangOn(B.loin, B.rump);
    this.hangOn(B.chest, B.loin);
    this.hangOn(B.neck, B.chest);
    this.hangOn(B.head, B.neck);
    this.hangOn(B.jaw, B.head);
    this.hangOn(B.earL, B.head);
    this.hangOn(B.earR, B.head);
    for (let i = 0; i < 5; i++) {
      mul(frame, mul(ry(a, s[S.tailYaw]! + s[S.tailBend]! * i), rx(b, s[S.tail]! + s[S.curl]! * i), t[4]!), rot[B.tail + i]!);
      this.hangOn(B.tail + i, i ? B.tail + i - 1 : B.rump);
    }
    for (let l = 0; l < 4; l++) this.leg(l, s, l < 2 ? front : frame);
    for (let q = 0, o = from; q < BONES; q++, o += 12) {
      const r = rot[q]!;
      const [x, y, z] = [at[q * 3]!, at[q * 3 + 1]!, at[q * 3 + 2]!];
      for (let i = 0; i < 3; i++) {
        const [u, v, w] = [r[i * 3]!, r[i * 3 + 1]!, r[i * 3 + 2]!];
        out[o + i * 4] = u;
        out[o + i * 4 + 1] = v;
        out[o + i * 4 + 2] = w;
        out[o + i * 4 + 3] = pos[q * 3 + i]! - u * x - v * y - w * z;
      }
    }
  }
  /** From the toes up: the foot has its slope, knee and elbow go where the lengths leave them. */
  private leg(l: number, s: Stance, frame: M3): void {
    const { rot, pos, at, t } = this;
    const k = S.legs + l * LEG;
    const [u, w, c, d] = [B.legs + l * 4, B.legs + l * 4 + 1, B.legs + l * 4 + 2, B.legs + l * 4 + 3];
    this.hangOn(u, l < 2 ? B.chest : B.rump);
    const foot = mul(frame, rx(t[4]!, s[k + 3]! - this.foot[l]!), rot[c]!);
    const g = (i: number) => {
      const [x, y, z] = [at[c * 3]! - at[d * 3]!, at[c * 3 + 1]! - at[d * 3 + 1]!, at[c * 3 + 2]! - at[d * 3 + 2]!];
      return foot[i * 3]! * x + foot[i * 3 + 1]! * y + foot[i * 3 + 2]! * z;
    };
    const { u: a, l: b, ub, lb } = this.len[l]!;
    let [dx, dy, dz] = [s[k]! + g(0) - pos[u * 3]!, s[k + 1]! + g(1) - pos[u * 3 + 1]!, s[k + 2]! + g(2) - pos[u * 3 + 2]!];
    let r = Math.hypot(dx, dy, dz) || 1e-6;
    (dx /= r), (dy /= r), (dz /= r);
    r = Math.min((a + b) * 0.997, Math.max(Math.abs(a - b) * 1.05 + 1e-4, r));
    // The knee bends in the plane that holds the leg and the animal's own right-angled sideways.
    let [sx, sy, sz] = [frame[0]!, frame[3]!, frame[6]!];
    const along = sx * dx + sy * dy + sz * dz;
    (sx -= dx * along), (sy -= dy * along), (sz -= dz * along);
    const sl = Math.hypot(sx, sy, sz) || 1;
    (sx /= sl), (sy /= sl), (sz /= sl);
    const [fx, fy, fz] = [sy * dz - sz * dy, sz * dx - sx * dz, sx * dy - sy * dx];
    const open = Math.acos(Math.min(1, Math.max(-1, (a * a + r * r - b * b) / (2 * a * r)))) * (l < 2 ? -1 : 1);
    const [co, si] = [Math.cos(open), Math.sin(open)];
    const [ux, uy, uz] = [dx * co + fx * si, dy * co + fy * si, dz * co + fz * si];
    const [lx, ly, lz] = [(dx * r - ux * a) / b, (dy * r - uy * a) / b, (dz * r - uz * a) / b];
    turn(rot[u]!, sx, sy, sz, ux, uy, uz, ub);
    turn(rot[w]!, sx, sy, sz, lx, ly, lz, lb);
    this.hangOn(w, u);
    pos[c * 3] = pos[w * 3]! + lx * b;
    pos[c * 3 + 1] = pos[w * 3 + 1]! + ly * b;
    pos[c * 3 + 2] = pos[w * 3 + 2]! + lz * b;
    for (let i = 0; i < 3; i++) pos[d * 3 + i] = pos[c * 3 + i]! - g(i);
    mul(frame, rx(t[5]!, s[k + 4]!), rot[d]!);
  }
}
/** The turn that takes the resting direction `q` (in the y-z plane) to `v` and the x axis to `s`. */
function turn(o: M3, sx: number, sy: number, sz: number, vx: number, vy: number, vz: number, q: V3): void {
  // Third axes: s × v, and x × q.
  const [cx, cy, cz] = [sy * vz - sz * vy, sz * vx - sx * vz, sx * vy - sy * vx];
  const [, qy, qz] = q;
  set(o, sx, vx * qy - cx * qz, vx * qz + cx * qy, sy, vy * qy - cy * qz, vy * qz + cy * qy, sz, vz * qy - cz * qz, vz * qz + cz * qy);
}

/** Mixes two stances, 0 = a, 1 = b. */
export function mix(a: Stance, b: Stance, t: number, o: Stance): Stance {
  for (let i = 0; i < STANCE; i++) o[i] = a[i]! + (b[i]! - a[i]!) * t;
  return o;
}
