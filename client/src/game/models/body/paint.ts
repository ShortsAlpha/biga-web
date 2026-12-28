import * as THREE from 'three';
import { resimBirak, yarisi } from '../../../telefon/bellek';
import { TEL } from '../../../telefon/butce';
import { random } from '../../math';
import { paintEye, paintFace, type FaceLook } from './face';
import type { Area } from './loft';

/**
 * What cloth, skin and hair look like close by, drawn once on canvases: a picture that brightens or darkens the colour of the
 * garment (grey 128 leaves it as it is) and the height of folds, seams and buttons, from which the normals follow. Nothing is
 * downloaded, and everybody shares it.
 */
export const WIDE = 2048;
export const HIGH = 1536;
/** Variants of a garment lie side by side: `STEP` pixels further right. */
export const STEP = { top: 320, sleeve: 160, leg: 256, face: 512 } as const;
export const AREA = {
  top: { x: 0, y: 0, w: 320, h: 512 }, sleeve: { x: 0, y: 512, w: 160, h: 512 }, leg: { x: 640, y: 512, w: 256, h: 512 },
  scarf: { x: 1280, y: 0, w: 512, h: 512 }, hair: { x: 1792, y: 0, w: 256, h: 512 },
  shoe: { x: 1408, y: 512, w: 256, h: 256 }, pelvis: { x: 1408, y: 768, w: 256, h: 256 }, cap: { x: 1664, y: 512, w: 256, h: 256 }, collar: { x: 1664, y: 768, w: 256, h: 128 },
  skin: { x: 1920, y: 512, w: 128, h: 128 }, hand: { x: 1920, y: 640, w: 128, h: 256 }, eye: { x: 1920, y: 896, w: 128, h: 128 }, plain: { x: 1664, y: 896, w: 256, h: 128 },
  face: { x: 0, y: 1024, w: 512, h: 512 },
} satisfies Record<string, Area>;
/** Garments. */
export const TOP = { tisort: 0, gomlek: 1, kazak: 2, mont: 3 } as const;
export const BOTTOM = { kot: 0, kumas: 1, etek: 2 } as const;
export const FACE = { erkek: 0, kadin: 1, yasli: 2, genc: 3 } as const;

/** Heights in metres between which garments and faces are drawn. */
export const SPAN = { top: [0.92, 1.49], leg: [0.06, 0.93], face: [1.54, 1.78] } as const;
/** The front of the face gets most of the picture. */
export const warp = (u: number) => {
  const d = Math.abs(u - 0.5) * 2;
  return 0.5 + (Math.sign(u - 0.5) * (1 - (1 - d) ** 2.3)) / 2;
};

