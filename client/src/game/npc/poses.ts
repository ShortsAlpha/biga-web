import * as THREE from 'three';
import { BONES, applyPose, newPose, poseOf, skeleton, type Pose } from '../models/human';

/** What people of a place do with their bodies. Built on the shared body; hands are put where they belong by a two-bone solver. */
export const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<(typeof BONES)[number], number>;
export const TAU = Math.PI * 2;
/** Chairs of the houses, stools and benches are all about this high. */
export const SEAT = 0.45;
const SIT = -0.37;

const [va, vb, vc, vd, ve] = Array.from({ length: 5 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
const [qa, qb] = [new THREE.Quaternion(), new THREE.Quaternion()];
const eu = new THREE.Euler(0, 0, 0, 'YXZ');
const UPPER = 0.2845;
const FORE = 0.336;

/** Puts a hand (−1 left, 1 right) at a point given in the resting body; `ex, ey, ez` is where the elbow points. */
export function hand(p: Pose, m: -1 | 1, x: number, y: number, z: number, ex: number = m, ey = -0.8, ez = 0.25): void {
  const s = va.set(m * 0.185, 1.415, 0.01);
  const d = vb.set(x, y, z).sub(s);
  const l = Math.min(UPPER + FORE - 0.004, Math.max(0.14, d.length()));
  d.normalize();
  const c = (UPPER * UPPER + l * l - FORE * FORE) / (2 * UPPER * l);
  const pole = vc.set(ex, ey, ez);
  pole.addScaledVector(d, -pole.dot(d)).normalize();
  const up = vd.copy(d).multiplyScalar(c).addScaledVector(pole, Math.sqrt(Math.max(0, 1 - c * c)));
  const fore = ve.copy(d).multiplyScalar(l).addScaledVector(up, -UPPER).normalize();
  qa.setFromUnitVectors(vc.set(m * 0.05, -0.28, 0.005).normalize(), up);
  qb.copy(qa).invert();
  fore.applyQuaternion(qb);
  qb.setFromUnitVectors(vc.set(m * 0.027, -0.335, -0.015).normalize(), fore);
  const put = (b: number, q: THREE.Quaternion) => {
    eu.setFromQuaternion(q, 'YXZ');
    p.r.set([eu.x, eu.y, eu.z], b * 3);
  };
  put(m < 0 ? B.armL : B.armR, qa);
  put(m < 0 ? B.foreL : B.foreR, qb);
}
export const turn = (p: Pose, b: number, x: number, y = 0, z = 0) => p.r.set([x, y, z], b * 3);
const bump = (v: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** 0..1..0: up between a and b, down between c and d. */
const visit = (t: number, a: number, b: number, c: number, d: number) => bump(t, a, b) - bump(t, c, d);

export function stand(p: Pose, w: number): void {
  const s = Math.sin(w);
  const b = Math.sin(3 * w);
  p.r.fill(0);
  turn(p, B.hips, 0, 0, s * 0.022);
  turn(p, B.torso, b * 0.012, s * 0.03, -s * 0.024);
  turn(p, B.head, 0.02, Math.sin(w + 1) * 0.12);
  turn(p, B.legL, 0.02, 0.1, -0.04 - s * 0.022);
  turn(p, B.legR, -0.02, -0.1, 0.04 - s * 0.022);
  turn(p, B.shinL, -0.04);
  turn(p, B.shinR, -0.02);
  turn(p, B.armL, 0.03 + b * 0.012, 0, -0.07);
  turn(p, B.armR, 0.03 + b * 0.012, 0, 0.07);
  turn(p, B.foreL, 0.2);
  turn(p, B.foreR, 0.2);
  p.hip[0] = p.hip[2] = 0;
  p.hip[1] = -0.004;
}
function sit(p: Pose, w: number, lean = -0.05, apart = 0.16): void {
  p.r.fill(0);
  turn(p, B.torso, lean + Math.sin(2 * w) * 0.012, Math.sin(w) * 0.04);
  turn(p, B.head, 0.02 - lean * 0.5, Math.sin(w + 1) * 0.14);
  turn(p, B.legL, 1.5, apart);
  turn(p, B.legR, 1.5, -apart * 0.8);
  turn(p, B.shinL, -1.42);
  turn(p, B.shinR, -1.6);
  turn(p, B.footL, -0.08);
  turn(p, B.footR, 0.1);
  hand(p, -1, -0.12, 1.0, -0.27);
  hand(p, 1, 0.12, 1.0, -0.25);
  p.hip[0] = p.hip[2] = 0;
  p.hip[1] = SIT;
}
export const fold = (p: Pose) => {
  hand(p, -1, 0.13, 1.225, -0.165, -1, -0.9, -0.2);
  hand(p, 1, -0.12, 1.185, -0.185, 1, -0.9, -0.2);
};

interface Def { n: number; sec: number; pose: (p: Pose, w: number, t: number) => void }
/** `n` moments per round, `sec` seconds per round. Every wave closes after a round. */
const DEFS = {
  dur: { n: 20, sec: 9, pose: stand },
  yuru: { n: 24, sec: 1, pose: (p, w) => void poseOf('yuru', w, p) },
  kollar: { n: 16, sec: 10, pose: (p, w) => (stand(p, w), fold(p)) },
  arka: { n: 16, sec: 11, pose: (p, w) => (stand(p, w), hand(p, -1, 0.03, 0.93, 0.17, -1, 0, 0.5), hand(p, 1, -0.02, 0.96, 0.2, 1, 0, 0.5)) },
  bel: { n: 16, sec: 9, pose: (p, w) => (stand(p, w), hand(p, -1, -0.18, 1.02, -0.06, -1, 0, 0.5), hand(p, 1, 0.18, 1.02, -0.06, 1, 0, 0.5)) },
  yasla: {
    n: 16, sec: 12, pose: (p, w) => {
      stand(p, w);
      turn(p, B.hips, 0.11);
      turn(p, B.legL, 0.05, 0.08, -0.05);
      turn(p, B.legR, 0.42, -0.1, 0.03);
      turn(p, B.shinR, -1.12);
      turn(p, B.footR, 0.35);
      turn(p, B.head, -0.09, Math.sin(w) * 0.2);
      p.hip[1] = -0.012;
      fold(p);
    },
  },
  supur: {
    n: 24, sec: 1.9, pose: (p, w) => {
      stand(p, w);
      turn(p, B.torso, -0.13, Math.sin(w) * 0.24);
      turn(p, B.head, -0.22, Math.sin(w) * -0.1);
      turn(p, B.legL, 0.14, 0.12, -0.06);
      turn(p, B.shinL, -0.16);
      hand(p, 1, 0.075, 1.27, -0.27);
      hand(p, -1, 0.13, 1.02, -0.4);
    },
  },
  cay: {
    n: 32, sec: 13, pose: (p, w, t) => {
      stand(p, w);
      const k = visit(t, 0.25, 0.33, 0.42, 0.5);
      hand(p, -1, -0.02, 1.12 + k * 0.02, -0.25);
      hand(p, 1, 0.09 - k * 0.055, 1.19 + k * 0.29, -0.28 + k * 0.07);
      turn(p, B.head, 0.02 + k * 0.1, Math.sin(w + 1) * 0.12 * (1 - k));
    },
  },
  konus: {
    n: 32, sec: 5.2, pose: (p, w) => {
      stand(p, w);
      const g = Math.max(0, Math.sin(2 * w));
      hand(p, 1, 0.24 + 0.06 * Math.sin(3 * w), 1.12 + g * 0.22, -0.3);
      hand(p, -1, -0.22, 1.02 + 0.13 * Math.max(0, Math.sin(w)), -0.2);
      turn(p, B.head, 0.03 + Math.sin(4 * w) * 0.045, Math.sin(w) * 0.08);
    },
  },
  cagir: {
    n: 32, sec: 4.4, pose: (p, w, t) => {
      stand(p, w);
      const k = visit(t, 0, 0.12, 0.45, 0.58);
      hand(p, 1, 0.26 - k * 0.17, 1.05 + k * 0.45, -0.18);
      // "Gel gel": the other arm waves people closer.
      hand(p, -1, -0.27, 1.36 + 0.07 * Math.sin(4 * w), -0.34 + 0.13 * Math.sin(4 * w));
      turn(p, B.torso, 0.03, Math.sin(w) * 0.14);
      turn(p, B.head, -0.02 + k * 0.08, Math.sin(w) * 0.3);
    },
  },
  tepsi: { n: 16, sec: 8, pose: (p, w) => (stand(p, w), hand(p, -1, -0.21, 1.23, -0.27)) },
  tepsiYuru: { n: 24, sec: 1, pose: (p, w) => (poseOf('yuru', w, p), turn(p, B.torso, -0.02), hand(p, -1, -0.21, 1.23, -0.27)) },
  hizmet: {
    n: 24, sec: 6, pose: (p, w) => {
      stand(p, w);
      turn(p, B.torso, -0.1, Math.sin(w) * 0.12);
      turn(p, B.head, -0.14, Math.sin(w) * 0.1);
      hand(p, 1, 0.16 + 0.08 * Math.sin(2 * w), 1.1 + 0.07 * Math.max(0, Math.sin(3 * w)), -0.4);
      hand(p, -1, -0.16, 1.07 + 0.04 * Math.sin(2 * w), -0.36);
    },
  },
  elkaldir: {
    n: 12, sec: 0.9, pose: (p, w) => {
      stand(p, w);
      turn(p, B.torso, 0.12);
      turn(p, B.legR, -0.22, 0, 0.06);
      turn(p, B.shinR, -0.2);
      turn(p, B.legL, 0.2, 0, -0.06);
      hand(p, 1, 0.27, 1.62 + 0.03 * Math.sin(2 * w), -0.27);
      hand(p, -1, -0.24, 1.2, -0.32);
    },
  },
  // Hand in hand: the child on the left reaches up with its right hand, the grown-up lets the left one hang out a little.
  elele: { n: 24, sec: 1, pose: (p, w) => (poseOf('yuru', w, p), hand(p, 1, 0.42, 1.2 + 0.015 * Math.sin(2 * w), -0.02, 0.6, -0.6, 0.6)) },
  elDur: { n: 24, sec: 7, pose: (p, w) => (stand(p, w), turn(p, B.torso, 0, Math.sin(2 * w) * 0.2, Math.sin(w) * 0.05), turn(p, B.head, 0.12 + 0.1 * Math.sin(3 * w), Math.sin(2 * w + 1) * 0.5), hand(p, 1, 0.42, 1.2, -0.02, 0.6, -0.6, 0.6)) },
  tutar: { n: 24, sec: 1, pose: (p, w) => (poseOf('yuru', w, p), hand(p, -1, -0.31, 0.83, -0.03, -1, -0.2, 0.6)) },
  tutarDur: { n: 16, sec: 9, pose: (p, w) => (stand(p, w), hand(p, -1, -0.31, 0.83, -0.02, -1, -0.2, 0.6)) },
  // Trunk upright and hips still, or the pram would swing about.
  puset: { n: 24, sec: 1, pose: (p, w) => { poseOf('yuru', w, p); turn(p, B.hips, 0); turn(p, B.torso, -0.05); p.hip[0] = p.hip[2] = 0; p.hip[1] = -0.012; hand(p, -1, -0.17, 1.0, -0.4); hand(p, 1, 0.17, 1.0, -0.4); } },
  pusetDur: { n: 24, sec: 6, pose: (p, w) => { stand(p, w); turn(p, B.hips, 0); p.hip[1] = -0.004; turn(p, B.head, -0.2, Math.sin(w) * 0.12); hand(p, -1, -0.17, 1.0, -0.4); hand(p, 1, 0.17, 1.0, -0.4); } },
  telefon: { n: 32, sec: 12, pose: (p, w) => { stand(p, w); turn(p, B.torso, 0.01, Math.sin(w) * 0.22); turn(p, B.head, 0.03 + 0.03 * Math.sin(5 * w), Math.sin(w) * 0.22, 0.09); hand(p, 1, 0.115, 1.575, -0.045, 1, -0.7, 0.1); hand(p, -1, -0.22 - 0.05 * Math.max(0, Math.sin(3 * w)), 1.0 + 0.16 * Math.max(0, Math.sin(3 * w)), -0.17); } },
  telYuru: { n: 24, sec: 1, pose: (p, w) => (poseOf('yuru', w, p), turn(p, B.head, 0.03, 0, 0.09), hand(p, 1, 0.115, 1.575, -0.045, 1, -0.7, 0.1)) },
  // Looks at a shop window, one hand at the chin, then points at something.
  vitrin: { n: 40, sec: 14, pose: (p, w, t) => { const k = visit(t, 0.45, 0.52, 0.66, 0.74); stand(p, w); turn(p, B.torso, -0.04, Math.sin(w) * 0.08); turn(p, B.head, -0.14, Math.sin(2 * w) * 0.28, 0.05); hand(p, -1, -0.02, 1.17, -0.19, -0.6, -0.9, 0.1); hand(p, 1, 0.05 + 0.06 * k, 1.47 - 0.17 * k, -0.15 - 0.36 * k, 0.8, -0.8, 0.1); } },
  otur: { n: 16, sec: 10, pose: (p, w) => sit(p, w) },
  otCay: {
    n: 32, sec: 14, pose: (p, w, t) => {
      sit(p, w, -0.06);
      const k = visit(t, 0.3, 0.38, 0.46, 0.54);
      hand(p, 1, 0.13 - k * 0.095, 1.15 + k * 0.34, -0.37 + k * 0.16);
      turn(p, B.head, 0.02 + k * 0.1, Math.sin(w + 1) * 0.2 * (1 - k));
    },
  },
  otTavla: {
    n: 32, sec: 5.5, pose: (p, w, t) => {
      sit(p, w, -0.2);
      const shake = visit(t, 0, 0.08, 0.3, 0.38);
      const move = visit(t, 0.5, 0.6, 0.8, 0.92);
      hand(p, -1, -0.15, 1.14, -0.3);
      hand(p, 1, 0.12 - move * 0.12 + shake * 0.03 * Math.sin(12 * w), 1.14 + shake * 0.13, -0.32 - move * 0.12);
      turn(p, B.head, -0.2, Math.sin(w) * 0.05);
    },
  },
  otOkey: {
    n: 32, sec: 8, pose: (p, w, t) => {
      sit(p, w, -0.14);
      const take = visit(t, 0.35, 0.45, 0.52, 0.64);
      hand(p, -1, -0.13 + 0.03 * Math.sin(2 * w), 1.13, -0.33);
      hand(p, 1, 0.12 - take * 0.05, 1.13 + take * 0.06, -0.33 - take * 0.2);
      turn(p, B.head, -0.18 + take * 0.08, Math.sin(w) * 0.12);
    },
  },
  otAnlat: {
    n: 32, sec: 5, pose: (p, w) => {
      sit(p, w, 0.03);
      const g = Math.max(0, Math.sin(2 * w));
      hand(p, 1, 0.26 + 0.05 * Math.sin(3 * w), 1.14 + g * 0.2, -0.32);
      turn(p, B.head, 0.02 + Math.sin(4 * w) * 0.045, Math.sin(w) * 0.1);
    },
  },
  otBaston: { n: 16, sec: 12, pose: (p, w) => (sit(p, w, -0.07, 0.24), hand(p, -1, -0.02, 1.235, -0.36), hand(p, 1, 0.02, 1.26, -0.35)) },
  otGazete: { n: 16, sec: 15, pose: (p, w) => (sit(p, w, 0.05), hand(p, -1, -0.2, 1.2, -0.31), hand(p, 1, 0.2, 1.2, -0.31), turn(p, B.head, -0.2, Math.sin(w) * 0.12)) },
  boya: {
    n: 16, sec: 0.9, pose: (p, w) => {
      sit(p, w, -0.34, 0.3);
      for (const [b, k] of [[B.legL, B.shinL], [B.legR, B.shinR]] as const) {
        p.r[b * 3] = 1.93;
        p.r[k * 3] = -1.88;
      }
      p.hip[1] = -0.57;
      hand(p, -1, -0.11, 0.99, -0.4);
      hand(p, 1, 0.02 + 0.11 * Math.sin(w), 1.02, -0.44);
      turn(p, B.head, 0.1);
    },
  },
} satisfies Record<string, Def>;
export type Clip = keyof typeof DEFS;
export const CLIPS = Object.fromEntries(Object.entries(DEFS).map(([k, d]) => [k, { start: 0, n: d.n, sec: d.sec }])) as Record<Clip, { start: number; n: number; sec: number }>;
/** The same activity while talking to somebody. */
export const SPEAKING: Partial<Record<Clip, Clip>> = { telefon: 'konus', vitrin: 'konus', dur: 'konus', kollar: 'konus', arka: 'konus', bel: 'konus', yasla: 'konus', supur: 'konus', cay: 'konus', hizmet: 'konus', cagir: 'cagir', otur: 'otAnlat', otCay: 'otAnlat', otTavla: 'otAnlat', otOkey: 'otAnlat', otBaston: 'otAnlat', otGazete: 'otAnlat' };

/** One row per moment, three texels (a 3×4 matrix) per bone, as crowdMesh.ts does it. */
export function bake(): THREE.DataTexture {
  const work = baking();
  for (;;) { const r = work.next(); if (r.done) return r.value; }
}
/** The same in small steps. */
export function* baking(): Generator<void, THREE.DataTexture> {
  const width = BONES.length * 3;
  const rows = Object.values(DEFS).reduce((a, d) => a + d.n, 0);
  const data = new Float32Array(width * rows * 4);
  const { bones, skeleton: sk } = skeleton();
  const pose = newPose();
  let row = 0;
  for (const [k, d] of Object.entries(DEFS) as [Clip, Def][]) {
    yield;
    CLIPS[k].start = row;
    for (let i = 0; i < d.n; i++, row++) {
      d.pose(pose, (i / d.n) * TAU, i / d.n);
      applyPose(bones, pose);
      bones[0]!.updateMatrixWorld(true);
      sk.update();
      for (let b = 0; b < BONES.length; b++) {
        const m = sk.boneMatrices!.subarray(b * 16, b * 16 + 16);
        for (let r = 0; r < 3; r++) data.set([m[r]!, m[4 + r]!, m[8 + r]!, m[12 + r]!], (row * width + b * 3 + r) * 4);
      }
    }
  }
  sk.dispose();
  const t = new THREE.DataTexture(data, width, rows, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}
