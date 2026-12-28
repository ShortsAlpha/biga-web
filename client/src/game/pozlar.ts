import { B, TAU, fold, hand, stand, turn } from './npc/poses';
import type { Pose } from './models/human';

/** What a player's own figure does for a picture or a greeting. Standing people only; the feet stay on the ground. */
export const POSES = {
  selam: 'El salla', zafer: 'Oley', goster: 'Şuna bak', kollar: 'Kollar bağlı', bel: 'Eller belde',
} as const;
export type PoseName = keyof typeof POSES;
export const isPose = (v: unknown): v is PoseName => typeof v === 'string' && v in POSES;

/** Writes the pose; `t` in seconds. */
export function strike(p: Pose, name: PoseName, t: number): Pose {
  const w = ((t / 9) % 1) * TAU;
  stand(p, w);
  if (name === 'selam') {
    hand(p, 1, 0.34 + 0.09 * Math.sin(t * 7), 1.68, -0.16, 1, -0.6, 0.1);
    turn(p, B.head, 0.05, 0.04, -0.06);
  } else if (name === 'zafer') {
    const up = 0.02 * Math.sin(t * 5);
    hand(p, 1, 0.36, 1.86 + up, -0.05, 1, -0.3, 0.2);
    hand(p, -1, -0.36, 1.86 + up, -0.05, -1, -0.3, 0.2);
    turn(p, B.head, 0.14);
    turn(p, B.legL, 0.02, 0.12, -0.1);
    turn(p, B.legR, 0.02, -0.12, 0.1);
  } else if (name === 'goster') {
    // "Look at that": the arm out to the side, the face still in the picture.
    hand(p, 1, 0.74, 1.47 + 0.01 * Math.sin(w * 3), -0.12, 0.4, -1, 0.2);
    hand(p, -1, -0.18, 1.02, -0.06, -1, 0, 0.5);
    turn(p, B.torso, 0, -0.12, 0.03);
    turn(p, B.head, 0.03, 0.1, -0.05);
  } else if (name === 'kollar') fold(p);
  else (hand(p, -1, -0.18, 1.02, -0.06, -1, 0, 0.5), hand(p, 1, 0.18, 1.02, -0.06, 1, 0, 0.5));
  return p;
}
