import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteDraft, NoteKind, NoteState } from '@shared/protocol';
import type { Gruplar, Kayit } from '@shared/yonetim';

/** The owner's side of the book, with a clock that can be turned. The way into it is tested against the real worker in server/not.test.ts. */
vi.mock('cloudflare:workers', () => ({ DurableObject: class { constructor(readonly ctx: unknown, readonly env: unknown) {} } }));
/** The types of worker/defter.ts belong to Cloudflare's world, not to this one. */
interface Defter {
  ekle(d: NoteDraft, ver: string, visitor: string, net: string): Promise<{ s: 'ok' | 'cok'; gelen: number; duzelen: number }>;
  gruplu(s?: { durum?: NoteState; bos?: boolean; sade?: boolean; ara?: string; sirala?: 'kisi' | 'yeni' | 'eski'; acik?: string[]; adet?: number }): Gruplar;
  liste(s?: { durum?: NoteState; konu?: NoteKind; ara?: string; sirala?: 'kisi' | 'yeni' | 'eski'; bas?: number; adet?: number }): { notlar: Kayit[]; toplam: number };
  ozet(): object;
  isaretle(ids: string[], h: NoteState): Kayit[];
  sil(ids: string[]): Promise<{ silinen: string[]; geri: number }>;
  geriAl(ids: string[]): Kayit[];
  adlariKabulEt(least: number): Kayit[];
  engelle(id: string): boolean;
  engelleriKaldir(): void;
  alarm(): Promise<void>;
}
const HOUR = 3_600_000;
let kept: Map<string, unknown>;
let alarm: number | null;
async function open(NOTLAR?: string): Promise<Defter> {
  const file = '../worker/defter';
  const { Defter: Book } = (await import(/* @vite-ignore */ file)) as { Defter: new (ctx: unknown, env: unknown) => Defter };
  let ready: Promise<unknown> = Promise.resolve();
  const storage = {
    get: (keys: string[]) => Promise.resolve(new Map(keys.filter((k) => kept.has(k)).map((k) => [k, structuredClone(kept.get(k))]))),
    list: ({ prefix }: { prefix: string }) => Promise.resolve(new Map([...kept].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)]))),
    put: (k: string, v: unknown) => Promise.resolve(void kept.set(k, structuredClone(v))),
    delete: (k: string) => Promise.resolve(kept.delete(k)),
    getAlarm: () => Promise.resolve(alarm),
    setAlarm: (at: number) => Promise.resolve(void (alarm = at)),
  };
  const book = new Book({ storage, blockConcurrencyWhile: (f: () => Promise<unknown>) => (ready = f()) }, { ROOM_CODE: 'x', ...(NOTLAR ? { NOTLAR } : {}) });
  await ready;
  return book;
}
/** Lets time pass; the alarm rings when it is due, in an object that has slept meanwhile. */
async function later(ms: number, book: Defter): Promise<Defter> {
  const end = Date.now() + ms;
  while (alarm !== null && alarm <= end) {
    vi.setSystemTime(alarm);
    alarm = null;
    book = await open();
    await book.alarm();
  }
  vi.setSystemTime(end);
  return book;
}
let n = 0;
const note = (extra: Partial<NoteDraft> = {}): NoteDraft => ({ id: `not${String(n++).padStart(8, '0')}`, b: `w${n}`, k: 'gorunus', at: [0, 0, 0], p: [0, 0, 0, 0, 0], e: 0, t: 0, s: '', x: '', now: null, ...extra });
const street = (y: string, ad: string) => note({ b: '', k: 'sokak', y, ad });
/** From `many` different people. */
const say = async (book: Defter, d: NoteDraft, many = 1, ver = '20261228120000') => {
  for (let i = 0; i < many; i++) expect((await book.ekle({ ...d, id: i ? note().id : d.id }, ver, `kisi-${n++}`, `ev-${n}`)).s).toBe('ok');
  return d.id;
};
beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 28, 18), toFake: ['Date'] });
  kept = new Map();
  alarm = null;
});
afterEach(() => void vi.useRealTimers());

