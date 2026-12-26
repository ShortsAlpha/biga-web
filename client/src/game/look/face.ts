import { COLOURS, SAKAL, type LookData } from '@shared/look';
import type { Traits } from '../models/body/figure';
import { paintEye, paintFace, type FaceLook } from '../models/body/face';
import { blend, complexion, warp, type Brush } from '../models/body/paint';

/** The faces to choose from: how they are built, as differences to the common one, and how brows and lips lie on them. */
interface Face { traits: Traits; brows: FaceLook['brows']; full: number; age: number }
const FACES: Face[] = [
  { traits: { cheek: 0.1 }, brows: { arch: 0.0042, thick: 1, tilt: 0, gap: 0.0125 }, full: 1.05, age: 0.25 },
  { traits: { jaw: 1.3, chin: 1.1, brow: 1, cheek: 0.1, eye: -0.5 }, brows: { arch: 0.002, thick: 1.4, tilt: 0.0012, gap: 0.0112 }, full: 0.85, age: 0.35 },
  { traits: { jaw: -0.4, cheek: -0.35, nose: 0.6, chin: 0.7, eye: 0.15 }, brows: { arch: 0.0066, thick: 0.8, tilt: 0, gap: 0.0135 }, full: 0.85, age: 0.3 },
  { traits: { jaw: 1.1, cheek: 1.4, nose: -0.4, wide: 0.6, chin: -0.6, eye: -0.1, lip: 0.4 }, brows: { arch: 0.0052, thick: 1.1, tilt: 0.001, gap: 0.0145 }, full: 1.2, age: 0.25 },
  { traits: { nose: 1, hump: 1.4, wide: 0.4, brow: 0.6, cheek: -0.4, eye: -0.4 }, brows: { arch: 0.0036, thick: 1.6, tilt: -0.0006, gap: 0.0088 }, full: 0.9, age: 0.45 },
  { traits: { nose: -0.6, jaw: -0.35, lip: 0.7, brow: -0.4, cheek: 0.35, eye: 0.65 }, brows: { arch: 0.0044, thick: 0.95, tilt: 0.0006, gap: 0.0128 }, full: 1.25, age: 0 },
  { traits: { nose: 0.7, wide: 1, lip: -0.9, cheek: -0.6, jaw: 0.3, brow: 0.5, eye: -0.8 }, brows: { arch: 0.0026, thick: 1.25, tilt: -0.0022, gap: 0.0115 }, full: 0.7, age: 1 },
  { traits: { nose: -0.6, wide: 0.4, cheek: 0.6, jaw: -0.1, eye: 0.4 }, brows: { arch: 0.0056, thick: 0.85, tilt: 0, gap: 0.0135 }, full: 1, age: 0.05 },
];
export const traitsOf = (l: LookData): Traits => FACES[l.yuz]!.traits;
/** Hair turns grey before the face is old. */
const ageOf = (l: LookData): number => Math.min(1, FACES[l.yuz]!.age + (l.sacRenk >= 8 && l.sacRenk <= 10 ? 0.35 : 0));
/** Eyes: mostly brown, lighter with fair hair or very light skin. */
const irisOf = (l: LookData): string => (l.sacRenk === 6 || l.sacRenk === 7 ? '#5b7f62' : l.sacRenk === 5 ? '#5f7f94' : l.ten < 2 && (l.yuz === 2 || l.yuz === 7) ? '#6d6a3a' : l.ten < 4 ? '#5a3417' : '#321a0c');

/** Draws his face on 512 pixels a side, in true colours. */
export function drawFace(b: Brush, l: LookData): void {
  const f = FACES[l.yuz]!;
  const woman = l.figur === 1;
  const skin = COLOURS.ten[l.ten]!;
  const c = complexion(skin, COLOURS.sac[l.sacRenk]!, woman);
  b.col.fillStyle = skin;
  b.col.fillRect(0, 0, 512, 512);
  b.weave({ x: 0, y: 0, w: 512, h: 512 }, 0.9, 0.03, 0.05, 'deri');
  const age = ageOf(l);
  paintFace(b, {
    ...c, woman, age, full: f.full, brows: f.brows,
    stubble: woman ? 0 : l.sakal === SAKAL.kirli ? 1 : age < 0.1 ? 0.06 : l.sakal >= SAKAL.keci ? 0.5 : 0.34,
    ...(l.yuz === 7 ? { freckles: blend(skin, '#7a3414', 0.6) } : {}),
  }, warp);
}
export const drawEye = (b: Brush, l: LookData, size: number): void => {
  const iris = irisOf(l);
  paintEye(b, size, '#d3cac0', iris, blend(iris, '#080403', 0.78), blend(COLOURS.ten[l.ten]!, '#1c0a06', 0.8));
};
