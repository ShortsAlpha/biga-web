import { LEG, S, type Bones, type Stance, type V3 } from './kemik';
import { turOf, type Dortayak } from './turler';

/**
 * What an animal on four legs does. Every activity is a stance that follows from the time alone (and, while it walks, from the way
 * it has gone), so two of them can be mixed at any moment.
 */
export type Is = 'dur' | 'yuru' | 'tiris' | 'kos' | 'otur' | 'yala' | 'yat' | 'uyu' | 'yan' | 'gerin' | 'kasin' | 'sev' | 'kokla' | 'havla' | 'ulu' | 'otla' | 'top';
export interface Mood {
  /** Seconds since it began, and seconds of the clock with the animal's own shift. */
  t: number;
  clock: number;
  /** Metres gone, and how fast. */
  way: number;
  v: number;
  /** 0..1, its own. */
  seed: number;
}

const { sin, cos, PI, abs, max, min } = Math;
const TAU = PI * 2;
const ramp = (a: number, b: number, v: number) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A short beat within each `every` seconds: 0 → 1 → 0 over `long` seconds. */
const beat = (t: number, every: number, long: number, at = 0) => { const q = (((t + at) % every) + every) % every; return q < long ? sin((q / long) * PI) ** 2 : 0; };
const noise = (t: number, s: number) => sin(t * 0.73 + s * 40) * 0.5 + sin(t * 0.31 + s * 91) * 0.35 + sin(t * 1.37 + s * 17) * 0.15;

/** Length of one full step of all four legs for a speed; the feet do not slide because of it. */
export function strideOf(k: Dortayak, v: number): number {
  const h = turOf(k).high;
  // From animals on film: short and slow, or longer and hardly quicker.
  const f = max(0, v) / Math.sqrt(9.8 * h);
  return h * (0.75 + 0.9 * f + (f > 1.6 ? 0.9 : 0));
}

/** Legs under way. `phases` in the order front left, front right, hind left, hind right. */
function gait(b: Bones, o: Stance, m: Mood, stride: number, phases: readonly number[], duty: number, lift: number): void {
  const reach = stride * duty;
  for (let l = 0; l < 4; l++) {
    const f = (((m.way / stride + phases[l]!) % 1) + 1) % 1;
    const at = S.legs + l * LEG;
    const [, y0, z0] = b.toe(l);
    const front = l < 2;
    if (f < duty) {
      const q = f / duty;
      o[at + 2] = z0 + reach * (q - 0.5);
      // Towards the end of the step the heel comes up and the toes push off.
      const off = ramp(0.72, 1, q);
      o[at + 1] = y0 + off * lift * 0.3;
      o[at + 3] = b.foot[l]! - (q - 0.5) * (front ? 0.7 : 0.55) - off * (front ? 0.15 : 0.25);
      o[at + 4] = -off * 0.55;
    } else {
      const g = (f - duty) / (1 - duty);
      const e = (1 - cos(g * PI)) / 2;
      o[at + 2] = z0 + reach * (0.5 - e);
      o[at + 1] = y0 + lift * (0.3 * (1 - g) ** 2 + sin(g * PI) ** 0.9);
      // In the air the foot folds back, then it reaches out again.
      const fold = sin(min(1, g * 1.25) * PI);
      o[at + 3] = b.foot[l]! - 0.35 * (1 - g) * (front ? 1.2 : 1.45) + 0.32 * g + fold * (front ? 0.95 : 0.35);
      o[at + 4] = -0.55 * (1 - g) - fold * (front ? 0.9 : 0.6) + 0.1 * g;
    }
  }
}
const leg = (o: Stance, l: number, x: number, y: number, z: number, foot: number, toes = 0) => { o.set([x, y, z, foot, toes], S.legs + l * LEG); };
const PAIRS = [[0, 1], [2, 3]] as const;

