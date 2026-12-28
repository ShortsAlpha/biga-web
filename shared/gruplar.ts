import { mahalle } from './mahalle';
import type { Note } from './protocol';

/**
 * How the owner reads hundreds of notes: what is about the same thing on one card, the cards by quarter, and the places most people
 * write about. The notes themselves stay as they were stored; this is only a way to look at them.
 */

/** "There is something else here" without a word: it says where, not what. */
export const yalnizYer = (n: Pick<Note, 'k' | 'x'>): boolean => (n.k === 'baska' || n.k === 'diger') && !n.x.length;

/** Up to here two notes with the same words mean the same thing, in metres. */
const NEAR = 25;
/** One place on the list of the most written about, in metres. */
const SPOT = 45;

const fold = (s: string) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '');
/** Words that stand in every second note and tell nothing. */
const COMMON = new Set('bir bu su o ve ile da de ki icin gibi daha cok var yok degil olmali olacak olarak oldu artik eski yeni simdi burada burasi buranin burda orada orasi surada yer yeri yerde baska ayni karsi karsisi yani yaninda ustu alti kose kosede dukkan magaza bina isletme sokak sokagi cadde caddesi mahalle tabela ismi adi isim yanlis dogru eksik gercek gercekte'.split(' '));
/** What a sentence is about; the ends of Turkish words change, so their beginnings count. */
export const sozler = (text: string): Set<string> => new Set(fold(text.replace(/(\p{L})['’]\p{L}+/gu, '$1')).split(/[^\p{L}\p{N}]+/u).filter((w) => (w.length > 2 || /^\d+$/.test(w)) && !COMMON.has(w)).map((w) => w.slice(0, 5)));
/** Two notes say the same if at least half of the shorter one is in the other. */
export function ayniSoz(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  let same = 0;
  for (const w of a) if (b.has(w)) same++;
  return same > 0 && same * 2 >= Math.min(a.size, b.size);
}

function push<K, V>(m: Map<K, V[]>, key: K, v: V): void {
  const list = m.get(key);
  if (list) list.push(v);
  else m.set(key, [v]);
}

export interface Kart<T extends Note = Note> {
  /** The one with the most to say first. */
  notlar: T[];
  /** How many people, each once as far as that is known. */
  kisi: number;
  /** Nobody has said what should be there. */
  bos: boolean;
  mahalle: string;
}

/** `ayni`: how often somebody is counted more than once among these notes. */
export function kartlar<T extends Note>(list: readonly T[], ayni: (notes: readonly T[]) => number = () => 0): Kart<T>[] {
  const up = list.map((_, i) => i);
  const root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i]!)));
  const join = (a: number, b: number) => void (up[root(a)] = root(b));
  const words = list.map((n) => sozler(n.x.join(' ')));
  // Names of streets are counted by street elsewhere, and whoever wants to be taken out has a card of his own.
  const free = (n: Note) => n.k !== 'sokak' && n.k !== 'kaldir';
  const houses = new Map<string, number[]>();
  const cells = new Map<string, number[]>();
  const cell = (v: number) => Math.floor(v / NEAR);
  list.forEach((n, i) => {
    if (n.k === 'sokak') return;
    if (n.b) {
      for (const j of houses.get(n.b) ?? []) {
        const o = list[j]!;
        if (n.h !== o.h || (free(n) !== free(o))) continue;
        // Two shops in one house are two things; a note that names none may mean either.
        if (!n.s || !o.s || fold(n.s) === fold(o.s) || ayniSoz(words[i]!, words[j]!)) join(i, j);
      }
      push(houses, n.b, i);
    }
    if (!free(n) || !words[i]!.size) return;
    const [cx, cz] = [cell(n.at[0]), cell(n.at[2])];
    for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) for (const j of cells.get(`${x},${z}`) ?? []) {
      const o = list[j]!;
      if (n.h === o.h && Math.hypot(n.at[0] - o.at[0], n.at[2] - o.at[2]) <= NEAR && ayniSoz(words[i]!, words[j]!)) join(i, j);
    }
    push(cells, `${cx},${cz}`, i);
  });
  const groups = new Map<number, T[]>();
  list.forEach((n, i) => push(groups, root(i), n));
  return [...groups.values()].map((notlar) => {
    notlar.sort((a, b) => Number(!!b.x.length) - Number(!!a.x.length) || b.n - a.n || b.u - a.u);
    const [first] = notlar;
    const most = Math.max(...notlar.map((n) => n.n));
    return { notlar, kisi: Math.max(most, notlar.reduce((s, n) => s + n.n, 0) - ayni(notlar)), bos: notlar.every(yalnizYer), mahalle: mahalle(first!.at[0], first!.at[2]) };
  });
}

/** A place many wrote about. `ad`: the names that stand there in the game. */
export interface Sicak { x: number; z: number; yaw: number; ad: string; mahalle: string; not: number; kisi: number }
/** Where most people write, the busiest first; every note counts for one place only, and a single card is no crowd. */
export function sicakYerler(cards: readonly Kart[], most = 8): Sicak[] {
  const at = cards.map((k) => k.notlar[0]!.at);
  const cells = new Map<string, number[]>();
  const cell = (i: number) => [Math.floor(at[i]![0] / SPOT), Math.floor(at[i]![2] / SPOT)] as const;
  cards.forEach((_, i) => push(cells, cell(i).join(), i));
  const near = cards.map((_, i) => {
    const [cx, cz] = cell(i);
    const list: number[] = [];
    for (let x = cx - 1; x <= cx + 1; x++) for (let z = cz - 1; z <= cz + 1; z++) for (const j of cells.get(`${x},${z}`) ?? []) if (Math.hypot(at[i]![0] - at[j]![0], at[i]![2] - at[j]![2]) <= SPOT) list.push(j);
    return list;
  });
  const gone = new Set<number>();
  const out: Sicak[] = [];
  while (out.length < most) {
    let middle = -1;
    let people = 1;
    near.forEach((list, i) => {
      let n = 0;
      if (!gone.has(i)) for (const j of list) if (!gone.has(j)) n += cards[j]!.kisi;
      if (n > people) (people = n), (middle = i);
    });
    if (middle < 0) break;
    const mine = near[middle]!.filter((j) => !gone.has(j));
    const best = mine.map((j) => cards[j]!);
    const notes = best.flatMap((k) => k.notlar);
    const names = new Map<string, number>();
    for (const n of notes) {
      const name = n.k === 'sokak' ? n.s : n.s || n.now?.name;
      if (name) names.set(name, (names.get(name) ?? 0) + n.n);
    }
    const first = best.reduce((a, b) => (b.kisi > a.kisi ? b : a));
    const { p } = first.notlar[0]!;
    out.push({ x: p[0], z: p[2], yaw: p[3], ad: [...names].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([name]) => name).join(', '), mahalle: first.mahalle, not: notes.length, kisi: people });
    for (const j of mine) gone.add(j);
  }
  return out;
}

/** 45'i, 10'u, 6'sı: the end follows the last word one says. */
export function ek(n: number): string {
  const [ones, tens] = [n % 10, Math.floor(n / 10) % 10];
  const end = ones ? ['i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'][ones - 1] : tens ? ['u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'][tens - 1] : n % 1000 ? 'ü' : n % 1_000_000 ? 'i' : 'u';
  return `${n.toLocaleString('tr-TR')}’${n ? end : 'ı'}`;
}
