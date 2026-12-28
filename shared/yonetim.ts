/** What the owner's page (/admin) gets from the worker. Only types: worker/admin.ts decides who may see it. */
import type { Kart, Sicak } from './gruplar';
import type { Note, NoteKind, NoteState } from './protocol';

export interface Satir { ad: string; n: number }
/** The same error in the same version: how often, when first and last. */
export interface Hata { v: string; x: string; n: number; ilk: number; son: number }
export interface OlcumOzeti {
  /** Visits, those who reached the town, those who left before. */
  ziyaret: number;
  ulasti: number;
  yarida: number;
  /** Visits per hour for one day, otherwise per day. */
  seri: Satir[];
  /** `c` device, `b` browser, `k` quality, `y` loading, `s` time, `f` pictures a second, `v` version, `arac` vehicles. */
  n: Record<string, Satir[]>;
  foto: number;
  /** Searched and found, searched and not found, streets one was in. Only what came more than once. */
  ara: Satir[];
  yok: Satir[];
  yer: Satir[];
  hatalar: Hata[];
}
/** Somebody else who signed in. */
export interface Deneme { e: string; n: number; ilk: number; son: number }
export interface Cevrim { ad: string; uzakta: boolean }
/** A note as the owner sees it. `engellenebilir`: its last writer can still be shut out. */
export type Kayit = Note & { engellenebilir: boolean; /** Says only where, not what. */ bos?: boolean };
/** A quarter; `ids`: all its notes. The cards are only there for the ones that were asked for. */
export interface Grup { ad: string; kart: number; kisi: number; ids: string[]; kartlar?: Kart<Kayit>[] }
export interface Gruplar { gruplar: Grup[]; sicak: Sicak[]; kart: number; not: number }
export interface NotOzeti { durum: Record<NoteState, number>; /** The new ones by kind. */ yeni: Record<NoteKind, number>; /** New ones that say only where; they are not counted on the badge. */ bos: number; engelli: number }
/** `an`: when this was true. `cevrim`: null if the room does not answer. */
export interface Durum { gun: number; olcum: OlcumOzeti; denemeler: Deneme[]; cevrim: Cevrim[] | null; notlar: NotOzeti; an: number }
