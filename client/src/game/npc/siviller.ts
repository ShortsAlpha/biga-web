import type { WorldData } from '@shared/world';
import { PIECES } from '../../world/carsi';
import { wholeRoads } from '../../world/yollar';
import { TAXIS } from '../../world/places';
import { along, lerp, lengthOf, pick, random, yawOf } from '../math';
import { PART } from './body';
import type { Plan } from './ground';
import type { Curve } from './hours';
import { anyone, child, man, oldMan, pupil, student, woman, worker, type Someone } from './looks';
import type { Fitting, Kind, Konu, Person, Stop } from './place';
import type { Clip } from './poses';
import { findRoutes, type Route, type Wanted } from './routes';

/**
 * The people of the streets: families, students, shoppers, those who stand and talk, wait, look into windows. They come after
 * everybody who belongs to a shop or a table (place.ts) and take the room that is left. Like them they follow from the map and a seed.
 */
type P = { x: number; z: number };
type Rnd = () => number;
/** Where somebody walks for ever: metres ahead of the route's clock and to its right, metres a second. */
export interface Walk { r: Route; at: number; side: number; /** Place in the row where it is too narrow for all beside each other. */ row: number; v: number }
export interface Shopfront { at(u: number, d: number): P; out: number; u0: number; u1: number; door: number; doorWidth: number }
interface Tools {
  data: WorldData; plan: Plan; road: (x: number, z: number) => number; fittings: Fitting[]; fronts: Shopfront[];
  add(s: Someone, p: P, yaw: number, clip: Clip, konu: Konu, kind: Kind, curve: Curve, rank: number, r: Rnd, more?: Partial<Person>): Person;
  vendor(at: P, what: 'simit' | 'sergi', r: Rnd, far?: number): boolean;
}
const SEED = 53987;
/** The old town between the ring of İnönü and the river, where the shops are. */
const CORE = [-330, -262, 380, 345] as const;
/** How many groups walk on a hundred metres of pavement lane when it is fullest. */
const STREETS: Record<string, number> = {
  'İstiklal Caddesi': 6.5, 'Çan Caddesi': 6, 'Bayram Sokak': 6, 'Park Sokak': 6, 'Kasaplar Sokak': 9, 'Muammer Aksoy Caddesi': 4.5, 'Hasan Özden Sokak': 4.5, 'Tevfik Güremen Sokak': 4.5, 'Kıbrıs Şehitleri Caddesi': 3.6, 'İnönü Caddesi': 6.5,
  'Mantar Sokak': 2.2, 'Manavlar Sokak': 2.2, 'Cumru Sokak': 1.6,
};
export const WALKED: readonly Wanted[] = Object.keys(STREETS).map((name) => ({ name, box: CORE }));
/** Whether the people here walk a street already, so that the passers-by of people.ts leave it to them. */
export const walked = (name: string | undefined, x: number, z: number): boolean => !!name && name in STREETS && x > CORE[0] && z > CORE[1] && x < CORE[2] && z < CORE[3];
const middle = (p: number[]): P => { let [x, z] = [0, 0]; for (let i = 0; i < p.length; i += 2) (x += p[i]!), (z += p[i + 1]!); return { x: (x / p.length) * 2, z: (z / p.length) * 2 }; };
const toYaw = (a: P, b: P) => yawOf(b.x - a.x, b.z - a.z);

