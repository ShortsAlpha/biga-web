import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Kart as Kart_ } from '@shared/gruplar';
import type { NoteState } from '@shared/protocol';
import type { Gruplar, Kayit, NotOzeti } from '@shared/yonetim';
import * as api from './api';
import { neden } from './api';
import { KONULAR, cephe, kabulEdilir, oradaBak, oyunda, sayi, simdiki, sokaklar, yer, zaman } from './metin';

type Kart = Kart_<Kayit>;
type Sekme = 'kaldir' | 'yeni' | 'bos' | 'sokak' | 'kabul' | 'bitti';
const SEKMELER: [Sekme, string, (o: NotOzeti) => number][] = [
  ['kaldir', 'Kaldırılsın diyenler', (o) => o.yeni.kaldir], ['yeni', 'Yeni', (o) => o.durum.yeni - o.bos - o.yeni.kaldir - o.yeni.sokak], ['bos', 'Yalnız yer', (o) => o.bos], ['sokak', 'Sokak adları', (o) => o.yeni.sokak], ['kabul', 'Düzelecek', (o) => o.durum.kabul], ['bitti', 'Bitti', (o) => o.durum.bitti],
];
/** The two short lists as they are; everything else by quarter and card. */
const DUZ = { kaldir: { durum: 'yeni', konu: 'kaldir', adet: 50 }, sokak: { durum: 'yeni', konu: 'sokak', adet: 1500 } } as const;
const GRUPLU = { yeni: { durum: 'yeni', bos: false, sade: true }, bos: { durum: 'yeni', bos: true }, kabul: { durum: 'kabul' }, bitti: { durum: 'bitti' } } as const;
const duz = (t: Sekme): t is keyof typeof DUZ => t in DUZ;
const BOS: Record<Sekme, string> = { kaldir: 'Kaldırılmak isteyen işletme yok.', yeni: 'Bakılmamış not yok.', bos: 'Yalnız yer bildiren not yok.', sokak: 'Bekleyen sokak adı yok.', kabul: 'Düzelmeyi bekleyen not yok.', bitti: 'Daha biten yok.' };
const SAYFA = 50;
/** What was done last, and how to take it back; `until`: as long as the server can. */
interface Geri { text: string; undo: () => Promise<unknown>; until: number }
type Yap = (work: () => Promise<Geri | string>) => Promise<void>;

