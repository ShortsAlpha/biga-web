/**
 * What the game tells about a visit: at most two small messages, without anything that would tell one visitor from another. Both
 * sides use the same lists; the page chooses from them, the worker refuses everything that is not in them.
 */
import { BUILD, KINDS, type Kind } from './protocol';

export const CIHAZLAR = ['telefon', 'bilgisayar'] as const;
export const TARAYICILAR = ['instagram', 'facebook', 'tiktok', 'whatsapp', 'uygulama', 'safari', 'chrome', 'firefox', 'edge', 'samsung', 'opera', 'diger'] as const;
export const KALITELER = ['dusuk', 'orta', 'yuksek', 'telefon-1', 'telefon-2', 'telefon-3', 'telefon-0'] as const;
/** Upper ends of the steps; the last step has none. Seconds of loading, seconds in the town, pictures a second. */
export const YUKLEME = [5, 10, 20, 40] as const;
export const SURE = [60, 180, 600, 1800] as const;
export const KARE = [15, 25, 35, 50] as const;
/** Phones: what is there by then. The sign of the start page, the map and the ground, the houses, the street one may walk in. */
export const ADIM = ['tabela', 'veri', 'evler', 'sokak'] as const;
export type Adim = (typeof ADIM)[number];
export type Cihaz = (typeof CIHAZLAR)[number];
export type Tarayici = (typeof TARAYICILAR)[number];
export type Kalite = (typeof KALITELER)[number];

/** 0 for everything below the first end, and so on. */
export const basamak = (v: number, ends: readonly number[]): number => {
  const i = ends.findIndex((e) => v < e);
  return i < 0 ? ends.length : i;
};

/** `a`, only from phones: for each ADIM the step of YUKLEME in which it was reached, -1 if it was not. */
interface Ortak { v: string; c: Cihaz; b: Tarayici }
/** The town is there. `y`: step of the loading time. */
export interface Geldi extends Ortak { t: 'geldi'; y: number; k: Kalite; a?: number[] }
/** The page is left. `h`: the town was there, and `geldi` was sent; otherwise he left while it was loading. */
export interface Gitti extends Ortak {
  t: 'gitti';
  a?: number[];
  h: boolean;
  /** Steps of the time in the town and of the pictures a second; -1: not known. */
  s: number;
  f: number;
  /** Names that were searched on the start screen and found, words that were not, streets one was in for a while. */
  ara: string[];
  yok: string[];
  yer: string[];
  arac: Kind[];
  foto: number;
  hata: string[];
}
export type Ziyaret = Geldi | Gitti;

export const EN_COK = { ara: 5, yok: 5, yer: 5, arac: 8, hata: 3, foto: 20 } as const;
export const ILETI_MAX = 4096;
const AD_MAX = 40;
const HATA_MAX = 140;

// Control characters, invisible ones and those that turn the direction of writing.
const GIZLI = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cn}\u115f\u1160\u2800\u3164\uffa0]/gu;
const duz = (v: string) => v.normalize('NFC').replace(GIZLI, ' ').replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/gu, ' ').trim();
const kisa = (s: string, max: number) => [...s].slice(0, max).join('').trim();

/** A name from the map; '' if it cannot be one or might be about a person: more than four digits, an e-mail or web address. */
export function temizAd(v: unknown): string {
  if (typeof v !== 'string' || v.length > 200) return '';
  const s = duz(v);
  if (/@|:\/\/|www\./i.test(s) || s.replace(/\P{Nd}/gu, '').length > 4 || !/\p{L}.*[\p{L}\p{N}]|\p{N}.*[\p{L}\p{N}]/u.test(s)) return '';
  return kisa(s, AD_MAX);
}
/** Something typed: as above, and the same however it was written. */
export const temizArama = (v: unknown): string => {
  const s = temizAd(v).toLocaleLowerCase('tr');
  return [...s].length < 3 ? '' : s;
};
/** The text of an error without addresses and long numbers, so that the same error is the same text for everybody. */
export function temizHata(v: unknown): string {
  if (typeof v !== 'string') return '';
  const s = duz(v.slice(0, 1000))
    .replace(/(?:https?|blob|file|data|[a-z-]+-extension):\S+/gi, (u) => /([\w-]+)\.(?:m?js|ts|bin|json|webp)\b/.exec(u)?.[0].replace(/-[\w-]{8}(?=\.)/, '') ?? '[adres]')
    .replace(/[\w.+-]+@[\w.-]+/g, '[e-posta]').replace(/\d{5,}/g, '#');
  return kisa(s, HATA_MAX);
}

const isStep = (v: unknown, ends: readonly number[], least = 0): v is number => Number.isInteger(v) && (v as number) >= least && (v as number) <= ends.length;
const names = (v: unknown, most: number, clean: (x: unknown) => string): string[] | null => {
  if (!Array.isArray(v) || v.length > most) return null;
  return [...new Set(v.map(clean))].filter(Boolean);
};

/** Exactly the known fields, or null if anything is nonsense. */
export function ziyaretOku(raw: string): Ziyaret | null {
  if (raw.length > ILETI_MAX) return null;
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null || Array.isArray(m)) return null;
  if (typeof m.v !== 'string' || !BUILD.test(m.v) || !CIHAZLAR.includes(m.c as Cihaz) || !TARAYICILAR.includes(m.b as Tarayici)) return null;
  const o: Ortak = { v: m.v, c: m.c as Cihaz, b: m.b as Tarayici };
  const { a } = m;
  if (a !== undefined && !(o.c === 'telefon' && Array.isArray(a) && a.length === ADIM.length && a.every((x) => isStep(x, YUKLEME, -1)))) return null;
  const steps = a ? { a: a as number[] } : {};
  if (m.t === 'geldi') return isStep(m.y, YUKLEME) && KALITELER.includes(m.k as Kalite) ? { t: 'geldi', ...o, y: m.y, k: m.k as Kalite, ...steps } : null;
  if (m.t !== 'gitti' || typeof m.h !== 'boolean') return null;
  if (!isStep(m.s, SURE, -1) || !isStep(m.f, KARE, -1) || !Number.isInteger(m.foto) || (m.foto as number) < 0 || (m.foto as number) > EN_COK.foto) return null;
  const ara = names(m.ara, EN_COK.ara, temizAd);
  const yok = names(m.yok, EN_COK.yok, temizArama);
  const yer = names(m.yer, EN_COK.yer, temizAd);
  const hata = names(m.hata, EN_COK.hata, temizHata);
  if (!ara || !yok || !yer || !hata || !Array.isArray(m.arac) || m.arac.length > EN_COK.arac || !m.arac.every((k) => KINDS.includes(k as Kind))) return null;
  // Whoever was never in the town has not done anything there.
  if (!m.h && (m.s !== -1 || m.f !== -1 || m.foto || yer.length || m.arac.length)) return null;
  return { t: 'gitti', ...o, ...(m.h ? {} : steps), h: m.h, s: m.s, f: m.f, ara, yok, yer, arac: [...new Set(m.arac as Kind[])], foto: m.foto as number, hata };
}
