import { ALT, AYAK, BOYUN, COLOURS, SAPKA, SIRT, UST, type LookData } from '@shared/look';
import { random } from '../math';
import { OWN, type Area } from '../models/body/loft';
import { Brush, SPAN, blend, sheet, slopes } from '../models/body/paint';
import { drawEye, drawFace } from './face';

// Without three.js, so that a worker can do it.

/** The picture one player brings along: only what he wears and the common picture does not have, in its true colours. */
export const SIZE = 1024; // also in dress.ts
export const PLACE = {
  top: { x: 0, y: 0, w: 448, h: 512 }, sleeve: { x: 448, y: 0, w: 192, h: 512 }, leg: { x: 640, y: 0, w: 256, h: 512 }, pelvis: { x: 896, y: 0, w: 128, h: 160 }, collar: { x: 896, y: 160, w: 128, h: 96 }, shoe: { x: 896, y: 256, w: 128, h: 256 },
  hat: { x: 0, y: 512, w: 256, h: 256 }, neck: { x: 256, y: 512, w: 192, h: 256 }, strap: { x: 448, y: 512, w: 64, h: 192 }, eye: { x: 448, y: 704, w: 64, h: 64 }, apron: { x: 256, y: 768, w: 256, h: 256 },
  // Nobody carries both.
  bag: { x: 0, y: 768, w: 256, h: 256 }, box: { x: 0, y: 768, w: 256, h: 256 }, face: { x: 512, y: 512, w: 512, h: 512 },
} as const satisfies Record<string, Area>;
export type PlaceName = keyof typeof PLACE;
/** A place of the picture as the geometry needs it. */
export const own = (k: PlaceName): Area => ({ ...PLACE[k], x: PLACE[k].x + OWN });

/** Garments whose cloth is drawn here; the others are in the common picture. */
export const OWN_TOP: readonly number[] = [UST.polo, UST.kareli, UST.cizgili, UST.kapusonlu, UST.ceket, UST.yelek, UST.tulum, UST.forma, UST.cicekli, UST.reflektor];
export const ownLeg = (l: LookData): boolean => l.ust === UST.tulum || l.alt >= ALT.esofman;
export const OWN_SHOE: readonly number[] = [AYAK.spor, AYAK.bot];

const channels = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
const dark = (c: string, t: number) => blend(c, '#0c0a0a', t);
const light = (c: string, t: number) => blend(c, '#ffffff', t);
const lumen = (c: string) => { const [r, g, b] = channels(c); return (r * 0.3 + g * 0.59 + b * 0.11) / 255; };
/** A colour that stands out on another. */
const against = (c: string) => (lumen(c) > 0.55 ? dark(c, 0.72) : light(c, 0.82));
const WHITE = '#efede7';
type Line = [number, number][];