/** The notes from "Burası böyle değil". Words of visitors are only ever text here. */
export function Notlar({ ozet, changed }: { ozet: NotOzeti; changed: () => Promise<void> }) {
  const [tab, setTab] = useState<Sekme>(() => (ozet.yeni.kaldir ? 'kaldir' : 'yeni'));
  const [ara, setAra] = useState('');
  const [sirala, setSirala] = useState('kisi');
  const [list, setList] = useState<Kayit[] | null>(null);
  const [toplam, setToplam] = useState(0);
  const [grup, setGrup] = useState<Gruplar | null>(null);
  /** Quarters that are open; null as long as he has not touched any, then the server opens the busiest. */
  const [acik, setAcik] = useState<string[] | null>(null);
  const [adet, setAdet] = useState(SAYFA);
  const [secili, setSecili] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [geri, setGeri] = useState<Geri | null>(null);
  const [said, setSaid] = useState('');
  const asked = useRef(0);
  const load = useCallback(async (more: Kayit[] = []) => {
    const me = ++asked.current;
    try {
      if (duz(tab)) {
        const r = await api.notlar({ ...DUZ[tab], ara, sirala, bas: more.length });
        if (me !== asked.current) return;
        setList([...more, ...r.notlar.filter((n) => !more.some((m) => m.id === n.id))]);
        setToplam(r.toplam);
      } else {
        const r = await api.gruplar({ ...GRUPLU[tab], ara, sirala, adet, acik });
        if (me !== asked.current) return;
        setGrup(r);
        // What has gone somewhere else, or does not match the search, is not marked behind his back.
        const here = new Set(r.gruplar.flatMap((g) => g.ids));
        setSecili((old) => (([...old].every((id) => here.has(id)) ? old : new Set([...old].filter((id) => here.has(id))))));
      }
      setProblem('');
    } catch (e) {
      if (me === asked.current) setProblem(neden(e));
    }
  }, [tab, ara, sirala, acik, adet]);
  useEffect(() => {
    const t = setTimeout(() => void load(), ara ? 300 : 0);
    return () => clearTimeout(t);
  }, [load]);
  useEffect(() => {
    if (!geri) return;
    const t = setTimeout(() => setGeri(null), Math.max(0, geri.until - Date.now()));
    return () => clearTimeout(t);
  }, [geri]);
  const yap: Yap = async (work) => {
    setBusy(true);
    setSaid('');
    try {
      const r = await work();
      if (typeof r === 'string') (setSaid(r), setGeri(null));
      else setGeri(r);
      setProblem('');
      await Promise.all([load(), changed()]);
    } catch (e) {
      setProblem(neden(e));
    }
    setBusy(false);
  };
  const open = (t: Sekme) => {
    if (t === tab) return;
    setList(null);
    setGrup(null);
    setAcik(null);
    setAdet(SAYFA);
    setSecili(new Set());
    setTab(t);
  };
  const sec = (ids: string[], on: boolean) => setSecili((old) => {
    const next = new Set(old);
    for (const id of ids) on ? next.add(id) : next.delete(id);
    return next;
  });
  const props = { yap, busy };
  const none = <p class="bos-soz">{ara ? 'Bu sözle not yok.' : BOS[tab]}</p>;
  return (
    <>
      <div class="sekmeler" role="group" aria-label="Notlar">
        {SEKMELER.map(([t, name, n]) => <button key={t} type="button" class={t === 'kaldir' && n(ozet) ? 'acil' : ''} aria-pressed={tab === t} onClick={() => open(t)}>{name}<b class="kac">{sayi(n(ozet))}</b></button>)}
      </div>
      <div class="suz">
        <input type="search" value={ara} placeholder="Yer, mahalle ya da söz ara" aria-label="Notlarda ara" maxLength={60} onInput={(e) => setAra(e.currentTarget.value)} />
        <select value={sirala} aria-label="Sıralama" onChange={(e) => setSirala(e.currentTarget.value)}>
          <option value="kisi">Önce çok kişinin yazdığı</option><option value="yeni">Önce en yeni</option><option value="eski">Önce en eski</option>
        </select>
      </div>
      {problem && <p class="sorun" role="alert">{problem} <button type="button" class="sade" onClick={() => void load()}>Yeniden dene</button></p>}
      {duz(tab) ? !list ? !problem && <p class="bos-soz" role="status">Yükleniyor</p> : !list.length ? none : tab === 'sokak' ? <Sokaklar list={list} {...props} /> : (
        <ul class="notlar">{list.map((n) => <KartKutusu key={n.id} k={{ notlar: [n], kisi: n.n, bos: false, mahalle: '' }} {...props} />)}</ul>
      ) : !grup ? !problem && <p class="bos-soz" role="status">Yükleniyor</p> : !grup.kart ? none : (
        <>
          {tab === 'bos' && <p class="kucuk aciklama">Bunlar yalnız nerede bir yanlış olduğunu söylüyor, ne olması gerektiğini değil. Bir yer çok geçiyorsa gidip bakmaya değer.</p>}
          {grup.sicak.length > 1 && (
            <details class="sicak">
              <summary>En çok not gelen yerler</summary>
              <ol>
                {grup.sicak.map((s) => <li key={`${s.x},${s.z}`}><a href={oradaBak(s)} target="_blank" rel="noopener"><bdi>{s.ad || 'Adsız yer'}</bdi></a><span>{s.mahalle}</span><b>{sayi(s.kisi)} kişi</b></li>)}
              </ol>
            </details>
          )}
          {grup.gruplar.map((g) => {
            const some = g.ids.filter((id) => secili.has(id)).length;
            const toggle = () => {
              const now = grup.gruplar.filter((q) => q.kartlar).map((q) => q.ad);
              setAcik(g.kartlar ? now.filter((a) => a !== g.ad) : [...now, g.ad]);
            };
            return (
              <section class="mahalle" key={g.ad}>
                <h2>
                  <button type="button" aria-expanded={!!g.kartlar} onClick={toggle}>{g.ad}<b class="kac">{sayi(g.kart)}</b></button>
                </h2>
                {g.kartlar && (
                  <>
                    <Kutu on={some === g.ids.length} half={some > 0 && some < g.ids.length} change={(on) => sec(g.ids, on)}>{g.ids.length > 1 ? `Hepsini seç (${sayi(g.ids.length)} not)` : 'Seç'}</Kutu>
                    <ul class="notlar">
                      {g.kartlar.map((k) => <KartKutusu key={k.notlar[0]!.id} k={k} {...props} secili={k.notlar.every((n) => secili.has(n.id))} sec={(on) => sec(k.notlar.map((n) => n.id), on)} />)}
                    </ul>
                    {g.kartlar.length < g.kart && <button type="button" class="genis" disabled={busy} onClick={() => setAdet(adet + SAYFA)}>{sayi(g.kart - g.kartlar.length)} kart daha</button>}
                  </>
                )}
              </section>
            );
          })}
        </>
      )}
      {duz(tab) && list && list.length < toplam && <button type="button" class="genis" disabled={busy} onClick={() => void load(list)}>{sayi(toplam - list.length)} not daha</button>}
      {ozet.engelli > 0 && <p class="kucuk">Not yazması engellenen: {sayi(ozet.engelli)}. <button type="button" class="sade" disabled={busy} onClick={() => void yap(async () => (await api.engelleriKaldir(), 'Bütün engeller kalktı.'))}>Engelleri kaldır</button></p>}
      <div class="geri">
        {secili.size > 0 && !duz(tab) && (
          <div class="secilenler" role="group" aria-label="Seçilenler">
            <b>{sayi(secili.size)} not seçili</b>
            <Isler ids={[...secili]} h={GRUPLU[tab].durum} yap={async (work) => (await yap(work), setSecili(new Set()))} busy={busy} />
            <button type="button" class="sade" onClick={() => setSecili(new Set())}>Bırak</button>
          </div>
        )}
        <div role="status">
          {geri ? <p>{geri.text}<button type="button" disabled={busy} onClick={() => void yap(async () => (await geri.undo(), 'Geri alındı.'))}>Geri al</button></p> : said && <p>{said}<button type="button" onClick={() => setSaid('')}>Tamam</button></p>}
        </div>
      </div>
    </>
  );
}