/** A canvas to draw on, also in a worker. */
export function sheet(w: number, h: number): CanvasRenderingContext2D {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }) as unknown as CanvasRenderingContext2D;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true })!;
}
/** Draws cloth on two canvases at once: colour, and height. */
export class Brush {
  constructor(readonly col: CanvasRenderingContext2D, readonly hgt: CanvasRenderingContext2D, private readonly rnd: () => number) {}
  /** Both canvases, limited to an area, with its corner as origin. */
  in(a: Area, draw: () => void): void {
    for (const g of [this.col, this.hgt]) {
      g.save();
      g.beginPath();
      g.rect(a.x, a.y, a.w, a.h);
      g.clip();
      g.translate(a.x, a.y);
    }
    draw();
    for (const g of [this.col, this.hgt]) g.restore();
  }
  fill(a: Area, colour: string): void {
    this.col.fillStyle = colour;
    this.col.fillRect(0, 0, a.w, a.h);
  }
  /** A soft line: raised (positive) or sunk, and lighter or darker by `tone`. */
  soft(pts: [number, number][], width: number, height: number, tone = 0): void {
    const go = (g: CanvasRenderingContext2D, v: number) => {
      if (!v) return;
      g.lineCap = g.lineJoin = 'round';
      g.strokeStyle = v > 0 ? '#fff' : '#000';
      g.globalAlpha = Math.min(0.9, Math.abs(v)) / 5;
      for (let i = 5; i > 0; i--) {
        g.lineWidth = (width * i) / 5;
        g.beginPath();
        curve(g, pts);
        g.stroke();
      }
      g.globalAlpha = 1;
    };
    go(this.hgt, height);
    go(this.col, tone);
  }
  /** A crisp line, for seams and edges. */
  line(pts: [number, number][], width: number, height: number, colour?: string, dash?: number[]): void {
    for (const [g, style] of [[this.hgt, height ? (height > 0 ? `rgba(255,255,255,${height})` : `rgba(0,0,0,${-height})`) : ''], [this.col, colour ?? '']] as const) {
      if (!style) continue;
      g.strokeStyle = style;
      g.lineWidth = width;
      g.setLineDash(dash ?? []);
      g.beginPath();
      curve(g, pts);
      g.stroke();
      g.setLineDash([]);
    }
  }
  /** Stitches beside a seam. */
  stitch(pts: [number, number][]): void {
    this.line(pts, 1.4, 0.35, 'rgba(210,210,210,0.35)', [3, 2.5]);
  }
  spot(x: number, y: number, rx: number, ry: number, colour: string, alpha: number, height = 0): void {
    const paint = (g: CanvasRenderingContext2D, c: string, a: number) => {
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      r.addColorStop(0, c);
      r.addColorStop(0.45, c);
      r.addColorStop(1, `${c.slice(0, 7)}00`);
      g.save();
      g.translate(x, y);
      g.scale(rx, ry);
      g.globalAlpha = a;
      g.fillStyle = r;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    };
    if (alpha) paint(this.col, colour, alpha);
    if (height) paint(this.hgt, height > 0 ? '#ffffff' : '#000000', Math.abs(height));
  }
  dot(x: number, y: number, r: number, colour: string, height: number): void {
    this.col.fillStyle = colour;
    this.hgt.fillStyle = height > 0 ? `rgba(255,255,255,${height})` : `rgba(0,0,0,${-height})`;
    for (const g of [this.col, this.hgt]) {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    }
  }
  /** Threads: fine grain in both pictures. */
  weave(a: Area, size: number, tone: number, height: number, kind: 'dokuma' | 'kot' | 'orgu' | 'fitil' | 'deri'): void {
    const n = 64;
    const g = sheet(n, n);
    const c = g.canvas;
    const im = g.createImageData(n, n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const noise = this.rnd() - 0.5;
        const v =
          kind === 'kot' ? (((x + y) & 3) < 2 ? 0.3 : -0.3) + noise * 0.9
          : kind === 'orgu' ? Math.sin((x / 8) * Math.PI * 2) * 0.5 + Math.abs(((y + Math.abs((x % 8) - 4)) % 6) - 3) * 0.25 - 0.4 + noise * 0.3
          : kind === 'fitil' ? Math.sin((x / 8) * Math.PI * 2) * 0.9 + noise * 0.2
          : kind === 'deri' ? noise * 1.1
          : ((x ^ y) & 1 ? 0.3 : -0.3) + noise * 0.8;
        const k = 128 + v * 110;
        im.data.set([k, k, k, 255], (y * n + x) * 4);
      }
    g.putImageData(im, 0, 0);
    for (const [t, alpha] of [[this.col, tone], [this.hgt, height]] as const) {
      if (!alpha) continue;
      const p = t.createPattern(c, 'repeat')!;
      p.setTransform(new DOMMatrix().scale(size));
      t.globalAlpha = alpha;
      t.fillStyle = p;
      t.fillRect(0, 0, a.w, a.h);
      t.globalAlpha = 1;
    }
  }
  /** Loose creases in a direction, for places where cloth gathers. */
  creases(x: number, y: number, w: number, h: number, count: number, slope: number, strength: number): void {
    for (let i = 0; i < count; i++) {
      const cy = y + (this.rnd() - 0.5) * h;
      const cx = x + (this.rnd() - 0.5) * w * 0.4;
      const l = w * (0.3 + this.rnd() * 0.5);
      const s = slope * (0.6 + this.rnd() * 0.8);
      const bow = (this.rnd() - 0.5) * h * 0.4;
      const q: [number, number][] = [[cx - l / 2, cy - (s * l) / 2], [cx, cy + bow], [cx + l / 2, cy + (s * l) / 2]];
      const width = 7 + this.rnd() * 9;
      this.soft(q, width, strength, strength * 0.16);
      this.soft(q.map(([a, b]): [number, number] => [a, b + width * 0.55]), width, -strength, -strength * 0.35);
    }
  }
  random(): number {
    return this.rnd();
  }
}
function curve(g: CanvasRenderingContext2D, p: [number, number][]): void {
  g.moveTo(...p[0]!);
  if (p.length === 2) return g.lineTo(...p[1]!);
  for (let i = 1; i < p.length - 1; i++) {
    const [x, y] = p[i]!;
    const [a, b] = p[i + 1]!;
    if (i === p.length - 2) g.quadraticCurveTo(x, y, a, b);
    else g.quadraticCurveTo(x, y, (x + a) / 2, (y + b) / 2);
  }
}

