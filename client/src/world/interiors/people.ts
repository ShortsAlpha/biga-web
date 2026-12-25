import { along, lengthOf, random, yawOf } from '../../game/math';
import { BOTTOM, FACE, TOP } from '../../game/models/body/paint';
import type { Looks } from './figure';
import type { Act } from './poses';

/**
 * The people of the shops: records only. A friend is one entry in `PEOPLE` plus his part in the scenes below; nothing else has to change.
 * Where everybody is and what he does follows from the server clock alone, so all players see the same.
 */
export interface Person {
  /** Neutral; names never stand in the code (the repository is public), they come in through `Interiors.names`. */
  id: string; size: number; looks: Looks; level: 0 | 1 | 2;
  /** Stays at one place instead of following the scenes. */
  post?: { x: number; z: number; yaw: number; act: Act; room: string };
  /** Said when no recorded line is given: by occasion. */
  lines: Partial<Record<Occasion, string[]>>;
}
export type Occasion = 'selam' | 'uyandi' | 'korna' | 'pazu' | 'poz' | 'sohbet' | 'uyku';
const CUT = { kisa: 0, yana: 1, kivircik: 2 } as const;

export const PEOPLE: readonly Person[] = [
  {
    id: 'sahip', size: 1.055, level: 1,
    looks: {
      body: { style: 0, size: 1, top: '#dddbd5', bottom: '#4f6f99', skin: '#d8a58a', hair: '#2e1d14', shoe: '#d9d8d4', wear: { top: TOP.tisort, bottom: BOTTOM.kot, cut: CUT.yana, face: FACE.genc }, shape: { fem: 0, fat: -0.18, cut: 0.35 } },
      chest: 1.1, arms: 1.28, own: { neck: 0.055 }, hang: 'bol', chain: true,
    },
    lines: { selam: ['Hoş geldin, gel otur!', 'Ooo, hoş geldin!', 'Kahven benden.'], uyandi: ['Uyumuyordum ya!', 'Ha? Gözümü dinlendiriyordum.'], korna: ['Basma şu kornaya!', 'Duyduk, duyduk!'], pazu: ['Bak bak, taş gibi.', 'Bugün kol günü.'], poz: ['Çektin mi?'], sohbet: ['Papatya çayı iç, bak nasıl uyuyorsun.', 'Bir kahve daha?'] },
  },
  {
    id: 'dost', size: 1.015, level: 1,
    looks: {
      body: { style: 0, size: 1, top: '#5c5b4d', bottom: '#1d1e21', skin: '#cf9d7f', hair: '#15100d', shoe: '#ecebe6', wear: { top: TOP.kazak, bottom: BOTTOM.kumas, cut: CUT.kivircik, face: FACE.erkek }, shape: { fem: 0, fat: 0.22, cut: 1 } },
      chest: 1.08, arms: 1.12, own: { neck: 0.06 }, hang: 'genis', print: '#d9d7cc',
    },
    lines: { selam: ['Selam!', 'Naber?'], korna: ['Ne basıyorsun ya!'], uyku: ['Yine uyumuş, bak.', 'Şuna bak şuna.'], poz: ['İşte bu adam!'], pazu: ['Tamam, indir artık.'], sohbet: ['Yok artık, ciddi misin?', 'Dün olanı anlatayım mı?'] },
  },
  {
    id: 'kahveci', size: 0.99, level: 1, post: { x: -24.25, z: 52.2, yaw: Math.PI, act: 'hizmet', room: 'kahve' }, lines: {},
    looks: { body: { style: 0, size: 1, top: '#e4e3de', bottom: '#2b2e35', skin: '#cf9a75', hair: '#8a8580', shoe: '#1b1a19', wear: { top: TOP.gomlek, bottom: BOTTOM.kumas, cut: CUT.kisa, face: FACE.yasli }, shape: { fem: 0, fat: 0.35, cut: 0 } }, chest: 1, arms: 1, moustache: '#6d6862', apron: '#4b2f20' },
  },
  {
    id: 'aktar', size: 0.985, level: 1, post: { x: -26.3, z: 56.62, yaw: Math.PI, act: 'hizmet', room: 'baharat' }, lines: {},
    looks: { body: { style: 0, size: 1, top: '#23262b', bottom: '#3a3d42', skin: '#d8a583', hair: '#1d1511', shoe: '#1b1a19', wear: { top: TOP.tisort, bottom: BOTTOM.kumas, cut: CUT.kisa, face: FACE.erkek }, shape: { fem: 0, fat: 0.1, cut: 0.3 } }, chest: 1, arms: 1 },
  },
];

