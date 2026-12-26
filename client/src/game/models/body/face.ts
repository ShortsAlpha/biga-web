import type { Brush } from './paint';

/** What is painted on a face. Colours are those of the finished picture; the common one gets them relative to skin. */
export interface FaceLook {
  woman: boolean;
  /** 0 young to 1 old. */
  age: number;
  lip: string; line: string; brow: string; blush: string; shade: string; light: string; beard: string;
  /** Shadow of a shaved or growing beard, 0 to 1. */
  stubble: number;
  /** Brows: how high they arch in metres, thickness around 1, rise outwards in metres, where they begin beside the nose. */
  brows: { arch: number; thick: number; tilt: number; gap: number };
  /** Lips around 1. */
  full: number;
  freckles?: string;
}

const LOW = 1.54;
const TALL = 0.24;
/** Draws on an area of 512 pixels a side. `warp` as for the corners of the head. */
export function paintFace(b: Brush, o: FaceLook, warp: (u: number) => number): void {
  const g = b.col;
  const Y = (y: number) => (1 - (y - LOW) / TALL) * 512;
  /** Sideways place of something at x metres on a face about 7 cm to either side. */
  const X = (x: number, r = 0.073) => warp(0.5 + Math.asin(Math.max(-1, Math.min(1, x / r))) / (Math.PI * 2)) * 512;
  type P = [number, number][];
  const px = (p: P): P => p.map(([x, y]) => [X(x), Y(y)]);
  /** A soft stroke in a colour, darkest in its middle. */
  const wash = (p: P, width: number, colour: string, alpha: number, height = 0) => {
    const q = px(p);
    g.save();
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = colour;
    g.globalAlpha = 1 - (1 - Math.min(0.95, alpha)) ** (1 / 6);
    for (let i = 6; i > 0; i--) {
      g.lineWidth = (width * i) / 6;
      g.beginPath();
      g.moveTo(...q[0]!);
      for (let k = 1; k < q.length - 1; k++) { const e = k === q.length - 2 ? q[k + 1]! : [(q[k]![0] + q[k + 1]![0]) / 2, (q[k]![1] + q[k + 1]![1]) / 2]; g.quadraticCurveTo(...q[k]!, e[0]!, e[1]!); }
      if (q.length === 2) g.lineTo(...q[1]!);
      g.stroke();
    }
    g.restore();
    if (height) b.soft(q, width, height);
  };
  const shape = (p: P, colour: string, alpha: number) => {
    const q = px(p);
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = colour;
    g.beginPath();
    const n = q.length;
    g.moveTo((q[n - 1]![0] + q[0]![0]) / 2, (q[n - 1]![1] + q[0]![1]) / 2);
    q.forEach((a, i) => { const e = q[(i + 1) % n]!; g.quadraticCurveTo(...a, (a[0] + e[0]) / 2, (a[1] + e[1]) / 2); });
    g.fill();
    g.restore();
  };
  const spot = (x: number, y: number, rx: number, ry: number, colour: string, alpha: number, height = 0) => b.spot(X(x), Y(y), rx, ry, colour, alpha, height);
  const mirror = (f: (m: number) => void) => (f(-1), f(1));
  const { woman, age } = o;

  // Colour in cheeks, nose and chin; hollows below the cheekbones and at the temples.
  mirror((m) => {
    spot(m * 0.043, 1.634, 66, 44, o.blush, woman ? 0.42 : 0.32);
    wash([[m * 0.064, 1.632], [m * 0.052, 1.614], [m * 0.04, 1.599]], 40, o.shade, (woman ? 0.14 : 0.22) + age * 0.12);
    spot(m * 0.063, 1.69, 40, 50, o.shade, 0.16);
  });
  spot(0, 1.629, 34, 24, o.blush, 0.34);
  spot(0, 1.567, 40, 22, o.blush, 0.16);
  spot(0, 1.706, 90, 34, o.light, 0.16);
  if (o.stubble) {
    spot(0, 1.571, 150, 64, o.beard, o.stubble * 0.6);
    mirror((m) => spot(m * 0.054, 1.596, 52, 60, o.beard, o.stubble * 0.5));
    spot(0, 1.609, 52, 12, o.beard, o.stubble * 0.6);
    g.strokeStyle = o.beard;
    for (let i = 0; i < 1500 * o.stubble; i++) {
      const x = (b.random() - 0.5) * 0.128;
      const a = Math.abs(x);
      const top = a < 0.026 ? (b.random() < 0.3 ? 1.614 : 1.585) : 1.588 + (a - 0.026) * 1.1;
      const y = 1.55 + b.random() * (top - 1.55);
      if (a < 0.026 && y > 1.585 && y < 1.6055) continue;
      g.globalAlpha = 0.25 + b.random() * 0.3;
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(X(x), Y(y));
      g.lineTo(X(x) + (b.random() - 0.5) * 2, Y(y) + 2.2);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  // Nose: shade beside the bridge, light on it, wings and nostrils, shade below.
  mirror((m) => {
    wash([[m * 0.0115, 1.683], [m * 0.0088, 1.664], [m * 0.0098, 1.645], [m * 0.0142, 1.63]], 13, o.shade, woman ? 0.24 : 0.32);
    wash([[m * 0.0125, 1.633], [m * 0.0165, 1.626], [m * 0.0122, 1.619]], 5, o.shade, 0.6, -0.25);
    b.spot(X(m * 0.0066), Y(1.6188), 7, 4.4, o.line, 0.9, -0.5);
  });
  wash([[0, 1.676], [0, 1.655], [0, 1.634]], 9, o.light, 0.32);
  spot(0, 1.6275, 9, 7, o.light, 0.3);
  wash([[-0.011, 1.6155], [0, 1.614], [0.011, 1.6155]], 9, o.shade, 0.42);
  wash([[0, 1.6135], [0, 1.607]], 7, o.shade, 0.22, -0.1);

  mirror((m) => {
    // Socket, crease of the lid, the shade under the eye.
    spot(m * 0.0165, 1.6735, 15, 17, o.shade, 0.42);
    spot(m * 0.032, 1.6745, 44, 13, o.shade, woman ? 0.4 : 0.34);
    wash([[m * 0.0165, 1.6715], [m * 0.031, 1.6785], [m * 0.0475, 1.67]], 4, o.shade, 0.7, -0.3);
    wash([[m * 0.018, 1.6575], [m * 0.031, 1.6525], [m * 0.045, 1.6585]], 9, o.shade, 0.24 + age * 0.3, age > 0.6 ? -0.5 : 0);
    // An eye for those seen from afar; close by the real one lies over it, and the lids take their edges from here.
    b.spot(X(m * 0.0312), Y(1.6655), 16, 6.5, o.light, 0.9);
    b.dot(X(m * 0.0312), Y(1.6655), 6.4, o.line, 0);
    wash([[m * 0.0175, 1.6655], [m * 0.031, 1.6713], [m * 0.0462, 1.666]], woman ? 5 : 4, o.line, 0.95);
    if (woman) wash([[m * 0.0435, 1.6675], [m * 0.0488, 1.6692]], 3, o.line, 0.7);
    wash([[m * 0.02, 1.6618], [m * 0.031, 1.6598], [m * 0.0445, 1.6635]], 2.4, o.shade, 0.75);
    // Brow: a soft body, then hair by hair.
    const { arch, thick, tilt, gap } = o.brows;
    const t0 = 0.0024 * thick * (woman ? 0.92 : 1);
    const spine = (t: number): [number, number] => [gap + t * 0.0385, 1.6852 + arch * (woman ? 0.72 : 1) * Math.sin(Math.min(1, t * 1.32) * Math.PI * 0.6) + tilt * t - 0.009 * Math.max(0, t - 0.68)];
    const w = (t: number) => t0 * (0.72 + 0.5 * Math.sin(Math.min(1, t * 1.9) * Math.PI * 0.5)) * (1 - 0.8 * t ** 2.2);
    const up = [0, 0.16, 0.36, 0.56, 0.76, 0.95].map((t): [number, number] => { const [x, y] = spine(t); return [m * x, y + w(t)]; });
    const down = [0.95, 0.76, 0.56, 0.36, 0.16, 0.02].map((t): [number, number] => { const [x, y] = spine(t); return [m * x, y - w(t)]; });
    shape([...up, ...down], o.brow, 0.62);
    for (let i = 0; i < (woman ? 70 : 105); i++) {
      const t = b.random() * 0.97;
      const [x, y] = spine(t);
      const q = (b.random() - 0.5) * 2.2;
      const l = 0.0042 * (0.7 + b.random() * 0.6);
      g.globalAlpha = 0.5 + b.random() * 0.35;
      b.line(px([[m * (x - l * 0.3), y + q * w(t) - 0.0009], [m * (x + l), y + q * w(t) * 0.6 + 0.0021 * (1 - t * 1.7)]]), 1.6, 0.14, o.brow);
    }
    g.globalAlpha = 1;
    // Fold from the nose to the mouth, corner of the mouth, the feet of crows.
    wash([[m * 0.0185, 1.624], [m * 0.027, 1.609], [m * 0.031, 1.592]], 9, o.shade, 0.12 + age * 0.4, -0.5 * age);
    wash([[m * 0.0262, 1.5985], [m * 0.0285, 1.592], [m * 0.0285, 1.584 - age * 0.006]], 7, o.shade, 0.18 + age * 0.2, -0.25 * age);
    if (age > 0.4) for (const d of [0.0055, 0, -0.006]) wash([[m * 0.0505, 1.666 + d * 0.4], [m * 0.057, 1.666 + d], [m * 0.0635, 1.6655 + d * 2]], 3.6, o.shade, 0.45 * age, -0.45 * age);
  });
  if (age > 0.4) {
    for (const y of [1.7045, 1.7125, 1.7205]) wash([[-0.043, y - 0.002], [-0.018, y + 0.0015], [0.004, y - 0.0004], [0.022, y + 0.0014], [0.043, y - 0.002]], 5.5, o.shade, 0.36 * age, -0.5 * age);
    mirror((m) => wash([[m * 0.0055, 1.6815], [m * 0.0062, 1.69], [m * 0.0048, 1.696]], 4, o.shade, 0.38 * age, -0.4 * age));
  }
  if (o.freckles) for (let i = 0; i < 95; i++) {
    const x = (b.random() - 0.5) * 0.098 * (0.4 + b.random() * 0.6);
    const y = 1.622 + b.random() * 0.032;
    g.globalAlpha = 0.45 + b.random() * 0.45;
    b.dot(X(x), Y(y), 1 + b.random() * 1.4, o.freckles, 0);
  }
  g.globalAlpha = 1;

  // Mouth: the upper lip in its own shade, light on the lower, a dark line between them.
  const f = o.full * (1 - age * 0.3);
  const y0 = 1.5976;
  const c = woman ? 0.0232 : 0.0245;
  shape([[-c, y0], [-0.0145, y0 + 0.0042 * f], [-0.0048, y0 + 0.0082 * f], [0, y0 + 0.0062 * f], [0.0048, y0 + 0.0082 * f], [0.0145, y0 + 0.0042 * f], [c, y0], [0.012, y0 - 0.0002], [0, y0 - 0.0008], [-0.012, y0 - 0.0002]], o.lip, woman ? 0.95 : 0.78);
  shape([[-c, y0], [-0.012, y0 + 0.0004], [0, y0 - 0.0002], [0.012, y0 + 0.0004], [c, y0], [0.0138, y0 - 0.0068 * f], [0, y0 - 0.0096 * f], [-0.0138, y0 - 0.0068 * f]], o.lip, woman ? 0.88 : 0.66);
  wash([[-0.017, y0 + 0.0026], [0, y0 + 0.0022], [0.017, y0 + 0.0026]], 6, o.shade, 0.35);
  wash([[-0.01, y0 - 0.0045 * f], [0, y0 - 0.0052 * f], [0.01, y0 - 0.0045 * f]], 6, o.light, woman ? 0.32 : 0.2, 0.12);
  wash([[-c - 0.001, y0 - 0.0006], [-0.009, y0 + 0.0007], [0, y0 - 0.0006], [0.009, y0 + 0.0007], [c + 0.001, y0 - 0.0006]], 3, o.line, 0.85, -0.4);
  wash([[-0.016, y0 - 0.0126 * f], [0, y0 - 0.0142 * f], [0.016, y0 - 0.0126 * f]], 9, o.shade, 0.36, -0.1);
  // Neck and jaw lie in shade.
  g.globalAlpha = 0.3;
  b.line([[0, 508], [512, 508]], 24, 0, o.shade);
  g.globalAlpha = 1;
}

/** The front of an eyeball on a square of `n` pixels. */
export function paintEye(b: Brush, n: number, white: string, iris: string, rim: string, shade: string): void {
  const k = n / 128;
  const g = b.col;
  g.fillStyle = white;
  g.fillRect(0, 0, n, n);
  // Corners redder, the lid throws a shade.
  for (const x of [6, 122]) b.spot(x * k, 64 * k, 34 * k, 40 * k, '#a04a3c', 0.35);
  b.dot(64 * k, 64 * k, 30 * k, rim, 0);
  b.dot(64 * k, 64 * k, 27 * k, iris, 0);
  b.spot(64 * k, 76 * k, 19 * k, 13 * k, '#d9b98a', 0.28);
  b.spot(64 * k, 48 * k, 28 * k, 15 * k, rim, 0.6);
  b.dot(64 * k, 64 * k, 12.5 * k, '#050404', 0);
  const s = g.createLinearGradient(0, 34 * k, 0, 72 * k);
  s.addColorStop(0, shade);
  s.addColorStop(1, `${shade.slice(0, 7)}00`);
  g.globalAlpha = 0.6;
  g.fillStyle = s;
  g.fillRect(0, 0, n, 72 * k);
  g.globalAlpha = 1;
  b.dot(74 * k, 54 * k, 4.6 * k, '#ffffff', 0);
}