const side = (a: Area, k: number, step: number): Area => ({ ...a, x: a.x + k * step });

function tops(b: Brush): void {
  const Y = (y: number) => (1 - (y - SPAN.top[0]) / (SPAN.top[1] - SPAN.top[0])) * 512;
  for (const k of [0, 1, 2, 3]) {
    const a = side(AREA.top, k, STEP.top);
    b.in(a, () => {
      if (k === TOP.kazak) b.weave(a, 0.75, 0.16, 0.3, 'orgu');
      else b.weave(a, k === TOP.mont ? 0.9 : 0.6, k === TOP.mont ? 0.07 : 0.09, k === TOP.mont ? 0.1 : 0.07, k === TOP.mont ? 'deri' : 'dokuma');
      // Drapery: pulls from the armpits, gathers above the hem, a long fold down the back.
      const f = k === TOP.mont ? 0.5 : k === TOP.kazak ? 0.42 : 0.6;
      for (const m of [-1, 1]) {
        b.creases(160 + m * 62, Y(1.3), 80, 90, 4, m * -0.7, f * 0.8);
        b.creases(160 + m * 80, Y(1.08), 90, 110, 6, m * 0.25, f);
        b.creases(160 + m * 112, Y(1.3), 48, 90, 3, m * 0.8, f * 0.8);
        b.soft([[160 + m * 30, Y(1.22)], [160 + m * 36, Y(1.1)], [160 + m * 26, Y(0.98)]], 22, f * 0.4, 0.05);
        // Shade under the arms and along the side seam.
        b.spot(160 + m * 80, Y(1.33), 26, 60, '#000000', 0.22);
        b.line([[160 + m * 80, Y(1.3)], [160 + m * 80, 512]], 1.5, -0.35, 'rgba(0,0,0,0.16)');
        // Seam of the sleeve.
        b.line([[160 + m * 58, Y(1.462)], [160 + m * 60, Y(1.4)], [160 + m * 74, Y(1.32)]], 2, -0.45, 'rgba(0,0,0,0.22)');
      }
      b.creases(160, Y(1.0), 150, 70, 5, 0.05, f * 0.8);
      // The back is cut at the seam in its middle, so its folds keep away from there.
      b.creases(52, Y(1.05), 62, 120, 5, 0.1, f);
      b.creases(268, Y(1.05), 62, 120, 5, -0.1, f);
      if (k === TOP.gomlek || k === TOP.mont) {
        // Button placket, or a zip.
        const zip = k === TOP.mont;
        b.line([[160 - (zip ? 5 : 9), 0], [160 - (zip ? 5 : 9), 512]], 1.6, -0.6, 'rgba(0,0,0,0.3)');
        b.line([[160 + (zip ? 5 : 9), 0], [160 + (zip ? 5 : 9), 512]], 1.6, -0.45, 'rgba(0,0,0,0.2)');
        if (zip) {
          b.line([[160, 0], [160, 512]], 5, 0.5, 'rgba(70,72,76,0.9)');
          b.line([[160, 0], [160, 512]], 4, -0.6, 'rgba(215,215,215,0.8)', [1.6, 1.8]);
          b.dot(160, Y(1.4), 5, 'rgb(230,230,230)', 0.8);
        } else for (let y = 1.43; y > 0.95; y -= 0.085) (b.dot(160, Y(y), 4.4, 'rgb(205,203,196)', 0.75), b.dot(160, Y(y), 1.4, 'rgb(60,60,60)', -0.5));
        // Pockets: one on the chest of a shirt, two slanted ones in a jacket.
        if (zip) for (const m of [-1, 1]) (b.line([[160 + m * 30, Y(1.12)], [160 + m * 46, Y(1.0)]], 5, 0.55, 'rgba(0,0,0,0.35)'), b.line([[160 + m * 30, Y(1.12)], [160 + m * 46, Y(1.0)]], 1.8, -0.8, 'rgba(0,0,0,0.5)'));
        else {
          const [x0, x1, y0, y1] = [188, 222, Y(1.335), Y(1.235)];
          b.line([[x0, y0], [x0, y1 - 7], [x0 + 1, y1 - 6]], 1.5, -0.5, 'rgba(0,0,0,0.25)');
          b.line([[x0, y1 - 7], [(x0 + x1) / 2, y1], [(x0 + x1) / 2, y1]], 1.5, -0.5, 'rgba(0,0,0,0.25)');
          b.line([[x1, y1 - 7], [(x0 + x1) / 2, y1]], 1.5, -0.5, 'rgba(0,0,0,0.25)');
          b.line([[x1, y0], [x1, y1 - 7]], 1.5, -0.5, 'rgba(0,0,0,0.25)');
          b.line([[x0 - 1, y0], [x1 + 1, y0]], 5, 0.4, 'rgba(255,255,255,0.12)');
          b.line([[x0 - 1, y0 + 3], [x1 + 1, y0 + 3]], 1.5, -0.6, 'rgba(0,0,0,0.3)');
        }
      }
      if (k === TOP.tisort) {
        // A print on the chest: three plain bars, no brand.
        for (const [i, w] of [[0, 44], [1, 44], [2, 28]] as const) b.line([[160 - 22, Y(1.31) + i * 11], [160 - 22 + w, Y(1.31) + i * 11]], 6, 0, i === 1 ? 'rgba(20,20,20,0.5)' : 'rgba(255,255,255,0.55)');
      }
      // Hem and neck.
      if (k === TOP.kazak || k === TOP.mont) {
        const h = 34;
        for (const g of [b.hgt]) {
          g.save();
          g.translate(0, 512 - h);
          b.weave({ x: 0, y: 0, w: 320, h }, 0.8, 0, 0.6, 'fitil');
          g.restore();
        }
        b.line([[0, 512 - h], [320, 512 - h]], 2.5, -0.6, 'rgba(0,0,0,0.28)');
      } else (b.line([[0, 497], [320, 497]], 1.6, -0.5, 'rgba(0,0,0,0.2)'), b.stitch([[0, 500], [320, 500]]));
      b.line([[0, 14], [320, 14]], 2, -0.5, 'rgba(0,0,0,0.25)');
      b.line([[0, 506], [320, 506]], 12, 0, 'rgba(0,0,0,0.12)');
    });
  }
}

