import { DurableObject } from 'cloudflare:workers';
import { kartlar, sicakYerler, yalnizYer, type Kart } from '../shared/gruplar';
import { NOTE_KINDS, NOTE_STATES, type Note, type NoteDraft, type NoteKind, type NoteState } from '../shared/protocol';
import type { Gruplar, Kayit, NotOzeti } from '../shared/yonetim';
import type { Env } from './index';
import { LOCAL, setting } from './ag';
import { HOUR, Sinir } from './sinir';
import { streetKey } from './sokakadi';

/** Notes that are kept; every one stands for all who said the same. 1500 were full after two days (30 December 2026). */
const MOST = 10_000;
/** In an hour: one visitor, one address (schools and mobile networks are one), and everybody together. */
const VISITOR = 10;
const ADDRESS = 60;
const ALL = 600;
/** So often one address counts for the same thing. */
const SAME = 3;
/** Sentences kept with one note. */
const TEXTS = 5;
/** Two spots without a building are the same place up to here, in metres. */
const NEAR = 12;
const DAY = 24 * HOUR;
/** A deleted note can be brought back for this long. */
const UNDO_MS = 60_000;
/** Until then the last writers of a note can be shut out: only as keyed digests, never shown to anybody. */
const WRITERS_MS = 7 * DAY;
/** How long somebody is shut out: his browser tab, and his address, behind which others may be, for a shorter time. */
const SHUT = { visitor: 30 * DAY, address: DAY };
const NOTE = 'not:';

/** As it lies in the storage. `sil`: deleted, gone for good at this time. `kim`: digests of the last writers' visitor and address. */
interface Row { n: Note; sil: number; kim: [visitor: string, address: string, at: number][] }

/** What was ever written, and what of it has been corrected and has left the book since. The rest is counted from the notes. */
interface Sayi { gelen: number; eski: number }
export interface Cevap { s: 'ok' | 'cok'; gelen: number; duzelen: number }
/** `bos`: only cards on which nobody says what should be there, or none of them. `acik`: quarters whose cards are wanted; without it the first one. */
export interface GrupIstek { durum?: NoteState; bos?: boolean; /** Without removals and names of streets: they have lists of their own, and must not be swept along when a whole quarter is marked. */ sade?: boolean; ara?: string; sirala?: 'kisi' | 'yeni' | 'eski'; acik?: string[]; adet?: number }
export interface Suzgec { durum?: NoteState; konu?: NoteKind; /** Words in the place, the street or the sentences. */ ara?: string; sirala?: 'kisi' | 'yeni' | 'eski'; bas?: number; adet?: number }

const fold = (s: string) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
/** Telephone numbers and addresses that somebody wrote down after all are not kept. */
const scrub = (s: string) => s.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[e-posta]').replace(/\+?\d(?:[\s().\/-]*\d){6,}/g, '[numara]');
/** Removals that nobody has looked at come first, then new notes, accepted ones, done ones; among them what most people said. */
const rank = (n: Note) => (n.h === 'yeni' ? (n.k === 'kaldir' ? 3 : 2) : n.h === 'kabul' ? 1 : 0);
const ORDER = { kisi: (a: Note, b: Note) => rank(b) - rank(a) || b.n - a.n || b.u - a.u, yeni: (a: Note, b: Note) => b.u - a.u, eski: (a: Note, b: Note) => a.u - b.u };
/** When the book is full: what is accepted waits for the next release and is as safe as a removal. */
const worth = (n: Note) => (n.h === 'bitti' ? 0 : n.h === 'kabul' || n.k === 'kaldir' ? 2 : 1);
/** Builds are named after the time they were made. */
const stamp = (ms: number) => new Date(ms).toISOString().replace(/\D/g, '').slice(0, 14);

/**
 * The one book for "Burası böyle değil". Anybody writes into it through `ekle`; everything else is for the owner: worker/index.ts
 * and worker/admin.ts call it only after they have checked who asks. No answer tells anything about the writer of a note.
 */
