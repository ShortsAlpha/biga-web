import * as THREE from 'three';
import { random } from '../../math';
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

class Brush {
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
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d')!;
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

function faces(b: Brush): void {
  const a0 = AREA.face;
  const Y = (y: number) => (1 - (y - SPAN.face[0]) / (SPAN.face[1] - SPAN.face[0])) * 512;
  /** Sideways place of something at x metres on a face about 7 cm to either side. */
  const X = (x: number, r = 0.073) => warp(0.5 + Math.asin(Math.max(-1, Math.min(1, x / r))) / (Math.PI * 2)) * 512;
  for (const k of [0, 1, 2, 3]) {
    const woman = k === FACE.kadin;
    const old = k === FACE.yasli;
    b.in(side(a0, k, STEP.face), () => {
      b.weave(a0, 0.9, 0.035, 0.05, 'deri');
      const mirror = (f: (m: number) => void) => (f(-1), f(1));
      const deep = old ? 1 : 0.4;
      // Warm cheeks, nose and ears, cooler jaw.
      mirror((m) => b.spot(X(m * 0.042), Y(1.632), 62, 48, '#b06a62', woman ? 0.34 : 0.26));
      b.spot(256, Y(1.632), 34, 26, '#b8706a', 0.3);
      if (k === FACE.erkek || old) {
        // Shaved beard.
        b.spot(256, Y(1.572), 150, 62, old ? '#7d7f80' : '#5f646a', old ? 0.3 : 0.34);
        mirror((m) => b.spot(X(m * 0.052), Y(1.6), 46, 60, old ? '#7d7f80' : '#5f646a', 0.22));
        b.spot(256, Y(1.6085), 48, 13, '#5f646a', 0.32);
      }
      mirror((m) => {
        const x = (d: number) => X(m * d);
        // Shade in the socket, crease of the lid, bags of the old.
        b.spot(x(0.031), Y(1.672), 44, 22, '#6b4a42', 0.16);
        b.soft([[x(0.016), Y(1.672)], [x(0.031), Y(1.6795)], [x(0.047), Y(1.671)]], 5, -0.3, -0.35);
        b.soft([[x(0.018), Y(1.653)], [x(0.031), Y(1.6485)], [x(0.045), Y(1.654)]], 6, old ? -0.55 : -0.08, old ? -0.35 : -0.08);
        // An eye for those seen from afar; close by the real one lies over it.
        b.spot(x(0.0312), Y(1.6655), 17, 7, '#ffffff', 0.75);
        b.dot(x(0.0312), Y(1.6655), 6, 'rgb(22,13,9)', 0);
        b.line([[x(0.018), Y(1.666)], [x(0.031), Y(1.6712)], [x(0.045), Y(1.6655)]], 3, 0, 'rgba(20,12,9,0.8)');
        // Brows, hair by hair.
        for (let i = 0; i < (woman ? 46 : 84); i++) {
          const t = b.random();
          const px = 0.013 + t * 0.036;
          const arch = 1.6855 + Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.62) * (woman ? 0.0065 : 0.004) - (t > 0.75 ? (t - 0.75) * 0.014 : 0);
          const thick = (woman ? 0.0016 : 0.0034) * (1 - t * 0.55);
          const py = arch + (b.random() - 0.5) * 2 * thick;
          b.line([[x(px), Y(py)], [x(px + 0.0045), Y(py + 0.0022 * (1 - t * 1.4))]], 1.9, 0.12, old ? 'rgba(120,112,104,0.75)' : 'rgba(26,18,14,0.72)');
        }
        // Wing of the nose, fold down to the mouth.
        b.soft([[x(0.0125), Y(1.633)], [x(0.0165), Y(1.6265)], [x(0.0125), Y(1.62)]], 5, -0.25, -0.34);
        b.spot(x(0.0068), Y(1.6195), 8, 5, '#1c0d0a', 0.85, -0.6);
        b.soft([[x(0.018), Y(1.624)], [x(0.0265), Y(1.607)], [x(0.029), Y(1.592)]], old ? 8 : 9, -0.6 * deep, old ? -0.32 : -0.07);
        if (old) for (const dy of [0.004, -0.001, -0.006]) b.soft([[x(0.049), Y(1.664 + dy * 0.4)], [x(0.056), Y(1.664 + dy)], [x(0.062), Y(1.664 + dy * 2)]], 3.5, -0.5, -0.25);
      });
      if (old) for (const y of [1.708, 1.7175, 1.727]) b.soft([[X(-0.04), Y(y - 0.002)], [X(0), Y(y + 0.0015)], [X(0.04), Y(y - 0.002)]], 6, -0.55, -0.2);
      // Mouth.
      const lip = woman ? 'rgba(150,62,66,0.62)' : 'rgba(140,82,76,0.42)';
      const y0 = Y(1.5975);
      for (const g of [b.col]) {
        g.fillStyle = lip;
        g.beginPath();
        g.moveTo(X(-0.0235), y0);
        g.bezierCurveTo(X(-0.012), Y(1.604), X(-0.006), Y(1.6065), 256, Y(1.604));
        g.bezierCurveTo(X(0.006), Y(1.6065), X(0.012), Y(1.604), X(0.0235), y0);
        g.bezierCurveTo(X(0.012), Y(1.5885), X(-0.012), Y(1.5885), X(-0.0235), y0);
        g.fill();
      }
      b.soft([[X(-0.012), Y(1.5935)], [256, Y(1.5925)], [X(0.012), Y(1.5935)]], 9, 0.12, 0.16);
      b.line([[X(-0.0245), y0 + 1], [X(-0.009), y0 - 1.5], [256, y0 + 1], [X(0.009), y0 - 1.5], [X(0.0245), y0 + 1]], 2.6, -0.4, 'rgba(52,18,16,0.75)');
      b.soft([[X(-0.016), Y(1.584)], [256, Y(1.5825)], [X(0.016), Y(1.584)]], 8, -0.1, -0.16);
      b.soft([[256, Y(1.6175)], [256, Y(1.609)]], 6, -0.12, -0.08);
      // Neck and jaw lie in shade.
      b.line([[0, 506], [512, 506]], 26, 0, 'rgba(60,30,24,0.28)');
    });
  }
  b.in(AREA.eye, () => {
    b.fill(AREA.eye, 'rgb(122,120,118)');
    b.col.fillStyle = 'rgba(150,70,60,0.25)';
    b.col.fillRect(0, 0, 14, 128);
    b.col.fillRect(114, 0, 14, 128);
    b.dot(64, 64, 27, 'rgb(14,9,7)', 0);
    b.dot(64, 64, 24, 'rgb(48,28,16)', 0);
    b.spot(64, 72, 17, 12, '#7a4a28', 0.8);
    b.dot(64, 64, 11, 'rgb(3,3,3)', 0);
    b.dot(73, 54, 4.5, 'rgb(255,255,255)', 0);
  });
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
  b.in(AREA.scarf, () => {
    b.weave(AREA.scarf, 0.6, 0.06, 0.06, 'dokuma');
    // Small printed flowers and a border.
    for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) {
      const [px, py] = [x * 40 + (y & 1) * 20, y * 40 + 8];
      for (let q = 0; q < 5; q++) b.dot(px + Math.cos(q * 1.257) * 5, py + Math.sin(q * 1.257) * 5, 3.2, q & 1 ? 'rgba(245,240,230,0.55)' : 'rgba(40,30,40,0.35)', 0);
      b.dot(px, py, 2.4, 'rgba(230,180,70,0.6)', 0);
    }
    for (let i = 0; i < 26; i++) {
      const x = b.random() * 512;
      b.soft([[x, 0], [x + (b.random() - 0.5) * 120, 220], [x + (b.random() - 0.5) * 220, 512]], 20, i & 1 ? 0.6 : -0.6, i & 1 ? 0.08 : -0.14);
    }
    b.line([[0, 500], [512, 500]], 8, 0.1, 'rgba(250,245,235,0.4)');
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
/** Made on first use; takes about a tenth of a second. */
export function paint(): Paint {
  if (done) return done;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = WIDE;
    c.height = HIGH;
    const g = c.getContext('2d', { willReadFrequently: true })!;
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
  canvases.push(col.canvas, hgt.canvas);
  const map = new THREE.CanvasTexture(col.canvas);
  const normal = new THREE.DataTexture(slopes(hgt.getImageData(0, 0, WIDE, HIGH).data), WIDE, HIGH, THREE.RGBAFormat);
  for (const t of [map, normal]) {
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
  }
  return (done = { map, normal });
}
/** Height into directions, x to the right, y up in the picture. */
function slopes(h: Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(WIDE * HIGH * 4);
  for (let y = 0; y < HIGH; y++) {
    const up = Math.max(0, y - 1) * WIDE;
    const dn = Math.min(HIGH - 1, y + 1) * WIDE;
    const at = y * WIDE;
    for (let x = 0; x < WIDE; x++) {
      const l = h[(at + (x ? x - 1 : 0)) * 4]!;
      const r = h[(at + (x < WIDE - 1 ? x + 1 : x)) * 4]!;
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