describe('the owner', () => {
  it('finds, sorts and counts', async () => {
    const book = await open();
    const often = await say(book, note({ s: 'Şifa Eczanesi', x: 'Rengi sarı' }), 4);
    vi.advanceTimersByTime(1000);
    const out = await say(book, note({ k: 'kaldir', s: 'Işık Berber' }));
    vi.advanceTimersByTime(1000);
    const last = await say(book, street('w900', 'Gül Sokak'), 2);
    const ids = (s?: Parameters<Defter['liste']>[0]) => book.liste(s).notlar.map((x) => x.id);
    expect(ids()).toEqual([out, often, last]);
    expect(ids({ sirala: 'yeni' })).toEqual([last, out, often]);
    expect(ids({ sirala: 'eski', bas: 1, adet: 1 })).toEqual([out]);
    for (const [ara, hit] of [['ISIK', out], ['sifa ecz', often], ['sari', often], ['gul', last], ['w900', last]] as const) expect([ara, ids({ ara })]).toEqual([ara, [hit]]);
    expect(ids({ ara: 'yok böyle' })).toEqual([]);
    expect(ids({ konu: 'sokak' })).toEqual([last]);
    book.isaretle([often], 'kabul');
    book.isaretle([out], 'bitti');
    expect(ids({ durum: 'kabul' })).toEqual([often]);
    expect(ids()).toEqual([last, often, out]);
    expect(book.ozet()).toMatchObject({ durum: { yeni: 1, kabul: 1, bitti: 1 }, yeni: { sokak: 1, kaldir: 0 }, engelli: 0 });
    expect(JSON.stringify([book.liste(), book.ozet()])).not.toMatch(/kisi-|ev-|kim|"sil"/);
  });

  it('can take a deletion back for a minute, then it is gone for good', async () => {
    let book = await open();
    const [a, b] = [await say(book, note()), await say(book, note())];
    const { silinen, geri } = await book.sil([a, b, 'yokboyle01']);
    expect(silinen).toEqual([a, b]);
    expect(geri - Date.now()).toBe(60_000);
    expect(book.liste().toplam).toBe(0);
    book = await later(30_000, book);
    // Also after the object has slept.
    book = await open();
    expect(book.geriAl([a]).map((x) => x.id)).toEqual([a]);
    book = await later(40_000, book);
    expect(book.geriAl([b])).toEqual([]);
    expect(book.liste().notlar.map((x) => x.id)).toEqual([a]);
    expect([...kept.keys()].some((k) => k.includes(b))).toBe(false);
  });

  it('accepts the names that enough people agree on, all at once', async () => {
    const book = await open();
    const sure = await say(book, street('w1', 'Gül Sokak'), 5);
    await say(book, street('w1', 'Lale Sokak'), 2);
    await say(book, street('w2', 'Çınar Sokak'), 3);
    await say(book, street('w2', 'Kavak Sokak'), 3);
    await say(book, street('w3', 'Tek Sokak'), 2);
    const other = await say(book, street('w4', 'Eski Ad Sokak'));
    await say(book, street('w4', 'Yeni Ad Sokak'), 6);
    book.isaretle([other], 'kabul');
    expect(book.adlariKabulEt(3).map((x) => x.id)).toEqual([sure]);
    expect(book.adlariKabulEt(3)).toEqual([]);
  });

  it('shuts out who wrote last, his tab for longer than his address, without being told who it was', async () => {
    let book = await open();
    const d = note();
    await say(book, d, 2);
    await book.ekle({ ...d, id: note().id, x: 'Saçma' }, 'dev', 'bozguncu', 'onun-evi');
    expect(book.liste().notlar[0]!.engellenebilir).toBe(true);
    expect(book.engelle(d.id)).toBe(true);
    book = await open();
    expect((await book.ekle(note(), 'dev', 'bozguncu', 'baska-ev')).s).toBe('cok');
    expect((await book.ekle(note(), 'dev', 'komsusu', 'onun-evi')).s).toBe('cok');
    expect((await book.ekle(note(), 'dev', 'baskasi', 'kendi-evi')).s).toBe('ok');
    book = await later(25 * HOUR, book);
    expect((await book.ekle(note(), 'dev', 'komsusu', 'onun-evi')).s).toBe('ok');
    expect((await book.ekle(note(), 'dev', 'bozguncu', 'baska-ev')).s).toBe('cok');
    book.engelleriKaldir();
    expect((await book.ekle(note(), 'dev', 'bozguncu', 'baska-ev')).s).toBe('ok');
  });

  it('hears again of something that is done but still wrong in a newer town', async () => {
    const book = await open();
    const d = note();
    await say(book, d);
    book.isaretle([d.id], 'bitti');
    await say(book, { ...d, id: note().id }, 1, '20261228120000');
    expect(book.liste().notlar[0]!.h).toBe('bitti');
    await say(book, { ...d, id: note().id }, 1, '20270101000000');
    expect(book.liste().notlar[0]).toMatchObject({ h: 'yeni', n: 3 });
  });
});

