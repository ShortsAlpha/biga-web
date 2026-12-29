import * as THREE from 'three';
import { lampLit } from '../../world/shared';
import { agBirak } from '../../telefon/bellek';
import { clamp, lerp, pick, smooth } from '../math';
import { B, BONES, CUT, SLOT, figure, type Level, type Shape } from './body/figure';
import { gather, shiftOf, worn, type Arrays } from './body/gather';
import type { Corners } from './body/loft';
import { BOTTOM, FACE, HIGH, TOP, WIDE, paint } from './body/paint';

/** One body for players, passers-by and the people of the shops: 1.76 m tall, looking towards -z. The shape is in body/. */
export { BONES, SLOT };
const PARENT = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9, 8, 10];
/** Joints in the resting body. Left is -x. */
const JOINT: [number, number, number][] = [
  [0, 0.94, 0], [0, 1.03, 0], [0, 1.49, 0.005], [-0.185, 1.415, 0.01], [-0.235, 1.135, 0.015], [0.185, 1.415, 0.01], [0.235, 1.135, 0.015],
  [-0.088, 0.9, 0], [-0.093, 0.5, 0], [0.088, 0.9, 0], [0.093, 0.5, 0], [-0.096, 0.085, 0.01], [0.096, 0.085, 0.01],
];
const THIGH = 0.4;
const SHIN = 0.415;
const HIP = 0.9;

/** Head wear: short hair, long hair, headscarf, flat cap, printed scarf of the village. */
export type Style = 0 | 1 | 2 | 3 | 4;
export interface Look {
  top: string; bottom: string; skin: string; hair: string; shoe: string; style: Style; size: number;
  /** Which garment, hair cut and face; see TOP, BOTTOM, CUT and FACE. */
  wear: { top: number; bottom: number; cut: number; face: number };
  shape: Shape;
}

/** As a camera sees skin in neutral light; more saturated ones turn orange in the evening sun. */
export const SKIN = ['#d6ae99', '#caa08a', '#b98d78', '#e0bdaa', '#a27a68', '#cfa692'];
const HAIR = ['#1d1511', '#2b1c14', '#3d291b', '#5a3d26', '#14110f', '#4a3222'];
const GREY = ['#8a8580', '#c9c4bd', '#a9a49c'];
const SHIRTS = ['#e4e3de', '#9db4cc', '#c9d6e2', '#8a9b78', '#b9a58a', '#6f87a6', '#d9c7c2', '#4b5563'];
const KNITS = ['#7a2e2e', '#2f3e55', '#6d6a62', '#3f5d45', '#b79f73', '#41383f', '#8c8f94', '#5b3f56'];
const JACKETS = ['#23272e', '#4a4437', '#2f3d33', '#5c3b2a', '#39465a', '#6b6a66', '#7c2b2f'];
const TEES = ['#d8d8d4', '#23262b', '#7c2f33', '#2f5673', '#5f7a5a', '#c7a14a', '#8a8f97'];
const JEANS = ['#3d5478', '#2a3a55', '#566e8f', '#1f2733', '#6f8198'];
const CLOTH = ['#2b2e35', '#4c4438', '#6d6759', '#3a3d42', '#8a7f6a', '#303a4c'];
const SKIRTS = ['#3a3440', '#5a3b34', '#2f3b4c', '#6b5a48', '#23252a', '#554a5e'];
const SCARF = ['#b5a27f', '#8a4f58', '#4d6883', '#d9cdbb', '#6d8168', '#94809f', '#5f7f8c'];
const CAPS = ['#4a4844', '#5a4f3f', '#363c45', '#6f6759'];
const SHOES = ['#1b1a19', '#3a2c22', '#d9d8d4', '#4a4d55', '#5b3a26'];