export function* civilians(o: Tools): Generator<void> {
  const { data, plan, add } = o;
  const bags = (s: Someone, r: Rnd) => ((s.body.mask |= r() < 0.45 ? PART.posetR | PART.posetL : PART.posetR), s);
  const room = (x: number, z: number, r: number) => o.road(x, z) > r + 0.35 && !plan.taken(x, z, r) && plan.kerb(x, z) > r + 0.25 && plan.inPlay(x, z) && !plan.blocked(x, z, Math.max(0.24, r), plan.height(x, z)) && plan.wall(x, z) > r && plan.bare(x, z, Math.max(0.24, r));
  /** Nearest place around a point where a circle fits; `left`: metres to the street that stay free for those who walk by. */
  const find = (c: P, r: number, far: number, left = 0): P | null => {
    for (let i = 0; i < 200; i++) {
      const d = Math.sqrt(i) * 0.7;
      if (d > far) return null;
      const [x, z] = [c.x + Math.cos(i * 2.4) * d, c.z + Math.sin(i * 2.4) * d];
      if (o.road(x, z) > r + left && room(x, z, r) && plan.kerb(x, z) > r + left) return { x, z };
    }
    return null;
  };
  const stand = (s: Someone, p: P, yaw: number, clip: Clip, tur: string, curve: Curve, rank: number, r: Rnd, konu: Konu = 'selam') => {
    plan.take(p.x, p.z, 0.3);
    if (clip === 'telefon') s.body.mask |= PART.telefon;
    if (clip === 'cay') s.body.mask |= PART.bardak;
    return add(s, p, yaw, clip, konu, 'sivil', curve, rank, r, { tur });
  };
  /** Two to four who stand together and talk, one of them at a time with his hands. */
  const chat = (c: P, who: Someone[], tur: string, curve: Curve, rank: number, r: Rnd, konu: Konu = 'selam') => {
    const from = r() * 6.28;
    const wide = who.length < 3 ? 0.44 : who.length < 4 ? 0.52 : 0.62;
    who.forEach((s, k) => {
      const a = from + (k / who.length) * 6.28 + (r() - 0.5) * 0.25;
      const p = { x: c.x + Math.cos(a) * wide, z: c.z + Math.sin(a) * wide };
      if (plan.blocked(p.x, p.z, 0.2, plan.height(p.x, p.z)) || o.road(p.x, p.z) < 0.35) return; // on a slope the middle may be free and the edge not
      const full = s.body.mask & (PART.posetR | PART.posetL);
      stand(s, p, toYaw(p, c) + (r() - 0.5) * 0.3, k === 0 && !full ? 'konus' : full ? 'dur' : pick(r, ['konus', 'kollar', 'arka', 'dur', 'bel'] as const), tur, curve, Math.min(0.98, rank + (k > 1 ? 0.12 : 0)), r, konu);
    });
  };
  /** A grown-up with a child by the hand, waiting. */
  const holding = (c: P, yaw: number, r: Rnd, tur: string, curve: Curve, rank: number, small?: Someone) => {
    const s = r() < 0.7 ? woman(r) : man(r);
    s.body.mask &= ~PART.posetL;
    const q = { x: c.x - Math.cos(yaw) * 0.54, z: c.z + Math.sin(yaw) * 0.54 };
    if (!plan.bare(q.x, q.z, 0.2) || o.road(q.x, q.z) < 0.4) return;
    stand(s, c, yaw, 'tutarDur', tur, curve, rank, r);
    stand(small ?? child(r), q, yaw, 'elDur', 'cocuk', curve, rank, r);
  };
  const two = (r: Rnd): Someone[] => { const q = r(); return q < 0.3 ? [oldMan(r), oldMan(r)] : q < 0.5 ? [man(r), man(r)] : q < 0.72 ? [bags(woman(r), r), woman(r, r() < 0.5)] : q < 0.86 ? [student(r), student(r)] : [man(r), woman(r)]; };
  const some = (r: Rnd): Someone[] => (r() < 0.55 ? two(r) : r() < 0.7 ? [...two(r), anyone(r)] : [oldMan(r), oldMan(r), man(r), oldMan(r)]);

  // --- the long minibus stop at the beginning of İnönü Caddesi, and the taxi drivers across the street
  {
    const r = random(SEED);
    for (const [k, x, z, yaw] of PIECES) {
      // Where the list of stops has the shelter, its people are there already.
      if (k !== 'camdurak' || o.fittings.some((f) => f.kind === 'durak' && Math.hypot(f.x - x, f.z - z) < 2.5)) continue;
      const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)];
      for (let i = 0; i < 5; i++) {
        const u = -1.55 + i * 0.76 + (r() - 0.5) * 0.18;
        const d = i % 2 ? -0.55 : 0.1;
        const p = { x: x + Math.cos(yaw) * u + fx * d, z: z - Math.sin(yaw) * u + fz * d };
        if (r() < 0.3 || o.road(p.x, p.z) < 0.4 || plan.taken(p.x, p.z, 0.25) || plan.blocked(p.x, p.z, 0.2, plan.height(p.x, p.z))) continue;
        const s = r() < 0.55 ? bags(anyone(r), r) : r() < 0.4 ? student(r) : anyone(r);
        const full = s.body.mask & (PART.posetR | PART.posetL);
        stand(s, p, yaw + Math.PI + (r() - 0.5) * 0.8, full ? 'dur' : pick(r, ['dur', 'kollar', 'telefon', 'arka', 'konus'] as const), 'durak', 'durak', lerp(0.04, 0.96, r()), r);
      }
      yield;
    }
    const rank = TAXIS.filter(([x, z]) => Math.abs(x - 67) < 6 && z > 0 && z < 40);
    if (rank.length) {
      const c = middle(rank.flatMap(([x, z]) => [x, z]));
      for (let k = 0; k < 2; k++) {
        const p = find({ x: c.x - 3.5, z: c.z - 6 + k * 12 }, 0.8, 9);
        if (p) chat(p, k ? [man(r), oldMan(r)] : [man(r), man(r), oldMan(r)], 'taksi', 'taksi', 0.05 + k * 0.3, r, 'taksi'), plan.take(p.x, p.z, 0.8);
      }
    }
    // Whoever sells corn stands behind the cart that is there, and hardly ever alone.
    for (const [k, x, z] of PIECES) {
      if (k !== 'misir') continue;
      const p = find({ x, z }, 0.26, 2.6);
      if (!p) continue;
      const s = man(r);
      (s.body.mask = (s.body.mask & ~(PART.mont | PART.kazak)) | PART.onluk | PART.bone), (s.body.extra = 0xf1f0ea), (s.body.style = 0);
      stand(s, p, toYaw(p, { x, z }), 'hizmet', 'misir', 'cadde', 0.03, r);
      const q = find({ x: 2 * x - p.x, z: 2 * z - p.z }, 0.3, 2.5);
      if (q) holding(q, toYaw(q, { x, z }), r, 'anne', 'cadde', 0.35);
    }
    yield;
  }

  // --- schools: in the morning, at noon and when the last lesson is over
  for (const [i, s] of data.places.entries()) {
    if (s.cat !== 'okul' || /gençlik/i.test(s.name)) continue;
    const r = random(SEED + i * 7919);
    const big = /lise/i.test(s.name);
    const tiny = /ana ?okul|kreş|bakım/i.test(s.name);
    // Its gate is on the nearest street.
    let gate: { d: number; p: P } | null = null;
    const q = { x: 0, z: 0, dx: 0, dz: 0 };
    for (const w of wholeRoads(data.roads).list) {
      if (!w.car || /motorway|trunk|track|service/.test(w.cls) || Math.hypot(w.p[0]! - s.x, w.p[1]! - s.z) > 500) continue;
      const len = lengthOf(w.p);
      for (let t = 0; t < len; t += 6) {
        along(w.p, t, q);
        const d = Math.hypot(q.x - s.x, q.z - s.z);
        if (d < (gate?.d ?? 90)) gate = { d, p: { x: q.x, z: q.z } };
      }
    }
    yield;
    if (!gate) continue;
    const c = { x: lerp(gate.p.x, s.x, Math.min(0.5, 7 / gate.d)), z: lerp(gate.p.z, s.z, Math.min(0.5, 7 / gate.d)) };
    for (let k = 0, n = tiny ? 2 : big ? 6 : 5; k < n; k++) {
      const p = find({ x: c.x + (r() - 0.5) * 16, z: c.z + (r() - 0.5) * 16 }, 0.82, 14); // a ring of four is 0.62 m wide, and each needs room
      if (!p) continue;
      plan.take(p.x, p.z, 0.75);
      if (tiny || (!big && k > 2)) holding(p, r() * 6.28, r, 'anne', 'okul', lerp(0.1, 0.9, r()), tiny ? child(r, r() * 0.25) : pupil(r, i, false));
      else chat(p, Array.from({ length: 2 + Math.floor(r() * 2.6) }, () => pupil(r, i, big)), 'okul', 'okul', lerp(0.04, 0.85, r()), r);
      yield;
    }
    if (!tiny) o.vendor(c, 'simit', r, 18);
  }

  // --- mosques: before and after the prayers men stand in the yard
  for (const [i, s] of data.places.entries()) {
    if (s.cat !== 'cami') continue;
    const r = random(SEED * 3 + i * 7919);
    for (let k = 0; k < 4; k++) {
      const a = r() * 6.28;
      const p = find({ x: s.x + Math.cos(a) * 11, z: s.z + Math.sin(a) * 11 }, 0.72, 15);
      if (!p) continue;
      plan.take(p.x, p.z, 0.75);
      chat(p, [oldMan(r), r() < 0.6 ? oldMan(r) : man(r), ...(r() < 0.6 ? [man(r)] : [])], 'cami', 'cami', lerp(0.05, 0.8, k / 4), r);
    }
    yield;
  }

  // --- squares, the park, the covered market: groups, telephones, parents with children, a sweeper
