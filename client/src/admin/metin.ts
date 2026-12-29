import type { Kind, NoteKind } from '@shared/protocol';
import { ADIM, KARE, SURE, YUKLEME, type Adim } from '@shared/olcum';
import type { Sicak } from '@shared/gruplar';
import type { Kayit, Satir } from '@shared/yonetim';
import { SPECS } from '../game/specs';

/** Everything the owner's page says about numbers and notes. Only text comes out of here, never HTML. */
export const sayi = (n: number) => n.toLocaleString('tr-TR');
export const yuzde = (n: number, all: number) => (all ? `%${Math.round((n / all) * 100)}` : '');
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
/** Biga keeps UTC+3 all year, wherever the owner's phone thinks it is. */
const yerel = (ms: number) => new Date(ms + 3 * 3_600_000).toISOString();
const gunu = (iso: string) => `${Number(iso.slice(8, 10))} ${AYLAR[Number(iso.slice(5, 7)) - 1]}`;
/** "bugün 14:05", "dün 09:30", "3 Aralık 21:10". */
export function zaman(ms: number, now: number): string {
  const [a, today, yesterday] = [yerel(ms), yerel(now), yerel(now - 86_400_000)];
  const day = a.slice(0, 10) === today.slice(0, 10) ? 'bugün' : a.slice(0, 10) === yesterday.slice(0, 10) ? 'dün' : gunu(a);
  return `${day} ${a.slice(11, 16)}`;
}
/** A build is named after the time it was made, in UTC. */
export function surum(v: string): string {
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/.exec(v);
  const ms = m ? Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!, +m[6]!) : NaN;
  if (Number.isNaN(ms)) return v === 'diger' ? 'Bilinmeyen sürüm' : v;
  const s = yerel(ms);
  return `${gunu(s)} ${s.slice(11, 16)}`;
}
export const gunEtiketi = (ad: string) => (/^\d{4}-/.test(ad) ? gunu(ad) : ad);