export function randomLook(rnd: () => number): Look {
  const r = rnd();
  const style: Style = r < 0.5 ? 0 : r < 0.72 ? 1 : r < 0.87 ? 2 : 3;
  const woman = style === 1 || style === 2;
  const old = style === 3 || rnd() < 0.18;
  const top = pick(rnd, old ? [TOP.gomlek, TOP.kazak, TOP.mont, TOP.mont] : [TOP.tisort, TOP.tisort, TOP.gomlek, TOP.kazak, TOP.mont]);
  const covered = style === 2 && top === TOP.tisort ? TOP.gomlek : top;
  const bottom = woman && rnd() < (style === 2 ? 0.7 : 0.28) ? BOTTOM.etek : pick(rnd, old ? [BOTTOM.kumas, BOTTOM.kumas, BOTTOM.kot] : [BOTTOM.kot, BOTTOM.kot, BOTTOM.kumas]);
  return {
    style: style === 2 && old ? 4 : style, size: woman ? lerp(0.89, 0.97, rnd()) : lerp(0.95, 1.05, rnd()),
    top: pick(rnd, covered === TOP.tisort ? TEES : covered === TOP.gomlek ? SHIRTS : covered === TOP.kazak ? KNITS : JACKETS),
    bottom: pick(rnd, bottom === BOTTOM.etek ? SKIRTS : bottom === BOTTOM.kot ? JEANS : CLOTH),
    skin: pick(rnd, SKIN), shoe: pick(rnd, SHOES),
    hair: style === 2 ? pick(rnd, SCARF) : style === 3 ? pick(rnd, CAPS) : pick(rnd, old ? GREY : HAIR),
    wear: {
      top: covered, bottom,
      cut: woman ? pick(rnd, [CUT.uzun, CUT.uzun, CUT.topuz, CUT.at]) : old ? pick(rnd, [CUT.kisa, CUT.seyrek]) : pick(rnd, [CUT.kisa, CUT.kisa, CUT.yana, CUT.yana, CUT.kivircik]),
      face: woman ? FACE.kadin : old ? FACE.yasli : pick(rnd, [FACE.erkek, FACE.genc]),
    },
    shape: { fem: woman ? 1 : 0, fat: lerp(-0.45, old ? 1.1 : 0.55, rnd()), cut: rnd() },
  };
}

export function skeleton(): { bones: THREE.Bone[]; skeleton: THREE.Skeleton } {
  const bones = JOINT.map((j, i) => {
    const b = new THREE.Bone();
    b.name = BONES[i]!;
    const p = PARENT[i]! < 0 ? [0, 0, 0] : JOINT[PARENT[i]!]!;
    b.position.set(j[0] - p[0]!, j[1] - p[1]!, j[2] - p[2]!);
    b.rotation.order = 'YXZ';
    return b;
  });
  bones.forEach((b, i) => PARENT[i]! >= 0 && bones[PARENT[i]!]!.add(b));
  bones[0]!.updateMatrixWorld(true);
  return { bones, skeleton: new THREE.Skeleton(bones) };
}

/** Adds the painted cloth, skin and hair to a material that has `uv` and a roughness per corner (`vRough`). */
export function painted(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const p = paint();
  m.map = p.map;
  m.normalMap = p.normal;
  m.normalScale.set(0.9, 0.9);
  return m;
}
/** The picture is no colour of its own: below a half it darkens the garment, above it lightens it, a half changes nothing. Only what is nearly white there is white on any cloth: buttons, seams, prints; light strands leave dark hair dark. */
export const MAP_GLSL = 'vec3 cloth = texture2D(map, vMapUv).rgb; vec3 pale = max(cloth * 2.0 - 1.0, 0.0); diffuseColor.rgb = mix(diffuseColor.rgb * cloth * 2.0, vec3(0.9), pale * pale * (3.0 - 2.0 * pale));'
/**
 * Street lamps on people: players, walkers and npc/ alike. On skin, itself reddish, the full orange of the lamps gives a clay
 * colour no eye would see there, so a part of the tint is taken out again.
 */
export function lampOnPeople(s: Parameters<typeof lampLit>[0]): void {
  lampLit(s, 0.9);
  s.fragmentShader = s.fragmentShader.replace('*lampLight(vWp,', '*vec3(0.94, 1.0, 1.3)*lampLight(vWp,');
}
export const ROUGH_GLSL = 'float roughnessFactor = vRough;';

