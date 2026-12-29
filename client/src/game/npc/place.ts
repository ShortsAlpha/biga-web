import { KAVAKLIK_PIECES } from '../../world/sakarya';
import type { Building, WorldData } from '@shared/world';
import { edgeRoom, roadGapAdim } from '../../world/buildings/roadGap';
import { OPEN } from '../../world/interiors/open';
import { PIECES } from '../../world/carsi';
import { DIKIM_MASA } from '../../world/dikim';
import { KAHVE_MASA, LANDMARKS, PIDE_TABLES, TEA_TABLES } from '../../world/places';
import { inside, lerp, pick, random, yawOf } from '../math';
import { PART } from './body';
import { FISH_LANE, frontOf, type Front } from './doors';
import { Plan } from './ground';
import type { Curve } from './hours';
import { anyone, dressed, man, oldMan, woman, type Outfit, type Someone } from './looks';
import type { Clip } from './poses';
import type { Piece } from './furniture';
import { onRoute, roomAt } from './routes';
import { civilians, type Shopfront, type Walk } from './siviller';

export type Konu = 'selam' | 'esnaf' | 'muavin' | 'taksi' | 'kahve' | 'minibus';
/** Where somebody is on a walk that repeats for ever; `wait` seconds at each place, `clip` while waiting, `away` = indoors. */
export interface Stop { x: number; z: number; yaw: number; wait: number; clip: Clip; away?: boolean }
export interface Person extends Someone {
  id: number; x: number; z: number; yaw: number; clip: Clip; konu: Konu; tur?: string;
  /** Seated people do not step aside for walkers. */
  sit: boolean; lift: number; phase: number;
  /** Present while the place is fuller than `rank` (0..1). */
  curve: Curve; rank: number; kind: Kind; stops?: Stop[]; /** Goes along a pavement for ever; `x`, `z` say nothing then. */ walk?: Walk;
}
export interface Thing { piece: Piece; x: number; z: number; yaw: number; curve: Curve; rank: number }
export type Kind = 'esnaf' | 'misafir' | 'cayci' | 'cayevi' | 'kafe' | 'muavin' | 'yolcu' | 'taksici' | 'simitci' | 'sergici' | 'boyaci' | 'bank' | 'durak' | 'minibus' | 'atm' | 'balikci' | 'sivil';
/** Things of the world people use: benches, bus shelters, the taxi kiosk. */
/** `minibus`: a stop of the municipal minibuses. */
export interface Fitting { kind: 'bank' | 'durak' | 'taksi' | 'minibus'; x: number; z: number; yaw: number }
export interface Slot { x: number; z: number; yaw: number }
export interface Scene { people: Person[]; things: Thing[] }

/** Stops of the municipal minibuses as docs/sozlesme.md names them (lat, lon), used while `fittings` has none. */
const MINIBUS = [[40.2301, 27.228], [40.2378, 27.2315], [40.228, 27.241], [40.2265, 27.2437], [40.2216, 27.2325], [40.2264, 27.2468], [40.239, 27.265], [40.2425, 27.2715], [40.2229, 27.2549], [40.2104, 27.2379]].map(([lat, lon]) => ({ x: (lon! - 27.2428) * 85111, z: -(lat! - 40.227) * 111039 }));
/** Doorways of the shops one can walk into (world/interiors) and the pavement between them, where their own people walk: x, z, radius. */
const KEEP_FREE = [[-22.6, 54.2, 1.3], [-23.55, 56.25, 1.1], [-24.5, 58.3, 1.3], [-29.8, 58.3, 1.3]] as const;
const SEED = 90210;
/** Trade → lines (docs/sesler.md), clothes and how likely somebody stands outside. */
const TRADES: Record<string, [tur: string | undefined, outfit: Outfit, share: number, curve?: Curve]> = {
  lokanta: ['lokanta', 'usta', 0.85, 'lokanta'], kofte: ['lokanta', 'usta', 1, 'lokanta'], doner: ['lokanta', 'usta', 0.95, 'lokanta'], pide: ['lokanta', 'usta', 0.85, 'lokanta'], kokorec: ['lokanta', 'usta', 0.95, 'lokanta'],
  cigkofte: ['lokanta', 'usta', 0.6, 'lokanta'], pizza: ['lokanta', 'garson', 0.5, 'lokanta'], burger: ['lokanta', 'garson', 0.4, 'lokanta'], bufe: ['lokanta', 'onluk', 0.7, 'lokanta'],
  kasap: ['kasap', 'kasap', 0.95], manav: ['manav', 'manav', 1], balikci: ['balik', 'manav', 1], firin: ['firin', 'usta', 0.75, 'firin'], pastane: ['firin', 'garson', 0.5, 'firin'], kafe: ['kafe', 'garson', 0.6, 'kafe'],
  kuafor: ['berber', 'berber', 0.75], kuyumcu: ['kuyumcu', 'takim', 0.5], eczane: ['eczane', 'doktor', 0.6], giyim: ['giyim', 'sade', 0.6], ayakkabi: ['giyim', 'sade', 0.7], cocuk: ['giyim', 'kadinsatici', 0.5],
  gelinlik: ['giyim', 'kadinsatici', 0.4], tuhafiye: ['giyim', 'kadinsatici', 0.7], terzi: ['giyim', 'kadinsatici', 0.7], magaza: ['giyim', 'sade', 0.4], telefon: ['telefon', 'sade', 0.55], elektronik: ['telefon', 'sade', 0.4],
  bilgisayar: ['telefon', 'sade', 0.4], market: ['market', 'kadinsatici', 0.5], kuruyemis: ['market', 'kadinsatici', 0.8], zuccaciye: ['market', 'kadinsatici', 0.6], hirdavat: ['hirdavat', 'onluk', 0.7], yapi: ['hirdavat', 'sade', 0.25],
  elektrik: ['hirdavat', 'onluk', 0.45], cicekci: [undefined, 'kadinsatici', 0.8], oto: [undefined, 'onluk', 0.4], mobilya: [undefined, 'takim', 0.3], hali: [undefined, 'sade', 0.5], tarim: [undefined, 'onluk', 0.4], beyazesya: [undefined, 'takim', 0.3],
  kirtasiye: [undefined, 'sade', 0.4], petshop: [undefined, 'sade', 0.4], perde: [undefined, 'kadinsatici', 0.4], optik: [undefined, 'takim', 0.3], foto: [undefined, 'sade', 0.4], guzellik: [undefined, 'kadinsatici', 0.25], emlak: [undefined, 'takim', 0.25],
};

