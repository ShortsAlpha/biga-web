import '@fontsource-variable/big-shoulders/index.css';
import '@fontsource-variable/overpass/index.css';
import { render, type ComponentChildren } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { Deneme, Durum, OlcumOzeti, Satir } from '@shared/yonetim';
import { durum, gordum, neden } from './api';
import { acilis, gunEtiketi, satirlar, sayi, surum, yuzde, zaman } from './metin';
import { Notlar } from './notlar';

const GUNLER: [number, string][] = [[1, 'Bugün'], [7, '7 gün'], [30, '30 gün']];

export function panel(root: HTMLElement, first: Durum, leave: () => void): void {
  render(<Panel first={first} leave={leave} />, root);
}

function Panel({ first, leave }: { first: Durum; leave: () => void }) {
  const [d, setD] = useState(first);
  const [gun, setGun] = useState(first.gun);
  const [tab, setTab] = useState<'sayilar' | 'notlar'>('sayilar');
  const [problem, setProblem] = useState('');
  const asked = useRef(0);
  const load = useCallback(async (days: number) => {
    const me = ++asked.current;
    try {
      const next = await durum(days);
      // Another period may have been asked for meanwhile.
      if (me === asked.current) (setD(next), setProblem(''));
    } catch (e) {
      if (me === asked.current) setProblem(neden(e));
    }
  }, []);
  const again = useCallback(() => load(gun), [load, gun]);
  useEffect(() => {
    const look = () => void (document.hidden || again());
    if (gun !== d.gun) look();
    const t = setInterval(look, 60_000);
    document.addEventListener('visibilitychange', look);
    return () => (clearInterval(t), document.removeEventListener('visibilitychange', look));
  }, [again]);
  // Notes that say only where can wait.
  const fresh = d.notlar.durum.yeni - d.notlar.bos;
  return (
    <>
      <header>
        <h1>Biga</h1>
        <nav aria-label="Bölümler">
          <button type="button" aria-current={tab === 'sayilar' ? 'page' : undefined} onClick={() => setTab('sayilar')}>Sayılar</button>
          <button type="button" aria-current={tab === 'notlar' ? 'page' : undefined} onClick={() => setTab('notlar')}>Notlar{fresh > 0 && <b class="kac">{sayi(fresh)}</b>}</button>
        </nav>
        <button type="button" class="sade" onClick={leave}>Çık</button>
      </header>
      <main>
        {d.denemeler.length > 0 && <Uyari list={d.denemeler} now={d.an} seen={again} />}
        {problem && <p class="sorun" role="alert">{problem} Aşağıdakiler {zaman(d.an, Date.now())} itibarıyla. <button type="button" class="sade" onClick={() => void again()}>Yeniden dene</button></p>}
        {tab === 'notlar' ? <Notlar ozet={d.notlar} changed={again} /> : (
          <>
            <div class="secim" role="group" aria-label="Süre">
              {GUNLER.map(([g, name]) => <button key={g} type="button" aria-pressed={gun === g} onClick={() => setGun(g)}>{name}</button>)}
            </div>
            <Sayilar o={d.olcum} d={d} busy={gun !== d.gun} />
          </>
        )}
      </main>
    </>
  );
}

/** Somebody else signed in. Stays until he says that he has seen it. */
function Uyari({ list, now, seen }: { list: Deneme[]; now: number; seen: () => Promise<void> }) {
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const shown = all ? list : list.slice(0, 3);
  const ok = async () => {
    setBusy(true);
    setProblem('');
    try {
      await gordum(list[0]!.son);
      await seen();
    } catch (e) {
      setProblem(neden(e));
    }
    setBusy(false);
  };
  return (
    <section class="uyari" role="alert">
      <h2>Senden başka biri girmeye çalıştı</h2>
      <ul>{shown.map((a) => <li key={a.e}><bdi>{a.e}</bdi><span>{zaman(a.son, now)}{a.n > 1 && `, ${sayi(a.n)} kez`}</span></li>)}</ul>
      {list.length > shown.length && <button type="button" class="sade" onClick={() => setAll(true)}>{sayi(list.length - shown.length)} kişi daha göster</button>}
      <p>Hiçbir şey göremediler, oturumları kapatıldı.</p>
      <button type="button" class="asil" disabled={busy} onClick={() => void ok()}>Gördüm</button>
      {problem && <p class="sorun">{problem}</p>}
    </section>
  );
}