/** Breath, looking about, ears that listen, eyes that blink: what never stops. */
function alive(o: Stance, m: Mood, h: number, awake: number): void {
  const breath = sin(m.clock * (awake ? 1.9 : 1.35) + m.seed * 9);
  o[S.y]! += breath * h * 0.004;
  o[S.chest]! += breath * 0.012;
  if (!awake) return void (o[S.eye] = 0);
  o[S.eye]! *= 1 - 0.98 * max(beat(m.clock, 4.3 + m.seed * 2, 0.22, m.seed * 7), beat(m.clock, 11.7, 0.2, m.seed * 31));
  // One ear at a time turns to a sound.
  o[S.earL]! += 0.55 * beat(m.clock, 7.1 + m.seed, 0.5, m.seed * 13);
  o[S.earR]! += 0.55 * beat(m.clock, 9.3 + m.seed, 0.5, m.seed * 23);
}

const T = { hip: 0 };
function sit(b: Bones, o: Stance, k: Dortayak, h: number): void {
  const cat = k === 'kedi';
  const j = b.j;
  // Rump on the ground, back steep, front legs upright.
  const low = cat ? 0.075 : 0.155;
  o[S.y] = low - j.rump[1];
  o[S.z] = cat ? -0.018 : -0.045;
  o[S.rump] = cat ? 0.95 : 0.82;
  o[S.chest] = cat ? 1.0 : 0.86;
  o[S.neck] = cat ? 0.42 : 0.3;
  o[S.head] = 0;
  const run = j.rump[2] - j.chest[2];
  const chest = (o[S.rump]! + o[S.chest]!) / 2;
  const shoulder = j.rump[2] + o[S.z]! - run * cos(chest) - h * 0.1;
  for (const l of PAIRS[0]) { const s = l ? 1 : -1; leg(o, l, s * j.front[3][0] * (cat ? 0.62 : 0.92), j.front[3][1], shoulder - h * (cat ? 0.02 : 0.05), b.foot[l]! * 0.6); }
  T.hip = j.rump[2] + o[S.z]!;
  for (const l of PAIRS[1]) { const s = l === 3 ? 1 : -1; leg(o, l, s * j.hind[3][0] * (cat ? 1.35 : 1.5), j.hind[3][1], T.hip - h * (cat ? 0.33 : 0.2), 1.5, 0); }
  // Over the ground, then along it.
  o[S.tail] = cat ? 0.25 : -0.3;
  o[S.curl] = cat ? -0.13 : -0.17;
  o[S.tailYaw] = cat ? 0.9 : 0.25;
  o[S.tailBend] = cat ? 0.62 : 0.14;
}
/** On the belly; `front`: paws stretched out (a dog) or tucked in (a cat). */
function lie(b: Bones, o: Stance, k: Dortayak, h: number): void {
  const cat = k === 'kedi';
  const j = b.j;
  const low = cat ? 0.077 : k === 'kopek' ? 0.142 : 0.26;
  o[S.y] = low - j.rump[1];
  o[S.rump] = cat ? -0.02 : 0.02;
  o[S.chest] = cat ? 0.05 : 0.12;
  o[S.neck] = cat ? 0.2 : 0.22;
  o[S.head] = 0.02;
  for (const l of PAIRS[0]) { const s = l ? 1 : -1; leg(o, l, s * j.front[3][0] * (cat ? 0.75 : 1.05), j.front[3][1], j.front[0][2] - h * (cat ? 0.12 : 0.42), 1.52, 0); }
  for (const l of PAIRS[1]) { const s = l === 3 ? 1 : -1; leg(o, l, s * j.hind[3][0] * (cat ? 1.25 : 1.55), j.hind[3][1], j.hind[0][2] - h * 0.15, 1.52, 0); }
  o[S.tail] = cat ? 0.42 : 0.35 - j.tailDrop;
  o[S.curl] = cat ? -0.17 : -0.09;
  o[S.tailYaw] = cat ? 0.7 : 0.35;
  o[S.tailBend] = cat ? 0.55 : 0.2;
}
/** Flat on one side; the legs are given as they lie beside the body. */
function side(b: Bones, o: Stance, k: Dortayak, h: number, m: Mood): void {
  const j = b.j;
  const wide = k === 'kedi' ? 0.047 : 0.108;
  const roll = m.seed < 0.5 ? 1.42 : -1.42;
  o[S.roll] = roll;
  o[S.y] = wide - j.rump[1];
  o[S.neck] = -0.42;
  o[S.head] = 0.1;
  o[S.headRoll] = -roll * 0.05;
  o[S.neckYaw] = 0.12;
  o[S.tail] = -j.tailDrop * 0.4;
  o[S.tailBend] = 0.1;
  const [c, s] = [cos(roll), sin(roll)];
  for (let l = 0; l < 4; l++) {
    const q = l < 2 ? j.front : j.hind;
    const right = l % 2 ? 1 : -1;
    const under = right * roll < 0 ? 0 : 1;
    const [x, y, z] = [right * q[3][0] * 0.55, (l < 2 ? 0.2 : 0.16) * h - j.rump[1], q[3][2] + (l < 2 ? -0.24 : -0.1) * h + under * 0.12 * h];
    const gone: V3 = [x * c - y * s, x * s + y * c + j.rump[1] + o[S.y]!, z];
    leg(o, l, gone[0], max(q[3][1], gone[1]), gone[2], b.foot[l]! + (l < 2 ? 0.55 : 0.1), l < 2 ? -0.5 : -0.35);
  }
}