/** Places to walk along. */
const NODE: Record<string, readonly [number, number]> = {
  masaK: [-25.55, 53.4], kahveOrta: [-24.35, 54.15], kahveKapi: [-23.2, 54.2], kahveOn: [-21.85, 54.35], arka: [-22.05, 56.1], onOrta: [-22.55, 57.4], baharatOn: [-23.35, 58.7], baharatKapi: [-24.7, 58.32], gecit1: [-25.8, 58.32], gecit2: [-27.2, 58.32], gecit3: [-28.6, 58.32], arkaKapi: [-29.9, 58.3], kurtulus: [-30.75, 58.5],
};
const EDGES: [string, string][] = [['masaK', 'kahveOrta'], ['kahveOrta', 'kahveKapi'], ['kahveKapi', 'kahveOn'], ['kahveOn', 'arka'], ['arka', 'onOrta'], ['onOrta', 'baharatOn'], ['baharatOn', 'baharatKapi'], ['baharatKapi', 'gecit1'], ['gecit1', 'gecit2'], ['gecit2', 'gecit3'], ['gecit3', 'arkaKapi'], ['arkaKapi', 'kurtulus']];
/** Places to be: which node they hang on, and which way one looks. `sit`: height of the seat, m. */
interface Spot { x: number; z: number; yaw: number; node: string; sit?: 'sandalye' | 'tabure'; seat?: string; via?: (readonly [number, number])[] }
const E = -Math.PI / 2, W = Math.PI / 2;
export const SPOTS: Record<string, Spot> = {
  sahipMasa: { x: -27.05, z: 54.5, yaw: E, node: 'masaK', sit: 'sandalye', seat: 'kahve-1-bati', via: [[-26.5, 53.36], [-27.12, 53.6]] }, masaDogu: { x: -25.85, z: 54.5, yaw: W, node: 'masaK', sit: 'sandalye', seat: 'kahve-1-dogu', via: [[-25.4, 53.95]] }, masaBasi: { x: -27.12, z: 53.62, yaw: 3.0, node: 'masaK', via: [[-26.5, 53.36]] },
  bar: { x: -21.84, z: 52.24, yaw: E, node: 'kahveOn', sit: 'tabure', seat: 'kahve-bar-3', via: [[-21.45, 53.2], [-21.4, 52.4]] }, kahveKapi: { x: -22.2, z: 54.75, yaw: E, node: 'kahveOn' }, kahveIc: { x: -24.2, z: 53.9, yaw: E, node: 'kahveOrta' }, kahveIcK: { x: -23.75, z: 54.55, yaw: 1.2, node: 'kahveOrta' },
  pozSahip: { x: -21.75, z: 55.05, yaw: E, node: 'kahveOn' }, pozDost: { x: -21.72, z: 55.52, yaw: E, node: 'kahveOn' }, voltaA: { x: -22.0, z: 56.0, yaw: 2.7, node: 'arka' }, voltaB: { x: -22.95, z: 58.0, yaw: E, node: 'onOrta' },
  rafA: { x: -26.3, z: 58.66, yaw: Math.PI, node: 'gecit1' }, rafB: { x: -27.9, z: 58.66, yaw: Math.PI, node: 'gecit2' }, baharatKapi: { x: -23.65, z: 58.45, yaw: E, node: 'baharatOn' }, tezgah: { x: -26.4, z: 57.98, yaw: 0, node: 'gecit1' }, arkaKapi: { x: -30.35, z: 58.2, yaw: W, node: 'arkaKapi' }, kurtulusV: { x: -30.7, z: 61.6, yaw: 2.2, node: 'kurtulus' },
};