function Sayilar({ o, d, busy }: { o: OlcumOzeti; d: Durum; busy: boolean }) {
  const rows = (k: string) => satirlar(k, o.n[k]);
  return (
    <div class={busy ? 'bekliyor' : ''} aria-busy={busy}>
      <dl class="levha">
        <Buyuk ad="Ziyaret" n={sayi(o.ziyaret)} />
        <Buyuk ad="Şehre ulaştı" n={sayi(o.ulasti)} alt={yuzde(o.ulasti, o.ziyaret)} />
        <Buyuk ad="Yüklenirken çıktı" n={sayi(o.yarida)} alt={yuzde(o.yarida, o.ziyaret)} />
        <Buyuk ad="Çevrimiçi dost" n={d.cevrim ? sayi(d.cevrim.length) : '?'} alt={d.cevrim ? d.cevrim.map((c) => c.ad + (c.uzakta ? ' (uzakta)' : '')).join(', ') : 'Şehir cevap vermedi'} />
      </dl>
      <Seri list={o.seri} />
      {o.ziyaret === 0 && <p class="bos-soz">Bu sürede kimse gelmemiş.</p>}
      <Acilis n={o.n} />
      <div class="kume">
        <Dagilim ad="Ne kadar oynadılar" list={rows('s')} />
        <Dagilim ad="Yüklenme süresi" list={rows('y')} />
        <Dagilim ad="Akıcılık (saniyede)" list={rows('f')} />
        <Dagilim ad="Tarayıcı" list={rows('b')} />
        <Dagilim ad="Cihaz" list={rows('c')} />
        <Dagilim ad="Görüntü ayarı" list={rows('k')} />
        <Dagilim ad="Sürüm" list={rows('v')} />
        <Dagilim ad="Sürülen araçlar" list={rows('arac')} />
      </div>
      <h2>Neyi aradılar</h2>
      <div class="kume">
        <Dagilim ad="Bulunamayanlar" not="Sokak adlarında neyin eksik olduğunu bunlar gösterir." list={o.yok} />
        <Dagilim ad="En çok arananlar" list={o.ara} />
        <Dagilim ad="En çok gezilen sokaklar" list={o.yer} />
      </div>
      <p class="kucuk">Aramalar ve yerler en az iki kez gelince görünür. Çekilen resim: <b>{sayi(o.foto)}</b>.</p>
      <h2>Tarayıcıdaki hatalar</h2>
      {o.hatalar.length ? (
        <ul class="hatalar">
          {o.hatalar.map((h) => <li key={h.v + h.x}><b>{sayi(h.n)}</b><div><code>{h.x}</code><span>Sürüm {surum(h.v)}, son görülme {zaman(h.son, d.an)}</span></div></li>)}
        </ul>
      ) : <p class="bos-soz">Bu sürede hata bildirilmemiş.</p>}
    </div>
  );
}
const Buyuk = ({ ad, n, alt }: { ad: string; n: string; alt?: ComponentChildren }) => <div><dt>{ad}</dt><dd>{n}{alt && <small>{alt}</small>}</dd></div>;

/** Where phones wait on their way into the town, and where people lose their patience. */
function Acilis({ n }: { n: OlcumOzeti['n'] }) {
  const a = acilis(n);
  return (
    <section class="acilis">
      <h2>Telefonda açılış</h2>
      {a ? (
        <>
          <p>{sayi(a.telefon)} telefondan <b>{sayi(a.varan)}</b> tanesi sokağa vardı ({yuzde(a.varan, a.telefon)}), <b>{sayi(a.cikan)}</b> tanesi beklerken çıktı ({yuzde(a.cikan, a.telefon)}).</p>
          <ol>
            {a.adimlar.map((s) => (
              <li key={s.ad} class={s.en ? 'en' : ''}>
                <h3>{s.ad}</h3>
                <b>{sayi(s.gelen)}</b>
                <i aria-hidden="true"><i style={{ width: `${(s.gelen / a.telefon) * 100}%` }} /></i>
                <p>{s.cikan ? <strong>Bunu beklerken {sayi(s.cikan)} kişi çıktı ({yuzde(s.cikan, a.telefon)}){s.en && ', en çok burada'}.</strong> : 'Bunu beklerken çıkan yok.'}{s.bekleme && ` ${s.bekleme}.`}</p>
              </li>
            ))}
          </ol>
        </>
      ) : <p class="bos-soz">Bu süre için henüz sayı yok.</p>}
      <p class="kucuk">Bunu yalnız yeni sürümü açan telefonlar gönderir; toplam, yukarıdaki ziyaretlerden az olabilir.{a && ' Bekleme süreleri sokağa varanlarındır.'}</p>
    </section>
  );
}

/** Visits by the hour or by the day. */
function Seri({ list }: { list: Satir[] }) {
  const most = Math.max(1, ...list.map((r) => r.n));
  if (!list.some((r) => r.n)) return null;
  return (
    <figure class="seri">
      <figcaption>Ziyaretler, en çok {sayi(most)}</figcaption>
      <ol style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}>
        {list.map((r) => <li key={r.ad} title={`${gunEtiketi(r.ad)}: ${sayi(r.n)}`}><i style={{ height: `${(r.n / most) * 100}%` }} /><span class="gizli">{gunEtiketi(r.ad)}: {sayi(r.n)}</span></li>)}
      </ol>
      <p aria-hidden="true"><span>{gunEtiketi(list[0]!.ad)}</span><span>{gunEtiketi(list.at(-1)!.ad)}</span></p>
    </figure>
  );
}
/** Names with their numbers; the longer ones are opened on demand. */
function Dagilim({ ad, list, not }: { ad: string; list: Satir[]; not?: string }) {
  const [all, setAll] = useState(false);
  const sum = list.reduce((s, r) => s + r.n, 0);
  const most = Math.max(1, ...list.map((r) => r.n));
  const shown = all ? list : list.slice(0, 8);
  return (
    <section class="dagilim">
      <h3>{ad}</h3>
      {not && <p class="kucuk">{not}</p>}
      {sum ? <table><tbody>{shown.map((r) => <tr key={r.ad}><th scope="row"><i style={{ width: `${(r.n / most) * 100}%` }} /><span>{r.ad}</span></th><td>{sayi(r.n)}</td></tr>)}</tbody></table> : <p class="bos-soz">Henüz yok.</p>}
      {list.length > shown.length && <button type="button" class="sade" onClick={() => setAll(true)}>{sayi(list.length - shown.length)} tane daha</button>}
    </section>
  );
}