/** A shop front as a straight frame: `u` metres along the wall, `d` metres out of it. */
interface Frame { at(u: number, d: number): { x: number; z: number }; out: number; along: number; length: number }
function frameOf(b: Building, edge: number): Frame {
  const n = b.p.length / 2;
  const [a, c] = [edge * 2, ((edge + 1) % n) * 2];
  const [ax, az] = [b.p[a]!, b.p[a + 1]!];
  const length = Math.hypot(b.p[c]! - ax, b.p[c + 1]! - az) || 1;
  const [dx, dz] = [(b.p[c]! - ax) / length, (b.p[c + 1]! - az) / length];
  const g = inside(b.p, ax + (dx * length) / 2 - dz * 0.3, az + (dz * length) / 2 + dx * 0.3) ? -1 : 1;
  return { at: (u, d) => ({ x: ax + dx * u - dz * d * g, z: az + dz * u + dx * d * g }), out: yawOf(-dz * g, dx * g), along: yawOf(dx, dz), length };
}
const toYaw = (from: { x: number; z: number }, to: { x: number; z: number }) => yawOf(to.x - from.x, to.z - from.z);
const ahead = (p: { x: number; z: number }, yaw: number, f: number, r = 0) => ({ x: p.x - Math.sin(yaw) * f + Math.cos(yaw) * r, z: p.z - Math.cos(yaw) * f - Math.sin(yaw) * r });