const adim = (ends: readonly number[], unit: string, scale = 1) => [`${ends[0]! / scale} ${unit} altı`, ...ends.slice(1).map((e, i) => `${ends[i]! / scale}-${e / scale} ${unit}`), `${ends.at(-1)! / scale} ${unit} üstü`];
const ADLAR: Record<string, Record<string, string>> = {
  c: { telefon: 'Telefon', bilgisayar: 'Bilgisayar' },
  b: { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', whatsapp: 'WhatsApp', uygulama: 'Başka uygulama içi', safari: 'Safari', chrome: 'Chrome', firefox: 'Firefox', edge: 'Edge', samsung: 'Samsung', opera: 'Opera', diger: 'Diğer' },
  k: { dusuk: 'Düşük', orta: 'Orta', yuksek: 'Yüksek', 'telefon-1': 'Telefon, zayıf', 'telefon-2': 'Telefon, orta', 'telefon-3': 'Telefon, iyi', 'telefon-0': 'Telefon, en hafif' },
};
const ADIMLAR: Record<string, string[]> = { y: adim(YUKLEME, 'sn'), s: adim(SURE, 'dk', 60), f: adim(KARE, 'kare') };
/** The rows of one kind of number with their names; steps in their own order and complete, the rest by size. */
export function satirlar(kind: string, list: readonly Satir[] = []): Satir[] {
  const steps = ADIMLAR[kind];
  if (steps) return list.length ? steps.map((ad, i) => ({ ad, n: list.find((r) => r.ad === String(i))?.n ?? 0 })) : [];
  return list.map(({ ad, n }) => ({ ad: kind === 'v' ? surum(ad) : kind === 'arac' ? (SPECS[ad as Kind]?.label ?? ad) : (ADLAR[kind]?.[ad] ?? ad), n }));
}

const ADIM_ADI: Record<Adim, string> = { tabela: 'Tabela göründü', veri: 'Harita ve zemin geldi', evler: 'Evler kuruldu', sokak: 'Sokağa girilebiliyor' };
/** `gelen`: phones that saw this step; `cikan`: those who left while they waited for it; `en`: nowhere did more people leave. */
export interface AcilisAdimi { ad: string; gelen: number; cikan: number; bekleme: string; en: boolean }
export interface Acilis { telefon: number; varan: number; cikan: number; adimlar: AcilisAdimi[] }
/** How phones come into the town, step by step. Null as long as none has told it. */
export function acilis(n: Record<string, readonly Satir[]>): Acilis | null {
  const count = (list: readonly Satir[] = []) => list.reduce((s, r) => s + r.n, 0);
  const last = (ad: string) => n.kaldi?.find((r) => r.ad === ad)?.n ?? 0;
  // Times come only from those who arrived; each of them has seen every step.
  const varan = Math.max(...ADIM.map((a) => count(n[`adim-${a}`])));
  const cikan = count(n.kaldi);
  const telefon = varan + cikan;
  if (!telefon) return null;
  let here = telefon;
  const adimlar = ADIM.map((a, i) => {
    // Whoever saw the step before as his last one gave up waiting for this one.
    const left = i ? last(ADIM[i - 1]!) + (i === ADIM.length - 1 ? last(a) : 0) : last('hic');
    here -= left;
    return { ad: ADIM_ADI[a], gelen: here, cikan: left, bekleme: bekleme(n[`adim-${a}`]), en: false };
  });
  const most = Math.max(...adimlar.map((a) => a.cikan));
  const worst = adimlar.find((a) => a.cikan === most);
  if (most && worst) worst.en = true;
  return { telefon, varan, cikan, adimlar };
}
/** Of steps one only knows between which seconds the middle one lies; the slow ones are named apart. */
function bekleme(list: readonly Satir[] = []): string {
  const of = YUKLEME.map((_, i) => i).concat(YUKLEME.length).map((i) => list.find((r) => r.ad === String(i))?.n ?? 0);
  const all = of.reduce((a, b) => a + b, 0);
  if (!all) return '';
  let sum = 0;
  const middle = of.findIndex((v) => (sum += v) * 2 >= all);
  const end = YUKLEME.at(-1)!;
  if (middle === YUKLEME.length) return `Yarıdan çoğu ${end} saniyeden uzun bekledi`;
  const slow = of.at(-1)!;
  return `Yarısı ${YUKLEME[middle]} saniye dolmadan gördü${slow ? `, ${end} saniyeden uzun bekleyen ${yuzde(slow, all)}` : ''}`;
}

export const KONULAR: Record<NoteKind, string> = {
  kaldir: 'İşletme benim, kaldırılsın', tabela: 'Tabelası yanlış', gorunus: 'Rengi ya da katı yanlış', baska: 'Burada başka yer var', kapandi: 'Kapandı', yol: 'Yol yanlış', sokak: 'Sokağın adı', diger: 'Başka bir şey',
};
const YONLER = ['Kuzey', 'Kuzeydoğu', 'Doğu', 'Güneydoğu', 'Güney', 'Güneybatı', 'Batı', 'Kuzeybatı'];
/** The side of the building he stood in front of: he looked the other way. '' if it is not about a building. */
export const cephe = (n: Pick<Kayit, 'b' | 'e' | 'p'>): string => (n.b && n.e >= 0 ? `${YONLER[(Math.round((((-n.p[3] * 180) / Math.PI + 720) % 360) / 45) + 4) % 8]} cephesi` : '');
/** What the note is about, in one line. */
export function yer(n: Pick<Kayit, 'k' | 's' | 'ad' | 'now' | 'b'>): string {
  if (n.k === 'sokak') return n.s || 'Adı olmayan sokak';
  return n.s || n.now?.name || (n.b ? 'Adsız bina' : 'Sokakta bir yer');
}
export const simdiki = (n: Pick<Kayit, 'k' | 'now'>): string => (n.k === 'gorunus' && n.now ? `Oyunda ${n.now.f} kat, duvar ${n.now.wc || 'bilinmiyor'}` : n.k === 'tabela' && n.now?.signs ? `Oyundaki tabela: ${n.now.signs}` : '');
const git = (x: number, z: number, yaw: number) => `/#yer=${x.toFixed(1)},${z.toFixed(1)},${yaw.toFixed(2)}`;
/** Opens the game where the writer stood, looking where he looked. */
export const oyunda = (n: Pick<Kayit, 'p'>): string => git(n.p[0], n.p[2], n.p[3]);
export const oradaBak = (s: Pick<Sicak, 'x' | 'z' | 'yaw'>): string => git(s.x, s.z, s.yaw);

export interface Sokak { y: string; simdi: string; adlar: Kayit[]; oy: number }
/** Proposed names by street, the street most people wrote about first. */
export function sokaklar(list: readonly Kayit[]): Sokak[] {
  const m = new Map<string, Sokak>();
  for (const n of list) {
    if (n.k !== 'sokak' || !n.y) continue;
    const s = m.get(n.y) ?? { y: n.y, simdi: n.s, adlar: [], oy: 0 };
    s.adlar.push(n);
    s.oy += n.n;
    m.set(n.y, s);
  }
  for (const s of m.values()) s.adlar.sort((a, b) => b.n - a.n || b.u - a.u);
  return [...m.values()].sort((a, b) => b.oy - a.oy);
}
/** As the server does it: enough votes, and more than any other name of that street. */
export const kabulEdilir = (list: readonly Sokak[], least: number): number => list.filter(({ adlar: [a, b] }) => a!.n >= least && a!.n > (b?.n ?? 0)).length;
