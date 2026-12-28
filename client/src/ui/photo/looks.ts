/**
 * Looks of a picture. Each is a list of the browser's own colour filters: the preview wears them as a style, and the finished
 * picture gets the same numbers here, because Safari cannot draw with filters.
 */
export type Step = ['sepia' | 'saturate' | 'contrast' | 'brightness', number];
export type LookId = 'dogal' | 'altin' | 'aksam' | 'kart';
export interface PhotoLook { id: LookId; name: string; /** Time of day it brings along; none keeps the one there is. */ hour?: number; steps: readonly Step[]; paper?: boolean; /** Darker corners, 0..1. */ corners?: number }
export const LOOKS: readonly PhotoLook[] = [
  { id: 'dogal', name: 'Doğal', steps: [] },
  { id: 'altin', name: 'Altın saat', hour: 18.5, steps: [['sepia', 0.3], ['saturate', 1.45], ['brightness', 1.24], ['contrast', 1.05]], corners: 0.14 },
  { id: 'aksam', name: 'Akşam', hour: 19.9, steps: [['saturate', 1.15], ['brightness', 1.2]], corners: 0.2 },
  { id: 'kart', name: 'Eski kartpostal', steps: [['sepia', 0.62], ['saturate', 0.86], ['contrast', 0.88], ['brightness', 1.08]], corners: 0.26, paper: true },
];
export const lookOfPhoto = (id: LookId): PhotoLook => LOOKS.find((l) => l.id === id)!;
export const PAPER = '#f3e9d2';
export const styleOf = (l: PhotoLook): string => l.steps.map(([n, v]) => `${n}(${v})`).join(' ') || 'none';

/** Three rows of red, green, blue and a constant; colours from 0 to 1. Numbers of the filter standard. */
export type Matrix = readonly number[];
const SAME: Matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export function matrixOf([name, v]: Step): Matrix {
  if (name === 'brightness') return [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0];
  if (name === 'contrast') return [v, 0, 0, 0.5 - v / 2, 0, v, 0, 0.5 - v / 2, 0, 0, v, 0.5 - v / 2];
  if (name === 'saturate') return [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0, 0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0, 0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v, 0];
  const k = 1 - Math.min(1, v);
  return [0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0, 0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0, 0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0];
}
/** One after the other as a single step. */
export function together(steps: readonly Step[]): Matrix {
  let m = SAME;
  for (const s of steps) {
    const a = matrixOf(s);
    m = Array.from({ length: 12 }, (_, i) => {
      const [r, c] = [(i >> 2) * 4, i % 4];
      return a[r]! * m[c]! + a[r + 1]! * m[4 + c]! + a[r + 2]! * m[8 + c]! + (c === 3 ? a[r + 3]! : 0);
    });
  }
  return m;
}
/** Colours the pixels of a picture in place (red, green, blue, cover). */
export function grade(px: Uint8ClampedArray, steps: readonly Step[]): void {
  if (!steps.length) return;
  const [a, b, c, d, e, f, g, h, i, j, k, l] = together(steps) as [number, number, number, number, number, number, number, number, number, number, number, number];
  const [u, v, w] = [d * 255, h * 255, l * 255];
  for (let q = 0; q < px.length; q += 4) {
    const [x, y, z] = [px[q]!, px[q + 1]!, px[q + 2]!];
    px[q] = a * x + b * y + c * z + u;
    px[q + 1] = e * x + f * y + g * z + v;
    px[q + 2] = i * x + j * y + k * z + w;
  }
}