function sleeves(b: Brush): void {
  for (const k of [0, 1, 2, 3]) {
    const a = side(AREA.sleeve, k, STEP.sleeve);
    // v runs from the cuff (bottom) to the shoulder (top); the elbow is a little below the middle.
    b.in(a, () => {
      if (k === TOP.kazak) b.weave(a, 0.7, 0.16, 0.3, 'orgu');
      else b.weave(a, 0.6, 0.08, 0.08, k === TOP.mont ? 'deri' : 'dokuma');
      const f = k === TOP.kazak ? 0.55 : 0.75;
      // Rings of creases in the bend of the elbow, spirals below the shoulder, bunches above the cuff.
      b.creases(80, 262, 150, 90, 8, 0.12, f);
      b.creases(80, 150, 170, 150, 5, 0.55, f * 0.6);
      b.creases(80, 420, 150, 90, 7, -0.1, f);
      b.line([[4, 0], [4, 512]], 2, -0.35, 'rgba(0,0,0,0.15)');
      if (k === TOP.gomlek) {
        b.line([[0, 466], [160, 466]], 2.5, -0.7, 'rgba(0,0,0,0.3)');
        b.stitch([[0, 472], [160, 472]]);
        b.dot(24, 488, 4, 'rgb(205,203,196)', 0.7);
      } else if (k !== TOP.tisort) {
        b.hgt.save();
        b.hgt.translate(0, 470);
        b.weave({ x: 0, y: 0, w: 160, h: 42 }, 0.8, 0, 0.55, 'fitil');
        b.hgt.restore();
        b.line([[0, 468], [160, 468]], 2.5, -0.6, 'rgba(0,0,0,0.28)');
      } else b.stitch([[0, 498], [160, 498]]);
      b.line([[0, 508], [160, 508]], 10, 0, 'rgba(0,0,0,0.2)');
    });
  }
}