/** Decides who is where. The same data gives the same people on every computer; yields so that it can run in slices. */
export function* arrange(o: { data: WorldData; plan: Plan; slots: Slot[]; fittings: Fitting[]; /** Metres to the carriageway as it is drawn: with it the people of the streets come as well. */ road?: (x: number, z: number) => number }, out: Scene): Generator<void> {
  const { data, plan } = o;
  const add = (s: Someone, p: { x: number; z: number }, yaw: number, clip: Clip, konu: Konu, kind: Kind, curve: Curve, rank: number, r: () => number, more: Partial<Person> = {}) => {
    const one: Person = { ...s, id: out.people.length + 1, x: p.x, z: p.z, yaw, clip, konu, kind, curve, rank, sit: clip.startsWith('ot') || clip === 'boya', lift: 0, phase: r(), ...more };
    out.people.push(one);
    return one;
  };
  const put = (piece: Piece, p: { x: number; z: number }, yaw: number, curve: Curve, rank = 0) => void out.things.push({ piece, x: p.x, z: p.z, yaw, curve, rank });

  /** People around a table that stands at `c`; its sides look along `yaw`. Returns whether there was room. */
  const company = (c: { x: number; z: number }, yaw: number, what: 'tavla' | 'okey' | 'caylar', curve: Curve, rank: number, kind: Kind, r: () => number, who: (r: () => number) => Someone, room = 0.25): boolean => {
    const seats = (what === 'okey' ? [0, 1, 2, 3] : what === 'tavla' || r() < 0.5 ? [1, 3] : [0, 1, 3]).map((q) => {
      const a = yaw + (q * Math.PI) / 2;
      return { p: ahead(c, a, 0.66), yaw: a + Math.PI };
    });
    if (!plan.open(c.x, c.z, 0.4, { lane: room, wall: 0.4 }) || !seats.every((s) => plan.open(s.p.x, s.p.z, 0.22, { lane: room }))) return false;
    plan.take(c.x, c.z, what === 'okey' ? 0.95 : 0.8);
    put('kare', c, yaw, curve, rank * 0.3);
    put(what, c, yaw, curve, rank);
    for (const s of seats) {
      put('tabure', s.p, s.yaw, curve, rank * 0.3);
      const someone = who(r);
      const clip: Clip = what === 'tavla' ? 'otTavla' : what === 'okey' ? 'otOkey' : pick(r, ['otCay', 'otCay', 'otAnlat', 'otur', someone.yasli && !someone.kadin ? 'otBaston' : 'otCay'] as const);
      if (clip === 'otCay') someone.body.mask |= PART.bardak;
      if (clip === 'otBaston') someone.body.mask |= PART.baston;
      add(someone, s.p, s.yaw, clip, kind === 'cayevi' && !someone.kadin ? 'kahve' : 'selam', kind, curve, rank, r);
    }
    // Somebody always looks over the players' shoulders.
    if (what === 'tavla' && r() < 0.5) {
      const p = ahead(c, yaw, 1.05);
      if (plan.open(p.x, p.z, 0.25, { lane: 0.15 })) add(oldMan(r), p, yaw + Math.PI, 'arka', 'kahve', kind, curve, Math.min(0.98, rank + 0.15), r), plan.take(p.x, p.z, 0.25);
    }
    return true;
  };

  // Every way in stays free, so all doors come before all people.
  for (const [x, z, r] of KEEP_FREE) plan.take(x, z, r, true);
  const gap = yield* roadGapAdim(data.roads);
  yield;
  const fronts = new Map<object, { f: Frame; front: Front }>();
  for (const b of data.buildings) {
    if (!b.shops) continue;
    for (const s of b.shops) {
      const place = data.places[s.place];
      if (!place || OPEN[b.id]?.ground.includes(s.edge) || (b.id === FISH_LANE.building && s.edge === FISH_LANE.edge)) continue;
      const f = frameOf(b, s.edge);
      let clear = 9;
      for (const d of [0.25, 0.7, 1.2, 1.8, 2.6, 3.6, 5, 7]) if ([0.1, 0.5, 0.9].some((t) => { const p = f.at(f.length * t, d); return plan.wall(p.x, p.z) < 0; })) { clear = d; break; }
      const front = frontOf(b, s, f.length, place, clear, edgeRoom(gap, b.p, s.edge));
      if (!front) continue;
      for (const d of [0.1, 0.7, 1.3]) { const p = f.at(front.door + front.doorWidth / 2, d); plan.take(p.x, p.z, 0.4, true); }
      fronts.set(s, { f, front });
    }
    yield;
  }

  /** Nobody crosses a street on his round. */
  const onFoot = (stops: Stop[]) => stops.every((a, i) => {
    const b = stops[(i + 1) % stops.length]!;
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    for (let t = 0; t <= l; t += 0.3) if (plan.kerb(lerp(a.x, b.x, t / (l || 1)), lerp(a.z, b.z, t / (l || 1))) < 0.12) return false;
    return true;
  });

  const luggage = (s: Someone, r: () => number) => {
    const q = r();
    s.body.mask |= q < 0.4 ? PART.posetR : q < 0.65 ? PART.posetR | PART.posetL : q < 0.85 ? PART.cuval : 0;
    return s;
  };
  /** People waiting for a cash machine beside a bank's door: one at the wall, the others behind him at a polite distance. */
  const atm = (f: Frame, front: Front, r: () => number) => {
    for (const u of [front.door + front.doorWidth + 0.75, front.door - 0.75]) {
      if (u < front.u0 + 0.25 || u > front.u1 - 0.25) continue;
      const spots: { x: number; z: number }[] = [];
      for (let k = 0, n = 2 + Math.floor(r() * 3); k < n; k++) {
        // Where the pavement is narrow the line turns along the wall, away from the door.
        const p = [f.at(u, 0.5 + k * 0.85), f.at(u + (u > front.door ? 1 : -1) * k * 0.7, 0.5)].find((q) => plan.kerb(q.x, q.z) > 0.4 && plan.lane(q.x, q.z) > 0.02 && plan.bare(q.x, q.z, 0.22) && !plan.taken(q.x, q.z, 0.22));
        if (!p) break;
        plan.take(p.x, p.z, 0.25);
        spots.push(p);
      }
      if (spots.length < 2) continue;
      spots.forEach((p, k) => add(k && r() < 0.4 ? luggage(anyone(r), r) : anyone(r), p, k ? toYaw(p, spots[k - 1]!) + (r() - 0.5) * 0.3 : f.out + Math.PI, k ? pick(r, ['dur', 'kollar', 'arka'] as const) : 'hizmet', 'selam', 'atm', 'atm', lerp(0.05, 0.95, (k + r() * 0.5) / spots.length), r));
      return;
    }
  };

  // --- shops: keepers at the door, tea houses and cafés with their guests
  for (const b of data.buildings) {
    if (!b.shops) continue;
    for (const s of b.shops) {
      const known = fronts.get(s);
      if (!known) continue;
      const { f, front } = known;
      const place = data.places[s.place]!;
      // The coffee house in the yard has its people further down (KAHVE_MASA); Murat Balık Evi has only a shut depot on this corner, no door.
      if (b.id === 'e15' || place.name === 'Murat Balık Evi') continue;
      const trade = TRADES[place.cat];
      const tea = place.cat === 'cayevi';
      if (place.cat === 'banka') {
        atm(f, front, random(SEED * 31 + s.place * 7919));
        continue;
      }
      if (!trade && !tea) continue;
      const r = random(SEED + s.place * 7919);
      const mid = front.door + front.doorWidth / 2;
      const curve: Curve = tea ? 'kahve' : trade![3] ?? 'dukkan';
      const indoors = f.at(mid, -0.75);
      const step = f.at(mid, [0.55, 0.35, 0.15].find((d) => { const p = f.at(mid, d); return plan.kerb(p.x, p.z) > 0.2; }) ?? 0);

      let guests = 0;
      const tables: { x: number; z: number }[] = [];
      if (tea || place.cat === 'kafe') {
        const kind: Kind = tea ? 'cayevi' : 'kafe';
        const family = !tea || /bahçe|aile/i.test(place.name);
        const who = (q: () => number) => (tea ? (family && q() < 0.35 ? (q() < 0.5 ? woman(q) : woman(q, true)) : q() < 0.68 ? oldMan(q) : man(q)) : q() < 0.45 ? man(q, true) : q() < 0.85 ? woman(q) : man(q));
        // Chairs that the façade already has in front of the shop.
        for (const u of front.tables) {
          const rank = lerp(0.1, 0.85, r());
          const c = f.at(u + 0.3, 0.75);
          const seats = [{ p: f.at(u - 0.24, 0.75), yaw: f.along }, { p: f.at(u + 0.84, 0.75), yaw: f.along + Math.PI }];
          if (!seats.every((q) => plan.kerb(q.p.x, q.p.z) > 0.35 && !plan.taken(q.p.x, q.p.z, 0.15))) continue;
          plan.take(c.x, c.z, 0.9);
          tables.push(c);
          for (const q of seats) {
            if (r() < 0.15) continue;
            const someone = who(r);
            const clip: Clip = pick(r, ['otCay', 'otAnlat', 'otCay', 'otur', 'otGazete'] as const);
            someone.body.mask |= clip === 'otCay' ? PART.bardak : clip === 'otGazete' ? (someone.kadin ? 0 : PART.gazete) : 0;
            add(someone, q.p, q.yaw, clip === 'otGazete' && someone.kadin ? 'otur' : clip, tea && !someone.kadin ? 'kahve' : 'selam', kind, curve, rank, r);
            guests++;
          }
        }
        // Tables of our own: one or two on a sidewalk, more where there is a garden or a square.
        const most = /bahçe/i.test(place.name) ? 9 : tea ? 5 : 3;
        const [from, to] = most > 5 ? [front.u0 - 5, front.u1 + 5] : [front.u0 - 1.2, front.u1 + 1.2];
        for (let d = front.goods ? 2.1 : 0.72; d < (most > 5 ? 13 : 6.5) && tables.length < most; d += 2)
          for (let u = from + 0.9; u < to - 0.6 && tables.length < most; u += 0.35) {
            const c = f.at(u, d);
            const what = tea ? pick(r, ['tavla', 'okey', 'caylar', 'tavla'] as const) : 'caylar';
            const small = d < 1.4 && what === 'okey' ? 'tavla' : what;
            if (company(c, small === 'caylar' && d > 1.4 ? f.out + r() * 0.5 : f.out, small, curve, lerp(0.04, 0.92, r()), kind, r, who)) tables.push(c), guests++;
          }
        if (tables.length) {
          // The waiter goes round with his tray and back in.
          const w = tea ? dressed(r() < 0.5 ? 'garson' : 'onluk', r) : dressed('garson', r);
          w.body.mask |= PART.tepsi;
          const stops: Stop[] = [{ ...indoors, yaw: f.out, wait: lerp(20, 45, r()), clip: 'tepsi', away: true }, { ...step, yaw: f.out, wait: 0, clip: 'tepsi' }];
          for (const c of tables.slice(0, 4)) {
            const near = [0.98, 1.05, 1.2].flatMap((q) => [0, 1, 2, 3].map((k) => ahead(c, f.out + (k * Math.PI) / 2 + Math.PI / 4, q))).filter((p) => plan.kerb(p.x, p.z) > 0.3 && plan.wall(p.x, p.z) > 0.25 && plan.bare(p.x, p.z, 0.2) && !out.people.slice(-24).some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.5));
            near.sort((p, q) => Math.hypot(p.x - step.x, p.z - step.z) - Math.hypot(q.x - step.x, q.z - step.z));
            if (near[0] && onFoot([{ ...step, yaw: 0, wait: 0, clip: 'dur' }, { ...near[0], yaw: 0, wait: 0, clip: 'dur' }]) && onFoot([stops.at(-1)!, { ...near[0], yaw: 0, wait: 0, clip: 'dur' }])) stops.push({ ...near[0], yaw: toYaw(near[0], c), wait: lerp(4, 8, r()), clip: 'tepsi' });
          }
          stops.push({ ...step, yaw: f.out + Math.PI, wait: 0, clip: 'tepsi' });
          if (stops.length > 3) add(w, stops[2]!, stops[2]!.yaw, 'tepsi', tea ? 'kahve' : 'esnaf', 'cayci', curve, 0.02, r, { stops, tur: tea ? undefined : 'kafe' });
        }
      }
      if (tea ? guests > 0 && r() < 0.5 : r() > (b.zone === 'carsi' ? 1 : 0.7) * trade![2]) continue;

      // The keeper: beside his door, mostly on the side where no goods stand.
      const [tur, outfit] = tea ? [undefined, 'onluk' as Outfit] : trade!;
      let spot: { x: number; z: number } | null = null;
      for (const [u, d] of [[front.door + front.doorWidth + 0.42, 0.42], [front.door - 0.42, 0.42], [front.door + front.doorWidth + 0.45, 0.24], [front.door - 0.45, 0.24], [front.u1 + 0.05, 0.36], [front.u0 - 0.05, 0.36], [front.door + front.doorWidth + 0.4, 0.02], [front.door - 0.4, 0.02]] as const) {
        const p = f.at(u, d);
        // Deep shop windows leave room for one person under the first floor.
        if (d < 0.1 && b.f < 2) continue;
        if (u < front.u0 - 0.2 || u > front.u1 + 0.2 || plan.kerb(p.x, p.z) < 0.4 || plan.lane(p.x, p.z) < 0.02 || plan.taken(p.x, p.z, 0.2)) continue;
        if (d > 0.1 && !plan.bare(p.x, p.z, 0.2)) continue;
        spot = p;
        break;
      }
      if (!spot) continue;
      plan.take(spot.x, spot.z, 0.3);
      const her = r();
      const someone = dressed(her < 0.35 && outfit === 'sade' && tur === 'giyim' ? 'kadinsatici' : (tur === 'lokanta' && her < 0.22) || (tur === 'kafe' && her < 0.4) ? 'kadinasci' : outfit, r);
      const against = Math.abs(plan.wall(spot.x, spot.z)) < 0.3;
      const clip: Clip = pick(r, against ? (['yasla', 'yasla', 'kollar', 'cay'] as const) : (['kollar', 'arka', 'cay', 'bel', 'dur', 'supur', 'kollar'] as const));
      const yaw = f.out + (r() - 0.5) * 0.9;
      const rank = lerp(0.02, 0.93, r());
      let use = clip;
      const wide = plan.lane(spot.x, spot.z) > 0.75;
      if (use === 'supur' && (someone.kadin || !wide)) use = 'kollar';
      if (use === 'cay') someone.body.mask |= PART.bardak;
      if (use === 'supur') someone.body.mask |= PART.supurge;
      const inTime = lerp(40, 170, r());
      const stops: Stop[] = [{ ...indoors, yaw: f.out, wait: inTime, clip: 'dur', away: true }, { ...step, yaw: f.out, wait: 0, clip: 'dur' }, { ...spot, yaw, wait: lerp(200, 520, r()), clip: use }, { ...step, yaw: f.out + Math.PI, wait: 0, clip: 'dur' }];
      add(someone, spot, yaw, use, tur ? (tur === 'eczane' && !someone.kadin ? 'selam' : 'esnaf') : 'selam', 'esnaf', curve, rank, r, { tur: tur === 'eczane' && !someone.kadin ? undefined : tur, stops: onFoot(stops) ? stops : undefined });
      // Fishmongers work in twos: one calls, the other sees to the stall.
      if (place.cat === 'balikci') {
        const p = [f.at(front.u0 + 0.35, 0.36), f.at(front.u1 - 0.35, 0.36), f.at(front.door - 0.45, 0.36)].find((q) => plan.kerb(q.x, q.z) > 0.4 && plan.lane(q.x, q.z) > 0.02 && !plan.taken(q.x, q.z, 0.2) && plan.bare(q.x, q.z, 0.2));
        if (p) add(dressed('manav', r), p, f.out, 'hizmet', 'esnaf', 'esnaf', curve, 0.05, r, { tur }), plan.take(p.x, p.z, 0.3);
      }
      // A neighbour drops in for a chat.
      if (r() < 0.2) {
        const p = ahead(spot, f.out + (r() < 0.5 ? 0.75 : -0.75), 0.95);
        if (plan.open(p.x, p.z, 0.25, { lane: 0.05 }) && plan.kerb(p.x, p.z) > 0.25 && plan.wall(p.x, p.z) > 0) {
          const guest = r() < 0.5 ? oldMan(r) : r() < 0.6 ? man(r) : woman(r, r() < 0.5);
          const tea2 = !guest.kadin && r() < 0.5;
          if (tea2) guest.body.mask |= PART.bardak;
          add(guest, p, toYaw(p, spot), tea2 ? 'cay' : 'konus', 'selam', 'misafir', curve, Math.min(0.97, rank + 0.25), r);
          plan.take(p.x, p.z, 0.3);
        }
      }
    }
    yield;
  }

  // --- the fish lane: men in aprons between the counters, customers in front, people eating along the bank's wall
  const row = data.buildings.find((b) => b.id === FISH_LANE.building);
  if (row) {
    const r = random(SEED * 37);
    const f = frameOf(row, FISH_LANE.edge);
    const stand = (s: Someone, u: number, d: number, yaw: number, clip: Clip, konu: Konu, kind: Kind, rank: number, lift: number, tur?: string) => {
      const p = f.at(u * f.length, d);
      plan.take(p.x, p.z, 0.3);
      add(s, p, yaw, clip, konu, kind, 'balik', rank, r, { lift, tur });
    };
    const fisher = (i: number) => {
      const s = dressed('manav', r);
      // Woollen hats, in the colour of the apron.
      if (i !== 1) (s.body.mask |= PART.bere | PART.kazak), (s.body.style = 0), (s.body.hair = 0x2b1c14), (s.body.top = 0x2f3e55);
      return s;
    };
    FISH_LANE.piers.forEach((u, i) => stand(fisher(i), u, 0.42, f.out + (r() - 0.5) * 0.5, (['cagir', 'hizmet', 'kollar'] as const)[i]!, 'esnaf', 'balikci', 0.02 + i * 0.05, FISH_LANE.step, 'balik'));
    FISH_LANE.customers.forEach((u, i) => stand(i % 2 ? luggage(anyone(r), r) : anyone(r), u, 1.22, f.out + Math.PI + (r() - 0.5) * 0.5, r() < 0.4 ? 'konus' : 'dur', 'selam', 'misafir', [0.25, 0.42, 0.6, 0.85][i]!, FISH_LANE.floor));
    FISH_LANE.tables.forEach((t, i) => {
      const rank = lerp(0.12, 0.92, (i * 3 % 7) / 7);
      const u = t * f.length;
      const seats = [[u - 0.78, FISH_LANE.tableAt, f.along], [u + 0.78, FISH_LANE.tableAt, f.along + Math.PI], ...(i % 2 === 0 ? [[u, FISH_LANE.tableAt - 0.56, f.out]] : [])] as [number, number, number][];
      seats.forEach(([a, d, yaw], k) => {
        const who = r() < 0.4 ? woman(r) : r() < 0.7 ? man(r) : oldMan(r);
        stand(who, a / f.length, d, yaw, pick(r, ['otAnlat', 'otOkey', 'otur', 'otOkey'] as const), 'selam', 'misafir', Math.min(0.97, rank + (k > 1 ? 0.15 : 0)), FISH_LANE.floor);
      });
    });
    yield;
  }

  // --- Tevfik Güremen Sokak: tea on coloured chairs in front of the tea house, a waiter in a black waistcoat, a few people at the pide shop
  {
    const r = random(SEED * 41);
    [...TEA_TABLES, ...PIDE_TABLES].forEach(([x, z, turn], i) => {
      plan.take(x, z, 0.9);
      const full = i < TEA_TABLES.length ? 3 : 2;
      for (let q = 0; q < full; q++) {
        const a = turn + ((q + (i % 2)) * Math.PI) / 2;
        const p = { x: x + Math.cos(a) * 0.66, z: z + Math.sin(a) * 0.66 };
        const who = i < TEA_TABLES.length ? (r() < 0.6 ? oldMan(r) : man(r)) : anyone(r);
        const clip: Clip = pick(r, ['otCay', 'otAnlat', 'otCay', 'otur'] as const);
        if (clip === 'otCay') who.body.mask |= PART.bardak;
        add(who, p, toYaw(p, { x, z }), clip, i < TEA_TABLES.length ? 'kahve' : 'selam', i < TEA_TABLES.length ? 'cayevi' : 'misafir', i < TEA_TABLES.length ? 'kahve' : 'lokanta', lerp(0.05, 0.92, ((i * 3 + q * 4) % 10) / 10), r);
      }
    });
    // The waiter walks up and down between the tables and the arcade with his tray.
    const w = dressed('garson', r);
    (w.body.top = 0xf4f3ee), (w.body.extra = 0x1d1f24), (w.body.mask = (w.body.mask & ~PART.onluk) | PART.yelek | PART.tepsi);
    for (const x of [7.4, 7.1, 6.8, 2.6, 2.3, 2.9]) {
      const at = [77, 80, 83.4].map((z, k): Stop => ({ x, z, yaw: x > 5 ? Math.PI / 2 : -Math.PI / 2, wait: k ? 6 : 24, clip: 'tepsi' }));
      const round = [...at, { ...at[1]!, wait: 5 }];
      if (!onFoot(round) || at.some((q) => plan.wall(q.x, q.z) < 0.3)) continue;
      add(w, at[0]!, at[0]!.yaw, 'tepsi', 'kahve', 'cayci', 'kahve', 0.02, r, { stops: round });
      break;
    }
    yield;
  }

  // --- the coffee house in the yard behind Kasaplar Sokak: old men at nearly every table, tea and games, a waiter in the aisle
  {
    const r = random(SEED * 47);
    // The house itself (a tea house in the list of shops) may have put guests there already.
    const before = out.people.filter((p) => Math.abs(p.x - 33) < 9 && Math.abs(p.z - 15) < 9);
    KAHVE_MASA.forEach(([x, z, turn], i) => {
      plan.take(x, z, 0.9);
      for (let q = 0, n = i % 4 === 3 ? 4 : 2 + (i % 2); q < n; q++) {
        const a = turn + ((q + i) * Math.PI) / 2, p = { x: x + Math.cos(a) * 0.66, z: z + Math.sin(a) * 0.66 }, who = r() < 0.65 ? oldMan(r) : man(r), clip: Clip = pick(r, ['otCay', 'otAnlat', 'otOkey', 'otCay', 'otur'] as const);
        if (before.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 0.5)) continue;
        if (clip === 'otCay') who.body.mask |= PART.bardak;
        add(who, p, toYaw(p, { x, z }), clip, 'kahve', 'cayevi', 'kahve', lerp(0.05, 0.92, ((i * 3 + q * 4) % 10) / 10), r);
      }
    });
    const w = dressed('garson', r);
    (w.body.top = 0xf4f3ee), (w.body.extra = 0x1d1f24), (w.body.mask = (w.body.mask & ~PART.onluk) | PART.yelek | PART.tepsi);
    const at = [36.4, 33.0, 30.2].map((x, k): Stop => ({ x, z: 16.36, yaw: k % 2 ? 0 : Math.PI, wait: k ? 7 : 22, clip: 'tepsi' })), round = [...at, { ...at[1]!, wait: 5 }];
    if (onFoot(round) && at.every((q) => plan.wall(q.x, q.z) > 0.3)) add(w, at[0]!, at[0]!.yaw, 'tepsi', 'kahve', 'cayci', 'kahve', 0.02, r, { stops: round });
    yield;
  }

  // --- terraces of the cafés modelled by hand (buildings/kibris.ts): guests at about two tables in three
  {
    const r = random(SEED * 43);
    // Not on top of the waiters and guests of the shops behind the terraces, nor in a doorway.
    const taken: { x: number; z: number }[] = [...out.people, ...[...fronts.values()].flatMap(({ f, front }) => [0.1, 0.5, 0.9].map((d) => f.at(front.door + front.doorWidth / 2, d)))];
    DIKIM_MASA.forEach(([x, z, turn], i) => {
      plan.take(x, z, 0.9);
      const n = r() < 0.36 ? 0 : 1 + Math.floor(r() * 2.6);
      for (let q = 0; q < n; q++) {
        const a = turn + ((q + (i % 2)) * Math.PI) / 2, p = { x: x + Math.cos(a) * 0.66, z: z + Math.sin(a) * 0.66 }, clip: Clip = pick(r, ['otCay', 'otAnlat', 'otCay', 'otur'] as const), who = anyone(r);
        if (plan.kerb(p.x, p.z) < 0.25 || plan.wall(p.x, p.z) < 0) continue; // a seat over the kerb or behind a wall stays empty
        if (taken.some((s) => Math.abs(s.x - p.x) < 0.5 && Math.hypot(s.x - p.x, s.z - p.z) < 0.5)) continue;
        if (clip === 'otCay') who.body.mask |= PART.bardak;
        taken.push(p);
        add(who, p, toYaw(p, { x, z }), clip, 'selam', 'misafir', 'lokanta', lerp(0.05, 0.94, r()), r);
      }
    });
    yield;
  }

  // --- village buses: a man at every door, passengers with bags and sacks beside it
  for (const [i, s] of o.slots.entries()) {
    const r = random(SEED * 3 + i * 104729);
    const stand = (f: number, side: number) => {
      const p = ahead(s, s.yaw, f, side);
      return plan.bare(p.x, p.z, 0.24) && plan.kerb(p.x, p.z) > 0.3 && !plan.taken(p.x, p.z, 0.22) ? (plan.take(p.x, p.z, 0.24), p) : null;
    };
    const m = stand(3.3, 1.75);
    if (m) add(man(r, r() < 0.4), m, s.yaw - 0.35 + r() * 0.7, 'cagir', 'muavin', 'muavin', 'otobus', lerp(0.02, 0.6, r()), r);
    for (let k = 0, n = 2 + Math.floor(r() * 4); k < n; k++) {
      // A line along the bus, the last ones behind it.
      const p = stand(2.35 - k * 0.95, 1.7 + r() * 0.15) ?? stand(-4.6 - r(), (r() - 0.5) * 3);
      if (!p) continue;
      const who = luggage(r() < 0.35 ? oldMan(r) : r() < 0.6 ? woman(r, r() < 0.65) : man(r), r);
      add(who, p, s.yaw + (r() - 0.5) * 1.2, pick(r, who.body.mask & (PART.posetL | PART.posetR) ? (['dur'] as const) : (['dur', 'kollar', 'arka', 'konus'] as const)), 'selam', 'yolcu', 'otobus', lerp(0.1, 0.95, r()), r);
    }
  }
  const yard = data.areas.find((a) => /köy otobüs/i.test(a.name ?? ''))?.p;
  if (yard) {
    // Benches along the edge where people wait for theirs.
    const r = random(SEED * 5);
    let made = 0;
    for (let t = 0; t < 1500 && made < 5; t++) {
      const k = Math.floor(r() * (yard.length / 2)) * 2;
      const [ax, az, bx, bz] = [yard[k]!, yard[k + 1]!, yard[(k + 2) % yard.length]!, yard[(k + 3) % yard.length]!];
      const l = Math.hypot(bx - ax, bz - az) || 1;
      const u = r();
      const inset = lerp(0.8, 4, r());
      const side = inside(yard, (ax + bx) / 2 - (bz - az) / l, (az + bz) / 2 + (bx - ax) / l) ? 1 : -1;
      const c = { x: ax + (bx - ax) * u - ((bz - az) / l) * inset * side, z: az + (bz - az) * u + ((bx - ax) / l) * inset * side };
      const yaw = yawOf((-(bz - az) / l) * side, ((bx - ax) / l) * side);
      if (o.slots.length && !o.slots.some((s) => Math.hypot(s.x - c.x, s.z - c.z) < 45)) continue;
      const ends = [-0.55, 0, 0.55].map((q) => ahead(c, yaw, 0, q));
      if (!plan.open(c.x, c.z, 0.5) || !ends.every((p) => plan.open(p.x, p.z, 0.35))) continue;
      made++;
      plan.take(c.x, c.z, 1.1);
      put('bank', c, yaw, 'otobus', -1);
      for (const p of ends) {
        if (r() < 0.3) continue;
        const who = r() < 0.45 ? oldMan(r) : woman(r, r() < 0.7);
        if (r() < 0.5) who.body.mask |= PART.cuval;
        const clip: Clip = who.yasli && !who.kadin && r() < 0.5 ? 'otBaston' : pick(r, ['otur', 'otAnlat', 'otur'] as const);
        if (clip === 'otBaston') who.body.mask |= PART.baston;
        add(who, p, yaw, clip, 'selam', 'yolcu', 'otobus', lerp(0.1, 0.9, r()), r);
      }
    }
    yield;
  }

  // --- carts and stalls
  const vendor = (at: { x: number; z: number }, what: 'simit' | 'sergi', r: () => number, far = 34): boolean => {
    const size = what === 'simit' ? 1.0 : 1.75;
    const c = plan.search(at.x, at.z, size, far);
    if (!c) return false;
    // It faces the middle of the place; the seller stands behind it.
    const yaw = Math.hypot(at.x - c.x, at.z - c.z) > 2 ? toYaw(c, at) : r() * 6.28;
    const p = ahead(c, yaw, what === 'simit' ? -0.68 : -1.0);
    if (!plan.open(p.x, p.z, 0.25)) return false;
    plan.take(c.x, c.z, size + 0.2);
    plan.take(p.x, p.z, 0.3);
    put(what, c, yaw, 'tezgah', 0.02);
    const s = what === 'simit' ? man(r) : dressed('manav', r);
    // All day in the sun beside his stall.
    if (what === 'sergi') (s.body.mask |= PART.hasir), (s.body.style = 0), (s.body.hair = 0x3d291b);
    if (what === 'simit') (s.body.mask |= PART.onluk | PART.bone), (s.body.style = 0), (s.body.extra = 0xf1f0ea);
    add(s, p, yaw, 'hizmet', 'esnaf', what === 'simit' ? 'simitci' : 'sergici', 'tezgah', 0.03, r, { tur: what === 'simit' ? 'firin' : 'manav' });
    for (const g of [-0.45, 0.5]) {
      const q = ahead(c, yaw, what === 'simit' ? 0.85 : 1.15, g);
      if (r() < 0.6 && plan.bare(q.x, q.z, 0.25) && plan.kerb(q.x, q.z) > 0.3) add(luggage(anyone(r), r), q, yaw + Math.PI + g * 0.3, r() < 0.5 ? 'dur' : 'konus', 'selam', 'misafir', 'tezgah', lerp(0.3, 0.95, r()), r);
    }
    return true;
  };
  const middle = (p: number[]) => {
    let [x, z] = [0, 0];
    for (let i = 0; i < p.length; i += 2) (x += p[i]!), (z += p[i + 1]!);
    return { x: (x / p.length) * 2, z: (z / p.length) * 2 };
  };
  const squares = data.areas.filter((a) => a.kind === 'plaza' && a.name);
  for (const [i, a] of squares.entries()) {
    const r = random(SEED * 7 + i * 7919);
    const c = middle(a.p);
    vendor(ahead(c, r() * 6.28, 6), 'simit', r);
    vendor(ahead(c, r() * 6.28, 14), 'sergi', r, 60);
    // Shoe shiner with a customer on his stool.
    const p = plan.search(c.x + 5, c.z - 4, 1.0, 30);
    if (p) {
      const yaw = toYaw(p, c);
      plan.take(p.x, p.z, 1.3);
      put('boya', p, yaw, 'tezgah', 0.1);
      const q = ahead(p, yaw, 0.95);
      put('tabure', q, yaw, 'tezgah', 0.1);
      const shiner = oldMan(r);
      add(shiner, ahead(p, yaw, -0.42), yaw, 'boya', 'selam', 'boyaci', 'tezgah', 0.12, r);
      const customer = r() < 0.5 ? man(r) : oldMan(r);
      customer.body.mask |= PART.gazete;
      add(customer, q, yaw + Math.PI, 'otGazete', 'selam', 'misafir', 'tezgah', 0.45, r);
    }
    yield;
  }
  if (yard) vendor(o.slots[2] ? ahead(o.slots[2], o.slots[2].yaw, 14) : middle(yard), 'simit', random(SEED * 11), 40);

  // --- taxi rank: drivers around a small table beside the kiosk
  const kiosks = o.fittings.filter((q) => q.kind === 'taksi');
  const ranks: { x: number; z: number }[] = kiosks.length ? kiosks : LANDMARKS.filter((q) => q.kind === 'taksi');
  for (const [i, q] of [...ranks, ...data.places.filter((p) => /taksi/i.test(p.name))].entries()) {
    const r = random(SEED * 13 + i * 7919);
    const c = plan.search(q.x, q.z, 0.75, 22, (x, z) => Math.hypot(x - q.x, z - q.z) > 1.9 || i >= ranks.length);
    const driver = (g: () => number) => (g() < 0.3 ? oldMan(g) : man(g));
    const before = out.people.length;
    if (c && company(c, r() * 6.28, r() < 0.5 ? 'tavla' : 'caylar', 'taksi', 0.12, 'taksici', r, driver, 0.2)) for (const p of out.people.slice(before)) (p.konu = 'taksi'), (p.yasli = false), (p.rank = lerp(0.1, 0.9, r()));
    const p = plan.search(q.x, q.z, 0.3, 14, (x, z) => Math.hypot(x - q.x, z - q.z) > 1.8);
    if (p) add(man(r), p, toYaw(p, q) + Math.PI, pick(r, ['kollar', 'bel', 'cay'] as const), 'taksi', 'taksici', 'taksi', 0.01, r), plan.take(p.x, p.z, 0.3);
    yield;
  }

  // --- benches: the old people of the town
  const bench = (q: { x: number; z: number; yaw: number }, r: () => number, lift: number) => {
    const n = r() < 0.4 ? 1 : 2;
    const from = r() < 0.5 ? -1 : 1;
    const rank = lerp(0.05, 0.98, r());
    const women = r() < 0.3;
    for (let k = 0; k < n; k++) {
      const seat = ahead(q, q.yaw, 0.02, from * (k ? -0.4 : 0.42));
      if (plan.kerb(seat.x, seat.z) < 0.45) continue;
      const who = women ? woman(r, r() < 0.8) : r() < 0.85 ? oldMan(r) : man(r);
      const clip: Clip = pick(r, who.kadin ? (['otur', 'otAnlat', 'otur'] as const) : (['otBaston', 'otGazete', 'otur', 'otAnlat', 'otBaston'] as const));
      who.body.mask |= clip === 'otBaston' ? PART.baston : clip === 'otGazete' ? PART.gazete : 0;
      add(who, seat, q.yaw + (n > 1 ? from * (k ? -0.12 : 0.12) : 0), clip, 'selam', 'bank', 'bank', Math.min(0.99, rank + k * 0.05), r, { lift });
    }
  };
  const benches = o.fittings.filter((q) => q.kind === 'bank');
  for (const [i, q] of benches.entries()) {
    const r = random(SEED * 17 + i * 7919);
    if (r() < 0.42 && plan.kerb(q.x, q.z) > 0.4) bench(q, r, 0.017);
  }
  // Without the world's benches: our own along park paths and squares.
  if (!benches.length)
    for (const [i, a] of data.areas.entries()) {
      if (!/^(park|plaza)$/.test(a.kind)) continue;
      const r = random(SEED * 19 + i * 7919);
      const c = middle(a.p);
      for (let k = 0; k < (a.name ? 6 : 2); k++) {
        const t = r() * 6.28;
        const p = plan.search(c.x + Math.cos(t) * 14, c.z + Math.sin(t) * 14, 0.95, 18, (x, z) => inside(a.p, x, z));
        if (!p) continue;
        const yaw = r() * 6.28;
        plan.take(p.x, p.z, 1.6);
        put('bank', p, yaw, 'bank', -1);
        bench({ ...p, yaw }, r, 0);
      }
      yield;
    }
  // --- municipal minibuses: people at the stop look down the street until one comes
  const given = o.fittings.filter((q) => q.kind === 'minibus');
  for (const [i, q] of (given.length ? given : MINIBUS).entries()) {
    const r = random(SEED * 29 + i * 7919);
    // Beside the kerb and outside the walking band, or behind that band where the sidewalk is narrow.
    const beside = (x: number, z: number) => plan.kerb(x, z) > 0.42 && plan.kerb(x, z) < 3 && plan.lane(x, z) > 0.02 && plan.wall(x, z) > 0.3 && !plan.taken(x, z, 0.28) && plan.bare(x, z, 0.22);
    let at: { x: number; z: number } = q;
    for (let k = 0, n = 3 + Math.floor(r() * 3); k < n; k++) {
      let p: { x: number; z: number } | null = null;
      for (let t = 0; t < 1600 && !p; t++) {
        const d = Math.sqrt(t) * (k ? 0.25 : 1.4);
        const c = { x: at.x + Math.cos(t * 2.4) * d, z: at.z + Math.sin(t * 2.4) * d };
        if (beside(c.x, c.z)) p = c;
      }
      if (!p) break;
      at = p;
      plan.take(p.x, p.z, 0.3);
      const street = yawOf(plan.kerb(p.x - 0.2, p.z) - plan.kerb(p.x + 0.2, p.z), plan.kerb(p.x, p.z - 0.2) - plan.kerb(p.x, p.z + 0.2));
      const who = r() < 0.7 ? luggage(anyone(r), r) : anyone(r);
      add(who, p, street + (r() - 0.5) * 1.3, who.body.mask & (PART.posetL | PART.posetR) ? 'dur' : pick(r, ['dur', 'kollar', 'arka', 'konus'] as const), 'minibus', 'minibus', 'minibus', lerp(0.02, 0.9, (k + r()) / n), r);
    }
    yield;
  }
  // --- bus stops
  for (const [i, q] of o.fittings.filter((f) => f.kind === 'durak').entries()) {
    const r = random(SEED * 23 + i * 7919);
    for (let k = 0, n = 1 + Math.floor(r() * 4); k < n; k++) {
      // In the glass shelters a bench stands before the pane: there one waits between it and the kerb.
      const glass = PIECES.some(([what, x, z]) => what === 'camdurak' && Math.hypot(x - q.x, z - q.z) < 1);
      const p = ahead(q, q.yaw, glass ? 0.72 + r() * 0.3 : -0.05 + r() * 0.15, -1.2 + k * 0.8);
      if (plan.kerb(p.x, p.z) < 0.35 || (glass && plan.blocked(p.x, p.z, 0.2, plan.height(p.x, p.z)))) continue;
      plan.take(p.x, p.z, 0.25);
      const who = luggage(anyone(r), r);
      add(who, p, q.yaw + (r() - 0.5) * 0.9, who.body.mask & (PART.posetL | PART.posetR) ? 'dur' : pick(r, ['dur', 'kollar', 'arka', 'dur'] as const), 'selam', 'durak', 'durak', lerp(0.08, 0.97, r()), r);
    }
  }
  // --- everybody else in the streets takes the room that is left
  if (o.road) yield* civilians({ data, plan, road: o.road, fittings: o.fittings, add, vendor, fronts: [...fronts.values()].map(({ f, front }): Shopfront => ({ at: f.at, out: f.out, u0: front.u0, u1: front.u1, door: front.door, doorWidth: front.doorWidth })) });

  // --- tea garden of Kavaklık Parkı; last of all, so that nobody else gets another place
  {
    const r = random(SEED * 53);
    for (const [k, x, z, turn] of KAVAKLIK_PIECES) {
      if (k !== 'caykirmizi' && k !== 'caymavi') continue;
      plan.take(x, z, 1.1);
      const n = r() < 0.3 ? 0 : 1 + Math.floor(r() * 3);
      for (let q = 0; q < n; q++) {
        const a = turn + ((q + Math.floor(x)) * Math.PI) / 2, p = { x: x + Math.sin(a) * 0.82, z: z + Math.cos(a) * 0.82 }, who = r() < 0.5 ? oldMan(r) : anyone(r), clip: Clip = pick(r, ['otCay', 'otAnlat', 'otCay', 'otur'] as const);
        if (plan.kerb(p.x, p.z) < 0.25 || out.people.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 0.5)) continue;
        if (clip === 'otCay') who.body.mask |= PART.bardak;
        add(who, p, toYaw(p, { x, z }), clip, 'kahve', 'misafir', 'kahve', lerp(0.04, 0.9, r()), r);
      }
    }
  }
}