/** A box one can hit with a thumb. */
function Kutu({ on, half = false, change, children }: { on: boolean; half?: boolean; change: (on: boolean) => void; children: ComponentChildren }) {
  return <label class="kutu"><input type="checkbox" checked={on} indeterminate={half} onChange={(e) => change(e.currentTarget.checked)} />{children}</label>;
}

const DEDI: Record<NoteState, string> = { yeni: 'Yeniler arasına döndü.', kabul: 'Kabul edildi, düzelecek.', bitti: 'Bitti.' };
/** Every change can be taken back: the notes return to where they were (`from`), also a street's name that had to make room. */
async function tasi(ids: string[], from: NoteState, h: NoteState, text = DEDI[h]): Promise<Geri> {
  const { degisen } = await api.isaretle(ids, h);
  const mine = new Set(ids);
  // Of two names for one street only the last stays accepted: what is said here is what has really happened.
  const n = degisen.filter((q) => mine.has(q.id) && q.h === h).length;
  const [moved, room] = [degisen.filter((n) => mine.has(n.id)).map((n) => n.id), degisen.filter((n) => !mine.has(n.id)).map((n) => n.id)];
  return {
    text: ids.length > 1 ? `${sayi(n)} not: ${text}` : text, until: Date.now() + 60_000,
    undo: async () => {
      if (moved.length) await api.isaretle(moved, from);
      if (room.length) await api.isaretle(room, 'kabul');
    },
  };
}
async function at(ids: string[]): Promise<Geri> {
  const { geri } = await api.sil(ids);
  // A little less than the server waits, so that the button never promises too much.
  return { text: ids.length > 1 ? `${sayi(ids.length)} not silindi.` : 'Not silindi.', until: geri - 3000, undo: () => api.geriAl(ids) };
}
function Isler({ ids, h, yap, busy }: { ids: string[]; h: NoteState; yap: Yap; busy: boolean }) {
  return (
    <>
      {h === 'yeni' && <button type="button" class="asil" disabled={busy} onClick={() => void yap(() => tasi(ids, h, 'kabul'))}>Kabul</button>}
      {h !== 'bitti' && <button type="button" disabled={busy} onClick={() => void yap(() => tasi(ids, h, 'bitti'))}>Bitti</button>}
      {h !== 'yeni' && <button type="button" disabled={busy} onClick={() => void yap(() => tasi(ids, h, 'yeni'))}>Yeniye al</button>}
      <button type="button" disabled={busy} onClick={() => void yap(() => at(ids))}>Sil</button>
    </>
  );
}