function legs(b: Brush): void {
  const Y = (y: number) => (1 - (y - SPAN.leg[0]) / (SPAN.leg[1] - SPAN.leg[0])) * 512;
  for (const k of [0, 1, 2]) {
    const a = side(AREA.leg, k, STEP.leg);
    b.in(a, () => {
      b.weave(a, 0.55, k === BOTTOM.kot ? 0.17 : 0.07, k === BOTTOM.kot ? 0.12 : 0.06, k === BOTTOM.kot ? 'kot' : 'dokuma');
      if (k === BOTTOM.kot) {
        // Worn paler on the thighs and knees.
        b.spot(128, Y(0.68), 52, 120, '#ffffff', 0.2);
        b.spot(128, Y(0.49), 44, 34, '#ffffff', 0.14);
      }
      if (k === BOTTOM.etek) {
        // A skirt only falls.
        for (let i = 0; i < 15; i++) {
          const x = (i + 0.3 + b.random() * 0.4) * 17;
          b.soft([[x, 40], [x + (b.random() - 0.5) * 14, 260], [x + (b.random() - 0.5) * 22, 512]], 11, i & 1 ? 0.6 : -0.65, i & 1 ? 0.07 : -0.16);
        }
        b.line([[0, 500], [256, 500]], 2, -0.5, 'rgba(0,0,0,0.25)');
        return;
      }
      b.creases(128, Y(0.5), 150, 60, 7, 0.1, 0.7);
      b.creases(6, Y(0.5), 100, 70, 6, 0.1, 0.85);
      b.creases(250, Y(0.5), 100, 70, 6, -0.1, 0.85);
      b.creases(128, Y(0.86), 170, 60, 6, 0.4, 0.6);
      b.creases(128, Y(0.14), 200, 60, 9, 0.06, 0.9);
      b.creases(20, Y(0.16), 120, 60, 5, 0.1, 0.8);
      for (const x of [64, 192]) (b.line([[x, 0], [x, 512]], 2, -0.5, 'rgba(0,0,0,0.2)'), k === BOTTOM.kot && b.stitch([[x + 4, 0], [x + 4, 512]]));
      // Pressed crease of cloth trousers.
      if (k === BOTTOM.kumas) b.soft([[128, Y(0.9)], [128, Y(0.5)], [128, Y(0.08)]], 9, 0.8, 0.1);
      b.line([[0, 496], [256, 496]], 2, -0.6, 'rgba(0,0,0,0.25)');
      if (k === BOTTOM.kot) b.stitch([[0, 500], [256, 500]]);
      b.spot(192, Y(0.88), 60, 70, '#000000', 0.12);
    });
  }
  b.in(AREA.pelvis, () => {
    const a = AREA.pelvis;
    b.weave(a, 0.55, 0.1, 0.08, 'kot');
    b.line([[0, 20], [256, 20]], 2, -0.6, 'rgba(0,0,0,0.3)');
    // Belt with a buckle, fly, slanted pockets, back pockets.
    b.line([[0, 10], [256, 10]], 15, 0.5, 'rgba(32,24,18,0.92)');
    b.line([[119, 10], [137, 10]], 12, 0.7, 'rgb(190,186,176)');
    b.line([[122, 10], [134, 10]], 6, -0.7, 'rgb(40,32,26)');
    b.line([[128, 20], [129, 90], [122, 130]], 2, -0.6, 'rgba(0,0,0,0.35)');
    b.stitch([[137, 20], [137, 80], [128, 104]]);
    for (const m of [-1, 1]) {
      b.line([[128 + m * 34, 22], [128 + m * 46, 60], [128 + m * 62, 72]], 2.5, -0.7, 'rgba(0,0,0,0.4)');
      b.stitch([[128 + m * 37, 22], [128 + m * 49, 63], [128 + m * 62, 77]]);
      const x = m > 0 ? 24 : 232;
      for (const [p, q] of [[[-20, 50], [20, 50]], [[-20, 50], [-18, 96]], [[20, 50], [18, 96]], [[-18, 96], [0, 106]], [[18, 96], [0, 106]]] as const) b.line([[x + p[0], p[1]], [x + q[0], q[1]]], 1.8, -0.5, 'rgba(0,0,0,0.3)');
    }
    b.creases(128, 130, 130, 60, 6, 0.3, 0.6);
    b.spot(128, 190, 60, 60, '#000000', 0.3);
  });
}