export class Defter extends DurableObject<Env> {
  private readonly rows = new Map<string, Row>();
  private sinir = new Sinir([], '');
  /** Digests that are shut out, and until when. */
  private shut = new Map<string, number>();
  /** Sent twice because the answer got lost: still one note. */
  private readonly had = new Set<string>();
  private sayi: Sayi = { gelen: 0, eski: 0 };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      for (const r of (await ctx.storage.list<Row>({ prefix: NOTE })).values()) this.rows.set(r.n.id, r);
      const k = await ctx.storage.get<unknown>(['sinir', 'engel', 'sayi']);
      this.sinir = new Sinir(k.get('sinir') as [string, number][] | undefined, env.ROOM_CODE ?? '');
      this.shut = new Map(k.get('engel') as [string, number][] | undefined);
      // Books from before the count: what is in them is what has come.
      const n = k.get('sayi') as Sayi | undefined;
      this.sayi = n ?? { gelen: this.kac(() => true), eski: 0 };
      if (!n && this.rows.size) void ctx.storage.put('sayi', this.sayi);
    });
  }

  /** From anybody, already checked for its form. 'cok': too many in this hour, or shut out. The numbers are for the thanks. */
  async ekle(d: NoteDraft, ver: string, visitor: string, net: string): Promise<Cevap> {
    const s = await this.yaz(d, ver, visitor, net);
    return { s, gelen: this.sayi.gelen, duzelen: this.sayi.eski + this.kac((n) => n.h === 'bitti') };
  }
  private kac(which: (n: Note) => boolean): number {
    let k = 0;
    for (const r of this.rows.values()) if (which(r.n)) k += r.n.n;
    return k;
  }
  private async yaz(d: NoteDraft, ver: string, visitor: string, net: string): Promise<'ok' | 'cok'> {
    if (this.rows.has(d.id) || this.had.has(d.id)) return 'ok';
    const [who, from] = await Promise.all([this.sinir.mark(`kisi:${visitor}`), this.sinir.mark(`ev:${net}`)]);
    const now = Date.now();
    if ([who, from].some((k) => (this.shut.get(k) ?? 0) > now)) return 'cok';
    this.sinir.prune();
    const k = net === LOCAL ? 20 : 1;
    if (this.sinir.count(who) >= VISITOR || this.sinir.count(from) >= ADDRESS * k || this.sinir.count('hepsi') >= ALL) return 'cok';
    if (this.had.size > 1000) this.had.clear();
    this.had.add(d.id);
    const x = scrub(d.x);
    const old = this.like(d);
    const about = (key: string) => `${key}|${old?.n.id ?? d.id}`;
    const counts = !this.sinir.count(about(who)) && this.sinir.count(about(from)) < SAME * k;
    this.sinir.add(who, from, 'hepsi', about(who), about(from));
    if (old) {
      const { n } = old;
      if (counts) n.n++;
      n.u = now;
      if (x && !n.x.includes(x)) n.x = [...n.x, x].slice(-TEXTS);
      // Seen in a town that was built after it was done: it is still wrong.
      if (n.h === 'bitti' && ver > stamp(n.ht)) (n.h = 'yeni'), (n.ht = 0);
      if (ver > n.ver) n.ver = ver;
      old.kim = [...old.kim, [who, from, now] as Row['kim'][number]].slice(-TEXTS);
      this.keep(old);
    } else {
      const { x: _, ...rest } = d;
      this.makeRoom();
      const row: Row = { n: { ...rest, n: 1, c: now, u: now, x: x ? [x] : [], ver, h: 'yeni', ht: 0 }, sil: 0, kim: [[who, from, now]] };
      this.rows.set(d.id, row);
      this.keep(row);
    }
    if (!old || counts) void this.ctx.storage.put('sayi', (this.sayi = { ...this.sayi, gelen: this.sayi.gelen + 1 }));
    void this.ctx.storage.put('sinir', this.sinir.kept);
    await this.wake(now + HOUR);
    return 'ok';
  }

  // ---------------------------------------------------------------- for the owner

  liste(s: Suzgec = {}): { notlar: Kayit[]; toplam: number } {
    const words = (s.ara ?? '').split(/\s+/).map(fold).filter(Boolean);
    const all = this.all().filter(({ n }) => {
      if ((s.durum && n.h !== s.durum) || (s.konu && n.k !== s.konu)) return false;
      const text = fold([n.s, n.ad, n.now?.name, n.now?.signs, n.b, n.y, ...n.x].join(' '));
      return words.every((w) => text.includes(w));
    });
    all.sort((a, b) => (ORDER[s.sirala ?? 'kisi'] ?? ORDER.kisi)(a.n, b.n));
    const from = Math.max(0, s.bas ?? 0);
    return { notlar: all.slice(from, from + Math.min(MOST, Math.max(1, s.adet ?? 100))).map(show), toplam: all.length };
  }
  /** By quarter, and what is about the same thing on one card. The ones in work and the busiest first. */
  gruplu(s: GrupIstek = {}): Gruplar {
    const words = (s.ara ?? '').split(/\s+/).map(fold).filter(Boolean);
    const sort = ORDER[s.sirala ?? 'kisi'] ?? ORDER.kisi;
    const cards = this.kartlar(s.durum).filter((k) => {
      if ((s.bos !== undefined && k.bos !== s.bos) || (s.sade && (k.notlar[0]!.k === 'kaldir' || k.notlar[0]!.k === 'sokak'))) return false;
      const text = words.length ? fold([k.mahalle, ...k.notlar.flatMap((n) => [n.s, n.ad, n.now?.name, n.now?.signs, n.b, n.y, ...n.x])].join(' ')) : '';
      return words.every((w) => text.includes(w));
    });
    // A card stands where its most important note would; how many people it speaks for counts more than one of its notes.
    const face = (k: Kart): Note => ({ ...k.notlar.reduce((a, b) => (sort(b, a) < 0 ? b : a)), n: k.kisi });
    const faces = new Map(cards.map((k) => [k, face(k)]));
    cards.sort((a, b) => sort(faces.get(a)!, faces.get(b)!));
    const by = new Map<string, typeof cards>();
    for (const k of cards) by.set(k.mahalle, [...(by.get(k.mahalle) ?? []), k]);
    const kisi = (list: typeof cards) => list.reduce((n, k) => n + k.kisi, 0);
    const groups = [...by].sort((a, b) => kisi(b[1]) - kisi(a[1]) || a[0].localeCompare(b[0], 'tr'));
    const open = new Set(s.acik ?? groups.slice(0, 1).map(([name]) => name));
    const adet = Math.min(MOST, Math.max(1, s.adet ?? 50));
    return {
      gruplar: groups.map(([ad, list]) => ({ ad, kart: list.length, kisi: kisi(list), ids: list.flatMap((k) => k.notlar.map((n) => n.id)), ...(open.has(ad) ? { kartlar: list.slice(0, adet).map((k) => ({ ...k, notlar: k.notlar.map((n) => show(this.rows.get(n.id)!)) })) } : {}) })),
      sicak: sicakYerler(cards), kart: cards.length, not: cards.reduce((n, k) => n + k.notlar.length, 0),
    };
  }
  private kartlar(h?: NoteState): Kart[] {
    // Whoever wrote twice about the same thing is one person, as long as his digest is still there.
    const twice = (notes: readonly Note[]) => {
      const each = notes.map((n) => new Set(this.rows.get(n.id)!.kim.map((w) => w[0])));
      return each.reduce((n, w) => n + w.size, 0) - new Set(each.flatMap((w) => [...w])).size;
    };
    return kartlar(this.all().filter((r) => !h || r.n.h === h).map((r) => r.n), twice);
  }
  ozet(): NotOzeti {
    const zero = <K extends string>(keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<K, number>;
    const o: NotOzeti = { durum: zero(NOTE_STATES), yeni: zero(NOTE_KINDS), bos: this.kartlar('yeni').reduce((n, k) => n + (k.bos ? k.notlar.length : 0), 0), engelli: [...this.shut.values()].filter((t) => t > Date.now()).length };
    for (const { n } of this.all()) {
      o.durum[n.h]++;
      if (n.h === 'yeni') o.yeni[n.k]++;
    }
    return o;
  }
  /** Accepted, done, or new again. Answers with everything that has changed: a street has one name, so accepting another one takes back the first. */
  isaretle(ids: string[], h: NoteState): Kayit[] {
    const out = new Map<string, Row>();
    for (const id of ids) {
      const r = this.rows.get(id);
      if (!r || r.sil || r.n.h === h) continue;
      if (h === 'kabul' && r.n.k === 'sokak') for (const o of this.all()) if (o !== r && o.n.k === 'sokak' && o.n.y === r.n.y && o.n.h === 'kabul') out.set(o.n.id, this.set(o, 'yeni'));
      out.set(id, this.set(r, h));
    }
    return [...out.values()].map(show);
  }
  /** Can be brought back until the time that is answered; then it is gone for good. */
  async sil(ids: string[]): Promise<{ silinen: string[]; geri: number }> {
    const until = Date.now() + UNDO_MS;
    const gone: string[] = [];
    for (const id of ids) {
      const r = this.rows.get(id);
      if (!r || r.sil) continue;
      r.sil = until;
      this.keep(r);
      gone.push(id);
    }
    if (gone.length) await this.wake(until);
    return { silinen: gone, geri: until };
  }
  geriAl(ids: string[]): Kayit[] {
    const back: Kayit[] = [];
    for (const id of ids) {
      const r = this.rows.get(id);
      if (!r?.sil || r.sil <= Date.now()) continue;
      r.sil = 0;
      this.keep(r);
      back.push(show(r));
    }
    return back;
  }
  /** Accepts for every street without an accepted name the one that most people wrote, if at least `least` did and no other has as many. */
  adlariKabulEt(least: number): Kayit[] {
    const streets = new Map<string, Row[]>();
    for (const r of this.all()) if (r.n.k === 'sokak') streets.set(r.n.y!, [...(streets.get(r.n.y!) ?? []), r]);
    const take: string[] = [];
    for (const list of streets.values()) {
      if (list.some((r) => r.n.h !== 'yeni')) continue;
      const [a, b] = list.sort((p, q) => q.n.n - p.n.n);
      if (a!.n.n >= Math.max(1, least) && a!.n.n > (b?.n.n ?? 0)) take.push(a!.n.id);
    }
    return this.isaretle(take, 'kabul');
  }
  /** Whoever wrote last under this note writes nothing more for a while. False if that is no longer known. */
  engelle(id: string): boolean {
    const last = this.rows.get(id)?.kim.at(-1);
    if (!last) return false;
    const now = Date.now();
    this.shut.set(last[0], now + SHUT.visitor);
    this.shut.set(last[1], now + SHUT.address);
    void this.ctx.storage.put('engel', [...this.shut]);
    return true;
  }
  engelleriKaldir(): void {
    this.shut.clear();
    void this.ctx.storage.delete('engel');
  }

  /** Clears away what has had its time: deleted notes, digests of writers, those shut out. */
  override async alarm(): Promise<void> {
    const now = Date.now();
    this.sinir.prune();
    if (this.sinir.kept.length) void this.ctx.storage.put('sinir', this.sinir.kept);
    else void this.ctx.storage.delete('sinir');
    let next = this.sinir.kept.length ? now + HOUR : Infinity;
    for (const [id, r] of this.rows) {
      if (r.sil && r.sil <= now) {
        this.drop(id);
        continue;
      }
      const kim = r.kim.filter((w) => w[2] > now - WRITERS_MS);
      if (kim.length !== r.kim.length) (r.kim = kim), this.keep(r);
      if (r.sil) next = Math.min(next, r.sil);
      else if (kim.length) next = Math.min(next, kim[0]![2] + WRITERS_MS);
    }
    for (const [k, until] of this.shut) if (until <= now) this.shut.delete(k);
    if (this.shut.size) void this.ctx.storage.put('engel', [...this.shut]);
    else void this.ctx.storage.delete('engel');
    for (const until of this.shut.values()) next = Math.min(next, until);
    if (next < Infinity) await this.ctx.storage.setAlarm(Math.max(next, now + 1000));
  }

  private async wake(at: number): Promise<void> {
    const set = await this.ctx.storage.getAlarm();
    if (set === null || set > at) await this.ctx.storage.setAlarm(at);
  }
  /** Without the deleted ones, also if they still wait for their last moment. */
  private all(): Row[] {
    return [...this.rows.values()].filter((r) => !r.sil);
  }
  private set(r: Row, h: NoteState): Row {
    r.n.h = h;
    r.n.ht = h === 'yeni' ? 0 : Date.now();
    this.keep(r);
    return r;
  }
  private keep(r: Row): void {
    void this.ctx.storage.put(NOTE + r.n.id, r);
  }
  private drop(id: string): void {
    const r = this.rows.get(id);
    // Corrected stays corrected, also when the book has no room for it any more.
    if (r?.n.h === 'bitti') void this.ctx.storage.put('sayi', (this.sayi = { ...this.sayi, eski: this.sayi.eski + r.n.n }));
    if (this.rows.delete(id)) void this.ctx.storage.delete(NOTE + id);
  }
  /** Has somebody said this before? The same building and shop, the same spot, or the same name for the same street. */
  private like(d: NoteDraft): Row | undefined {
    return this.all().find(({ n }) => {
      if (n.k !== d.k || n.b !== d.b) return false;
      if (d.k === 'sokak') return n.y === d.y && streetKey(n.ad!) === streetKey(d.ad!);
      return d.b ? fold(n.s) === fold(d.s) : Math.hypot(n.at[0] - d.at[0], n.at[2] - d.at[2]) < NEAR;
    });
  }
  /** The least important goes: done, said by few, long ago. */
  private makeRoom(): void {
    while (this.rows.size >= setting(this.env.NOTLAR, MOST)) {
      const list = [...this.rows.values()].sort((a, b) => Number(!!a.sil) - Number(!!b.sil) || worth(b.n) - worth(a.n) || b.n.n - a.n.n || b.n.u - a.n.u);
      this.drop(list.at(-1)!.n.id);
    }
  }
}
const show = (r: Row): Kayit => ({ ...r.n, engellenebilir: r.kim.length > 0, ...(yalnizYer(r.n) ? { bos: true } : {}) });