// A small park comes last with a group or two: a new one then moves nobody elsewhere.
  const tiny = (p: number[]) => { let v = 0; for (let k = 0; k < p.length; k += 2) v += p[k]! * p[(k + 3) % p.length]! - p[(k + 2) % p.length]! * p[k + 1]!; return Math.abs(v) < 1400; };
  const open: [x: number, z: number, wide: number, groups: number][] = [[48, 84, 18, 7], [-37, 119, 9, 3], [-27, 68, 10, 4], [42, 50, 14, 3]];
  for (const a of data.areas) if (a.name && (a.kind === 'plaza' || a.kind === 'park') && !tiny(a.p)) { const c = middle(a.p); open.push([c.x, c.z, a.kind === 'plaza' ? 34 : 45, a.kind === 'plaza' ? 9 : 6]); }
  for (const p of data.places) if (/pazar yeri/i.test(p.name)) open.push([p.x, p.z, 38, 8]);
  for (const a of data.areas) if (a.name && a.kind === 'park' && tiny(a.p)) { const c = middle(a.p); open.push([c.x, c.z, 10, 2]); }
  for (const [i, [x, z, wide, groups]] of open.entries()) {
    const r = random(SEED * 7 + i * 7919);
    for (let k = 0; k < groups; k++) {
      const [a, d] = [r() * 6.28, Math.sqrt(r()) * wide];
      const p = find({ x: x + Math.cos(a) * d, z: z + Math.sin(a) * d }, 0.75, 9);
      yield;
      if (!p) continue;
      plan.take(p.x, p.z, 0.75);
      const [rank, q] = [lerp(0.04, 0.96, (k + r()) / groups), r()];
      if (q < 0.5) chat(p, some(r), 'sohbet', 'cadde', rank, r);
      else if (q < 0.72) holding(p, r() * 6.28, r, 'anne', 'cadde', rank);
      else if (q < 0.88) stand(r() < 0.5 ? man(r) : woman(r), p, r() * 6.28, 'telefon', 'telefon', 'cadde', rank, r);
      else chat(p, [student(r), student(r), student(r)], 'okul', 'cadde', rank, r);
    }
    // The town's sweeper goes from corner to corner.
    if (groups < 4) continue;
    const s = worker(r, 'belediye');
    s.body.mask |= PART.supurge;
    const stops: Stop[] = [];
    for (let k = 0; k < 9 && stops.length < 4; k++) {
      const p = find({ x: x + (r() - 0.5) * wide, z: z + (r() - 0.5) * wide }, 0.5, 7);
      if (!p) continue;
      const clear = (b: P) => { const l = Math.hypot(b.x - p.x, b.z - p.z); for (let t = 0; t <= l; t += 0.4) { const [px, pz] = [lerp(p.x, b.x, t / (l || 1)), lerp(p.z, b.z, t / (l || 1))]; if (o.road(px, pz) < 0.5 || plan.taken(px, pz, 0.25) || !plan.bare(px, pz, 0.3)) return false; } return l > 2.5; };
      if (stops.every((b, j) => (j === 0 || j === stops.length - 1 ? clear(b) : Math.hypot(b.x - p.x, b.z - p.z) > 2.5))) stops.push({ ...p, yaw: r() * 6.28, wait: lerp(14, 32, r()), clip: 'supur' });
    }
    if (stops.length > 1) add(s, stops[0]!, stops[0]!.yaw, 'supur', 'selam', 'sivil', 'temizlik', 0.05, r, { stops, tur: 'supurge' }), stops.forEach((p) => plan.take(p.x, p.z, 0.6));
    yield;
  }

  // --- in front of the shops: people at the windows, on the telephone, workers on their break
  for (const [i, f] of o.fronts.entries()) {
    const r = random(SEED * 11 + i * 7919);
    const [q, wide] = [r(), f.u1 - f.u0];
    const mid = f.at((f.u0 + f.u1) / 2, 0);
    if (mid.x < CORE[0] || mid.z < CORE[1] || mid.x > CORE[2] || mid.z > CORE[3] || q > 0.5 || wide < 2.2) continue;
    if (i % 4 === 0) yield;
    // On the longer side of the door, near enough to see the prices, with the way free behind them.
    const left = f.door - f.u0;
    const right = f.u1 - f.door - f.doorWidth;
    const u = right > left ? f.door + f.doorWidth + right * lerp(0.35, 0.75, r()) : f.u0 + left * lerp(0.25, 0.65, r());
    const p = f.at(u, 0.62);
    if (Math.min(o.road(p.x, p.z), plan.kerb(p.x, p.z)) < 1.65 || plan.taken(p.x, p.z, 0.3) || plan.blocked(p.x, p.z, 0.24, plan.height(p.x, p.z)) || !plan.inPlay(p.x, p.z)) continue;
    const rank = lerp(0.06, 0.97, r());
    if (q < 0.26) {
      stand(r() < 0.65 ? woman(r) : man(r), p, f.out + Math.PI + (r() - 0.5) * 0.3, 'vitrin', 'vitrin', 'dukkan', rank, r);
      const p2 = f.at(u + (right > left ? 0.62 : -0.62), 0.66);
      if (r() < 0.55 && !plan.taken(p2.x, p2.z, 0.2) && !plan.blocked(p2.x, p2.z, 0.22, plan.height(p2.x, p2.z)) && o.road(p2.x, p2.z) > 1.6) stand(r() < 0.4 ? child(r) : anyone(r), p2, f.out + Math.PI + (r() - 0.5) * 0.4, r() < 0.5 ? 'dur' : 'vitrin', 'vitrin', 'dukkan', rank, r);
    } else if (q < 0.38) stand(r() < 0.5 ? man(r) : woman(r), p, f.out + (r() - 0.5) * 1.2, 'telefon', 'telefon', 'cadde', rank, r);
    else {
      const c = f.at(u, 0.85);
      if (Math.min(o.road(c.x, c.z), plan.kerb(c.x, c.z)) > 1.75 && room(c.x, c.z, 0.62)) chat(c, r() < 0.12 ? [worker(r, 'insaat'), worker(r, 'insaat'), worker(r, 'insaat')] : two(r), 'sohbet', 'cadde', rank, r), plan.take(c.x, c.z, 0.62);
    }
  }

  // --- and those who are on their way
  const routes = yield* findRoutes(data, plan, o.road, WALKED);
  for (const [i, route] of routes.entries()) {
    const r = random(SEED * 13 + i * 7919);
    const dense = route.names.reduce((a, n) => a + (STREETS[n] ?? 1), 0) / route.names.length;
    const n = Math.max(1, Math.round((route.len / 100) * dense * (route.len < 60 ? 0.6 : 1)));
    const v = lerp(0.98, 1.16, r());
    for (let k = 0; k < n; k++) {
      const at = ((k + (r() - 0.5) * 0.5) / n) * route.len;
      company(route, at, v, lerp(0.02, 0.99, ((k * 7 + i * 3) % n + r()) / n), r, add, bags, i);
    }
    yield;
  }
}