/** A person with its own skeleton and colours, for players. */
export function buildPerson(look: Look, level: Level = 2): { mesh: THREE.SkinnedMesh; bones: THREE.Bone[] } {
  const c = figure(level, look.shape, { style: look.style, wear: [look.wear.top, look.wear.bottom, look.wear.cut] });
  return personMesh(gather(c, look));
}
/** A picture that belongs to one person: true colours, and its normals. Corners with `u` from OWN on lie in it, in its pixels. */
export interface OwnPaint { map: THREE.Texture; normal: THREE.Texture; size: number }
let none: OwnPaint | null = null;
const nothing = (): OwnPaint => {
  if (none) return none;
  const dot = (...c: number[]) => {
    const t = new THREE.DataTexture(new Uint8Array(c), 1, 1);
    t.needsUpdate = true;
    return t;
  };
  return (none = { map: dot(255, 255, 255, 255), normal: dot(128, 128, 255, 255), size: 1 });
};
const OWN_NORMAL = THREE.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'mix(texture2D(normalMap, vNormalMapUv), texture2D(uOwnN, vNormalMapUv - vec2(2.0, 0.0)), step(1.5, vNormalMapUv.x))');
/** Something that is drawn in one call. */
export function personMesh(a: Arrays, own: OwnPaint = nothing()): { mesh: THREE.SkinnedMesh; bones: THREE.Bone[] } {
  const g = new THREE.BufferGeometry();
  for (const [name, list, size] of [['position', a.pos, 3], ['normal', a.nor, 3], ['uv', a.uv, 2], ['color', a.col, 3], ['skinIndex', a.bi, 4], ['skinWeight', a.bw, 4], ['aRough', a.rough, 1]] as const) g.setAttribute(name, new THREE.BufferAttribute(list, size));
  const mat = painted(new THREE.MeshStandardMaterial({ vertexColors: true }));
  mat.onBeforeCompile = (s) => {
    s.uniforms.uOwn = { value: own.map };
    s.uniforms.uOwnN = { value: own.normal };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRough; varying float vRough;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvRough = aRough;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRough; uniform sampler2D uOwn; uniform sampler2D uOwnN;')
      .replace('#include <map_fragment>', `diffuseColor.rgb *= vColor.rgb; vec3 worn = diffuseColor.rgb * texture2D(uOwn, vMapUv - vec2(2.0, 0.0)).rgb; ${MAP_GLSL} diffuseColor.rgb = mix(diffuseColor.rgb, worn, step(1.5, vMapUv.x));`)
      // Already in it: white in the picture has to stay white on any cloth.
      .replace('#include <color_fragment>', '')
      .replace('#include <normal_fragment_maps>', OWN_NORMAL).replace('#include <roughnessmap_fragment>', ROUGH_GLSL);
    lampOnPeople(s);
  };
  mat.customProgramCacheKey = () => 'insan';
  const mesh = new THREE.SkinnedMesh(g, mat);
  const { bones, skeleton: sk } = skeleton();
  mesh.add(bones[0]!);
  mesh.bind(sk, new THREE.Matrix4());
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  // Said here, or three works it out from every corner and its bones with the first picture, when phones have let go of them. It only sorts by it.
  g.computeBoundingSphere();
  mesh.boundingSphere = g.boundingSphere!.clone();
  agBirak(g);
  return { mesh, bones };
}

