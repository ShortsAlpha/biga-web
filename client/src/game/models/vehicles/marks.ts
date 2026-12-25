import type { SignAt } from './model';
import type { Body } from './body';

/** Badges and lettering of the makes, drawn by hand in simplified form; part of the picture in signs.ts. */
export type Badge = 'fiat' | 'tofas' | 'renault' | 'dacia' | 'ford' | 'massey' | 'karsan';
const BADGES: readonly Badge[] = ['fiat', 'tofas', 'renault', 'dacia', 'ford', 'massey', 'karsan'];
const WORDS = {
  EGEA: 'krom', CLIO: 'krom', DUSTER: 'krom', 'Doblò': 'krom', TRANSIT: 'krom', 'ŞAHİN': 'krom', 'DOĞAN': 'krom', 'TOFAŞ': 'krom', ISUZU: 'krom', 'D-MAX': 'krom',
  'MASSEY FERGUSON': 'beyaz', MONDIAL: 'beyaz', KARSAN: 'krom', JEST: 'krom',
} as const;
export type Word = keyof typeof WORDS;
const LIST = Object.keys(WORDS) as Word[];
export const MARKS: readonly string[] = [...BADGES, ...LIST];
/** Size of a word's field in pixels, and the height of its capitals in it. */
const [TW, TH, CAP] = [336, 58, 36];
const S = 128;
/** Place in the picture, in pixels: x, y, width, height. */
export function markAt(text: string): [number, number, number, number] {
  const b = BADGES.indexOf(text as Badge);
  if (b >= 0) return [640 + b * S, 1024 + 772, S, S];
  const i = Math.max(0, LIST.indexOf(text as Word));
  return i < 8 ? [640 + (i % 4) * TW, 1024 + 904 + Math.floor(i / 4) * (TH + 2), TW, TH] : [1032 + ((i - 8) % 3) * TW, 1024 + 520 + Math.floor((i - 8) / 3) * (TH + 2), TW, TH];
}