/** One group on the way: who, and how they go beside each other. */
function company(route: Route, at: number, v: number, rank: number, r: Rnd, add: Tools['add'], bags: (s: Someone, r: Rnd) => Someone, school: number): void {
  let row = 0;
  const go = (s: Someone, side: number, clip: Clip = 'yuru', tur = 'yolda', curve: Curve = 'cadde', more = 0) => {
    if (clip === 'telYuru') s.body.mask |= PART.telefon;
    if (clip === 'puset') (s.body.mask |= PART.puset), (s.body.mask &= ~(PART.posetL | PART.posetR));
    // The colour of a skirt or waistcoat is that of the pram as well; otherwise it has its own.
    if (clip === 'puset' && !(s.body.mask & (PART.etek | PART.yelek | PART.atki))) s.body.extra = pick(r, [0x26365a, 0x4b5563, 0x7a2e2e, 0xc9c4b8, 0x23262b, 0x5f7a5a]);
    const p = { x: route.p[0]!, z: route.p[1]! };
    add(s, p, 0, clip, 'selam', 'sivil', curve, rank, r, { tur, walk: { r: route, at: at + more, side, row: row++, v } });
  };
  const q = r();
  if (q < 0.15) go(r() < 0.5 ? man(r) : man(r, true), 0);
  else if (q < 0.27) { const s = woman(r, r() < 0.25); go(r() < 0.6 ? bags(s, r) : s, 0, 'yuru', 'pazar'); }
  else if (q < 0.34) go(oldMan(r), 0);
  else if (q < 0.4) go(bags(woman(r, true), r), 0, 'yuru', 'pazar');
  else if (q < 0.47) go(r() < 0.5 ? man(r) : woman(r), 0, 'telYuru', 'telefon');
  else if (q < 0.55) go(student(r), 0, 'yuru', 'okul');
  else if (q < 0.62) go(man(r), 0.28), go(woman(r), -0.28);
  else if (q < 0.69) go(bags(woman(r), r), 0.28, 'yuru', 'pazar'), go(r() < 0.5 ? bags(woman(r, true), r) : woman(r), -0.28, 'yuru', 'pazar');
  else if (q < 0.79) {
    // By the hand, the child on the left.
    const s = r() < 0.72 ? woman(r) : man(r);
    s.body.mask &= ~PART.posetL;
    go(s, 0.24, 'tutar', 'anne');
    go(child(r, r() * 0.8), 0.24 - 0.31 * s.body.h - 0.26, 'elele', 'cocuk');
    row = 1;
    if (r() < 0.35) go(r() < 0.5 ? man(r) : child(r, 1), 0.2, 'yuru', 'yolda', 'cadde', -0.85);
  } else if (q < 0.85) { go(r() < 0.8 ? woman(r) : man(r), 0, 'puset', 'puset'); if (r() < 0.4) go(anyone(r), 0.26, 'yuru', 'puset', 'cadde', -0.75); }
  else if (q < 0.89) go(oldMan(r), 0.28), go(oldMan(r), -0.28);
  else if (q < 0.92) go(worker(r, 'insaat'), 0.28, 'yuru', 'isci', 'mola'), go(worker(r, 'insaat'), -0.28, 'yuru', 'isci', 'mola');
  else for (let k = 0, n = 2 + (r() < 0.4 ? 1 : 0); k < n; k++) go(pupil(r, school, r() < 0.5), k === 2 ? 0 : k ? -0.27 : 0.27, 'yuru', 'okul', 'okul', k === 2 ? -0.85 : 0);
}
