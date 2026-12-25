import * as THREE from 'three';
import { STUFF, Shell, type Stuff } from '../shell';

/** Cast rims with five double and with ten thin spokes, a plastic cover on steel, bare steel, tractor and scooter. */
export type WheelStyle = 'jant' | 'jant2' | 'kapak' | 'sac' | 'traktor' | 'motor' | 'golf';
export const WHEEL_STYLES: readonly WheelStyle[] = ['jant', 'jant2', 'kapak', 'sac', 'traktor', 'motor', 'golf'];
/** Which wheels the four variants of a car stand on. */
export const styleOf = (style: WheelStyle, variant: number): WheelStyle => (style === 'jant' ? (['jant', 'jant2', 'kapak', 'jant2'] as const)[variant]! : style === 'sac' && variant === 1 ? 'kapak' : style);

const GREY: Stuff = { color: '#b9bcbd', rough: 0.42, metal: 0.6 };
const SILVER: Stuff = { color: '#c4c8cb', rough: 0.34, metal: 0.55 };
const DISC: Stuff = { color: '#8b8d8f', rough: 0.28, metal: 0.9 };

/** The V over the W in its ring; `at` places a point of the unit circle, a to the right and b up. */
export function emblem(s: Shell, at: (a: number, b: number) => [number, number, number], n: [number, number, number], size: number): void {
  const w = size * 0.15;
  const lines: [number, number][][] = [
    Array.from({ length: 25 }, (_, i): [number, number] => [Math.sin((i / 12) * Math.PI) * 0.93, Math.cos((i / 12) * Math.PI) * 0.93]),
    [[-0.38, 0.8], [-0.06, 0.1]], [[0.38, 0.8], [0.06, 0.1]], [[-0.1, 0.09], [0.1, 0.09]],
    [[-0.74, 0.5], [-0.33, -0.76]], [[-0.33, -0.76], [-0.05, -0.12]], [[-0.1, -0.12], [0.1, -0.12]], [[0.05, -0.12], [0.33, -0.76]], [[0.33, -0.76], [0.74, 0.5]],
  ];
  lines.forEach((l, i) => s.ribbon(l.map(([a, b]) => at(a, b)), n, i ? w : w * 0.8, STUFF.chrome));
}

/** Tread and outer face, all there is to see of a wheel from forty metres. */
export function disc(): THREE.BufferGeometry {
  const s = new Shell();
  s.add(new THREE.CylinderGeometry(1, 1, 1, 13, 1, true).rotateZ(Math.PI / 2), STUFF.tyre);
  s.add(new THREE.CircleGeometry(1, 13).rotateY(Math.PI / 2).translate(0.5, 0, 0), STUFF.tyre);
  s.add(new THREE.CircleGeometry(0.68, 13).rotateY(Math.PI / 2).translate(0.52, 0, 0), { color: '#8f9498', rough: 0.45, metal: 0.4 });
  return s.build();
}