type Step = [spot: string, act: Act, seconds: number, say?: Occasion];
/** One scene: what each of them does, in order. Walking time is added; who is done first goes on with his last act until both are ready. */
interface Scene { sahip: Step[]; dost: Step[] }
const HOME: Scene = { sahip: [['sahipMasa', 'anlat', 9, 'sohbet'], ['sahipMasa', 'gul', 5], ['sahipMasa', 'kahve', 14]], dost: [['masaDogu', 'dinle', 9], ['masaDogu', 'gul', 5], ['masaDogu', 'anlat', 14, 'sohbet']] };
const SCENES: Scene[] = [
  { sahip: [['sahipMasa', 'telefon', 24], ['sahipMasa', 'kahve', 16]], dost: [['bar', 'kahve', 34]] },
  { sahip: [['rafA', 'raf', 15], ['rafB', 'raf', 15], ['tezgah', 'anlat', 8]], dost: [['kahveKapi', 'kollar', 20], ['voltaB', 'dur', 5], ['voltaA', 'dur', 4]] },
  { sahip: [['baharatKapi', 'kapi', 16], ['kahveKapi', 'dur', 8]], dost: [['voltaB', 'dur', 3], ['voltaA', 'dur', 3], ['voltaB', 'dur', 3], ['pozDost', 'anlat', 10, 'sohbet']] },
  { sahip: [['pozSahip', 'ciddi', 22, 'poz']], dost: [['pozDost', 'omuz', 22, 'poz']] },
  { sahip: [['sahipMasa', 'kahve', 20], ['sahipMasa', 'telefon', 20]], dost: [['tezgah', 'anlat', 7], ['arkaKapi', 'kapi', 9], ['kurtulus', 'dur', 5], ['kurtulusV', 'dur', 6], ['bar', 'otur', 12]] },
  { sahip: [['sahipMasa', 'uyu', 70]], dost: [['bar', 'telefon', 18], ['masaBasi', 'goster', 24, 'uyku'], ['masaDogu', 'dinle', 6]] },
  { sahip: [['kahveIc', 'pazu', 21, 'pazu']], dost: [['kahveIcK', 'kollar', 14, 'pazu'], ['kahveIcK', 'gul', 7]] },
  { sahip: [['arkaKapi', 'kapi', 12], ['rafB', 'raf', 10]], dost: [['masaDogu', 'telefon', 24]] },
];
const PACE = 1.15, ROUND = 900; // m/s on foot, seconds until the order of the scenes is drawn again

interface Leg { t0: number; t1: number; path?: number[]; spot: string; act: Act; say?: Occasion | undefined }
const DIST = new Map<string, string[]>();
/** Shortest way between two nodes; the net is small. */
function route(a: string, b: string): string[] {
  const key = `${a}>${b}`, have = DIST.get(key); if (have) return have; const best = new Map<string, number>([[a, 0]]), from = new Map<string, string>(), open = new Set([a]);
  while (open.size) { const n = [...open].sort((p, q) => best.get(p)! - best.get(q)!)[0]!; open.delete(n); for (const [p, q] of EDGES) { const o = p === n ? q : q === n ? p : null; if (!o) continue; const d = best.get(n)! + Math.hypot(NODE[n]![0] - NODE[o]![0], NODE[n]![1] - NODE[o]![1]); if (d < (best.get(o) ?? 1e9)) { best.set(o, d); from.set(o, n); open.add(o); } } }
  const out = [b]; while (out[0] !== a) out.unshift(from.get(out[0]!)!); DIST.set(key, out); return out;
}
const spotOf = (s: string): Spot => SPOTS[s] ?? { x: NODE[s]![0], z: NODE[s]![1], yaw: 0, node: s };
export function walkPath(a: string, b: string): number[] { const p = spotOf(a), q = spotOf(b), out = [p.x, p.z]; if (p.node === q.node && !p.sit && !q.sit) return [p.x, p.z, q.x, q.z]; for (const v of [...(p.via ?? [])].reverse()) out.push(...v); for (const n of route(p.node, q.node)) out.push(...NODE[n]!); for (const v of q.via ?? []) out.push(...v); out.push(q.x, q.z); return out; }

