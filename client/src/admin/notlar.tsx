import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { NoteKind, NoteState } from '@shared/protocol';
import type { Kayit, NotOzeti } from '@shared/yonetim';
import * as api from './api';
import { neden } from './api';
import { KONULAR, cephe, kabulEdilir, oyunda, sayi, simdiki, sokaklar, yer, zaman } from './metin';

type Sekme = 'kaldir' | 'yeni' | 'sokak' | 'kabul' | 'bitti';
const SEKMELER: [Sekme, string, (o: NotOzeti) => number][] = [
  ['kaldir', 'Kaldırılsın diyenler', (o) => o.yeni.kaldir], ['yeni', 'Yeni', (o) => o.durum.yeni], ['sokak', 'Sokak adları', (o) => o.yeni.sokak], ['kabul', 'Düzelecek', (o) => o.durum.kabul], ['bitti', 'Bitti', (o) => o.durum.bitti],
];
const ISTEK: Record<Sekme, { durum: NoteState; konu?: NoteKind; adet: number }> = {
  kaldir: { durum: 'yeni', konu: 'kaldir', adet: 50 }, yeni: { durum: 'yeni', adet: 50 }, sokak: { durum: 'yeni', konu: 'sokak', adet: 1500 }, kabul: { durum: 'kabul', adet: 50 }, bitti: { durum: 'bitti', adet: 50 },
};
const BOS: Record<Sekme, string> = { kaldir: 'Kaldırılmak isteyen işletme yok.', yeni: 'Bakılmamış not yok.', sokak: 'Bekleyen sokak adı yok.', kabul: 'Düzelmeyi bekleyen not yok.', bitti: 'Daha biten yok.' };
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
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [geri, setGeri] = useState<Geri | null>(null);
  const [said, setSaid] = useState('');
  const asked = useRef(0);
  const load = useCallback(async (more: Kayit[] = []) => {
    const me = ++asked.current;
    try {
      const r = await api.notlar({ ...ISTEK[tab], ara, sirala, bas: more.length });
      if (me !== asked.current) return;
      setList([...more, ...r.notlar.filter((n) => !more.some((m) => m.id === n.id))]);
      setToplam(r.toplam);
      setProblem('');
    } catch (e) {
      if (me === asked.current) setProblem(neden(e));
    }
  }, [tab, ara, sirala]);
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
    setTab(t);
  };
  const props = { yap, busy };
  return (
    <>
      <div class="sekmeler" role="group" aria-label="Notlar">
        {SEKMELER.map(([t, name, n]) => <button key={t} type="button" class={t === 'kaldir' && n(ozet) ? 'acil' : ''} aria-pressed={tab === t} onClick={() => open(t)}>{name}<b class="kac">{sayi(n(ozet))}</b></button>)}
      </div>
      <div class="suz">
        <input type="search" value={ara} placeholder="Yer ya da söz ara" aria-label="Notlarda ara" maxLength={60} onInput={(e) => setAra(e.currentTarget.value)} />
        <select value={sirala} aria-label="Sıralama" onChange={(e) => setSirala(e.currentTarget.value)}>
          <option value="kisi">Önce çok kişinin yazdığı</option><option value="yeni">Önce en yeni</option><option value="eski">Önce en eski</option>
        </select>
      </div>
      {problem && <p class="sorun" role="alert">{problem} <button type="button" class="sade" onClick={() => void load()}>Yeniden dene</button></p>}
      {!list ? !problem && <p class="bos-soz" role="status">Yükleniyor</p> : !list.length ? <p class="bos-soz">{ara ? 'Bu sözle not yok.' : BOS[tab]}</p> : tab === 'sokak' ? <Sokaklar list={list} {...props} /> : (
        <ul class="notlar">{list.map((n) => <Not key={n.id} n={n} {...props} />)}</ul>
      )}
      {list && list.length < toplam && <button type="button" class="genis" disabled={busy} onClick={() => void load(list)}>{sayi(toplam - list.length)} not daha</button>}
      {ozet.engelli > 0 && <p class="kucuk">Not yazması engellenen: {sayi(ozet.engelli)}. <button type="button" class="sade" disabled={busy} onClick={() => void yap(async () => (await api.engelleriKaldir(), 'Bütün engeller kalktı.'))}>Engelleri kaldır</button></p>}
      <div class="geri" role="status">
        {geri ? <p>{geri.text}<button type="button" disabled={busy} onClick={() => void yap(async () => (await geri.undo(), 'Geri alındı.'))}>Geri al</button></p> : said && <p>{said}<button type="button" onClick={() => setSaid('')}>Tamam</button></p>}
      </div>
    </>
  );
}

