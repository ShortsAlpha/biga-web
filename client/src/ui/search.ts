import type { WorldData } from '@shared/world';
import { QUARTERS, saidName, sightsOf } from './names';

/** Without capitals, dots and tails: "Şirintepe", "sirintepe" and "SİRİNTEPE" are the same. */
export const fold = (s: string) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export interface Found { name: string; /** What it is, with the street where several have the same name. */ sub: string; x: number; z: number }
/** One thing that can be found. `key`: its name folded; `nick`: what else people call it; `kind`: what it sells; `rank`: 0 first. */
interface Entry extends Found { key: string; nick: string; kind: string; rank: number }
export type Index = Entry[];
export const isStreet = (f: Found): boolean => /^(Sokak|Cadde|Yol|Köprü)$/.test(f.sub);

/** Kinds of shops as people call them. */
export const CATS: Record<string, string> = {
  eczane: 'Eczane', otel: 'Otel', hirdavat: 'Hırdavat', market: 'Market', lokanta: 'Lokanta', kofte: 'Köfteci', kokorec: 'Kokoreççi', akaryakit: 'Akaryakıt', oto: 'Oto', magaza: 'Mağaza', banka: 'Banka', pizza: 'Pizzacı', kafe: 'Kafe', bufe: 'Büfe',
  spor: 'Spor', optik: 'Gözlükçü', ayakkabi: 'Ayakkabı', av: 'Av malzemesi', kuafor: 'Kuaför, berber', firin: 'Fırın', giyim: 'Giyim', cigkofte: 'Çiğ köfte', telefon: 'Telefoncu', kasap: 'Kasap', balikci: 'Balıkçı', pastane: 'Pastane', cayevi: 'Çay ocağı, kahve',
  kuyumcu: 'Kuyumcu', elektronik: 'Elektronik', mobilya: 'Mobilya', guzellik: 'Güzellik salonu', terzi: 'Terzi', bilgisayar: 'Bilgisayar', pide: 'Pideci', kuruyemis: 'Kuruyemiş', perde: 'Perde', elektrik: 'Elektrik', burger: 'Hamburgerci', matbaa: 'Matbaa',
  tarim: 'Tarım', kirtasiye: 'Kırtasiye', muzik: 'Müzik', doner: 'Dönerci', manav: 'Manav', cocuk: 'Çocuk', yapi: 'Yapı malzemesi', petshop: 'Petshop', beyazesya: 'Beyaz eşya', tuhafiye: 'Tuhafiye', cicekci: 'Çiçekçi', bar: 'Bar', aktar: 'Aktar',
  veteriner: 'Veteriner', foto: 'Fotoğrafçı', hali: 'Halıcı', pazar: 'Pazar', gelinlik: 'Gelinlik', zuccaciye: 'Züccaciye', internetkafe: 'İnternet kafe', ofis: 'Büro', isitme: 'İşitme cihazı', turizm: 'Seyahat', kargo: 'Kargo', sigorta: 'Sigorta',
  emlak: 'Emlakçı', cami: 'Cami', okul: 'Okul', resmi: 'Resmî daire', otogar: 'Otogar', park: 'Park', hastane: 'Hastane', kultur: 'Kültür', stadyum: 'Stadyum', anit: 'Anıt', site: 'Site',
};
/**
 * Other words people use for a place, folded; the name they belong to on the right. Old names and nicknames of streets and
 * shops go in here too, as soon as somebody from Biga tells them.
 */