const tones = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Between two colours. */
export const blend = (a: string, b: string, t: number): string => {
  const [p, q] = [tones(a), tones(b)];
  return `#${p.map((v, i) => Math.round(v + (q[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`;
};
/** Colours of a face that follow from skin and hair. */
export function complexion(skin: string, hair: string, woman: boolean): Pick<FaceLook, 'lip' | 'line' | 'brow' | 'blush' | 'shade' | 'light' | 'beard'> {
  const [r, g, bl] = tones(skin) as [number, number, number];
  const pale = (r * 0.3 + g * 0.59 + bl * 0.11) / 255;
  const grey = tones(hair)[0]! > 95 && Math.abs(tones(hair)[0]! - tones(hair)[2]!) < 22;
  return {
    lip: woman ? blend(skin, '#9c2f3a', 0.62) : blend(skin, '#8f3f3a', 0.52), line: blend(skin, '#1c0907', 0.86), blush: blend(skin, pale > 0.55 ? '#c4483f' : '#a83a26', 0.42),
    // Brows are darker than fair hair and grey later than it.
    brow: blend(hair, '#20130c', grey ? 0.45 : tones(hair)[0]! > 90 ? 0.55 : 0.2), shade: blend(skin, '#43160c', 0.56), light: blend(skin, '#fff1e2', 0.6), beard: blend(skin, blend(hair, '#2b2c30', 0.45), 0.6),
  };
}
/** The common picture multiplies: what a colour is to a middling skin. */
function relative(c: string): string {
  const lin = (v: number) => (v / 255) ** 2.2;
  const s = tones(MIDDLE);
  return `#${tones(c).map((v, i) => Math.max(0, Math.min(126, Math.round((127.5 * lin(v)) / lin(s[i]!)))).toString(16).padStart(2, '0')).join('')}`;
}
const MIDDLE = '#caa08a';
function faces(b: Brush): void {
  for (const k of [0, 1, 2, 3]) {
    const woman = k === FACE.kadin;
    const old = k === FACE.yasli;
    const c = complexion(MIDDLE, old ? '#8a8580' : '#2b1c14', woman);
    b.in(side(AREA.face, k, STEP.face), () => {
      b.weave(AREA.face, 0.9, 0.035, 0.05, 'deri');
      const tint = Object.fromEntries(Object.entries(c).map(([n, v]) => [n, relative(v)])) as typeof c;
      // Old women have the same one, so there is hardly a beard on it.
      paintFace(b, { ...tint, woman, age: old ? 1 : k === FACE.genc ? 0 : 0.2, stubble: old ? 0.08 : k === FACE.erkek ? 0.4 : 0, full: 1, brows: { arch: woman ? 0.0058 : 0.0035, thick: old ? 1.15 : 1, tilt: 0, gap: 0.0125 } }, warp);
    });
  }
  b.in(AREA.eye, () => paintEye(b, 128, 'rgb(92,86,82)', '#1d0b04', '#060302', '#1a1210'));
}