it('keeps digests of writers for a week, those for the limits for an hour, and then nothing', async () => {
  let book = await open();
  await say(book, note());
  expect(kept.has('sinir')).toBe(true);
  book = await later(2.1 * HOUR, book);
  expect(kept.has('sinir')).toBe(false);
  expect(book.liste().notlar[0]!.engellenebilir).toBe(true);
  book = await later(8 * 24 * HOUR, book);
  expect(book.liste().notlar[0]!.engellenebilir).toBe(false);
  expect(alarm).toBeNull();
  expect(JSON.stringify([...kept.values()])).toContain('"kim":[]');
});

it('a full book lets go of what matters least, never of a removal, of what is accepted or what many said', async () => {
  const book = await open('10');
  const out = await say(book, note({ k: 'kaldir' }));
  const yes = await say(book, note());
  book.isaretle([yes], 'kabul');
  const many = await say(book, note(), 3);
  const done = await say(book, note(), 5);
  book.isaretle([done], 'bitti');
  for (let i = 0; i < 20; i++) (vi.advanceTimersByTime(1000), await say(book, note()));
  const ids = book.liste().notlar.map((x) => x.id);
  expect(ids).toHaveLength(10);
  expect(ids).toEqual(expect.arrayContaining([out, yes, many]));
  expect(ids).not.toContain(done);
});

it('has room for all that a busy week brings, and the owner gets the whole list', async () => {
  let book = await open();
  const first = await say(book, note());
  book.isaretle([first], 'bitti');
  const row = kept.get(`not:${first}`) as { n: Record<string, unknown> };
  for (let i = 0; i < 3000; i++) kept.set(`not:dolu${i}`, { ...structuredClone(row), n: { ...structuredClone(row.n), id: `dolu${i}`, b: `d${i}`, h: 'yeni' } });
  book = await open();
  await say(book, note());
  const { notlar, toplam } = book.liste({ adet: Infinity });
  expect([toplam, notlar.length]).toEqual([3002, 3002]);
  expect(notlar.some((x) => x.id === first)).toBe(true);
});