/** What is about the same thing, on one card: every kind once, below it what people wrote. */
function KartKutusu({ k, yap, busy, secili = false, sec }: { k: Kart; yap: Yap; busy: boolean; secili?: boolean; sec?: (on: boolean) => void }) {
  const now = Date.now();
  const [n] = k.notlar as [Kayit];
  const ids = k.notlar.map((q) => q.id);
  const [ilk, son] = [Math.min(...k.notlar.map((q) => q.c)), Math.max(...k.notlar.map((q) => q.u))];
  const more = [cephe(n), simdiki(n)].filter(Boolean).join('. ');
  const last = k.notlar.reduce((a, b) => (b.u > a.u ? b : a));
  const name = n.k === 'sokak' ? n.ad : yer(n);
  return (
    <li class={`${n.k === 'kaldir' ? 'kaldir' : ''}${secili ? ' secili' : ''}`}>
      {sec && <Kutu on={secili} change={sec}><span class="gizli">Seç: {name}</span></Kutu>}
      <h3><bdi>{name}</bdi></h3>
      {k.notlar.map((q) => (
        <div key={q.id}>
          <p class="konu">{KONULAR[q.k]}{q.k === 'sokak' ? <> (oyunda: <bdi>{yer(q)}</bdi>)</> : yer(q) !== name && <>: <bdi>{yer(q)}</bdi></>}</p>
          {q.x.map((x) => <blockquote key={x}><bdi>{x}</bdi></blockquote>)}
        </div>
      ))}
      <p class="kucuk">{sayi(k.kisi)} kişi{son - ilk > 60_000 ? `, ilki ${zaman(ilk, now)}, sonuncusu ${zaman(son, now)}` : `, ${zaman(son, now)}`}{more && `. ${more}`}</p>
      <div class="isler">
        <a href={oyunda(n)} target="_blank" rel="noopener">Oyunda göster</a>
        <Isler ids={ids} h={n.h} yap={yap} busy={busy} />
        <Engelle n={last} yap={yap} busy={busy} />
      </div>
    </li>
  );
}
/** Asks once more: this one cannot be taken back for a single writer. */
function Engelle({ n, yap, busy }: { n: Kayit; yap: Yap; busy: boolean }) {
  const [sure, setSure] = useState(false);
  if (!n.engellenebilir) return null;
  if (!sure) return <button type="button" class="sade" disabled={busy} onClick={() => setSure(true)}>Yazanı engelle</button>;
  return (
    <span class="emin">
      Son yazan 30 gün not yazamaz, aynı ağdan bir gün kimse yazamaz.
      <button type="button" class="asil" disabled={busy} onClick={() => (setSure(false), void yap(async () => ((await api.engelle(n.id)).tamam ? 'Engellendi.' : 'Kimin yazdığı artık bilinmiyor.')))}>Engelle</button>
      <button type="button" disabled={busy} onClick={() => setSure(false)}>Vazgeç</button>
    </span>
  );
}

/** One block per street, with the votes for every way it was called. */
function Sokaklar({ list, yap, busy }: { list: Kayit[]; yap: Yap; busy: boolean }) {
  const [least, setLeast] = useState(3);
  const all = sokaklar(list);
  const n = kabulEdilir(all, least);
  const now = Date.now();
  return (
    <>
      <div class="toplu">
        <label>En az <input type="number" inputMode="numeric" min={1} max={1000} value={least} onInput={(e) => setLeast(Math.min(1000, Math.max(1, Math.round(Number(e.currentTarget.value)) || 1)))} /> kişinin yazdığı adlar</label>
        <button type="button" class="asil" disabled={busy || !n} onClick={() => void yap(async () => {
          const { degisen } = await api.adlar(least);
          if (!degisen.length) return 'Kabul edilecek ad çıkmadı: bu sokakların zaten kabul edilmiş ya da biten bir adı var.';
          return { text: `${sayi(degisen.length)} sokak adı kabul edildi.`, until: Date.now() + 60_000, undo: () => api.isaretle(degisen.map((d) => d.id), 'yeni') };
        })}>{n ? `${sayi(n)} adı kabul et` : 'Uygun ad yok'}</button>
      </div>
      <ul class="notlar">
        {all.map((s) => (
          <li key={s.y}>
            <h3><bdi>{s.simdi || 'Adı olmayan sokak'}</bdi></h3>
            <p class="konu">{sayi(s.oy)} oy, sonuncusu {zaman(Math.max(...s.adlar.map((a) => a.u)), now)}</p>
            <ul class="oylar">
              {s.adlar.map((a) => (
                <li key={a.id}>
                  <b>{sayi(a.n)}</b><bdi>{a.ad}</bdi>
                  <button type="button" class="asil" disabled={busy} aria-label={`Kabul: ${a.ad}`} onClick={() => void yap(() => tasi([a.id], a.h, 'kabul', 'Sokak adı kabul edildi.'))}>Kabul</button>
                  <button type="button" disabled={busy} aria-label={`Sil: ${a.ad}`} onClick={() => void yap(() => at([a.id]))}>Sil</button>
                </li>
              ))}
            </ul>
            <div class="isler">
              <a href={oyunda(s.adlar[0]!)} target="_blank" rel="noopener">Oyunda göster</a>
              {s.adlar.length > 1 && <button type="button" disabled={busy} onClick={() => void yap(() => at(s.adlar.map((a) => a.id)))}>Hepsini sil</button>}
              <Engelle n={s.adlar[0]!} yap={yap} busy={busy} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
