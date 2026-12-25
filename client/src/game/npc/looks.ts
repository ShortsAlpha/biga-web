import { lerp, pick } from '../math';
import { SKIN as TONES } from '../models/human';
import { PART, type Body } from './body';

type Rnd = () => number;
export interface Someone { body: Body; kadin: boolean; yasli: boolean }
const n = (c: string) => parseInt(c.slice(1), 16);
const SKIN = TONES.map(n);
const DARK = ['#1d1511', '#2b1c14', '#3d291b', '#14110f', '#4a3222'].map(n);
const GREY = ['#8a8580', '#c9c4bd', '#a9a49c', '#e2ded6'].map(n);
const FAIR = ['#5a3d26', '#7a5632', '#3d291b', '#2b1c14', '#1d1511', '#8b5a33'].map(n);
const SHIRT = ['#d8d3c7', '#8fa3b8', '#5c6b73', '#7a2e2e', '#3f5d45', '#a9a59b', '#50627a', '#c7b48a', '#e6e3da', '#6d5a48', '#2f3e55'].map(n);
const COAT = ['#3a3f45', '#4d4335', '#2a2f36', '#5b5141', '#31415c', '#6d6759'].map(n);
const TROUSERS = ['#26304a', '#1e2024', '#3b3f45', '#5b5141', '#31415c', '#6d6759', '#4a4038'].map(n);
const CAP = ['#3b3a38', '#4d4335', '#2a2f36', '#6b6152'].map(n);
const VEST = ['#4b3b2c', '#2f3640', '#5a4a3a', '#3c4a3c', '#6a2f2a', '#55585c'].map(n);
const DRESS = ['#7b4b52', '#3e5368', '#5e6f5a', '#a2583f', '#6a4a63', '#b98f4e', '#31415c', '#8e2f3b', '#4b6f73'].map(n);
const SCARF = ['#b5a27f', '#7b4b52', '#3e5368', '#d9cdbb', '#5e6f5a', '#8d7a99', '#c46f5a', '#e4d9c6'].map(n);
export const WHITE = 0xf1f0ea;

const base = (r: Rnd, h: number, w: number): Body => ({ skin: pick(r, SKIN), top: pick(r, SHIRT), bottom: pick(r, TROUSERS), hair: pick(r, DARK), extra: WHITE, style: 0, mask: 0, h, w });

export function man(r: Rnd, young = false): Someone {
  const b = base(r, lerp(0.95, 1.06, r()), lerp(0.93, 1.1, r()));
  if (!young) {
    if (r() < 0.45) b.mask |= PART.biyik;
    if (r() < 0.3) b.w *= 1.09;
    if (r() < 0.18) b.mask |= PART.gozluk;
  }
  return { body: b, kadin: false, yasli: false };
}
/** Retired men: flat cap or white hair, cardigan or waistcoat, every one a little different. */
export function oldMan(r: Rnd): Someone {
  const b = base(r, lerp(0.91, 1.0, r()), lerp(0.94, 1.14, r()));
  if (r() < 0.5) (b.style = 3), (b.hair = pick(r, CAP));
  else b.hair = pick(r, GREY);
  const q = r();
  if (q < 0.45) (b.mask |= PART.yelek), (b.extra = pick(r, VEST));
  else if (q < 0.7) b.top = pick(r, COAT);
  if (r() < 0.55) b.mask |= PART.sakal;
  if (r() < 0.35) b.w *= 1.09;
  if (r() < 0.35) b.mask |= PART.gozluk;
  b.mask |= PART.yasli;
  return { body: b, kadin: false, yasli: true };
}
export function woman(r: Rnd, old = false): Someone {
  const b = base(r, lerp(0.88, 0.97, r()), lerp(0.92, old ? 1.16 : 1.08, r()));
  b.top = pick(r, r() < 0.6 ? DRESS : SHIRT);
  if (r() < (old ? 0.8 : 0.4)) (b.style = 2), (b.hair = pick(r, SCARF));
  else (b.style = 1), (b.hair = old ? pick(r, GREY) : pick(r, FAIR));
  if (r() < (old ? 0.75 : 0.45)) {
    // A long coat in one colour, or a skirt of its own.
    b.mask |= PART.etek;
    b.extra = r() < 0.55 ? b.top : pick(r, DRESS);
  }
  if (r() < 0.15) b.mask |= PART.gozluk;
  if (old) b.mask |= PART.yasli;
  return { body: b, kadin: true, yasli: old };
}
export const anyone = (r: Rnd): Someone => {
  const q = r();
  return q < 0.3 ? man(r) : q < 0.45 ? man(r, true) : q < 0.65 ? oldMan(r) : q < 0.85 ? woman(r) : woman(r, true);
};

export type Outfit = 'usta' | 'kasap' | 'manav' | 'doktor' | 'berber' | 'garson' | 'onluk' | 'sade' | 'takim' | 'kadinsatici' | 'kadinasci';
export function dressed(outfit: Outfit, r: Rnd): Someone {
  const s = outfit === 'kadinsatici' || outfit === 'kadinasci' ? woman(r) : outfit === 'doktor' ? (r() < 0.75 ? woman(r) : man(r)) : man(r, outfit === 'garson');
  const b = s.body;
  switch (outfit) {
    case 'usta':
    case 'kasap':
      b.top = outfit === 'usta' || r() < 0.6 ? WHITE : 0x8fa3b8;
      b.extra = outfit === 'kasap' && r() < 0.4 ? 0x7d2323 : WHITE;
      b.mask |= PART.onluk | PART.bone;
      break;
    case 'manav':
      b.mask |= PART.onluk;
      b.extra = pick(r, [0x2f5d3a, 0x34506e, 0x4d5a34]);
      if (r() < 0.4) (b.style = 3), (b.hair = pick(r, CAP));
      break;
    case 'doktor':
      b.top = b.extra = WHITE;
      b.mask |= PART.etek;
      break;
    case 'berber':
      b.top = pick(r, [0x1d1f23, 0xe9e8e4, 0x4a1f26, 0x2c3f57]);
      b.mask = b.mask | PART.ceket | (r() < 0.6 ? PART.havlu : 0);
      break;
    case 'garson':
      b.top = pick(r, [WHITE, 0x22252a, 0xd8d3c7]);
      b.bottom = 0x1e2024;
      b.extra = pick(r, [0x23262b, 0x6a1f24]);
      b.mask |= PART.onluk;
      break;
    case 'onluk':
      b.extra = pick(r, [0x34506e, 0x5a4636, 0x3f4a3c]);
      b.mask |= PART.onluk;
      break;
    case 'kadinasci':
      b.mask = (b.mask & ~PART.etek) | PART.onluk;
      b.extra = pick(r, [WHITE, WHITE, 0x7a3b3b, 0x34506e]);
      break;
    case 'takim':
      b.top = pick(r, [0x2a2f3a, 0x3a3d42, WHITE]);
      b.bottom = 0x23262e;
      break;
  }
  return s;
}