/** Wheel of radius and width 1 around the x axis; instances scale it. The outside looks to +x. 0 far, 1 near, 2 the closest cars. */
export function buildWheel(detail: boolean | 0 | 1 | 2, style: WheelStyle = 'jant'): THREE.BufferGeometry {
  const level = detail === true ? 1 : detail === false ? 0 : detail;
  const s = new Shell();
  const n = level > 1 ? 24 : level ? 14 : 18;
  const ring = (pts: [number, number][], stuff: Stuff, sides = n) => {
    const g = new THREE.LatheGeometry(pts.map(([r, x]) => new THREE.Vector2(r, x)), sides);
    g.rotateZ(-Math.PI / 2);
    s.add(g, stuff);
  };
  const turned = (i: number, of: number, g: THREE.BufferGeometry, stuff: Stuff, x: number, r: number) =>
    s.add(g, stuff, new THREE.Matrix4().makeRotationX((i / of) * Math.PI * 2).multiply(new THREE.Matrix4().makeTranslation(x, r, 0)));
  if (!level) {
    // Seen from afar: a drum with a bright disc.
    ring([[0.92, -0.5], [1, -0.3], [1, 0.3], [0.92, 0.5], [0.72, 0.46]], STUFF.tyre);
    ring([[0.73, 0.44], [0.001, 0.36]], { color: '#8f9498', rough: 0.45, metal: 0.4 });
    ring([[0.001, -0.45], [0.92, -0.5]], STUFF.black);
    return s.build();
  }
  /** A spoke along +y: half width, distance of its face from the wheel's middle and thickness at every radius. */
  const spoke = (i: number, of: number, line: { r: number; w: number; x: number; d: number; z?: number }[], stuff: Stuff) => {
    const c = Math.cos((i / of) * Math.PI * 2);
    const q = Math.sin((i / of) * Math.PI * 2);
    s.sheet(line.map(({ r, w, x, d, z = 0 }) => ([[x - d, z - w], [x - 0.03, z - w], [x, z - w * 0.72], [x, z + w * 0.72], [x - 0.03, z + w], [x - d, z + w]] as const).map(([a, b]): [number, number, number] => [a, r * c - b * q, r * q + b * c])), () => stuff, undefined, { flip: true });
  };
  // Seen from the side, a tyre is a third of the wheel on a tractor and a quarter on a car.
  const q = style === 'traktor' ? 0.6 : style === 'sac' || style === 'kapak' ? 0.68 : style === 'motor' ? 0.7 : 0.715;
  if (level > 1 && style !== 'traktor') {
    // Bead, side wall with two ribs, shoulder, tread with three grooves.
    const wall = (m: number): [number, number][] => [[q, 0.44 * m], [q + 0.03, 0.475 * m], [q + 0.1, 0.5 * m], [q + 0.115, 0.512 * m], [q + 0.13, 0.503 * m], [q + 0.2, 0.492 * m], [q + 0.212, 0.5 * m], [q + 0.225, 0.485 * m], [0.965, 0.44 * m], [0.988, 0.38 * m]];
    const tread: [number, number][] = [0.27, 0, -0.27].flatMap((x): [number, number][] => [[0.999, x + 0.05], [0.965, x + 0.035], [0.965, x - 0.035], [0.999, x - 0.05]]);
    ring([...wall(1), ...tread, ...wall(-1).reverse()].reverse(), STUFF.tyre);
    for (let i = 0; i < 16; i++) for (const m of [-1, 1]) turned(i + (m > 0 ? 0.5 : 0), 16, new THREE.BoxGeometry(0.13, 0.012, 0.022).rotateZ(m * -0.32), STUFF.dark, m * 0.42, 0.98);
  } else ring([[q, -0.44], [q + 0.1, -0.5], [0.95, -0.47], [0.99, -0.36], [1, -0.18], [1, 0.18], [0.99, 0.36], [0.95, 0.47], [q + 0.1, 0.5], [q, 0.44]], STUFF.tyre);

  const rim: Stuff = style === 'traktor' ? { color: '#c9ccc9', rough: 0.45 } : style === 'sac' || style === 'kapak' ? GREY : style === 'golf' ? { color: '#54585b', rough: 0.45, metal: 0.6 } : STUFF.rim;
  ring([[q + 0.018, 0.44], [q + 0.012, 0.46], [q - 0.008, 0.455], [q - 0.022, 0.41], [q - 0.05, 0.28], [q - 0.06, -0.3]], rim);
  ring([[0.001, -0.34], [q, -0.4]], STUFF.dark);
  if (style === 'golf') {
    ring([[0.56, -0.12], [0.56, -0.06], [0.3, -0.06], [0.28, 0.02], [0.001, 0.02]], DISC);
    turned(0.12, 1, new THREE.BoxGeometry(0.2, 0.22, 0.36), { color: '#5b5e61', rough: 0.55, metal: 0.4 }, -0.06, 0.47);
    ring([[q, -0.3], [0.5, -0.3]], STUFF.dark);
    // Five pairs of broad blades with a narrow slot between the two of a pair.
    const blade: Stuff = { color: '#c6cacd', rough: 0.36, metal: 0.55 };
    for (let i = 0; i < 5; i++) for (const d of [-1, 1])
      spoke(i, 5, [{ r: 0.12, w: 0.036, x: 0.27, d: 0.16, z: d * 0.05 }, { r: 0.3, w: 0.05, x: 0.315, d: 0.14, z: d * 0.067 }, { r: 0.5, w: 0.082, x: 0.365, d: 0.13, z: d * 0.1 }, { r: q - 0.03, w: 0.116, x: 0.41, d: 0.16, z: d * 0.137 }], blade);
    ring([[0.21, 0.1], [0.205, 0.26], [0.18, 0.285], [0.15, 0.285]], blade, level > 1 ? 24 : 12);
    ring([[0.152, 0.27], [0.15, 0.3], [0.14, 0.305], [0.001, 0.308]], STUFF.gloss, level > 1 ? 24 : 12);
    for (let i = 0; i < 5; i++) turned(i + 0.5, 5, new THREE.CylinderGeometry(0.026, 0.026, 0.03, 6).rotateZ(Math.PI / 2), STUFF.dark, 0.297, 0.24);
    if (level > 1) emblem(s, (a, b) => [0.312, b * 0.135, -a * 0.135], [1, 0, 0], 0.135);
  } else if (style === 'jant' || style === 'jant2') {
    // Brake disc with its bell and the caliper behind the spokes.
    ring([[0.56, -0.12], [0.56, -0.06], [0.3, -0.06], [0.28, 0.02], [0.001, 0.02]], DISC);
    turned(0.12, 1, new THREE.BoxGeometry(0.2, 0.22, 0.36), { color: '#5b5e61', rough: 0.55, metal: 0.4 }, -0.06, 0.47);
    ring([[q, -0.3], [0.5, -0.3]], STUFF.dark);
    const count = style === 'jant' ? 5 : 10;
    for (let i = 0; i < count; i++)
      for (const d of style === 'jant' ? [-1, 1] : [0])
        spoke(i, count, level > 1
          ? [{ r: 0.1, w: 0.05, x: 0.27, d: 0.16, z: d * 0.03 }, { r: 0.22, w: 0.047, x: 0.3, d: 0.15, z: d * 0.062 }, { r: 0.4, w: 0.04, x: 0.33, d: 0.13, z: d * 0.085 }, { r: 0.56, w: 0.044, x: 0.37, d: 0.13, z: d * 0.115 }, { r: q - 0.035, w: 0.062, x: 0.405, d: 0.16, z: d * 0.14 }]
          : [{ r: 0.1, w: 0.05, x: 0.27, d: 0.14, z: d * 0.03 }, { r: 0.4, w: 0.045, x: 0.33, d: 0.12, z: d * 0.085 }, { r: q - 0.03, w: 0.06, x: 0.405, d: 0.12, z: d * 0.14 }], STUFF.rim);
    ring([[0.19, 0.1], [0.185, 0.27], [0.16, 0.3], [0.09, 0.3], [0.085, 0.33], [0.001, 0.335]], STUFF.rim, level > 1 ? 24 : 12);
    for (let i = 0; i < 5; i++) turned(i + 0.5, 5, new THREE.CylinderGeometry(0.02, 0.02, 0.03, 6).rotateZ(Math.PI / 2), STUFF.dark, 0.297, 0.125);
  } else if (style === 'kapak') {
    // Plastic cover: seven slots between shallow ribs.
    ring([[q - 0.03, 0.4], [0.62, 0.435], [0.5, 0.44], [0.3, 0.41], [0.2, 0.44], [0.16, 0.46], [0.001, 0.465]], SILVER, level > 1 ? 28 : 14);
    for (let i = 0; i < 7; i++) {
      turned(i, 7, new THREE.SphereGeometry(1, level > 1 ? 10 : 6, level > 1 ? 6 : 4).scale(0.028, 0.095, 0.075), STUFF.dark, 0.435, 0.46);
      if (level > 1) spoke(i + 0.5, 7, [{ r: 0.2, w: 0.03, x: 0.452, d: 0.05 }, { r: 0.4, w: 0.05, x: 0.462, d: 0.05 }, { r: 0.6, w: 0.075, x: 0.445, d: 0.05 }], SILVER);
    }
    ring([[0.615, 0.436], [0.605, 0.446], [0.6, 0.436]], STUFF.chrome);
  } else if (style === 'sac') {
    // Pressed steel with round holes and a small hub cap.
    ring([[q - 0.05, 0.1], [0.6, 0.13], [0.53, 0.2], [0.44, 0.27], [0.34, 0.25], [0.3, 0.2], [0.2, 0.2]], GREY);
    ring([[0.25, 0.19], [0.245, 0.3], [0.21, 0.38], [0.12, 0.43], [0.001, 0.445]], STUFF.chrome, level > 1 ? 28 : 14);
    for (let i = 0; i < 10; i++) turned(i, 10, new THREE.CylinderGeometry(0.058, 0.058, 0.03, level > 1 ? 14 : 7).rotateZ(Math.PI / 2 + 0.75), STUFF.dark, 0.205, 0.53);
    for (let i = 0; i < 5; i++) turned(i, 5, new THREE.CylinderGeometry(0.026, 0.03, 0.07, 6).rotateZ(-Math.PI / 2), STUFF.chrome, 0.27, 0.32);
  } else if (style === 'traktor') {
    ring([[q - 0.05, 0.05], [0.4, 0.12], [0.36, 0.3], [0.16, 0.3], [0.14, 0.42], [0.001, 0.42]], rim, level > 1 ? 32 : 18);
    for (let i = 0; i < 8; i++) turned(i, 8, new THREE.CylinderGeometry(0.03, 0.03, 0.05, 6).rotateZ(Math.PI / 2), STUFF.dark, 0.31, 0.25);
    for (let i = 0; i < 18; i++) for (const d of [-1, 1]) turned(i + (d > 0 ? 0.5 : 0), 18, new THREE.BoxGeometry(0.56, 0.075, 0.085).rotateY(d * 0.6), STUFF.tyre, d * 0.24, 1.015);
  } else {
    for (let i = 0; i < 5; i++) spoke(i, 5, [{ r: 0.14, w: 0.09, x: 0.28, d: 0.5 }, { r: 0.42, w: 0.06, x: 0.25, d: 0.42 }, { r: 0.66, w: 0.09, x: 0.3, d: 0.5 }], { color: '#85898c', rough: 0.35, metal: 0.6 });
    ring([[0.18, -0.52], [0.18, 0.5], [0.001, 0.52]], STUFF.steel, 14);
    ring([[0.48, 0.56], [0.26, 0.57]], STUFF.chrome, 24);
    ring([[q, 0.4], [q - 0.1, 0.3], [q - 0.1, -0.3], [q, -0.4]], { color: '#85898c', rough: 0.35, metal: 0.6 });
  }
  return s.build();
}