export function drawMarks(g: CanvasRenderingContext2D): void {
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  const metal = (x: number, y: number, h: number) => {
    const m = g.createLinearGradient(x, y, x, y + h);
    for (const [at, c] of [[0, '#fbfcfd'], [0.45, '#b9c0c6'], [0.55, '#7f878e'], [1, '#e4e8eb']] as const) m.addColorStop(at, c);
    return m;
  };
  const text = (t: string, x: number, y: number, w: number, font: string) => {
    g.save();
    g.font = font;
    g.translate(x, y);
    g.scale(Math.min(1, w / g.measureText(t).width), 1);
    g.fillText(t, 0, 0);
    g.restore();
  };
  for (const t of LIST) {
    const [x, y] = markAt(t);
    g.save();
    g.font = `${t === 'Doblò' ? 'italic ' : ''}900 ${CAP / 0.716}px Arial, sans-serif`;
    g.translate(x + TW / 2, y + 11 + CAP);
    g.scale(Math.min(1, (TW - 12) / g.measureText(t).width), 1);
    if (WORDS[t] === 'krom') {
      // A dark edge below, so that one can read it on white paint too.
      g.strokeStyle = '#1d2125';
      g.lineWidth = 7;
      g.strokeText(t, 0, 1);
      g.fillStyle = metal(0, -CAP, CAP);
    } else g.fillStyle = '#f4f3ee';
    g.fillText(t, 0, 0);
    g.restore();
  }
  for (const b of BADGES) {
    const [x, y] = markAt(b);
    const [cx, cy] = [x + S / 2, y + S / 2];
    const round = (rx: number, ry: number, fill: string | CanvasGradient) => {
      g.fillStyle = fill;
      g.beginPath();
      g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    };
    const shape = (pts: [number, number][], fill: string | CanvasGradient) => {
      g.fillStyle = fill;
      g.beginPath();
      for (const [a, c] of pts) g.lineTo(cx + a, cy + c);
      g.closePath();
      g.fill();
    };
    if (b === 'fiat' || b === 'tofas') {
      round(61, 61, metal(x, y, S));
      round(53, 53, b === 'fiat' ? '#8f1320' : '#173a7a');
      g.fillStyle = '#f3f5f6';
      if (b === 'fiat') text('FIAT', cx, cy + 19, 86, '700 56px "Arial Narrow", Arial, sans-serif');
      else text('TOFAŞ', cx, cy + 11, 92, '900 32px Arial, sans-serif');
    } else if (b === 'renault') {
      // A standing diamond, hollow, folded along its middle.
      const ring = (k: number): [number, number][] => [[0, -61 * k], [45 * k, 0], [0, 61 * k], [-45 * k, 0]];
      shape(ring(1), '#4a5057');
      shape(ring(0.95), metal(x, y, S));
      shape([[0, -58], [43, 0], [0, 58], [0, 26], [19, 0], [0, -26]], 'rgba(40,46,52,.35)');
      shape(ring(0.42), '#15171a');
    } else if (b === 'dacia') {
      const plate_ = (k: number): [number, number][] => [[-60 * k, -26 * k], [-50 * k, -33 * k], [50 * k, -33 * k], [60 * k, -26 * k], [42 * k, 27 * k], [30 * k, 33 * k], [-30 * k, 33 * k], [-42 * k, 27 * k]];
      shape(plate_(1), '#4a5057');
      shape(plate_(0.95), metal(x, cy - 33, 66));
      g.fillStyle = '#2a3138';
      text('DACIA', cx, cy + 7, 84, '900 27px Arial, sans-serif');
    } else if (b === 'ford') {
      round(62, 27, metal(x, cy - 27, 54));
      round(58, 23.5, '#0f3d91');
      g.fillStyle = '#f5f7f9';
      text('Ford', cx, cy + 12, 84, 'italic 700 40px Georgia, "Times New Roman", serif');
    } else if (b === 'massey') {
      // Three triangles leaning on each other.
      for (const [dx, dy, c] of [[-26, 22, '#c4161c'], [26, 22, '#c4161c'], [0, -20, '#c4161c']] as const) {
        const tri = (k: number): [number, number][] => [[dx, dy - 38 * k], [dx + 36 * k, dy + 25 * k], [dx - 36 * k, dy + 25 * k]];
        shape(tri(1), '#eef0f1');
        shape(tri(0.76), c);
        shape(tri(0.36), '#eef0f1');
      }
    } else {
      g.fillStyle = '#eef0f1';
      g.beginPath();
      g.roundRect(cx - 52, cy - 44, 104, 88, 12);
      g.fill();
      shape([[-40, -34], [-22, -34], [-22, -7], [8, -34], [34, -34], [-4, 0], [34, 34], [8, 34], [-22, 7], [-22, 34], [-40, 34]], '#c4161c');
    }
  }
  g.textBaseline = 'middle';
}

/** Letters `cap` metres high; on the skin of nose (-1) or tail (1), x from the middle, tilted as the sheet metal is. */
export function word(b: Body, signs: SignAt[], end: -1 | 1, text: Word, x: number, y: number, cap: number, o: { only?: number; off?: number } = {}): void {
  const h = (cap * TH) / CAP;
  put(b, signs, end, { what: 'yazi', text, w: (h * TW) / TH, h, ...(o.only ? { only: o.only } : {}) }, x, y, o.off ?? 0.006);
}
export function badge(b: Body, signs: SignAt[], end: -1 | 1, text: Badge, x: number, y: number, size: number, off = 0.008): void {
  put(b, signs, end, { what: 'rozet', text, w: size, h: size }, x, y, off);
}
function put(b: Body, signs: SignAt[], end: -1 | 1, s: Pick<SignAt, 'what' | 'text' | 'w' | 'h' | 'only'>, x: number, y: number, off: number): void {
  const [p, n] = b.round(end, Math.abs(x), y);
  const m = Math.sign(x) || 1;
  signs.push({ ...s, x: p[0] * m + n[0] * m * off, y: p[1] + n[1] * off, z: p[2] + n[2] * off, ry: Math.atan2(n[0] * m, n[2]), rx: -Math.asin(n[1]) });
}
/** Free lettering: `ry` turns it as in `SignAt`. */
export const free = (text: Word, x: number, y: number, z: number, ry: number, cap: number, rx = 0): SignAt => ({ what: 'yazi', text, x, y, z, ry, rx, w: (cap * TW) / CAP, h: (cap * TH) / CAP });