const NICKNAMES: [string, string][] = [
  ['kavaklik sokak', 'Kavaklık Caddesi'],
  ['garaj terminal otobus terminali', 'Otogar'], ['koy garaji minibus garaji koy minibusleri', 'Köy Otobüsleri'], ['hastane acil devlet hastanesi', 'Devlet Hastanesi'], ['stat stad mac', 'Stadyum'],
  ['park cocuk parki', 'Şehir Parkı'], ['pazar sali pazari', 'Kapalı Pazar Yeri'], ['merkez carsi ici', 'Çarşı'], ['cumhuriyet kaymakamlik onu', 'Hükümet Meydanı'], ['tso ticaret odasi', 'Biga Ticaret ve Sanayi Odası'], ['adliye mahkeme', 'Biga Adalet Sarayı'], ['avm alisveris merkezi', 'Pakt Plus AVM'],
  ['yaya koprusu ustgecit kemerli kopru', 'Üst Geçit'], ['okul ortaokul', 'Dumlupınar Ortaokulu'],
];
/** Written on doors whose real name nobody knows yet; they come last. */
const PLAIN = new Set(['magaza', 'kafe', 'nalbur', 'oto', 'market', 'tarim market', 'lokanta', 'kiraathane', 'mobilya', 'giyim', 'pide salonu', 'elektrik', 'zuccaciye', 'perde', 'bufe', 'dukkan', 'ofis', 'kuafor', 'berber', 'eczane', 'firin', 'cami']);
/** May be left out or mixed up: nobody knows for sure whether it is a street or an avenue. */
const LOOSE = new Set(['sokak', 'sokagi', 'sok', 'sk', 'caddesi', 'cadde', 'cad', 'cd', 'mahallesi', 'mahalle', 'mah', 'mh', 'bulvari', 'blv', 'yolu', 've']);
const SHORT: Record<string, string> = { sht: 'sehit', sh: 'sehit', dr: 'doktor', prof: 'profesor', mey: 'meydani', ist: 'istiklal', bld: 'belediye', hst: 'hastanesi', ecz: 'eczane', ort: 'ortaokulu', and: 'anadolu', sk: 'sokak', sok: 'sokak', sokagi: 'sokak', cd: 'caddesi', cad: 'caddesi', cadde: 'caddesi' };

/** What is there only once: a point of the map with the same name close by is the same thing. */
const ONCE = /^(Bilinen yer|Park|Meydan)$/;
/** Kinds of places that are found without a shop window. */
const OPEN = new Set(['cami', 'okul', 'resmi', 'otogar', 'park', 'hastane', 'kultur', 'stadyum', 'anit', 'akaryakit', 'otel', 'site']);
const width = (p: number[], q: { edge: number; t0: number; t1: number }) => {
  const [i, j] = [(q.edge * 2) % p.length, (q.edge * 2 + 2) % p.length];
  return Math.hypot(p[j]! - p[i]!, p[j + 1]! - p[i + 1]!) * (q.t1 - q.t0);
};
const known = new WeakMap<WorldData, Index>();
const middle = (p: number[]) => {
  let [x, z] = [0, 0];
  for (let i = 0; i < p.length; i += 2) (x += p[i]!), (z += p[i + 1]!);
  return { x: (x * 2) / p.length, z: (z * 2) / p.length };
};
/** Everything in the town that has a name. */
export function indexOf(d: WorldData): Index {
  let list = known.get(d);
  if (list) return list;
  list = [];
  const taken = new Set<string>();
  const add = (name: string, sub: string, x: number, z: number, rank: number, once = name, kind = '') => {
    const k = fold(name);
    if (!k || taken.has(`${sub}|${once}`)) return;
    // The bus square is a well-known place and an area of the map, Adapark an area and a point of it: once is enough.
    if (list!.some((e) => e.name === name && (kind === '' || ONCE.test(e.sub)) && Math.hypot(e.x - x, e.z - z) < 200)) return;
    taken.add(`${sub}|${once}`);
    list!.push({ key: k, nick: NICKNAMES.find(([, n]) => n === name)?.[0] ?? '', kind, name, sub, x, z, rank: PLAIN.has(k) ? rank + 3 : rank });
  };
  // The small towns of the tests have no quarters.
  if (d.meta) {
    for (const [name, x, z] of QUARTERS) add(name, 'Mahalle', x, z, 0);
    // Not a word on the map, where Kapalı Çarşı stands beside it; but the first thing somebody types.
    for (const [name, x, z] of [['Çarşı', 60, 72] as const, ...sightsOf(d)]) add(name, 'Bilinen yer', x, z, 0);
  }
  // The longest piece stands for the street.
  const streets = d.roads.filter((q) => q.name).sort((a, b) => b.p.length - a.p.length);
  // Mumcular Caddesi and Mumcular Sokak are two: whoever says only "Mumcular" means the avenue.
  const lesser = new Set(streets.filter((q) => / Caddesi$/.test(q.name!)).map((q) => q.name!.replace(/ Caddesi$/, ' Sokak')));
  for (const r of streets) {
    const i = (r.p.length >> 2) * 2;
    add(r.name!, /cadde/i.test(r.name!) ? 'Cadde' : /yolu$/i.test(r.name!) ? 'Yol' : /köprü/i.test(r.name!) ? 'Köprü' : 'Sokak', r.p[i]!, r.p[i + 1]!, lesser.has(r.name!) ? 0.1 : 0);
  }
  for (const a of d.areas) if (a.name) add(saidName(a.name), a.kind === 'park' ? 'Park' : a.kind === 'plaza' ? 'Meydan' : 'Yer', middle(a.p).x, middle(a.p).z, 0);
  // The map has many a shop two or three times. One stays for each street: the one with a sign of its own and the widest front.
  // Shops without any front cannot be seen, so nobody is sent there; a school or a mosque needs none.
  const front = new Map<number, number>();
  for (const b of d.buildings) for (const q of b.shops ?? []) if (q.place >= 0) front.set(q.place, Math.max(front.get(q.place) ?? 0, width(b.p, q)));
  const many = new Map<string, { p: WorldData['places'][number]; at: string; worth: number }[]>();
  d.places.forEach((p, i) => {
    const w = front.get(i);
    if (w === undefined && front.size && !OPEN.has(p.cat)) return;
    const at = streetBy(streets, p.x, p.z);
    const all = many.get(p.name) ?? [];
    many.set(p.name, all);
    const one = { p, at, worth: (w === undefined ? 0 : 100) + (p.sign ? 50 : 0) + Math.min(40, w ?? 0) + p.conf };
    const old = all.findIndex((q) => (at && q.at === at) || Math.hypot(q.p.x - p.x, q.p.z - p.z) < 30);
    if (old < 0) all.push(one);
    else if (one.worth > all[old]!.worth) all[old] = one;
  });
  for (const all of many.values())
    for (const { p, at } of all) {
      const kind = CATS[p.cat] ?? 'Yer';
      // Twelve times A101: the street tells them apart.
      add(p.name, all.length > 1 && at ? `${kind}, ${at}` : kind, p.x, p.z, 1 - p.conf * 0.5, `${p.name}${Math.round(p.x / 30)}|${Math.round(p.z / 30)}`, fold(kind));
    }
  // Signs on the upper floors: a dentist, a furniture shop above the boutique.
  for (const b of d.buildings) for (const u of b.upper ?? []) { const j = (u.edge * 2 + 2) % b.p.length; add(u.name, u.floor > 1 ? `${u.floor}. kat` : 'Üst kat', (b.p[u.edge * 2]! + b.p[j]!) / 2, (b.p[u.edge * 2 + 1]! + b.p[j + 1]!) / 2, 0.8); }
  for (const b of d.buildings) if (b.name && !list.some((e) => e.name === b.name)) add(b.name, 'Bina', middle(b.p).x, middle(b.p).z, 0.5);
  known.set(d, list);
  return list;
}
function streetBy(streets: WorldData['roads'], x: number, z: number): string {
  let best = 70;
  let name = '';
  for (const r of streets)
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const [ax, az, dx, dz] = [r.p[i]!, r.p[i + 1]!, r.p[i + 2]! - r.p[i]!, r.p[i + 3]! - r.p[i + 1]!];
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const far = Math.hypot(x - ax - dx * t, z - az - dz * t);
      if (far < best) (best = far), (name = r.name!);
    }
  return name;
}