/** Corners of the resting body for people drawn in one call: with everything they might wear, sorted out by the shader. */
export function wardrobe(level: 0 | 1): THREE.BufferGeometry {
  const base = figure(level, { fem: 0, fat: 0, cut: 0 });
  const fem = figure(level, { fem: 1, fat: 0, cut: 0 });
  const fat = figure(level, { fem: 0, fat: 1, cut: 0 });
  const cut = figure(level, { fem: 0, fat: 0, cut: 1 });
  const n = base.slot.length;
  const g = new THREE.BufferGeometry();
  const set = (name: string, size: number, f: (v: number, a: Float32Array, i: number) => void) => {
    const a = new Float32Array(n * size);
    for (let v = 0; v < n; v++) f(v, a, v * size);
    g.setAttribute(name, new THREE.BufferAttribute(a, size));
  };
  const delta = (o: Corners) => (v: number, a: Float32Array, i: number) => {
    for (let k = 0; k < 3; k++) a[i + k] = o.pos[v * 3 + k]! - base.pos[v * 3 + k]!;
  };
  g.setAttribute('position', new THREE.Float32BufferAttribute(base.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(base.nor, 3));
  set('uv', 2, (v, a, i) => ((a[i] = base.uv[v * 2]! / WIDE), (a[i + 1] = base.uv[v * 2 + 1]! / HIGH)));
  set('aSlot', 2, (v, a, i) => ((a[i] = base.slot[v]!), (a[i + 1] = base.style[v]!)));
  set('aBone', 3, (v, a, i) => ((a[i] = base.bone[v * 2]!), (a[i + 1] = base.bone[v * 2 + 1]!), (a[i + 2] = base.weight[v]!)));
  // Condition, shift in the picture, how far wide clothes stand off, roughness.
  set('aVar', 4, (v, a, i) => {
    let off = 0;
    for (let k = 0; k < 3; k++) off += (cut.pos[v * 3 + k]! - base.pos[v * 3 + k]!) * base.nor[v * 3 + k]!;
    a.set([base.need[v]!, base.shift[v]! / WIDE, off, base.rough[v]!], i);
  });
  set('aFem', 3, delta(fem));
  set('aFat', 3, delta(fat));
  return g;
}

/**
 * The body in one plain outfit, shirt and cloth trousers, for people who bring their own clothes and shader (npc/). `aSlot`
 * holds colour slot and head wear, `uv` the place in the picture of `paint()`.
 */
export function crowdGeometry(detail: boolean, woman = false): THREE.BufferGeometry {
  const c = figure(detail ? 1 : 0, { fem: woman ? 1 : 0, fat: 0, cut: 0.3 });
  const wear = { top: TOP.gomlek as number, bottom: BOTTOM.kumas as number, cut: 0, face: woman ? FACE.kadin as number : FACE.erkek };
  const keep: number[] = [];
  for (let v = 0; v < c.slot.length; v++) if ([0, 1, 2, 3, 4].some((style) => worn(c, v, { style, wear }))) keep.push(v);
  const g = new THREE.BufferGeometry();
  const set = (name: string, size: number, f: (v: number) => number[]) => g.setAttribute(name, new THREE.Float32BufferAttribute(keep.flatMap(f), size));
  // Their shader knows no eyes and soles; the nearest slot stands in until it reads the picture.
  const slot = (s: number) => (s === SLOT.eye ? SLOT.dark : s === SLOT.sole ? SLOT.shoe : s);
  set('position', 3, (v) => c.pos.slice(v * 3, v * 3 + 3));
  set('normal', 3, (v) => c.nor.slice(v * 3, v * 3 + 3));
  set('uv', 2, (v) => [(c.uv[v * 2]! + shiftOf(c, v, wear)) / WIDE, c.uv[v * 2 + 1]! / HIGH]);
  set('aSlot', 4, (v) => [slot(c.slot[v]!), c.style[v]!, 0, 0]);
  set('aBone', 3, (v) => [c.bone[v * 2]!, c.bone[v * 2 + 1]!, c.weight[v]!]);
  return g;
}

/** Turns of all joints (x, y, z each) and where the hips are, relative to standing. */
export interface Pose { r: Float32Array; hip: [number, number, number] }
export const newPose = (): Pose => ({ r: new Float32Array(BONES.length * 3), hip: [0, 0, 0] });
export type Move = 'dur' | 'yuru' | 'kos' | 'zipla' | 'otur' | 'sur' | 'konus' | 'binek' | 'arkada';
/** Metres per step cycle at a walking or running speed. */
export const stride = (v: number) => (v < 3 ? 0.75 + v * 0.42 : 1.35 + v * 0.27);

/** Angles in degrees over one cycle, from the strike of the heel on: how people really walk and run, [share of the cycle, angle]. */
type Curve = readonly (readonly [number, number])[];
const WALKING = {
  mean: 11,
  hip: [[0, 27], [0.1, 24], [0.2, 15], [0.3, 5], [0.4, -4], [0.5, -10], [0.6, -5], [0.7, 12], [0.8, 26], [0.9, 30]],
  knee: [[0, 4], [0.08, 14], [0.15, 17], [0.25, 12], [0.38, 5], [0.5, 11], [0.6, 36], [0.7, 60], [0.77, 58], [0.86, 26], [0.95, 3]],
  ankle: [[0, 1], [0.07, -5], [0.2, 3], [0.35, 8], [0.47, 9], [0.56, -4], [0.63, -17], [0.72, -9], [0.82, 0], [0.92, 2]],
} satisfies Record<string, Curve | number>;
const RUNNING = {
  mean: 18,
  hip: [[0, 38], [0.1, 34], [0.2, 20], [0.3, 4], [0.38, -8], [0.46, -10], [0.56, 2], [0.66, 25], [0.76, 44], [0.86, 50], [0.94, 44]],
  knee: [[0, 18], [0.08, 32], [0.15, 40], [0.25, 32], [0.35, 19], [0.41, 19], [0.5, 46], [0.6, 85], [0.68, 101], [0.76, 95], [0.86, 58], [0.95, 23]],
  ankle: [[0, 5], [0.08, 13], [0.16, 20], [0.25, 12], [0.34, -10], [0.41, -21], [0.5, -15], [0.65, -4], [0.8, 2], [0.93, 5]],
} satisfies Record<string, Curve | number>;
/** Smooth value of a closed curve. */
function cycle(c: Curve, at: number): number {
  const p = ((at % 1) + 1) % 1;
  const n = c.length;
  let i = n - 1;
  while (i > 0 && c[i]![0] > p) i--;
  const q = (k: number): [number, number] => [c[(k + n * 2) % n]![0] + Math.floor(k / n), c[(k + n * 2) % n]![1]];
  const [a, b, d, e] = [q(i - 1), q(i), q(i + 1), q(i + 2)];
  const t = (p - b[0]) / (d[0] - b[0]);
  const w = d[0] - b[0];
  const m0 = ((d[1] - a[1]) / (d[0] - a[0])) * w;
  const m1 = ((e[1] - b[1]) / (e[0] - b[0])) * w;
  const [t2, t3] = [t * t, t * t * t];
  return (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * d[1] + (t3 - t2) * m1;
}
/** How far the hips move up or down so that the lowest heel or toe just touches the ground. */
function ground(r: Float32Array): number {
  let low = Infinity;
  for (const [leg, shin, foot] of [[B.legL, B.shinL, B.footL], [B.legR, B.shinR, B.footR]] as const) {
    const a = r[leg * 3]! + r[B.hips * 3]!;
    const b = a + r[shin * 3]!;
    const c = b + r[foot * 3]!;
    const side = Math.cos(r[leg * 3 + 2]! + r[B.hips * 3 + 2]!);
    const ankle = -(THIGH * Math.cos(a) + SHIN * Math.cos(b)) * side;
    // Heel and ball of the foot, from the ankle: 8.5 cm below it.
    for (const z of [0.07, -0.13]) low = Math.min(low, ankle - 0.085 * Math.cos(c) - z * Math.sin(c));
  }
  return -(low + THIGH + SHIN + 0.085);
}

/** Writes a pose. `f` is the step phase in radians for walking and running, else seconds. Positive x turns a hanging limb forwards. */
export function poseOf(move: Move, f: number, out: Pose, steer = 0, power = 1): Pose {
  const r = out.r.fill(0);
  const set = (b: number, x: number, y = 0, z = 0) => {
    r[b * 3] = x;
    r[b * 3 + 1] = y;
    r[b * 3 + 2] = z;
  };
  out.hip[0] = out.hip[2] = 0;
  const s = Math.sin(f);
  const c = Math.cos(f);
  if (move === 'yuru' || move === 'kos') {
    const run = move === 'kos';
    const table = run ? RUNNING : WALKING;
    const p = f / (Math.PI * 2) + 0.65;
    const k = Math.PI / 180;
    // Slow steps are smaller ones.
    const size = clamp(power, 0.45, 1.15);
    for (const [q, b, sh, ft, m] of [[p, B.legL, B.shinL, B.footL, -1], [p + 0.5, B.legR, B.shinR, B.footR, 1]] as const) {
      const hip = cycle(table.hip, q);
      set(b, (table.mean + (hip - table.mean) * size) * k, 0, m * (run ? -0.035 : -0.012));
      set(sh, -cycle(table.knee, q) * k * (0.35 + 0.65 * size));
      set(ft, cycle(table.ankle, q) * k * size, m * -0.07);
    }
    const swing = (run ? 0.62 : 0.36) * size;
    // Arms go against the legs, a little later, elbows folding on the way forwards.
    const late = Math.sin(f - 0.25);
    set(B.armL, -late * swing + (run ? 0.02 : -0.02), 0, run ? -0.12 : -0.075);
    set(B.armR, late * swing + (run ? 0.02 : -0.02), 0, run ? 0.12 : 0.075);
    set(B.foreL, (run ? 1.42 : 0.3) + Math.max(-0.12, -late) * (run ? 0.42 : 0.36), run ? -0.35 : -0.12);
    set(B.foreR, (run ? 1.42 : 0.3) + Math.max(-0.12, late) * (run ? 0.42 : 0.36), run ? 0.35 : 0.12);
    // Pelvis and shoulders turn against each other, the head stays quiet.
    const turn = s * (run ? 0.13 : 0.085) * size;
    const drop = c * (run ? 0.05 : 0.04) * size;
    set(B.hips, run ? -0.06 : 0, turn, drop);
    set(B.torso, run ? -0.13 : -0.035 + Math.sin(f * 2) * 0.012, -turn * 2.1, -drop * 1.35);
    set(B.head, run ? 0.14 : 0.03, turn * 1.05, drop * 0.35);
    out.hip[0] = c * (run ? 0.008 : 0.018) * size;
    out.hip[1] = ground(r);
    if (run) {
      // Both feet leave the ground twice per cycle.
      const q = ((p % 0.5) + 0.5) % 0.5;
      if (q > 0.36) out.hip[1] += Math.sin(((q - 0.36) / 0.14) * Math.PI) * 0.045;
    }
  } else if (move === 'zipla') {
    set(B.legL, 0.85);
    set(B.shinL, -1.25);
    set(B.legR, 0.1);
    set(B.shinR, -0.55);
    set(B.footL, -0.3);
    set(B.footR, -0.5);
    set(B.armL, 0.7, 0, -0.5);
    set(B.armR, -0.3, 0, 0.6);
    set(B.foreL, 0.8);
    set(B.foreR, 0.7);
    set(B.torso, -0.12);
    out.hip[1] = 0;
  } else if (move === 'binek' || move === 'arkada') {
    // On a scooter: knees apart, feet on the board, the passenger holds on to the driver.
    const front = move === 'binek';
    for (const [b, k, ft, m] of [[B.legL, B.shinL, B.footL, -1], [B.legR, B.shinR, B.footR, 1]] as const) {
      set(b, front ? 1.2 : 1.25, m * -0.12, m * (front ? 0.12 : 0.3));
      set(k, -1.25);
      set(ft, 0.05);
    }
    set(B.torso, front ? -0.04 : -0.1);
    set(B.head, 0.04, steer * 0.3);
    set(B.armL, (front ? 0.95 : 0.9) + steer * 0.2, front ? -0.1 : 0.25, -0.12);
    set(B.armR, (front ? 0.95 : 0.9) - steer * 0.2, front ? 0.1 : -0.25, 0.12);
    set(B.foreL, front ? 0.35 : 0.8, front ? 0 : 0.5);
    set(B.foreR, front ? 0.35 : 0.8, front ? 0 : -0.5);
    out.hip[1] = 0;
  } else if (move === 'otur' || move === 'sur') {
    const breath = Math.sin(f * 1.4) * 0.012;
    for (const [b, k, ft, m] of [[B.legL, B.shinL, B.footL, -1], [B.legR, B.shinR, B.footR, 1]] as const) {
      set(b, 1.5, m * -0.1, m * 0.05);
      set(k, -0.72);
      set(ft, 0.05);
    }
    set(B.torso, 0.14 + breath);
    set(B.head, -0.12);
    if (move === 'sur') {
      // Hands on the wheel, crossing a little with it.
      set(B.armL, 0.88 + steer * 0.16, 0.12, -0.04);
      set(B.armR, 0.88 - steer * 0.16, -0.12, 0.04);
      set(B.foreL, 0.72 - steer * 0.12, 0.18);
      set(B.foreR, 0.72 + steer * 0.12, -0.18);
      set(B.head, -0.12, steer * 0.3);
    } else {
      set(B.armL, 0.42, 0, 0.02);
      set(B.armR, 0.42, 0, -0.02);
      set(B.foreL, 0.85, -0.3);
      set(B.foreR, 0.85, 0.3);
      set(B.head, -0.12, Math.sin(f * 0.37) * 0.3);
    }
    out.hip[1] = 0;
  } else {
    // The weight rests on one leg and changes over every now and then; feet stay where they are.
    const breath = Math.sin(f * 1.5);
    const on = Math.tanh(Math.sin(f * 0.6) * 3.2);
    const free = [Math.max(0, on), Math.max(0, -on)] as const;
    const lean = on * 0.02;
    set(B.hips, 0, on * 0.03, on * -0.035);
    set(B.torso, -0.01 + breath * 0.011, -on * 0.05, on * 0.05);
    set(B.head, 0.03 - breath * 0.006, Math.sin(f * 0.6 + 0.8) * 0.16, -on * 0.02);
    for (const [b, k, ft, m, loose] of [[B.legL, B.shinL, B.footL, -1, free[0]], [B.legR, B.shinR, B.footR, 1, free[1]]] as const) {
      set(b, 0.02 + loose * 0.17, m * -0.08, m * 0.035 - lean / 0.86 - on * -0.035);
      set(k, -0.04 - loose * 0.33);
      set(ft, 0.02 + loose * 0.16, m * -0.06, -m * 0.03);
    }
    set(B.armL, 0.02 + breath * 0.014 + free[0] * 0.05, 0, -0.1 - breath * 0.008);
    set(B.armR, 0.02 - breath * 0.01 + free[1] * 0.05, 0, 0.1 + breath * 0.008);
    set(B.foreL, 0.26 + free[0] * 0.08, -0.2);
    set(B.foreR, 0.26 + free[1] * 0.08, 0.2);
    if (move === 'konus') {
      const g = smooth(-0.3, 0.8, Math.sin(f * 2.1));
      set(B.armR, 0.35 + g * 0.3, 0, 0.12);
      set(B.foreR, 0.7 + g * 0.9, 0.3 * Math.sin(f * 4.2) * g);
      set(B.head, 0.03 + Math.sin(f * 3.1) * 0.04, Math.sin(f * 0.9) * 0.12);
    }
    out.hip[0] = lean;
    out.hip[1] = ground(r);
  }
  return out;
}

export function mixPose(a: Pose, b: Pose, t: number): Pose {
  for (let i = 0; i < a.r.length; i++) a.r[i] = lerp(a.r[i]!, b.r[i]!, t);
  for (let i = 0; i < 3; i++) a.hip[i] = lerp(a.hip[i]!, b.hip[i]!, t);
  return a;
}
export function applyPose(bones: THREE.Bone[], p: Pose): void {
  for (let i = 0; i < bones.length; i++) bones[i]!.rotation.set(p.r[i * 3]!, p.r[i * 3 + 1]!, p.r[i * 3 + 2]!);
  bones[0]!.position.set(JOINT[0]![0] + p.hip[0], JOINT[0]![1] + p.hip[1], JOINT[0]![2] + p.hip[2]);
}
/** How far the origin of a seated body lies below the seat. */
export const SIT_DROP = HIP - 0.06;