export interface Where { x: number; z: number; yaw: number; clip: Clip; walk: boolean; away: boolean }
const PACE = 1.05;
/** Follows a person's round at a moment of the shared clock. */
export function whereAt(p: Person, seconds: number, out: Where): Where {
  if (p.walk) {
    const { r, at, side, row, v } = p.walk;
    const s = seconds * v + at;
    // Where the pavement is narrow they fall in behind each other.
    const room = roomAt(r, s);
    onRoute(r, s - (1 - room) * row * 0.74, side * lerp(0.2, 1, room), out);
    out.clip = p.clip;
    out.walk = true;
    out.away = false;
    return out;
  }
  const s = p.stops;
  out.x = p.x;
  out.z = p.z;
  out.yaw = p.yaw;
  out.clip = p.clip;
  out.walk = out.away = false;
  if (!s) return out;
  let whole = 0;
  for (let i = 0; i < s.length; i++) {
    const n = s[(i + 1) % s.length]!;
    whole += s[i]!.wait + Math.hypot(n.x - s[i]!.x, n.z - s[i]!.z) / PACE;
  }
  let t = (seconds + p.phase * whole) % whole;
  for (let i = 0; i < s.length; i++) {
    const a = s[i]!;
    const n = s[(i + 1) % s.length]!;
    if (t < a.wait) {
      (out.x = a.x), (out.z = a.z), (out.yaw = a.yaw), (out.clip = a.clip), (out.away = !!a.away);
      return out;
    }
    t -= a.wait;
    const l = Math.hypot(n.x - a.x, n.z - a.z);
    if (t < l / PACE) {
      const k = (t * PACE) / l;
      (out.x = lerp(a.x, n.x, k)), (out.z = lerp(a.z, n.z, k)), (out.yaw = yawOf(n.x - a.x, n.z - a.z)), (out.walk = true);
      return out;
    }
    t -= l / PACE;
  }
  return out;
}
