import type { HeadSpec } from './head';

/** Measurements of the two friends' heads, by id. */
export const HEADS: Record<string, HeadSpec> = {
  sahip: {
    w: 79.5, jaw: 62, jawY: -73, chinY: -120, chinW: 28, chinF: 77, cheek: 1, brow: 2.6, full: 1,
    nose: { tipY: -44.5, tipF: 113.5, tipR: 11.6, w: 34.5, bridge: 13.5, top: 5, hump: 1.6 }, mouth: { y: -76, w: 47, f: 91, up: 6.2, low: 9.8, corner: 1.2 },
    eye: { x: 31.8, open: 3.3, low: 3.1, tilt: 0.2, hood: 2 }, ear: { y: -27, h: 62, out: 14 }, skin: '#d9a98c', blush: '#c9705c', lip: '#b8685f', iris: '#4c3020',
    brows: { color: '#46322a', pts: [[9.5, 10.2, 4.2], [18, 13.4, 4.8], [30, 17, 4.4], [42, 16.4, 3.1], [53, 10.4, 1.4]], n: 780 }, beard: { color: '#4a342a', stache: 0, chin: 0, shadow: 0.34 }, moles: [[-37, -26, 0.8], [44, -52, 0.7], [-20, -61, 0.6], [30, -90, 0.7]],
    hair: { color: '#38251a', light: '#7c5840', line: [[0, 65], [0.42, 62], [0.8, 47], [1.02, 18], [1.3, 6], [1.6, 12], [1.95, -12], [2.4, -58], [3.15, -66]], side: 6, top: 19, curl: 0, fade: 16, kind: 'dalgali', seed: 41 },
  },
  dost: {
    w: 83, jaw: 69.5, jawY: -75, chinY: -116, chinW: 31, chinF: 76, cheek: 0.5, brow: 3, full: 3,
    nose: { tipY: -30.5, tipF: 107, tipR: 10.4, w: 35, bridge: 14.5, top: 4, hump: 0.2 }, mouth: { y: -63.5, w: 55, f: 90.5, up: 6, low: 9.4, corner: -0.8 },
    eye: { x: 33.2, open: 3.2, low: 2.9, tilt: 0.7, hood: 2.8 }, ear: { y: -29, h: 60, out: 13 }, skin: '#cd9b7a', blush: '#b9694f', lip: '#a9655a', iris: '#3a2415',
    brows: { color: '#17110e', pts: [[10.5, 10.5, 3], [22, 13.4, 3.6], [35, 16, 3.6], [47, 13.8, 2.7], [57, 7.6, 1.2]], n: 720 }, beard: { color: '#1d1512', stache: 1, chin: 1, shadow: 0.62 }, moles: [[40, -42, 0.6]],
    hair: { color: '#15100d', light: '#40312a', line: [[0, 59], [0.3, 56], [0.62, 55], [0.84, 47], [1.02, 37], [1.35, 33], [1.7, 32], [2.2, 8], [2.6, -20], [3.15, -28]], side: 0.8, top: 9, curl: 15, fade: 30, kind: 'kivircik', seed: 77 },
  },
};