describe('hundreds of notes', () => {
  const at = (x: number, z: number, more: Partial<NoteDraft> = {}) => note({ b: '', k: 'baska', e: -1, at: [x, 0, z], p: [x, 0, z, 0, 0], ...more });
  it('are read by quarter and card, those without a word apart', async () => {
    const book = await open();
    const said = await say(book, at(-470, -700, { b: 'w5', x: 'Has Ticaret' }), 2);
    const mute = await say(book, at(-470, -700, { b: 'w5', k: 'diger' }));
    const lone = await say(book, at(-400, -690));
    const far = await say(book, at(2046, -1391, { k: 'kapandi', b: 'w6' }));
    const all = book.gruplu({ durum: 'yeni' });
    expect(all.gruplar.map((g) => [g.ad, g.kart, g.kisi, g.ids.length, !!g.kartlar])).toEqual([['Hamdibey', 2, 4, 3, true], ['Şirintepe', 1, 1, 1, false]]);
    expect(all.gruplar[0]!.kartlar![0]).toMatchObject({ kisi: 3, bos: false, notlar: [{ id: said }, { id: mute, bos: true, engellenebilir: true }] });
    expect(all.sicak[0]).toMatchObject({ mahalle: 'Hamdibey', kisi: 3 });
    const ids = (s: Parameters<Defter['gruplu']>[0]) => book.gruplu({ durum: 'yeni', ...s }).gruplar.flatMap((g) => g.ids);
    expect(ids({ bos: true })).toEqual([lone]);
    expect(ids({ bos: false })).toEqual([said, mute, far]);
    expect(ids({ ara: 'has tic' })).toEqual([said, mute]);
    expect(ids({ ara: 'sirintepe' })).toEqual([far]);
    // The badge: what the tab "Yalnız yer" holds is not on it.
    expect(book.ozet()).toMatchObject({ durum: { yeni: 4 }, bos: 1 });
    const open2 = book.gruplu({ durum: 'yeni', acik: ['Şirintepe', 'yok'], adet: 1 });
    expect(open2.gruplar.map((g) => g.kartlar?.length)).toEqual([undefined, 1]);
    book.isaretle(all.gruplar[0]!.ids, 'kabul');
    expect(book.gruplu({ durum: 'yeni' }).not).toBe(1);
    expect(book.gruplu({ durum: 'kabul' }).not).toBe(3);
    expect(JSON.stringify(all)).not.toMatch(/kisi-|ev-|"kim"|"sil"/);
  });
  it('leaves removals and names of streets out when a whole quarter is to be marked', async () => {
    const book = await open();
    const plain = await say(book, at(-470, -700, { x: 'Has Ticaret' }));
    await say(book, at(-470, -700, { k: 'kaldir', b: 'w8' }));
    await say(book, street('w900', 'Gül Sokak'));
    expect(book.gruplu({ durum: 'yeni', sade: true }).gruplar.flatMap((g) => g.ids)).toEqual([plain]);
    expect(book.gruplu({ durum: 'yeni' }).not).toBe(3);
  });
  it('one person with two notes about one building is one person', async () => {
    const book = await open();
    await book.ekle(at(0, 0, { b: 'w7', x: 'Kuaför' }), 'dev', 'ayni', 'ev');
    await book.ekle(at(0, 0, { b: 'w7', k: 'kapandi' }), 'dev', 'ayni', 'ev');
    await say(book, at(0, 0, { b: 'w7', k: 'tabela' }));
    expect(book.gruplu().gruplar[0]!.kartlar![0]).toMatchObject({ kisi: 2, notlar: [{}, {}, {}] });
  });
});

describe('what the thanks can tell', () => {
  it('how many have come and how many are done, also after notes have left the book', async () => {
    let book = await open();
    const [a, b] = [note(), note()];
    await say(book, a, 3);
    await say(book, b);
    const told = async () => (({ gelen, duzelen }) => [gelen, duzelen])(await book.ekle(a, 'dev', 'x', 'y'));
    expect(await told()).toEqual([4, 0]);
    book.isaretle([a.id], 'bitti');
    // Sent again after a lost answer: not one more.
    expect(await told()).toEqual([4, 3]);
    await book.sil([a.id]);
    book = await later(HOUR, book);
    book = await open();
    expect((await book.ekle(note(), 'dev', 'x', 'y')).gelen).toBe(5);
    expect((await book.ekle(note(), 'dev', 'x', 'y')).duzelen).toBe(3);
  });
  it('a book from before the count starts with what is in it', async () => {
    const book = await open();
    await say(book, note(), 2);
    kept.delete('sayi');
    const again = await open();
    expect((await again.ekle(note(), 'dev', 'x', 'y')).gelen).toBe(3);
    expect(kept.get('sayi')).toEqual({ gelen: 3, eski: 0 });
  });
});