const DEDI: Record<NoteState, string> = { yeni: 'Yeniler arasına döndü.', kabul: 'Kabul edildi, düzelecek.', bitti: 'Bitti.' };
/** Every change can be taken back: the notes return to where they were, also a street's name that had to make room. */
async function tasi(list: Kayit[], h: NoteState, text = DEDI[h]): Promise<Geri> {
  const { degisen } = await api.isaretle(list.map((n) => n.id), h);
  const before = new Map(list.map((n) => [n.id, n.h]));
  const back = degisen.filter((n) => !before.has(n.id)).map((n) => n.id);
  return {
    text, until: Date.now() + 60_000,
    undo: async () => {
      for (const s of ['yeni', 'kabul', 'bitti'] as const) {
        const ids = degisen.filter((n) => before.get(n.id) === s).map((n) => n.id);
        if (ids.length) await api.isaretle(ids, s);
      }
      if (back.length) await api.isaretle(back, 'kabul');
    },
  };
}
async function at(list: Kayit[]): Promise<Geri> {
  const ids = list.map((n) => n.id);
  const { geri } = await api.sil(ids);
  // A little less than the server waits, so that the button never promises too much.
  return { text: ids.length > 1 ? `${ids.length} not silindi.` : 'Not silindi.', until: geri - 3000, undo: () => api.geriAl(ids) };
}

function Not({ n, yap, busy }: { n: Kayit; yap: Yap; busy: boolean }) {
  const now = Date.now();
  const more = [cephe(n), simdiki(n)].filter(Boolean).join('. ');
  return (
    <li class={n.k === 'kaldir' ? 'kaldir' : ''}>
      <h3><bdi>{n.k === 'sokak' ? n.ad : yer(n)}</bdi></h3>
      <p class="konu">{KONULAR[n.k]}{n.k === 'sokak' && <> (oyunda: <bdi>{yer(n)}</bdi>)</>}</p>
      {n.x.map((x) => <blockquote key={x}><bdi>{x}</bdi></blockquote>)}
      <p class="kucuk">{sayi(n.n)} kişi yazdı, {n.n > 1 ? `ilki ${zaman(n.c, now)}, sonuncusu ${zaman(n.u, now)}` : zaman(n.u, now)}{more && `. ${more}`}</p>
      <div class="isler">
        <a href={oyunda(n)} target="_blank" rel="noopener">Oyunda göster</a>
        {n.h === 'yeni' && <button type="button" class="asil" disabled={busy} onClick={() => void yap(() => tasi([n], 'kabul'))}>Kabul</button>}
        {n.h !== 'bitti' && <button type="button" disabled={busy} onClick={() => void yap(() => tasi([n], 'bitti'))}>Bitti</button>}
        {n.h !== 'yeni' && <button type="button" disabled={busy} onClick={() => void yap(() => tasi([n], 'yeni'))}>Yeniye al</button>}
        <button type="button" disabled={busy} onClick={() => void yap(() => at([n]))}>Sil</button>
        <Engelle n={n} yap={yap} busy={busy} />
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
                  <button type="button" class="asil" disabled={busy} aria-label={`Kabul: ${a.ad}`} onClick={() => void yap(() => tasi([a], 'kabul', 'Sokak adı kabul edildi.'))}>Kabul</button>
                  <button type="button" disabled={busy} aria-label={`Sil: ${a.ad}`} onClick={() => void yap(() => at([a]))}>Sil</button>
                </li>
              ))}
            </ul>
            <div class="isler">
              <a href={oyunda(s.adlar[0]!)} target="_blank" rel="noopener">Oyunda göster</a>
              {s.adlar.length > 1 && <button type="button" disabled={busy} onClick={() => void yap(() => at(s.adlar))}>Hepsini sil</button>}
              <Engelle n={s.adlar[0]!} yap={yap} busy={busy} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
