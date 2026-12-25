import type { WorldData } from '@shared/world';

/** Without capitals, dots and tails: "Şirintepe", "sirintepe" and "SİRİNTEPE" are the same. */
export const fold = (s: string) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export interface Found { name: string; sub: string; x: number; z: number }
interface Entry extends Found { key: string; rank: number }

/** Kinds of shops as people call them. */
export const CATS: Record<string, string> = {
  eczane: 'Eczane', otel: 'Otel', hirdavat: 'Hırdavat', market: 'Market', lokanta: 'Lokanta', kofte: 'Köfteci', kokorec: 'Kokoreççi', akaryakit: 'Akaryakıt', oto: 'Oto', magaza: 'Mağaza', banka: 'Banka', pizza: 'Pizzacı', kafe: 'Kafe', bufe: 'Büfe',
  spor: 'Spor', optik: 'Gözlükçü', ayakkabi: 'Ayakkabı', av: 'Av malzemesi', kuafor: 'Kuaför, berber', firin: 'Fırın', giyim: 'Giyim', cigkofte: 'Çiğ köfte', telefon: 'Telefoncu', kasap: 'Kasap', balikci: 'Balıkçı', pastane: 'Pastane', cayevi: 'Çay ocağı, kahve',
  kuyumcu: 'Kuyumcu', elektronik: 'Elektronik', mobilya: 'Mobilya', guzellik: 'Güzellik salonu', terzi: 'Terzi', bilgisayar: 'Bilgisayar', pide: 'Pideci', kuruyemis: 'Kuruyemiş', perde: 'Perde', elektrik: 'Elektrik', burger: 'Hamburgerci', matbaa: 'Matbaa',
  tarim: 'Tarım', kirtasiye: 'Kırtasiye', muzik: 'Müzik', doner: 'Dönerci', manav: 'Manav', cocuk: 'Çocuk', yapi: 'Yapı malzemesi', petshop: 'Petshop', beyazesya: 'Beyaz eşya', tuhafiye: 'Tuhafiye', cicekci: 'Çiçekçi', bar: 'Bar', aktar: 'Aktar',
  veteriner: 'Veteriner', foto: 'Fotoğrafçı', hali: 'Halıcı', pazar: 'Pazar', gelinlik: 'Gelinlik', zuccaciye: 'Züccaciye', internetkafe: 'İnternet kafe', ofis: 'Büro', isitme: 'İşitme cihazı', turizm: 'Seyahat', kargo: 'Kargo', sigorta: 'Sigorta',
  emlak: 'Emlakçı', cami: 'Cami', okul: 'Okul', resmi: 'Resmî daire', otogar: 'Otogar', park: 'Park', hastane: 'Hastane', kultur: 'Kültür', stadyum: 'Stadyum', anit: 'Anıt',
};
const known = new WeakMap<WorldData, Entry[]>();
const middle = (p: number[]) => {
  let [x, z] = [0, 0];
  for (let i = 0; i < p.length; i += 2) (x += p[i]!), (z += p[i + 1]!);
  return { x: (x * 2) / p.length, z: (z * 2) / p.length };
};
function entries(d: WorldData): Entry[] {
  let list = known.get(d);
  if (list) return list;
  list = [];
  const taken = new Set<string>();
  const add = (name: string, sub: string, x: number, z: number, rank: number, once = name) => {
    const k = fold(name);
    if (!k || taken.has(`${sub}|${once}`)) return;
    taken.add(`${sub}|${once}`);
    list!.push({ key: k, name, sub, x, z, rank });
  };
  // The longest piece stands for the street.
  for (const r of [...d.roads].filter((q) => q.name).sort((a, b) => b.p.length - a.p.length)) {
    const i = (r.p.length >> 2) * 2;
    add(r.name!, 'Sokak', r.p[i]!, r.p[i + 1]!, 0);
  }
  for (const a of d.areas) if (a.name) add(a.name, a.kind === 'park' ? 'Park' : a.kind === 'plaza' ? 'Meydan' : 'Yer', middle(a.p).x, middle(a.p).z, 0);
  for (const p of d.places) add(p.name, CATS[p.cat] ?? 'Yer', p.x, p.z, 1 - p.conf * 0.5, `${p.name}${Math.round(p.x / 30)}|${Math.round(p.z / 30)}`);
  for (const b of d.buildings) if (b.name && !list.some((e) => e.name === b.name)) add(b.name, 'Bina', middle(b.p).x, middle(b.p).z, 0.5);
  known.set(d, list);
  return list;
}
/** Every word has to occur; beginnings count more than middles. */
export function search(d: WorldData, text: string, most = 8): Found[] {
  const q = fold(text);
  if (q.length < 2) return [];
  const words = q.split(' ');
  const out: { e: Entry; s: number }[] = [];
  for (const e of entries(d)) {
    if (!words.every((w) => e.key.includes(w))) continue;
    const s = e.key === q ? 0 : e.key.startsWith(q) ? 1 : ` ${e.key}`.includes(` ${words[0]}`) ? 2 : 3;
    out.push({ e, s: s + e.rank * 0.5 + e.key.length * 0.004 });
  }
  return out.sort((a, b) => a.s - b.s).slice(0, most).map(({ e: { name, sub, x, z } }) => ({ name, sub, x, z }));
}