function rest(b: Brush): void {
  // Hair: strands from the crown down, with lighter and darker locks.
  b.in(AREA.hair, () => {
    for (let i = 0; i < 520; i++) {
      const x = b.random() * 256;
      const y = b.random() * 512 - 60;
      const l = 70 + b.random() * 170;
      const d = (b.random() - 0.5) * 26;
      const t = b.random();
      b.line([[x, y], [x + d * 0.3, y + l * 0.5], [x + d, y + l]], 1 + t * 2.4, t > 0.5 ? 0.24 : -0.26, t > 0.5 ? `rgba(255,240,220,${0.05 + b.random() * 0.13})` : `rgba(0,0,0,${0.1 + b.random() * 0.2})`);
    }
    for (let i = 0; i < 22; i++) b.soft([[b.random() * 256, -10], [b.random() * 256, 250], [b.random() * 256, 520]], 12, -0.35, -0.2);
  });
  // Left the printed cotton of the village, right the plain silk; their edges, white and dark, along the bottom.
  b.in({ ...AREA.scarf, w: 256 }, () => {
    b.weave(AREA.scarf, 0.6, 0.05, 0.06, 'dokuma');
    for (let j = 0; j < 14; j++) for (let i = 0; i < 6; i++) {
      const [x, y] = [i * 43 + (j & 1) * 21 + 6, j * 34 + 16];
      for (const m of [-1, 1]) b.spot(x + m * 9, y + 8, 6, 5, '#28401f', 0.75);
      for (let q = 0; q < 5; q++) b.spot(x + Math.cos(q * 1.257) * 6.4, y + Math.sin(q * 1.257) * 6.8, 5, 5.3, (i + j) % 3 ? '#ece6da' : '#4e1420', 0.95);
      b.spot(x, y, 3.6, 3.8, (i + j) % 3 ? '#6b2a12' : '#e8dcc0', 1);
    }
    for (const x of [248]) { b.line([[x, 0], [x, 512]], 8, 0.2, 'rgba(238,232,220,0.85)'); b.line([[x, 0], [x, 512]], 2, 0, 'rgba(78,20,32,0.8)', [6, 6]); }
    b.line([[0, 470], [256, 470]], 12, 0.2, 'rgba(238,232,220,0.85)');
    b.col.fillStyle = '#f6f2ea';
    b.col.fillRect(0, 484, 256, 28);
  });
  b.in({ ...AREA.scarf, x: AREA.scarf.x + 256, w: 256 }, () => {
    b.weave(AREA.scarf, 0.5, 0.03, 0.03, 'dokuma');
    // Soft folds where it is drawn around the neck.
    for (let i = 0; i < 13; i++) { const [y, k] = [268 + i * 15 + b.random() * 9, Math.min(1, 0.25 + i * 0.13)]; b.soft([[-10, y - 16 + b.random() * 14], [90, y - 4 + b.random() * 12], [180, y + 12 + b.random() * 14], [266, y + 20 + b.random() * 14]], 14 + b.random() * 12, (i & 1 ? 0.42 : -0.42) * k, i & 1 ? 0.03 * k : -0.11 * k); }
    b.line([[0, 470], [256, 470]], 3, -0.4, 'rgba(0,0,0,0.4)');
    b.col.fillStyle = 'rgb(46,46,50)';
    b.col.fillRect(0, 484, 256, 28);
  });
  b.in(AREA.cap, () => {
    b.weave(AREA.cap, 1.1, 0.24, 0.25, 'kot');
    for (let x = 0; x <= 256; x += 64) b.line([[x, 0], [x, 256]], 2, -0.5, 'rgba(0,0,0,0.25)');
    b.line([[0, 226], [256, 226]], 3, -0.6, 'rgba(0,0,0,0.35)');
  });
  b.in(AREA.collar, () => {
    b.weave(AREA.collar, 0.55, 0.06, 0.06, 'dokuma');
    b.stitch([[0, 118], [256, 118]]);
    b.line([[0, 126], [256, 126]], 6, 0, 'rgba(0,0,0,0.3)');
  });
  b.in(AREA.shoe, () => {
    // u around (0.5 = top of the foot), v from heel to toe.
    b.weave(AREA.shoe, 0.8, 0.08, 0.14, 'deri');
    b.line([[0, 0], [0, 256]], 46, 0.2, 'rgba(238,234,226,0.0)');
    for (const x of [52, 204]) (b.line([[x, 0], [x, 256]], 2, -0.6, 'rgba(0,0,0,0.4)'), b.stitch([[x + (x < 128 ? 5 : -5), 0], [x + (x < 128 ? 5 : -5), 256]]));
    b.line([[78, 74], [128, 60], [178, 74]], 2.5, -0.7, 'rgba(0,0,0,0.45)');
    for (let i = 0; i < 5; i++) {
      const y = 96 + i * 17;
      b.line([[106, y], [150, y + 9]], 5, 0.75, 'rgba(225,222,214,0.8)');
      b.line([[150, y], [106, y + 9]], 5, 0.75, 'rgba(225,222,214,0.8)');
    }
    b.spot(128, 24, 60, 30, '#000000', 0.12);
  });
  b.in(AREA.hand, () => {
    b.weave(AREA.hand, 0.8, 0.04, 0.05, 'deri');
    b.spot(64, 30, 60, 40, '#b06a62', 0.25);
    // Knuckles and the gaps between the fingers where they are one piece.
    for (const x of [44, 58, 72]) b.soft([[x, 0], [x, 118]], 5, -0.8, -0.5);
    for (const x of [38, 52, 66, 80]) (b.spot(x, 124, 6, 5, '#b06a62', 0.35, 0.3), b.spot(x, 6, 5, 8, '#e8c8bc', 0.7));
  });
  b.in(AREA.skin, () => b.weave(AREA.skin, 0.9, 0.04, 0.05, 'deri'));
}

