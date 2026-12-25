import * as THREE from 'three';
import { BONES, newPose, poseOf, type Pose } from '../../game/models/human';

/** What people do in and around the shops. Players use `otur` and `yudum` through `seatPose`. All poses keep the feet on the floor the figure stands on. */
const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<(typeof BONES)[number], number>;
const [va, vb, vc, vd, ve] = Array.from({ length: 5 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ');
const UPPER = 0.2845, FORE = 0.336;
/** Puts a hand (-1 left, 1 right) at a point of the resting body; ex, ey, ez is where the elbow points. */
function hand(p: Pose, m: -1 | 1, x: number, y: number, z: number, ex: number = m, ey = -0.8, ez = 0.25): void {
  const s = va.set(m * 0.185, 1.415, 0.01), d = vb.set(x, y, z).sub(s), l = Math.min(UPPER + FORE - 0.004, Math.max(0.14, d.length())); d.normalize();
  const c = (UPPER * UPPER + l * l - FORE * FORE) / (2 * UPPER * l), pole = vc.set(ex, ey, ez); pole.addScaledVector(d, -pole.dot(d)).normalize();
  const up = vd.copy(d).multiplyScalar(c).addScaledVector(pole, Math.sqrt(Math.max(0, 1 - c * c))), fore = ve.copy(d).multiplyScalar(l).addScaledVector(up, -UPPER).normalize();
  qa.setFromUnitVectors(vc.set(m * 0.05, -0.28, 0.005).normalize(), up); fore.applyQuaternion(qb.copy(qa).invert()); qb.setFromUnitVectors(vc.set(m * 0.027, -0.335, -0.015).normalize(), fore);
  const put = (b: number, q: THREE.Quaternion) => { eu.setFromQuaternion(q, 'YXZ'); p.r[b * 3] = eu.x; p.r[b * 3 + 1] = eu.y; p.r[b * 3 + 2] = eu.z; }; put(m < 0 ? B.armL : B.armR, qa); put(m < 0 ? B.foreL : B.foreR, qb);
}
const turn = (p: Pose, b: number, x: number, y = 0, z = 0) => { p.r[b * 3] = x; p.r[b * 3 + 1] = y; p.r[b * 3 + 2] = z; };
const bump = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** 0..1..0: up between a and b, down between c and d. */
const visit = (t: number, a: number, b: number, c: number, d: number) => bump(t, a, b) - bump(t, c, d);
const wave = (t: number, s: number, o = 0) => Math.sin((t / s) * Math.PI * 2 + o);

/** Hip height over the floor for a chair (0.45 m) and a bar stool (0.76 m). */
function sit(p: Pose, t: number, tall: boolean, lean = -0.05): void {
  p.r.fill(0); turn(p, B.torso, lean + wave(t, 4.2) * 0.01, wave(t, 11) * 0.03); turn(p, B.head, 0.02 - lean * 0.5, wave(t, 13, 1) * 0.12); p.hip[0] = p.hip[2] = 0; p.hip[1] = tall ? -0.06 : -0.37;
  if (tall) { turn(p, B.legL, 1.22, 0.14); turn(p, B.legR, 1.3, -0.12); turn(p, B.shinL, -1.0); turn(p, B.shinR, -1.32); turn(p, B.footL, -0.2); turn(p, B.footR, 0); }
  else { turn(p, B.legL, 1.5, 0.16); turn(p, B.legR, 1.5, -0.13); turn(p, B.shinL, -1.42); turn(p, B.shinR, -1.6); turn(p, B.footL, -0.08); turn(p, B.footR, 0.1); }
  hand(p, -1, -0.12, 1.0, -0.27); hand(p, 1, 0.12, 1.0, -0.25);
}
const stand = (p: Pose, t: number) => void poseOf('dur', t, p);
/** Share of the way of the cup to the mouth, for a round of `n` seconds. */
export const sip = (t: number, n = 15) => { const u = (((t / n) % 1) + 1) % 1; return visit(u, 0.3, 0.38, 0.47, 0.56); };
function drink(p: Pose, k: number): void { hand(p, 1, 0.14 - k * 0.09, 1.14 + k * 0.36, -0.36 + k * 0.17); p.r[B.head * 3] = 0.02 + k * 0.12; p.r[B.head * 3 + 1]! *= 1 - k; }

export type Act = 'dur' | 'yuru' | 'otur' | 'kahve' | 'telefon' | 'anlat' | 'dinle' | 'gul' | 'uyu' | 'raf' | 'kapi' | 'pazu' | 'kollar' | 'goster' | 'omuz' | 'ciddi' | 'hizmet';
/** Which acts are done sitting. */
export const SITS = new Set<Act>(['otur', 'kahve', 'telefon', 'anlat', 'dinle', 'gul', 'uyu']);
export interface Moment { act: Act; /** Seconds since the act began, same on all screens. */ t: number; /** Phase of the steps, radians, and speed. */ phase: number; speed: number; seated: boolean; tall: boolean }

export function pose(m: Moment, p: Pose): Pose {
  const { t } = m;
  if (m.act === 'yuru') { poseOf('yuru', m.phase, p, 0, 0.62 + m.speed * 0.19); return p; }
  if (m.seated) sit(p, t, m.tall, m.act === 'telefon' ? -0.16 : m.act === 'uyu' ? 0.12 : m.act === 'gul' ? 0.02 : -0.06); else stand(p, t);
  switch (m.act) {
    case 'kahve': drink(p, sip(t)); break;
    case 'telefon': hand(p, -1, -0.02, 1.16, -0.3); hand(p, 1, 0.05 + wave(t, 1.7) * 0.012, 1.17 + Math.max(0, wave(t, 2.3)) * 0.02, -0.29); turn(p, B.head, -0.36, wave(t, 17) * 0.06); break;
    case 'anlat': { const g = Math.max(0, wave(t, 2.6)), h = Math.max(0, wave(t, 3.7, 1)); hand(p, 1, 0.26 + 0.05 * wave(t, 1.9), 1.13 + g * 0.2, -0.33); hand(p, -1, -0.2, 1.05 + h * 0.18, -0.29); turn(p, B.head, 0.02 + wave(t, 1.3) * 0.045, wave(t, 5.2) * 0.1); break; }
    case 'dinle': turn(p, B.head, 0.02 + Math.max(0, wave(t, 6)) * Math.max(0, wave(t, 0.9)) * 0.09, wave(t, 9) * 0.05); break;
    case 'gul': { const h = Math.abs(wave(t, 0.62)); turn(p, B.torso, (m.seated ? 0.06 : -0.02) - h * 0.05); turn(p, B.head, 0.2 + h * 0.06, wave(t, 3) * 0.08); if (m.seated) hand(p, 1, 0.1, 1.1 + (wave(t, 1.24) > 0.7 ? 0.03 : 0), -0.34); break; }
    case 'uyu': { const b = wave(t, 4.6); turn(p, B.torso, 0.13 + b * 0.022, 0, 0.09); turn(p, B.head, 0.2 + b * 0.03, 0.22, 0.52 + b * 0.02); hand(p, -1, -0.07, 1.06 + b * 0.008, -0.22); hand(p, 1, 0.09, 1.04 + b * 0.008, -0.23); turn(p, B.legL, 1.38, 0.24); turn(p, B.shinL, -0.95); break; }
    case 'raf': { const u = (t / 5) % 1, k = visit(u, 0.1, 0.3, 0.6, 0.85), side = Math.floor(t / 5) % 2 ? 1 : -1; turn(p, B.torso, -0.04, side * 0.06); hand(p, 1, 0.16 + side * 0.08, 1.15 + k * 0.42, -0.36 - k * 0.12); hand(p, -1, -0.14 + side * 0.08, 1.2 + (1 - k) * 0.28, -0.42); turn(p, B.head, 0.02 + k * 0.16, side * 0.12); break; }
    case 'kapi': { hand(p, -1, -0.18, 1.02, -0.05, -1, 0, 0.5); turn(p, B.head, 0.02, wave(t, 9) * 0.7); break; }
    case 'pazu': { const u = t % 7, k = visit(u / 7, 0.03, 0.12, 0.82, 0.93), q = 1 + Math.max(0, wave(t, 0.8)) * 0.05; if (k > 0.02) for (const s of [-1, 1] as const) hand(p, s, s * (0.25 + k * 0.02), 0.95 + k * 0.68 * q, -0.13, s, 0.1 - k * 0.3, 0.1); turn(p, B.torso, 0.05 * k); turn(p, B.head, 0.03, Math.sign(wave(t, 14)) * 0.55 * k); break; }
    case 'kollar': hand(p, -1, 0.13, 1.225, -0.165, -1, -0.9, -0.2); hand(p, 1, -0.12, 1.185, -0.185, 1, -0.9, -0.2); break;
    case 'goster': { const k = 0.9 + 0.1 * wave(t, 1.2); hand(p, 1, 0.05, 1.12 * k + 0.02, -0.55, 1, -0.7, 0.3); hand(p, -1, -0.18, 1.02, -0.05, -1, 0, 0.5); turn(p, B.torso, -0.08); turn(p, B.head, -0.18, wave(t, 5) * 0.35); break; }
    case 'omuz': hand(p, -1, -0.68, 1.43, 0.06, -0.4, -0.5, 0.9); hand(p, 1, -0.04, 1.25, -0.28, 0.9, -0.6, -0.1); turn(p, B.torso, 0, 0.04, 0.03); turn(p, B.head, 0.03, 0.05); break;
    case 'ciddi': hand(p, -1, -0.26, 0.86, -0.05); hand(p, 1, 0.26, 0.86, -0.05); turn(p, B.head, 0.04, 0, 0.03); break;
    case 'hizmet': hand(p, 1, 0.16 + 0.07 * wave(t, 3), 1.1 + 0.06 * Math.max(0, wave(t, 2)), -0.38); hand(p, -1, -0.16, 1.08 + 0.04 * wave(t, 3), -0.35); turn(p, B.head, -0.14, wave(t, 7) * 0.12); break;
    default: break;
  }
  return p;
}
/** Reactions that lie over whatever somebody is doing; `k` 0..1 fades them. */
export function greet(p: Pose, t: number, k: number): void { const q = GREET; q.r.set(p.r); hand(q, 1, 0.3 + 0.05 * wave(t, 0.55), 1.62, -0.2, 1, -0.6, 0.1); for (const b of [B.armR, B.foreR]) for (let i = 0; i < 3; i++) p.r[b * 3 + i] = p.r[b * 3 + i]! + (q.r[b * 3 + i]! - p.r[b * 3 + i]!) * k; }
export function shout(p: Pose, t: number, k: number): void { const q = GREET; q.r.set(p.r); hand(q, 1, 0.2, 1.45 + 0.1 * wave(t, 0.4), -0.42); hand(q, -1, -0.24, 1.4 + 0.1 * wave(t, 0.4, 1), -0.38); turn(q, B.head, 0.14 + 0.04 * wave(t, 0.3)); for (let i = B.head * 3; i < (B.foreR + 1) * 3; i++) p.r[i] = p.r[i]! + (q.r[i]! - p.r[i]!) * k; }
const GREET = newPose();
/** Turns the head (and a little the trunk) towards something at `yaw` (relative to the body) and `pitch`. */
export function look(p: Pose, yaw: number, pitch: number, k: number): void { const y = Math.max(-1.25, Math.min(1.25, yaw)); p.r[B.torso * 3 + 1] = p.r[B.torso * 3 + 1]! + y * 0.25 * k; const h = B.head * 3; p.r[h + 1] = p.r[h + 1]! * (1 - k) + y * 0.75 * k; p.r[h] = p.r[h]! * (1 - k) + pitch * k; }
/** Nodding while talking. */
export function talk(p: Pose, t: number, k: number): void { const h = B.head * 3; p.r[h] = p.r[h]! + (0.05 * wave(t, 0.42) + 0.03 * wave(t, 0.27)) * k; }

/** For players on a chair or stool: `seconds` runs on, `cup` 0..1 is how far the cup is raised (see `sip`). */
export function seatPose(p: Pose, seconds: number, cupUp: number, tall = false): Pose { sit(p, seconds, tall); if (cupUp > 0) drink(p, cupUp); else hand(p, 1, 0.14, 1.13, -0.34); return p; }
