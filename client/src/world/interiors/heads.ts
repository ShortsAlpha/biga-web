import type { HeadSpec } from './head';

/** Measurements of the two friends' heads, by id. */
export const HEADS: Record<string, HeadSpec> = {
  sahip: {
    brink: 10, w: 77, jaw: 55, jawY: -74, chinY: -124, chinW: 22, chinF: 77, cheek: 1.5, brow: 3.4, full: 1,
    nose: { tipY: -44.5, tipF: 113, tipR: 12.4, w: 35.5, bridge: 14.5, top: 5, hump: 1.5 }, mouth: { y: -76, w: 47, f: 91, up: 6.2, low: 11.4, corner: 1 },
    eye: { x: 31.8, open: 2.7, low: 2.6, tilt: 0.7, hood: 3, deep: 2.4 }, ear: { y: -27, h: 62, out: 14 }, skin: '#deaa8f', blush: '#d46f5b', lip: '#b9635a', iris: '#4c3020',
    brows: { color: '#4e382c', pts: [[9.5, 7.8, 4.6], [19, 10.8, 5.2], [31, 14.6, 4.8], [43, 16.4, 3.5], [54, 13.2, 1.6]], n: 900 }, beard: { color: '#4a342a', stache: 0, chin: 0, shadow: 0.22 }, moles: [[-37, -26, 0.8], [44, -52, 0.7], [-20, -61, 0.6], [30, -90, 0.7]],
    hair: { color: '#4d3426', light: '#9c7557', line: [[0, 63], [0.42, 60], [0.8, 46], [1.02, 20], [1.3, 9], [1.6, 13], [1.95, -10], [2.4, -52], [3.15, -60]], side: 1.2, top: 8, curl: 0, fade: 14, kind: 'dalgali', seed: 41 },
  },
  dost: {
    brink: 4, w: 83, jaw: 68, jawY: -75, chinY: -116, chinW: 31, chinF: 76, cheek: 0.5, brow: 3, full: 3,
    nose: { tipY: -30.5, tipF: 107, tipR: 10.4, w: 35, bridge: 14.5, top: 4, hump: 0.2 }, mouth: { y: -63.5, w: 55, f: 90.5, up: 6, low: 9.4, corner: -0.8 },
    eye: { x: 33.2, open: 3.2, low: 2.9, tilt: 0.7, hood: 2.8, deep: 1.2 }, ear: { y: -29, h: 60, out: 13 }, skin: '#d6a384', blush: '#c4705a', lip: '#a9655a', iris: '#3a2415',
    brows: { color: '#17110e', pts: [[10.5, 10.5, 3], [22, 13.4, 3.6], [35, 16, 3.6], [47, 13.8, 2.7], [57, 7.6, 1.2]], n: 720 }, beard: { color: '#1d1512', stache: 1, chin: 1, shadow: 0.55 }, moles: [[40, -42, 0.6]],
    hair: { color: '#15100d', light: '#4a3b33', line: [[0, 62], [0.3, 57], [0.6, 54], [0.84, 47], [1.02, 37], [1.35, 33], [1.7, 32], [2.2, 8], [2.6, -20], [3.15, -28]], side: 0.6, top: 4.5, curl: 7, fade: 30, kind: 'kivircik', seed: 77 },
  },
};