export interface Paint { map: THREE.Texture; normal: THREE.Texture }
let done: Paint | null = null;
/** For looking at the picture itself while working on it. */
export const canvases: HTMLCanvasElement[] = [];
/** Takes about a tenth of a second on a computer, seconds on a phone. */
function draw(): { col: CanvasRenderingContext2D; hgt: CanvasRenderingContext2D } {
  const make = () => {
    const g = sheet(WIDE, HIGH);
    g.fillStyle = 'rgb(128,128,128)';
    g.fillRect(0, 0, WIDE, HIGH);
    return g;
  };
  const [col, hgt] = [make(), make()];
  const b = new Brush(col, hgt, random(1881));
  tops(b);
  sleeves(b);
  legs(b);
  faces(b);
  rest(b);
  return { col, hgt };
}
/** Phones: a quarter of the memory. */
export function halves(): { map: Uint8Array<ArrayBuffer>; normal: Uint8Array<ArrayBuffer> } {
  const { col, hgt } = draw(), read = (g: CanvasRenderingContext2D) => g.getImageData(0, 0, WIDE, HIGH).data;
  const out = { map: yarisi(read(col), WIDE, HIGH), normal: yarisi(slopes(read(hgt)), WIDE, HIGH) };
  for (const g of [col, hgt]) g.canvas.width = g.canvas.height = 1;
  return out;
}
/** Phones: plain cloth at once, the pictures as soon as a worker has drawn them; nobody waits for them. */
function later(): Paint {
  const dot = (...c: number[]) => new THREE.DataTexture(new Uint8Array(c), 1, 1, THREE.RGBAFormat);
  const [map, normal] = [dot(128, 128, 128, 255), dot(128, 128, 255, 255)];
  const put = (p: { map: Uint8Array<ArrayBuffer>; normal: Uint8Array<ArrayBuffer> }) => {
    for (const [t, data] of [[map, p.map], [normal, p.normal]] as const) {
      // Another size needs another place on the graphics card.
      t.dispose();
      t.image = { data, width: WIDE / 2, height: HIGH / 2 };
      resimBirak(t).needsUpdate = true;
    }
  };
  let w: Worker | null = null;
  const here = () => {
    w?.terminate();
    w = null;
    setTimeout(() => put(halves()));
  };
  try {
    w = new Worker(new URL('./paint.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<{ map: Uint8Array<ArrayBuffer>; normal: Uint8Array<ArrayBuffer>; error?: string }>) => {
      if (e.data.error) return here();
      w?.terminate();
      put(e.data);
    };
    w.onerror = here;
    w.postMessage(0);
  } catch {
    here();
  }
  return { map, normal };
}
/** Made on first use. */
export function paint(): Paint {
  if (done) return done;
  if (TEL.on) return (done = dress(later()));
  const { col, hgt } = draw();
  const steep = slopes(hgt.getImageData(0, 0, WIDE, HIGH).data);
  canvases.push(col.canvas, hgt.canvas);
  return (done = dress({ map: new THREE.CanvasTexture(col.canvas), normal: new THREE.DataTexture(steep as Uint8Array<ArrayBuffer>, WIDE, HIGH, THREE.RGBAFormat) }));
}
function dress(p: Paint): Paint {
  for (const t of [p.map, p.normal]) {
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
  }
  return p;
}
/** Height into directions, x to the right, y up in the picture. */
export function slopes(h: Uint8ClampedArray, w = WIDE, hgt = HIGH): Uint8Array {
  const out = new Uint8Array(w * hgt * 4);
  for (let y = 0; y < hgt; y++) {
    const up = Math.max(0, y - 1) * w;
    const dn = Math.min(hgt - 1, y + 1) * w;
    const at = y * w;
    for (let x = 0; x < w; x++) {
      const l = h[(at + (x ? x - 1 : 0)) * 4]!;
      const r = h[(at + (x < w - 1 ? x + 1 : x)) * 4]!;
      const dx = (l - r) / 46;
      const dy = (h[(up + x) * 4]! - h[(dn + x) * 4]!) / 46;
      const n = 127 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (at + x) * 4;
      out[i] = 128 + dx * n;
      out[i + 1] = 128 + dy * n;
      out[i + 2] = 128 + n;
      out[i + 3] = 255;
    }
  }
  return out;
}
