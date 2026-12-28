import { signal } from '@preact/signals';
import { MSG_MAX, parseClient, type ClientMsg, type Fix, type FixDraft, type FixKind, type FixNow, type ServerMsg } from '@shared/protocol';
import type { Building, WorldData } from '@shared/world';
import { CATS } from './search';
import * as ui from './state';

/** What the players found wrong in the town, oldest first, as the room has it. */
export const fixes = signal<Fix[]>([]);
/** Written, but the room has not confirmed them yet; they outlive a closed tab. */
const KEY = 'biga-duzelt-bekleyen';
export const waiting = signal<FixDraft[]>(load());

function load(): FixDraft[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((d) => parseClient(JSON.stringify({ t: 'fix', d }))) : [];
  } catch {
    return [];
  }
}
function keep(list: FixDraft[]): void {
  waiting.value = list;
  ui.save(KEY, list);
}

let send: (m: ClientMsg) => boolean = () => false;
let timer = 0;
/** After every greeting: fetches the list and sends what is still waiting. */
export function online(to: (m: ClientMsg) => boolean): void {
  send = to;
  send({ t: 'fixes' });
  flush();
}
function flush(): void {
  clearTimeout(timer);
  // A few at a time: the room counts messages.
  for (const d of waiting.value.slice(0, 3)) send({ t: 'fix', d });
  if (waiting.value.length) timer = window.setTimeout(flush, 4000);
}

/** False when the note makes no sense to the room either; then nothing is stored. */
export function add(d: FixDraft): boolean {
  const m: ClientMsg = { t: 'fix', d };
  // The signs are the longest part and the least important one.
  while (JSON.stringify(m).length > MSG_MAX && d.now?.signs) d.now.signs = d.now.signs.slice(0, Math.max(0, d.now.signs.length - 40));
  const clean = parseClient(JSON.stringify(m));
  if (clean?.t !== 'fix') return false;
  // Alone for good (?solo=1), not only until the line is back.
  if (ui.solo.value && ui.net.value !== 'yalniz') {
    fixes.value = [...fixes.value, { ...clean.d, n: ui.me.value.name || 'Sen', c: Date.now() }];
    return true;
  }
  keep([...waiting.value, clean.d]);
  flush();
  return true;
}
export function remove(id: string): void {
  if (waiting.value.some((d) => d.id === id)) keep(waiting.value.filter((d) => d.id !== id));
  if ((ui.solo.value && ui.net.value !== 'yalniz') || send({ t: 'fixdel', id })) fixes.value = fixes.value.filter((f) => f.id !== id);
  else ui.tell('Bağlantı yok, silinemedi');
}
export function receive(m: Extract<ServerMsg, { t: 'fix' | 'fixes' | 'fixdel' | 'fixno' }>): void {
  const done = (id: string) => waiting.value.some((d) => d.id === id) && keep(waiting.value.filter((d) => d.id !== id));
  if (m.t === 'fixes') {
    fixes.value = m.list;
    for (const f of m.list) done(f.id);
  } else if (m.t === 'fix') {
    if (!fixes.value.some((f) => f.id === m.f.id)) fixes.value = [...fixes.value, m.f];
    done(m.f.id);
  } else if (m.t === 'fixdel') {
    fixes.value = fixes.value.filter((f) => f.id !== m.id);
  } else {
    done(m.id);
    ui.tell('Düzeltme listesi dolu, önce eskilerden sil', 6000);
  }
}

export const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);

export function nowOf(b: Building, data: WorldData): FixNow {
  const signs = [...(b.shops ?? []).flatMap((s) => (s.place < 0 ? [] : [data.places[s.place]!.name])), ...(b.upper ?? []).map((u) => `${u.name}@${u.floor}`)];
  return { f: b.f, h: b.h, kind: b.kind, look: b.look ?? '', wc: b.wc, roof: b.roof, rc: b.rc, name: b.name ?? '', signs: signs.join(', ').slice(0, 300) };
}

export const ROOFS: Record<string, string> = { hip: 'Kiremit', flat: 'Düz', metal: 'Sac', dome: 'Kubbe' };
/** Colours people have a word for; the lightest shades are the ones the town uses most. */
export const PAINTS: [string, string][] = [
  ['#f1efe9', 'Beyaz'], ['#ece0c2', 'Krem'], ['#dccfb8', 'Bej'], ['#e4c25a', 'Sarı'], ['#c99a3e', 'Hardal'], ['#d98a4a', 'Turuncu'], ['#e3b9ae', 'Pembe'], ['#b8453a', 'Kırmızı'],
  ['#7e3a40', 'Bordo'], ['#a98c70', 'Kahve'], ['#93b089', 'Yeşil'], ['#86aed0', 'Mavi'], ['#a89ab8', 'Lila'], ['#b4b4b0', 'Gri'], ['#4a4e52', 'Antrasit'],
];
const TITLES: Record<FixKind, string> = {
  kat: 'Kat sayısı', renk: 'Renk', cati: 'Çatı', tabela: 'Tabela adı', tur: 'Dükkân türü', yok: 'Burada böyle bina yok', eksik: 'Burada bina eksik', zemin: 'Zemin yanlış', agac: 'Ağaç yanlış', yol: 'Yol yanlış', esya: 'Eşya yanlış', diger: 'Not',
};

/** The nearest word for a colour, for "şu an krem". */
export function colourName(hex: string): string {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = rgb(hex);
  let best = '';
  let least = Infinity;
  for (const [h, name] of PAINTS) {
    const d = rgb(h).reduce((s, v, i) => s + (v - a[i]!) ** 2, 0);
    if (d < least) (least = d), (best = name);
  }
  return best.toLocaleLowerCase('tr');
}
/** One line for people: "4 kat olmalı (şu an 6)". */
export function sentence(f: FixDraft): string {
  const n = f.now;
  const what =
    f.k === 'kat' ? `${f.v} kat olmalı${n ? ` (şu an ${n.f})` : ''}`
    : f.k === 'renk' ? `Duvarı ${PAINTS.find(([h]) => h === f.v)?.[1].toLocaleLowerCase('tr') ?? f.v} olmalı${n ? ` (şu an ${colourName(n.wc)})` : ''}`
    : f.k === 'cati' ? `Çatısı ${ROOFS[f.v]?.toLocaleLowerCase('tr') ?? f.v} olmalı${n ? ` (şu an ${ROOFS[n.roof]?.toLocaleLowerCase('tr') ?? n.roof})` : ''}`
    : f.k === 'tabela' ? (f.v === '-' ? `“${f.s}” artık yok` : f.s ? `“${f.s}” yerine “${f.v}”` : `Tabelada “${f.v}” yazmalı`)
    : f.k === 'tur' ? `“${f.s}” aslında ${CATS[f.v]?.toLocaleLowerCase('tr') ?? f.v}`
    : f.k === 'diger' ? ''
    : TITLES[f.k];
  return [what, f.x].filter(Boolean).join('. ');
}