/** Slips of the finger between what was typed and the beginning of a word: wrong, missing, extra and swapped letters. */
export function slips(typed: string, word: string, most: number): number {
  const [n, m] = [typed.length, Math.min(word.length, typed.length + most)];
  if (m < n - most) return Infinity;
  let [old, last, row] = ROWS as [number[], number[], number[]];
  for (let j = 0; j <= m; j++) last[j] = j;
  for (let i = 1; i <= n; i++) {
    row[0] = i;
    let least = i;
    for (let j = 1; j <= m; j++) {
      let v = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (typed[i - 1] === word[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1]) v = Math.min(v, old[j - 2]! + 1);
      row[j] = v;
      if (v < least) least = v;
    }
    if (least > most) return Infinity;
    [old, last, row] = [last, row, old];
  }
  let best = Infinity;
  for (let j = Math.max(0, n - most); j <= m; j++) best = Math.min(best, last[j]!);
  return best;
}
/** Written over and over again: a search looks at thousands of words. */
const ROWS: number[][] = [[], [], []];

/** A typed word and how badly it fits each word of the town, 0 = exactly, Infinity = not at all; every pair is looked at once. */
class Typed {
  private readonly seen = new Map<string, number>();
  private readonly digits: boolean;
  constructor(readonly w: string, private readonly loose: boolean) {
    this.digits = /^\d/.test(w);
  }
  private one(k: string): number {
    const { w } = this;
    if (k === w) return 0;
    // The 31st street is not the 312th's neighbour, but whoever types is on the way there.
    if (k.startsWith(w)) return 0.2;
    if (this.digits) return Infinity;
    if (w.length > 2 && k.includes(w)) return 0.6;
    if (!this.loose || w.length < 4) return Infinity;
    const most = w.length > 6 ? 2 : 1;
    const s = slips(w, k, most);
    return s <= most ? 0.9 + s * 0.45 + (k[0] === w[0] ? 0 : 0.3) : Infinity;
  }
  fits(words: readonly string[]): number {
    let best = Infinity;
    for (const k of words) {
      let v = this.seen.get(k);
      if (v === undefined) this.seen.set(k, (v = this.one(k)));
      if (v < best) best = v;
    }
    return best;
  }
}
const split = new WeakMap<Entry, { name: string[]; nick: string[]; kind: string[]; whole: string }>();
const parts = (s: string) => (s ? s.split(' ') : []);
function wordsOf(e: Entry) {
  let w = split.get(e);
  if (!w) split.set(e, (w = { name: parts(e.key), nick: parts(e.nick), kind: parts(e.kind), whole: e.key.replace(/ /g, '') }));
  return w;
}
function rate(e: Entry, q: string, whole: string, words: readonly Typed[]): number {
  const k = wordsOf(e);
  if (e.key === q) return -1;
  // "kasaplarsokak", "a 101".
  const joined = whole.length > 2 && k.whole.startsWith(whole) ? (e.key.startsWith(q) ? -0.4 : 0.1) : Infinity;
  let sum = 0;
  for (const [i, t] of words.entries()) {
    const own = t.fits(k.name);
    const nick = t.fits(k.nick);
    let v = Math.min(own, nick + 0.1, t.fits(k.kind) + 0.8);
    if (v === Infinity && words.length > 1 && LOOSE.has(t.w)) v = 0.35;
    // The first word of a name weighs more than the ones behind it.
    else if (i === 0 && own < 0.6 && nick > 0.2 && !k.name[0]!.startsWith(t.w)) v += 0.35;
    sum += v;
    if (sum === Infinity) break;
  }
  return Math.min(joined, sum);
}
/** The best matches for what somebody types, whatever the keyboard, the haste or the memory made of it. */
export function find(index: Index, text: string, most = 8): Found[] {
  let words = fold(text).split(' ').filter(Boolean).map((w) => SHORT[w] ?? w);
  // Nobody asks for the number of the house; whoever types one means the street.
  const no = words.indexOf('no');
  if (no > 0) words = words.slice(0, no);
  if (words.join('').length < 2) return [];
  const go = (list: string[], loose: boolean) => {
    const q = list.join(' ');
    const typed = list.map((w) => new Typed(w, loose));
    const whole = list.join('');
    const out: { e: Entry; s: number }[] = [];
    for (const e of index) {
      const s = rate(e, q, whole, typed);
      if (s < Infinity) out.push({ e, s: s + e.rank * 0.5 + e.key.length * 0.004 });
    }
    return out.sort((a, b) => a.s - b.s);
  };
  let hits = go(words, false);
  if (hits.length < 3) hits = go(words, true);
  const street = words.filter((w, i) => !i || !/^\d/.test(w));
  if (!hits.length && street.length < words.length) hits = go(street, true);
  // Something fits well: then what only resembles it is no answer.
  const best = hits[0]?.s ?? 0;
  return hits.filter((h) => h.s < best + 1.6).slice(0, most).map(({ e: { name, sub, x, z } }) => ({ name, sub, x, z }));
}
export const search = (d: WorldData, text: string, most = 8): Found[] => find(indexOf(d), text, most);

// --- the same list as a small file of its own, so that one can search before the town has arrived

type Row = [name: string, sub: string, x: number, z: number, rank: number, kind: string, nick?: string];
/** Runs in the build (world/tools/hazirla.mjs). */
export const packIndex = (json: string): string => JSON.stringify(indexOf(JSON.parse(json) as WorldData).map(({ name, sub, x, z, rank, kind, nick }): Row => [name, sub, Math.round(x), Math.round(z), Math.round(rank * 100) / 100, kind, ...(nick ? [nick] : []) as [string?]]));
export const openIndex = (text: string): Index => (JSON.parse(text) as Row[]).map(([name, sub, x, z, rank, kind, nick = '']) => ({ key: fold(name), name, sub, x, z, rank, kind, nick }));
/** Null when there is no such file, as while developing; then the town's own data has to do. */
export async function readIndex(url: string): Promise<Index | null> {
  try {
    const r = await fetch(url);
    if (!r.ok || !r.body || /html/.test(r.headers.get('content-type') ?? '')) return null;
    return openIndex(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).text());
  } catch {
    return null;
  }
}