/** Fills `o` with the stance of an activity. */
export function stand(k: Dortayak, is: Is, m: Mood, o: Stance): Stance {
  const tur = turOf(k);
  const { bones: b, high: h } = tur;
  const cat = k === 'kedi';
  b.rest(o);
  const about = noise(m.clock * 0.55, m.seed);
  const wag = (speed: number, wide: number) => { o[S.tailYaw]! += sin(m.clock * speed) * wide; o[S.tailBend]! += sin(m.clock * speed - 0.8) * wide * 0.4; };
  /** Tail as this animal carries it on its feet. */
  const carry = () => {
    if (cat) (o[S.tail] = 0.42), (o[S.curl] = -0.13), (o[S.tailBend] = noise(m.clock * 1.1, m.seed + 0.3) * 0.12);
    else if (k === 'kopek') (o[S.tail] = -0.55 - m.seed * 0.7), (o[S.curl] = -0.28 - m.seed * 0.12), wag(2.1, 0.07);
    else { o[S.tail] = 0; o[S.tailYaw] = 0.5 * beat(m.clock, 3.7, 0.7, m.seed * 5) * sin(m.clock * 9); }
  };
  carry();
  switch (is) {
    case 'dur':
      o[S.neckYaw] = about * 0.35;
      o[S.headYaw] = about * 0.35;
      o[S.head] = 0.03 + 0.05 * noise(m.clock, m.seed + 0.6);
      if (k === 'esek') { o[S.neck] = -0.16 + 0.1 * noise(m.clock * 0.4, m.seed); o[S.head] = -0.1; }
      break;
    case 'yuru': {
      const stride = strideOf(k, m.v);
      gait(b, o, m, stride, cat ? [0.76, 0.26, 0, 0.5] : [0.72, 0.22, 0, 0.5], 0.64, h * (cat ? 0.13 : 0.12));
      const p = (m.way / stride) * TAU;
      o[S.y]! -= h * (0.015 + 0.008 * cos(p * 2));
      o[S.roll] = 0.025 * sin(p);
      o[S.bend] = 0.06 * sin(p + 0.6);
      o[S.chest] = 0.015 * sin(p * 2);
      o[S.neck] = (cat ? -0.42 : -0.3) + 0.045 * sin(p * 2 + 0.4);
      o[S.head] = -0.02 - 0.03 * sin(p * 2 + 0.4);
      o[S.neckYaw] = about * 0.12 - o[S.bend]! * 0.5;
      if (cat && m.seed > 0.45) (o[S.tail] = -0.95), (o[S.curl] = -0.12 + 0.1 * sin(p));
      o[S.tailYaw]! += 0.07 * sin(p);
      break;
    }
    case 'tiris': {
      const stride = strideOf(k, m.v);
      gait(b, o, m, stride, [0.5, 0, 0, 0.5], 0.46, h * 0.18);
      const p = (m.way / stride) * TAU;
      o[S.y]! += h * (0.012 + 0.022 * sin(p * 2 + 1.1));
      o[S.neck] = (cat ? -0.3 : -0.12) + 0.03 * sin(p * 2);
      o[S.head] = cat ? 0 : 0.03;
      o[S.roll] = 0.015 * sin(p);
      if (cat) (o[S.tail] = 0.35), (o[S.curl] = -0.08);
      o[S.earL] = o[S.earR] = 0.25;
      break;
    }
    case 'kos': {
      const stride = strideOf(k, m.v) * 1.25;
      gait(b, o, m, stride, [0.62, 0.52, 0.1, 0], 0.34, h * 0.24);
      const p = (m.way / stride) * TAU;
      // The back opens and closes with every bound.
      o[S.rump] = -0.14 * sin(p + 0.4);
      o[S.chest] = 0.2 * sin(p + 0.9);
      o[S.y]! += h * (-0.06 + 0.07 * sin(p + 2.2));
      o[S.neck] = -0.35 + 0.1 * sin(p);
      o[S.head] = 0.02;
      o[S.tail] = cat ? 0.12 : -0.2;
      o[S.curl] = 0.04 * sin(p);
      o[S.earL] = o[S.earR] = 0.8;
      break;
    }
    case 'otur':
      sit(b, o, k, h);
      o[S.neckYaw] = about * 0.4;
      o[S.headYaw] = about * 0.5;
      o[S.head] = 0.06 * noise(m.clock * 0.8, m.seed + 0.2);
      if (cat) o[S.tailBend]! += 0.12 * beat(m.clock, 5.3, 1.1, m.seed * 3);
      else if (m.seed > 0.35) (o[S.jaw] = 0.32 + 0.04 * sin(m.clock * 17)), (o[S.tongue] = 0.8);
      break;
    case 'top':
      // Paws tucked under, half asleep.
      lie(b, o, k, h);
      o[S.neckYaw] = about * 0.25;
      o[S.eye] = 0.55 + 0.3 * noise(m.clock * 0.3, m.seed);
      break;
    case 'yala': {
      // Washing: the paw goes to the mouth and over the ear in turns; now and then the flank.
      sit(b, o, k, h);
      const lick = sin(m.clock * 13);
      const over = ramp(0.55, 0.8, (m.t * 0.13) % 1) * (1 - ramp(0.9, 1, (m.t * 0.13) % 1));
      const l = m.seed < 0.5 ? 0 : 1;
      const s = l ? 1 : -1;
      const [, , z] = [0, 0, o[S.legs + l * LEG + 2]!];
      const up = min(1, m.t / 0.7);
      const y = h * (0.98 + over * 0.26) + lick * h * 0.014 * (1 - over);
      leg(o, l, s * h * (0.05 + over * 0.13), 0.011 + (y - 0.011) * up, z - h * (0.36 - over * 0.16) * up, 0.15 + 0.9 * up + over * 0.9, -0.9 * up);
      o[S.neck] = -0.12 - over * 0.12;
      o[S.head] = -0.72 + lick * 0.06 * (1 - over) - over * 0.15;
      o[S.headYaw] = s * (0.1 + over * 0.3);
      o[S.headRoll] = -s * over * 0.45 + 0.18 * sin(m.t * 2.6) * over;
      o[S.jaw] = 0.12 * (1 - over) * (0.5 + 0.5 * lick);
      o[S.tongue] = (1 - over) * (0.5 + 0.5 * lick);
      o[S.eye] = 0.3;
      break;
    }
    case 'yat':
      lie(b, o, k, h);
      o[S.neckYaw] = about * 0.45;
      o[S.headYaw] = about * 0.4;
      if (!cat && m.seed > 0.5) (o[S.jaw] = 0.3 + 0.04 * sin(m.clock * 17)), (o[S.tongue] = 0.75);
      break;
    case 'uyu': {
      // Rolled up, nose on the tail.
      lie(b, o, k, h);
      const s = m.seed < 0.5 ? 1 : -1;
      o[S.roll] = s * 0.1;
      o[S.bend] = s * (cat ? 1.0 : 0.8);
      o[S.neckYaw] = s * (cat ? 0.95 : 0.8);
      o[S.chest] = -0.1;
      o[S.neck] = cat ? -1.15 : -1.1;
      o[S.headYaw] = s * 0.35;
      o[S.head] = -0.4;
      o[S.headRoll] = s * 0.35;
      o[S.tailYaw] = -s * 0.75;
      o[S.tailBend] = -s * 0.5;
      // The forepaws follow the bent chest.
      const [c, q] = [cos(o[S.bend]!), sin(o[S.bend]!)];
      for (const l of PAIRS[0]) {
        const at = S.legs + l * LEG;
        const [x, z] = [o[at]!, o[at + 2]! + h * 0.16];
        const pivot = b.j.loin[2];
        o[at] = x * c + (z - pivot) * q;
        o[at + 2] = pivot - x * q + (z - pivot) * c;
      }
      o[S.earL] = o[S.earR] = 0.3;
      break;
    }
    case 'yan':
      side(b, o, k, h, m);
      // Running in a dream.
      for (let l = 0; l < 4; l++) o[S.legs + l * LEG + 2]! += h * 0.02 * sin(m.clock * 11 + l * 2) * beat(m.clock, 23, 2.4, m.seed * 23);
      break;
    case 'gerin': {
      // Chest down, rump up, paws far out, claws spread.
      const u = sin(min(1, m.t / 2.4) * PI) ** 0.8;
      o[S.rump] = -0.5 * u;
      o[S.chest] = -0.42 * u;
      o[S.y]! -= h * 0.06 * u;
      o[S.z] = h * 0.12 * u;
      o[S.neck] = 0.42 * u;
      o[S.head] = 0.3 * u;
      for (const l of PAIRS[0]) { const at = S.legs + l * LEG; o[at + 2]! -= h * 0.42 * u; o[at + 3]! += 0.75 * u; }
      o[S.tail] = 0.42 - 1.5 * u;
      o[S.curl] = -0.13 - 0.1 * u;
      o[S.jaw] = 0.7 * ramp(0.5, 0.95, u) * (cat ? 1 : 0.7);
      o[S.eye] = 0.82 - 0.78 * ramp(0.4, 0.9, u);
      break;
    }
    case 'kasin': {
      sit(b, o, k, h);
      const s = m.seed < 0.5 ? 1 : -1;
      const l = s > 0 ? 3 : 2;
      const on = ramp(0, 0.5, m.t) * (0.25 + 0.75 * ramp(-0.2, 0.2, sin(m.t * 1.7)));
      const j = sin(m.clock * 34) * on;
      const [x, z] = [o[S.legs + l * LEG]!, o[S.legs + l * LEG + 2]!];
      o[S.roll] = s * 0.12 * on;
      leg(o, l, x + s * h * 0.14 * on, b.j.hind[3][1] + h * (0.95 + j * 0.05) * on, z - h * (0.34 + j * 0.035) * on, 1.5 - 1.0 * on, -0.3 * on);
      o[S.neckYaw] = -s * 0.35 * on;
      o[S.headRoll] = s * 0.5 * on;
      o[S.neck] = 0.1;
      o[S.head] = -0.1 + j * 0.02;
      o[S.eye] = 0.82 - 0.82 * 0.7 * on;
      break;
    }
    case 'sev':
      if (cat) {
        // Stands up to the hand: back high, tail upright with a hook.
        o[S.rump] = -0.16 + 0.05 * sin(m.clock * 2.4);
        o[S.y]! += h * 0.05;
        o[S.tail] = -1.45;
        o[S.curl] = -0.03;
        o[S.tailBend] = 0.12 * sin(m.clock * 5);
        o[S.neck] = 0.18;
        o[S.head] = 0.2 + 0.08 * sin(m.clock * 2.4 + 1);
        o[S.headRoll] = 0.32 * sin(m.clock * 1.9);
        o[S.headYaw] = 0.25 * sin(m.clock * 1.9 + 0.7);
        o[S.eye] = 0.12;
      } else {
        o[S.neck] = 0.12;
        o[S.head] = 0.22 + 0.05 * sin(m.clock * 3);
        o[S.headRoll] = 0.16 * sin(m.clock * 1.6);
        o[S.jaw] = 0.32 + 0.04 * sin(m.clock * 17);
        o[S.tongue] = 0.85;
        o[S.earL] = o[S.earR] = 0.75;
        o[S.eye] = 0.75;
        o[S.tail] = -0.75;
        o[S.bend] = 0.05 * sin(m.clock * 13);
        wag(13, 0.5);
      }
      break;
    case 'kokla':
      o[S.chest] = -0.12;
      o[S.neck] = cat ? -1.1 : -1.42;
      o[S.neckYaw] = 0.3 * sin(m.clock * 0.9);
      o[S.head] = (cat ? -0.75 : -0.85) + 0.05 * sin(m.clock * 9);
      break;
    case 'otla':
      o[S.chest] = -0.05;
      o[S.neck] = -1.5;
      o[S.neckYaw] = 0.12 * sin(m.clock * 0.35);
      o[S.head] = -0.42 + 0.05 * sin(m.clock * 4.6);
      o[S.jaw] = 0.1 + 0.1 * sin(m.clock * 5.2);
      break;
    case 'havla': {
      const w = bark(m.t);
      o[S.neck] = 0.1 + 0.12 * w;
      o[S.head] = 0.06 + 0.2 * w;
      o[S.jaw] = 0.08 + 0.55 * w;
      o[S.y]! += h * 0.015 * w;
      o[S.chest] = 0.05 * w;
      o[S.tail] = -1;
      break;
    }
    case 'ulu': {
      const u = ramp(0, 0.9, m.t) * (1 - ramp(4.2, 5.2, m.t));
      sit(b, o, k, h);
      o[S.neck] = 0.3 + 0.35 * u;
      o[S.head] = 1.0 * u;
      o[S.jaw] = 0.3 * u;
      o[S.eye] = 0.82 - 0.82 * 0.8 * u;
      o[S.earL] = o[S.earR] = 0.8 * u;
      break;
    }
  }
  if (cat && is !== 'yala' && is !== 'gerin') o[S.jaw] = max(o[S.jaw]!, 0);
  alive(o, m, h, is === 'uyu' || is === 'yan' ? 0 : 1);
  if (k === 'esek') { o[S.earL]! += 0.5 * abs(noise(m.clock * 0.9, m.seed)); o[S.earR]! += 0.5 * abs(noise(m.clock * 0.7, m.seed + 0.5)); }
  return o;
}
/** Barks of one bout: when each begins, s. The voice follows the same list. */
export const BARKS = [0.25, 0.72, 1.9, 2.35, 2.82] as const;
const bark = (t: number) => { let w = 0; for (const a of BARKS) w = max(w, t > a && t < a + 0.26 ? sin(((t - a) / 0.26) * PI) : 0); return w; };