const rounds = new Map<string, Record<string, Leg[]>>();
/** Everything that happens in round `k`; it begins and ends with both at the table. */
export function script(k: number): Record<'sahip' | 'dost', Leg[]> {
  const key = String(k), have = rounds.get(key); if (have) return have as Record<'sahip' | 'dost', Leg[]>; if (rounds.size > 4) rounds.clear();
  const r = random(0x1912 ^ Math.imul(k, 2654435761)), order = SCENES.map((s) => [r(), s] as const).sort((a, b) => a[0] - b[0]).map((q) => q[1]), out = { sahip: [] as Leg[], dost: [] as Leg[] }, now = { sahip: 'sahipMasa', dost: 'masaDogu' }; let t = 0;
  const play = (s: Scene, until?: number) => {
    const ends = (['sahip', 'dost'] as const).map((who) => { let u = t; for (const [spot, act, sec, say] of s[who]) { if (spot !== now[who]) { const path = walkPath(now[who], spot), d = lengthOf(path) / PACE; out[who].push({ t0: u, t1: u + d, path, spot, act: 'yuru' }); u += d; now[who] = spot; } if (sec) { out[who].push({ t0: u, t1: u + sec, spot, act, say }); u += sec; } } return u; });
    t = until ?? Math.max(...ends); for (const who of ['sahip', 'dost'] as const) out[who].at(-1)!.t1 = Math.max(t, out[who].at(-1)!.t1);
  };
  play(HOME); for (const s of order) { play(s); if (t > ROUND - 260) break; if (r() < 0.35) play(HOME); } play(HOME, ROUND); rounds.set(key, out); return out;
}

export interface Now { x: number; z: number; yaw: number; act: Act; t: number; dist: number; speed: number; sit: Spot['sit']; seat: string | undefined; say: Occasion | undefined; /** Changes with every new act. */ leg: string; shoes: boolean; buds: boolean }
const P = { x: 0, z: 0, dx: 0, dz: 0 };
/** Where a friend is at server time `ms`. */
export function whereIs(who: 'sahip' | 'dost', ms: number): Now {
  const s = ms / 1000, k = Math.floor(s / ROUND), t = s - k * ROUND, legs = script(k)[who], i = Math.max(0, legs.findIndex((l) => t < l.t1)), l = legs[t >= legs.at(-1)!.t1 ? legs.length - 1 : i]!, mood = random(k * 31 + (who === 'sahip' ? 7 : 11)), shoes = who === 'sahip' && mood() < 0.3, buds = who === 'sahip' && mood() < 0.45, u = t - l.t0, leg = `${k}.${i}`;
  if (l.path) { const d = u * PACE; along(l.path, d, P); const a = yawOf(P.dx, P.dz); return { x: P.x, z: P.z, yaw: a, act: 'yuru', t: u, dist: d, speed: PACE, sit: undefined, seat: undefined, say: undefined, leg, shoes, buds }; }
  const p = spotOf(l.spot); return { x: p.x, z: p.z, yaw: p.yaw, act: l.act, t: u, dist: 0, speed: 0, sit: p.sit, seat: p.seat, say: l.say, leg, shoes, buds };
}