/** Letters read from outside: the picture runs around the body the other way, and across it is half as fine as along it. */
function letters(b: Brush, text: string, x: number, y: number, size: number, colour: string, stretch = 2): void {
  const g = b.col;
  g.save();
  g.translate(x, y);
  g.scale(-1, stretch);
  g.font = `800 ${size}px "Overpass Variable", "Segoe UI", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = colour;
  g.fillText(text, 0, 0);
  g.restore();
}

// ------------------------------------------------------------ tops: 0.5 across is the front, from the neck (top) to the hem
const M = PLACE.top.w / 2;
const Y = (y: number) => (1 - (y - SPAN.top[0]) / (SPAN.top[1] - SPAN.top[0])) * PLACE.top.h;
/** Metres sideways from the middle of the chest. */
const X = (x: number) => M + x * 440;
function drape(b: Brush, f: number): void {
  for (const m of [-1, 1]) {
    b.creases(M + m * 87, Y(1.3), 112, 90, 4, m * -0.5, f * 0.8);
    b.creases(M + m * 112, Y(1.08), 126, 110, 6, m * 0.18, f);
    b.creases(M + m * 157, Y(1.3), 67, 90, 3, m * 0.6, f * 0.8);
    b.creases(M + m * 151, Y(1.05), 87, 120, 5, m * -0.08, f);
    b.soft([[M + m * 42, Y(1.22)], [M + m * 50, Y(1.1)], [M + m * 36, Y(0.98)]], 30, f * 0.4, 0.05);
    b.spot(M + m * 112, Y(1.33), 36, 60, '#000000', 0.2);
    b.line([[M + m * 112, Y(1.3)], [M + m * 112, 512]], 1.6, -0.35, 'rgba(0,0,0,0.16)');
    b.line([[M + m * 81, Y(1.462)], [M + m * 84, Y(1.4)], [M + m * 104, Y(1.32)]], 2, -0.45, 'rgba(0,0,0,0.22)');
  }
  b.creases(M, Y(1.0), 210, 70, 5, 0.04, f * 0.8);
}
const hem = (b: Brush, w: number, y = 497) => (b.line([[0, y], [w, y]], 1.8, -0.5, 'rgba(0,0,0,0.22)'), b.stitch([[0, y + 4], [w, y + 4]]));
const ribs = (b: Brush, w: number, y: number, h: number) => {
  b.hgt.save();
  b.hgt.translate(0, y);
  b.weave({ x: 0, y: 0, w, h }, 0.8, 0, 0.6, 'fitil');
  b.hgt.restore();
  b.line([[0, y], [w, y]], 2.5, -0.6, 'rgba(0,0,0,0.28)');
};
function button(b: Brush, x: number, y: number, r = 4, colour = 'rgb(214,211,203)'): void {
  b.dot(x, y, r, colour, 0.75);
  b.dot(x, y, r * 0.35, 'rgb(60,60,60)', -0.5);
}
const placket = (b: Brush, to = 512) => { for (const m of [-1, 1]) b.line([[M + m * 12, 0], [M + m * 12, to]], 1.7, -0.5, 'rgba(0,0,0,0.25)'); };
function pocket(b: Brush, x: number, y: number, w: number, h: number, flap = false): void {
  const p: Line = [[x - w / 2, y], [x - w / 2, y + h * 0.86], [x, y + h], [x + w / 2, y + h * 0.86], [x + w / 2, y]];
  for (let i = 0; i + 1 < p.length; i++) b.line([p[i]!, p[i + 1]!], 1.8, -0.5, 'rgba(0,0,0,0.28)');
  b.line([[x - w / 2 - 1, y], [x + w / 2 + 1, y]], flap ? 13 : 5, 0.45, flap ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.12)');
  if (flap) b.line([[x - w / 2 - 2, y + 8], [x + w / 2 + 2, y + 8]], 1.8, -0.6, 'rgba(0,0,0,0.35)');
}
function zip(b: Brush, from = 0, to = 512): void {
  for (const m of [-1, 1]) b.line([[M + m * 7, from], [M + m * 7, to]], 1.7, -0.5, 'rgba(0,0,0,0.28)');
  b.line([[M, from], [M, to]], 6, 0.5, 'rgba(70,72,76,0.95)');
  b.line([[M, from], [M, to]], 4.5, -0.6, 'rgba(215,215,215,0.85)', [1.6, 1.8]);
  b.dot(M, from + 26, 5, 'rgb(228,228,228)', 0.8);
}
/** Opening of a jacket or waistcoat over a white shirt, down to a height; `half` is its width at the neck in metres. */
function opening(b: Brush, to: number, half: number): void {
  const g = b.col;
  g.fillStyle = WHITE;
  g.beginPath();
  g.moveTo(X(-half), 0);
  g.lineTo(X(half), 0);
  g.lineTo(M + 4, Y(to));
  g.lineTo(M - 4, Y(to));
  g.fill();
  for (const m of [-1, 1]) {
    b.line([[X(m * half), 0], [M + m * 4, Y(to)]], 9, 0, 'rgba(0,0,0,0.16)');
    b.line([[X(m * half), 0], [M + m * 4, Y(to)]], 3, 0.7, 'rgba(0,0,0,0.3)');
  }
  b.line([[M, 0], [M, Y(to) - 6]], 1.4, -0.4, 'rgba(0,0,0,0.18)');
  for (let y = 1.42; y > to + 0.05; y -= 0.075) button(b, M, Y(y), 3);
}
/** Vertical and horizontal bands of a flannel shirt; `sx`, `sy`: pixels of one repeat. */
function plaid(b: Brush, a: Area, c: string, sx: number, sy: number): void {
  const g = b.col;
  const second = against(c);
  for (const [across, step, len] of [[true, sx, a.w], [false, sy, a.h]] as const)
    for (let p = 0; p < len; p += step)
      for (const [at, w, colour, alpha] of [[0.1, 0.36, dark(c, 0.75), 0.42], [0.62, 0.1, second, 0.5], [0.82, 0.05, second, 0.38]] as const) {
        g.globalAlpha = alpha;
        g.fillStyle = colour;
        if (across) g.fillRect(p + at * step, 0, w * step, a.h);
        else g.fillRect(0, p + at * step, a.w, w * step);
      }
  g.globalAlpha = 1;
}
function flowers(b: Brush, a: Area, c: string, size: number, sy: number): void {
  const colours = [light(c, 0.78), '#e7b84a', '#d9708a', light(c, 0.5)];
  const [nx, ny] = [Math.round(a.w / (size * 5.2)), Math.round(a.h / (size * 5.2 * sy))];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const x = ((i + 0.5 + (j & 1) * 0.5 + (b.random() - 0.5) * 0.35) * a.w) / nx;
      const y = ((j + 0.5 + (b.random() - 0.5) * 0.35) * a.h) / ny;
      const petal = colours[Math.floor(b.random() * 3)]!;
      b.spot(x + size * 1.5, y + size * sy * 0.8, size * 1.1, size * sy * 0.5, dark('#4f7a45', 0.15), 0.8);
      for (let q = 0; q < 5; q++) b.spot(x + Math.cos(q * 1.257) * size * 0.8, y + Math.sin(q * 1.257) * size * sy * 0.8, size * 0.62, size * sy * 0.62, petal, 0.95);
      b.spot(x, y, size * 0.4, size * sy * 0.4, '#f3d36b', 1);
    }
}

function tops(b: Brush, l: LookData, c: string): void {
  const k = l.ust;
  const [T, S] = [PLACE.top, PLACE.sleeve];
  const plainSleeve = (cuff: 'manset' | 'orgu' | 'kisa' | 'duz', colour = c, extra?: () => void) =>
    b.in(S, () => {
      b.fill(S, colour);
      if (k === UST.kapusonlu || k === UST.cizgili) b.weave(S, 0.6, 0.1, 0.22, 'orgu');
      else b.weave(S, 0.6, 0.06, 0.08, 'dokuma');
      extra?.();
      b.creases(96, 262, 180, 90, 8, 0.12, 0.7);
      b.creases(96, 150, 200, 150, 5, 0.5, 0.42);
      if (cuff !== 'kisa') b.creases(96, 420, 180, 90, 7, -0.1, 0.7);
      if (cuff === 'orgu') ribs(b, S.w, 470, 42);
      else if (cuff === 'manset') (b.line([[0, 466], [S.w, 466]], 2.5, -0.7, 'rgba(0,0,0,0.3)'), b.stitch([[0, 472], [S.w, 472]]), button(b, 30, 488));
      else if (cuff === 'kisa') (b.line([[0, 262], [S.w, 262]], 1.8, -0.5, 'rgba(0,0,0,0.25)'), b.stitch([[0, 266], [S.w, 266]]));
      else hem(b, S.w, 490);
    });
  const body = (draw: () => void, colour = c, weave: Parameters<Brush['weave']>[4] = 'dokuma', f = 0.6) =>
    b.in(T, () => {
      b.fill(T, colour);
      b.weave(T, 0.7, weave === 'orgu' ? 0.1 : 0.06, weave === 'orgu' ? 0.25 : 0.08, weave);
      draw();
      drape(b, f);
      b.line([[0, 506], [T.w, 506]], 12, 0, 'rgba(0,0,0,0.12)');
    });
  const collar = (colour: string) =>
    b.in(PLACE.collar, () => {
      b.fill(PLACE.collar, colour);
      b.weave(PLACE.collar, 0.55, 0.05, 0.06, k === UST.kapusonlu || k === UST.cizgili ? 'fitil' : 'dokuma');
      b.stitch([[0, 88], [128, 88]]);
      b.line([[0, 94], [128, 94]], 5, 0, 'rgba(0,0,0,0.25)');
    });
  switch (k) {
    case UST.polo:
      body(() => {
        placket(b, Y(1.35));
        b.line([[M - 12, Y(1.35)], [M + 12, Y(1.35)]], 1.7, -0.5, 'rgba(0,0,0,0.25)');
        for (const y of [1.455, 1.415, 1.375]) button(b, M, Y(y));
        b.spot(X(-0.09), Y(1.36), 7, 9, against(c), 0.9);
        hem(b, T.w);
      });
      plainSleeve('kisa', c, () => ribs(b, S.w, 262, 24));
      return collar(blend(c, against(c), 0.12));
    case UST.kareli:
      body(() => {
        plaid(b, T, c, 32, 64);
        placket(b);
        for (let y = 1.43; y > 0.95; y -= 0.085) button(b, M, Y(y));
        pocket(b, X(0.09), Y(1.335), 46, 88);
        hem(b, T.w);
      });
      plainSleeve('manset', c, () => plaid(b, S, c, 48, 52));
      return collar(blend(c, dark(c, 0.75), 0.3));
    case UST.cizgili: {
      const paper = lumen(c) > 0.75 ? '#30384a' : WHITE;
      const bands = (a: Area, from: number, step: number) => { for (let y = from; y < a.h - 30; y += step) (b.col.fillStyle = c), b.col.fillRect(0, y, a.w, step * 0.42); };
      body(() => (bands(T, 74, 41), ribs(b, T.w, 478, 34)), paper, 'orgu', 0.42);
      plainSleeve('orgu', paper, () => bands(S, 58, 39));
      return collar(c);
    }
    case UST.kapusonlu:
      body(() => {
        for (const m of [-1, 1]) (b.line([[X(m * 0.05), Y(1.1)], [X(m * 0.115), Y(1.03)]], 2.4, -0.6, 'rgba(0,0,0,0.35)'), b.line([[X(m * 0.115), Y(1.03)], [X(m * 0.125), Y(0.965)]], 2, -0.5, 'rgba(0,0,0,0.3)'));
        b.line([[X(-0.05), Y(1.1)], [X(0.05), Y(1.1)]], 2, -0.5, 'rgba(0,0,0,0.3)');
        letters(b, 'BİGA', M, Y(1.255), 27, against(c), 1.9);
        ribs(b, T.w, 478, 34);
      }, c, 'orgu', 0.55);
      plainSleeve('orgu');
      return collar(c);
    case UST.ceket:
      body(() => {
        opening(b, 1.13, 0.085);
        // Lapels: folded back along the opening, notched above the chest.
        for (const m of [-1, 1]) {
          const p: Line = [[X(m * 0.085), 0], [X(m * 0.14), Y(1.4)], [X(m * 0.105), Y(1.375)], [X(m * 0.128), Y(1.352)], [M + m * 5, Y(1.13)]];
          b.col.fillStyle = light(c, 0.07);
          b.col.beginPath();
          p.forEach(([x, y], i) => (i ? b.col.lineTo(x, y) : b.col.moveTo(x, y)));
          b.col.fill();
          for (let i = 0; i + 1 < p.length; i++) b.line([p[i]!, p[i + 1]!], 2.6, 0.7, 'rgba(0,0,0,0.42)');
          b.line([[X(m * 0.075), Y(1.03)], [X(m * 0.155), Y(1.035)]], 6, 0.5, 'rgba(0,0,0,0.3)');
        }
        b.line([[M + 5, Y(1.13)], [M + 7, 512]], 2, -0.6, 'rgba(0,0,0,0.4)');
        for (const y of [1.105, 1.015]) button(b, M - 5, Y(y), 5, dark(c, 0.6));
        b.line([[X(0.075), Y(1.31)], [X(0.12), Y(1.318)]], 7, 0.4, 'rgba(255,255,255,0.35)');
      }, c, 'dokuma', 0.42);
      plainSleeve('duz', c, () => ((b.col.fillStyle = WHITE), b.col.fillRect(0, 499, S.w, 13)));
      return collar(WHITE);
    case UST.yelek:
      body(() => {
        opening(b, 1.24, 0.075);
        b.line([[M, Y(1.24)], [M, 512]], 2, -0.6, 'rgba(0,0,0,0.4)');
        for (let y = 1.225; y > 0.95; y -= 0.065) button(b, M - 4, Y(y), 4.4, dark(c, 0.55));
        for (const m of [-1, 1]) b.line([[X(m * 0.06), Y(1.08)], [X(m * 0.125), Y(1.09)]], 6, 0.5, 'rgba(0,0,0,0.3)');
      }, c, 'orgu', 0.35);
      plainSleeve('manset', WHITE);
      return collar(WHITE);
    case UST.tulum:
      body(() => {
        zip(b, 10);
        for (const m of [-1, 1]) pocket(b, X(m * 0.09), Y(1.34), 52, 92, true);
        b.line([[0, Y(1.055)], [T.w, Y(1.055)]], 20, 0.35, 'rgba(0,0,0,0.12)');
        for (const d of [-11, 11]) b.stitch([[0, Y(1.055) + d], [T.w, Y(1.055) + d]]);
        // Grease that no longer comes out.
        for (let i = 0; i < 7; i++) b.spot(X((b.random() - 0.5) * 0.26), Y(0.98 + b.random() * 0.3), 8 + b.random() * 16, 12 + b.random() * 24, '#1d1a17', 0.16);
      });
      plainSleeve('manset');
      return collar(c);
    case UST.forma: {
      const second = lumen(c) > 0.8 ? '#1f2a44' : WHITE;
      body(() => {
        b.col.fillStyle = second;
        for (let x = M - 14 - 56 * 4; x < T.w; x += 56) b.col.fillRect(x, 0, 28, T.h);
        for (const x of [0, T.w]) letters(b, '17', x, Y(1.22), 78, dark(c, 0.55), 1.9);
        letters(b, '17', X(-0.085), Y(1.335), 22, dark(c, 0.55), 1.9);
        hem(b, T.w);
      }, c, 'dokuma', 0.5);
      plainSleeve('kisa', c, () => ((b.col.fillStyle = second), b.col.fillRect(0, 246, S.w, 22)));
      return collar(second);
    }
    case UST.cicekli:
      body(() => (flowers(b, T, c, 9, 2), hem(b, T.w)), c, 'dokuma', 0.7);
      plainSleeve('duz', c, () => flowers(b, S, c, 11, 1.5));
      return collar(c);
    case UST.reflektor: {
      const band = (w: number, y: number) => (b.line([[0, y], [w, y]], 38, 0.25, '#e6d84a'), b.line([[0, y], [w, y]], 22, 0.3, '#d5d9db'), b.line([[0, y], [w, y]], 20, 0, 'rgba(120,126,130,0.35)', [1.5, 2.5]));
      body(() => {
        band(T.w, Y(1.2));
        band(T.w, Y(1.05));
        for (const m of [-1, 1]) (b.line([[X(m * 0.115), 0], [X(m * 0.115), Y(1.2) - 18]], 15, 0.25, '#d5d9db'), b.line([[X(m * 0.36), 0], [X(m * 0.36), Y(1.2) - 18]], 15, 0.25, '#d5d9db'));
        zip(b, 6);
        for (const x of [0, T.w]) letters(b, 'BİGA', x, Y(1.33), 30, against(c), 1.9);
        ribs(b, T.w, 478, 34);
      }, c, 'dokuma', 0.5);
      plainSleeve('orgu', c, () => band(S.w, 330));
      return collar(dark(c, 0.55));
    }
  }
}

// ------------------------------------------------------------ trousers: 0.25 and 0.75 across are the sides
function legs(b: Brush, l: LookData, c: string): void {
  const a = PLACE.leg;
  const V = (y: number) => (1 - (y - SPAN.leg[0]) / (SPAN.leg[1] - SPAN.leg[0])) * a.h;
  const work = l.ust === UST.tulum;
  const k = work ? -1 : l.alt;
  b.in(a, () => {
    b.fill(a, c);
    if (k === ALT.salvar) {
      // Flowers are for women; a farmer's are of plain cloth.
      if (l.figur === 1) flowers(b, a, c, 5, 1.4);
      else b.weave(a, 0.6, 0.07, 0.1, 'dokuma');
      for (let i = 0; i < 16; i++) { const x = (i + 0.3 + b.random() * 0.4) * 16; b.soft([[x, 0], [x + (b.random() - 0.5) * 18, 260], [x + (b.random() - 0.5) * 14, 512]], 11, i & 1 ? 0.6 : -0.65, i & 1 ? 0.06 : -0.16); }
      return ribs(b, a.w, 470, 42);
    }
    b.weave(a, 0.55, 0.05, 0.08, k === ALT.kargo || work ? 'kot' : 'dokuma');
    if (k === ALT.esofman) {
      for (const x of [64, 192]) for (const d of [-7, 7]) b.line([[x + d, 0], [x + d, 512]], 6, 0.2, against(c));
      ribs(b, a.w, 476, 36);
    } else for (const x of [64, 192]) (b.line([[x, 0], [x, 512]], 2, -0.5, 'rgba(0,0,0,0.25)'), b.stitch([[x + 4, 0], [x + 4, 512]]));
    if (k === ALT.kargo || work) for (const y of [0.6, 0.4]) (b.line([[70, V(y)], [186, V(y)]], 2, -0.5, 'rgba(0,0,0,0.25)'), b.stitch([[70, V(y) + 4], [186, V(y) + 4]]));
    if (work) for (let i = 0; i < 6; i++) b.spot(60 + b.random() * 136, V(0.35 + b.random() * 0.35), 8 + b.random() * 14, 8 + b.random() * 18, '#1d1a17', 0.17);
    b.creases(128, V(0.5), 150, 60, 7, 0.1, 0.75);
    b.creases(6, V(0.5), 100, 70, 6, 0.1, 0.85);
    b.creases(250, V(0.5), 100, 70, 6, -0.1, 0.85);
    b.creases(128, V(0.86), 170, 60, 6, 0.4, 0.6);
    b.creases(128, V(0.14), 200, 60, 9, 0.06, 0.9);
    if (k === ALT.sort) hem(b, a.w, V(0.53) - 14);
    else if (k !== ALT.esofman) hem(b, a.w, 494);
  });
  b.in(PLACE.pelvis, () => {
    const p = PLACE.pelvis;
    b.fill(p, c);
    b.weave(p, 0.55, 0.05, 0.08, 'dokuma');
    if (k === ALT.esofman || k === ALT.sort || k === ALT.salvar) (ribs(b, p.w, 0, 14), k !== ALT.salvar && [-1, 1].forEach((m) => b.line([[64 + m * 2, 12], [64 + m * 7, 34]], 2.4, 0.7, against(c))));
    else {
      b.line([[0, 7], [p.w, 7]], 11, 0.5, work ? dark(c, 0.3) : 'rgba(32,24,18,0.92)');
      b.line([[64, 13], [64, 70], [60, 84]], 2, -0.6, 'rgba(0,0,0,0.35)');
    }
    for (const m of [-1, 1]) b.line([[64 + m * 17, 14], [64 + m * 24, 38], [64 + m * 31, 46]], 2, -0.7, 'rgba(0,0,0,0.35)');
    b.creases(64, 84, 70, 40, 5, 0.3, 0.6);
  });
}

function shoes(b: Brush, l: LookData, c: string): void {
  const a = PLACE.shoe;
  // From heel (top) to toe; the middle is the top of the foot.
  b.in(a, () => {
    b.fill(a, c);
    b.weave(a, 0.6, 0.06, 0.14, l.ayakkabi === AYAK.spor ? 'dokuma' : 'deri');
    const mark = against(c);
    if (l.ayakkabi === AYAK.spor) {
      for (const m of [-1, 1]) for (let i = 0; i < 3; i++) b.line([[64 + m * 24, 96 + i * 15], [64 + m * 52, 122 + i * 15]], 6, 0.3, mark);
      b.line([[64, 40], [64, 160]], 34, 0.1, light(c, 0.25));
      b.line([[8, 212], [40, 196], [88, 196], [120, 212]], 2.4, -0.7, 'rgba(0,0,0,0.35)');
    } else b.line([[6, 188], [40, 176], [88, 176], [122, 188]], 3, -0.8, 'rgba(0,0,0,0.5)');
    for (let i = 0; i < 6; i++) for (const m of [-1, 1]) b.line([[64 - m * 13, 78 + i * 15], [64 + m * 13, 86 + i * 15]], 3.6, 0.75, l.ayakkabi === AYAK.spor ? '#e9e6de' : '#c9b98f');
    b.line([[30, 0], [30, 90]], 2, -0.5, 'rgba(0,0,0,0.35)');
    b.line([[98, 0], [98, 90]], 2, -0.5, 'rgba(0,0,0,0.35)');
  });
}

function extras(b: Brush, l: LookData): void {
  const cloth = (i: number) => COLOURS.kumas[i]!;
  if (l.sapka && l.sapka !== SAPKA.yok) {
    const [a, c] = [PLACE.hat, cloth(l.sapkaRenk)];
    // Around the head, from the crown (top) to the rim.
    b.in(a, () => {
      b.fill(a, c);
      switch (l.sapka) {
        case SAPKA.bere:
          b.weave(a, 1.1, 0.14, 0.5, 'orgu');
          return ribs(b, a.w, 196, 60);
        case SAPKA.hasir:
          for (let y = 0; y < 256; y += 6) b.line([[0, y], [256, y]], 3, y % 12 ? 0.5 : -0.5, y % 12 ? 'rgba(255,246,214,0.35)' : 'rgba(80,56,20,0.28)');
          for (let x = 0; x < 256; x += 5) b.line([[x, 0], [x + 2, 256]], 1.4, -0.4, 'rgba(80,56,20,0.22)');
          return;
        case SAPKA.kask:
          for (const x of [104, 152]) b.line([[x, 0], [x, 256]], 9, 0, against(c));
          b.line([[0, 236], [256, 236]], 16, 0.4, 'rgba(20,22,26,0.9)');
          return;
        case SAPKA.bone:
          b.weave(a, 0.5, 0.04, 0.06, 'dokuma');
          for (let x = 0; x < 256; x += 21) b.soft([[x, 0], [x + 4, 190]], 9, -0.5, -0.1);
          b.line([[0, 196], [256, 196]], 2.4, -0.7, 'rgba(0,0,0,0.25)');
          return;
        case SAPKA.kep:
          b.weave(a, 0.6, 0.05, 0.1, 'dokuma');
          for (let x = 0; x <= 256; x += 42.67) (b.line([[x, 0], [x, 256]], 2, -0.5, 'rgba(0,0,0,0.25)'), b.stitch([[x + 4, 0], [x + 4, 256]]));
          letters(b, '17', 128, 150, 50, against(c), 1.25);
          return;
        default:
          b.weave(a, 1.1, 0.2, 0.25, 'kot');
          for (let x = 0; x <= 256; x += 64) b.line([[x, 0], [x, 256]], 2, -0.5, 'rgba(0,0,0,0.25)');
      }
    });
  }
  if (l.boyun) {
    const [a, c] = [PLACE.neck, cloth(l.boyunRenk)];
    b.in(a, () => {
      b.fill(a, c);
      if (l.boyun === BOYUN.kravat) {
        for (let i = -256; i < 256; i += 34) b.line([[0, i], [256, i + 256]], 9, 0, against(c));
        b.weave(a, 0.5, 0.05, 0.06, 'dokuma');
      } else if (l.boyun === BOYUN.posu) {
        b.weave(a, 0.6, 0.05, 0.08, 'dokuma');
        for (let y = 0; y < 256; y += 16) for (let x = 0; x < 256; x += 16) if (((x + y) / 16) & 1) b.line([[x + 3, y + 3], [x + 13, y + 13]], 3.4, 0, against(c));
        for (let i = 0; i < 9; i++) b.soft([[b.random() * 256, 0], [b.random() * 256, 256]], 14, i & 1 ? 0.5 : -0.5, -0.08);
      } else {
        b.weave(a, 1, 0.14, 0.45, 'orgu');
        for (const y of [30, 58, 200, 228]) b.line([[0, y], [256, y]], 11, 0, against(c));
      }
    });
  }
  if (l.sirt) {
    const c = cloth(l.sirtRenk);
    const strap = PLACE.strap;
    b.in(strap, () => (b.fill(strap, dark(c, 0.35)), b.weave(strap, 0.5, 0.08, 0.15, 'dokuma'), b.stitch([[7, 0], [7, 256]]), b.stitch([[57, 0], [57, 256]])));
    if (l.sirt === SIRT.kurye) {
      const a = PLACE.box;
      b.in(a, () => {
        b.fill(a, c);
        b.line([[0, 128], [256, 128]], 78, 0, against(c));
        letters(b, 'KURYE', 128, 128, 58, c, 1.1);
        for (const [p, q] of [[[4, 4], [252, 4]], [[252, 4], [252, 252]], [[252, 252], [4, 252]], [[4, 252], [4, 4]]] as [[number, number], [number, number]][]) b.line([p, q], 8, 0.5, 'rgba(20,22,26,0.55)');
      });
    } else {
      const a = PLACE.bag;
      b.in(a, () => {
        b.fill(a, c);
        b.weave(a, 0.6, 0.08, 0.14, 'kot');
        // The middle of the outer side is at the seam of the picture: 0 and 1 across.
        for (const x of [0, 256]) (b.line([[x - 52, 128], [x + 52, 128]], 3, -0.7, 'rgba(0,0,0,0.45)'), b.line([[x - 52, 128], [x - 52, 226]], 2.4, -0.6, 'rgba(0,0,0,0.35)'), b.line([[x + 52, 128], [x + 52, 226]], 2.4, -0.6, 'rgba(0,0,0,0.35)'), b.line([[x - 40, 124], [x + 40, 124]], 4, 0.6, 'rgba(210,210,206,0.8)', [2, 2]));
        b.line([[0, 40], [256, 40]], 4, -0.7, 'rgba(0,0,0,0.45)');
        b.creases(64, 180, 90, 100, 5, 0.1, 0.5);
        b.creases(192, 180, 90, 100, 5, -0.1, 0.5);
      });
    }
  }
  if (l.onluk) {
    const [a, c] = [PLACE.apron, cloth(l.onlukRenk)];
    b.in(a, () => {
      b.fill(a, c);
      b.weave(a, 0.6, 0.07, 0.1, 'kot');
      const top = l.onluk === 1 ? 138 : 60;
      for (const [p, q] of [[[72, top], [184, top]], [[72, top], [72, top + 62]], [[184, top], [184, top + 62]], [[72, top + 62], [184, top + 62]], [[128, top], [128, top + 62]]] as [[number, number], [number, number]][]) (b.line([p, q], 2, -0.5, 'rgba(0,0,0,0.3)'), b.stitch([[p[0] + 3, p[1] + 3], [q[0] + 3, q[1] + 3]]));
      b.creases(128, 215, 210, 60, 5, 0.05, 0.6);
      for (const x of [6, 250]) b.stitch([[x, 0], [x, 256]]);
      b.stitch([[0, 249], [256, 249]]);
    });
  }
}

/** Colours, and normals as bytes, of what a look needs. */
export function draw(l: LookData): { colour: CanvasRenderingContext2D; normal: Uint8Array } {
  const [col, hgt] = [sheet(SIZE, SIZE), sheet(SIZE, SIZE)];
  for (const [g, fill] of [[col, '#ffffff'], [hgt, 'rgb(128,128,128)']] as const) (g.fillStyle = fill), g.fillRect(0, 0, SIZE, SIZE);
  const b = new Brush(col, hgt, random(977));
  const cloth = (i: number) => COLOURS.kumas[i]!;
  if (OWN_TOP.includes(l.ust)) tops(b, l, cloth(l.ustRenk));
  if (ownLeg(l)) legs(b, l, cloth(l.altRenk));
  if (OWN_SHOE.includes(l.ayakkabi)) shoes(b, l, cloth(l.ayakkabiRenk));
  extras(b, l);
  b.in(PLACE.face, () => drawFace(b, l));
  b.in(PLACE.eye, () => drawEye(b, l, PLACE.eye.w));
  return { colour: col, normal: slopes(hgt.getImageData(0, 0, SIZE, SIZE).data, SIZE, SIZE) };
}
