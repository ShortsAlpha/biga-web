import './telefon.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { Window, metres } from '../ui/bits';
import { sendHere } from '../ui/send';
import * as ui from '../ui/state';
import { part } from '../yukle';
import { TEL } from './butce';
import { Parmaklar, YARICAP, type Yer } from './parmak';
import { Im } from './simge';

/** Bir CSS pikseli parmak, kaç piksel fare sayılır: ekranı boydan boya kaydırınca yaklaşık yarım tur. */
const BAKIS = 3.2;
/** Çubuk kenara bundan yakın başlamaz: Safari soldan çekmeyi "geri" sanıyor, topuz da ekranda kalmalı. */
const KENAR = YARICAP + 14, DIREKSIYON = 82;

/** Oyunun üstündeki eller: solda çubuk, sağda bakış, düğmeler. Klavye ya da fare kullanılınca çekilir, dokununca geri gelir. */
export function Dokunmatik({ game }: { game: Game }) {
  const [menu, setMenu] = useState(false);
  const acik = ui.dokunma.value && ui.panel.value === 'yok' && !ui.air.value && !ui.perde.value && !menu;
  useEffect(() => izle(), []);
  if (!ui.dokunma.value) return null;
  return (
    <>
      {acik && <Eller game={game} menu={() => setMenu(true)} />}
      {menu && ui.panel.value === 'yok' && <Menu game={game} close={() => setMenu(false)} />}
    </>
  );
}

/** Son kullanılan el hangisi? */
function izle(): () => void {
  const bas = (e: PointerEvent) => e.pointerType === 'touch' && (ui.dokunma.value = true);
  const fare = (e: PointerEvent) => e.pointerType === 'mouse' && (e.movementX || e.movementY) && (ui.dokunma.value = false);
  // Ekran klavyesi yazı alanına yazar; gerçek klavye oyuna.
  const tus = (e: KeyboardEvent) => /^(Key|Arrow|Space|Shift)/.test(e.code) && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) && (ui.dokunma.value = false);
  addEventListener('pointerdown', bas, true);
  addEventListener('pointermove', fare);
  addEventListener('keydown', tus);
  return () => (removeEventListener('pointerdown', bas, true), removeEventListener('pointermove', fare), removeEventListener('keydown', tus));
}

/** `yer`: basılı tutulan; `tus`: dokununca bir kez; `basili`: basılı durdukça o tuş. */
function Dugme({ yer, tus, basili, sinif, ad, children }: { yer?: Yer; tus?: string; basili?: string; sinif?: string; ad: string; children?: ComponentChildren }) {
  return <button type="button" class={`el ${sinif ?? ''}`} data-yer={yer ?? 'tut'} data-tus={tus} data-basili={basili} aria-label={ad} tabIndex={-1}>{children}<span>{ad}</span></button>;
}

function Eller({ game, menu }: { game: Game; menu: () => void }) {
  const kok = useRef<HTMLDivElement>(null);
  const taban = useRef<HTMLDivElement>(null);
  const topuz = useRef<HTMLElement>(null);
  const ac = useRef(menu);
  ac.current = menu;
  const hal = ui.halim.value;
  const dugmeli = hal === 'surucu' && ui.settings.value.direksiyon === 'dugme';

  useEffect(() => {
    const el = kok.current!;
    const p = new Parmaklar();
    const tutulan = new Map<number, string>();
    const { input } = game;
    /** Dokunulmayan çubuk sol altta durur; yeri stil dosyasındadır. */
    const ciz = () => {
      const c = p.cubuk, t = taban.current, k = topuz.current;
      if (!t || !k) return;
      t.classList.toggle('basili', !!c);
      t.classList.toggle('kosu', !!c?.kos && !p.arac);
      t.style.translate = c ? `${c.x - t.offsetLeft - t.offsetWidth / 2}px ${c.y - t.offsetTop - t.offsetHeight / 2}px` : '';
      k.style.translate = c ? `${c.dx * YARICAP}px ${p.arac ? 0 : c.dy * YARICAP}px` : '';
    };
    const birak = () => {
      p.birak();
      tutulan.clear();
      input.sanal = new Map();
      input.bakiyor = false;
      for (const b of el.querySelectorAll('.basili')) b.classList.remove('basili');
      ciz();
    };
    const isaret = (hedef: Element | null, on: boolean) => hedef?.classList.toggle('basili', on);
    const dugmesi = (e: PointerEvent) => (document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-yer]') ?? null) as HTMLElement | null;

    const bas = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button) return;
      const d = (e.target as Element).closest<HTMLElement>('[data-yer]');
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // Parmak bu arada kalkmış olabilir.
      }
      if (d) {
        if (d.dataset.menu !== undefined) return ac.current();
        if (d.dataset.harita !== undefined) return void (ui.panel.value = 'harita');
        isaret(d, true);
        p.bas(e.pointerId, d.dataset.yer as Yer, e.clientX, e.clientY);
        if (d.dataset.tus) input.tap(d.dataset.tus);
        if (d.dataset.basili) tutulan.set(e.pointerId, d.dataset.basili);
        return;
      }
      const sol = e.clientX < innerWidth * 0.46 && e.clientY > innerHeight * 0.3 && !(p.arac && ui.settings.peek().direksiyon === 'dugme');
      const x = Math.max(p.arac ? DIREKSIYON : KENAR, e.clientX), y = Math.min(innerHeight - KENAR, e.clientY);
      p.bas(e.pointerId, sol ? 'cubuk' : 'bak', sol ? x : e.clientX, sol ? y : e.clientY);
      ciz();
    };
    const git = (e: PointerEvent) => {
      const yer = p.yeri(e.pointerId);
      if (!yer) return;
      p.git(e.pointerId, e.clientX, e.clientY);
      if (yer === 'cubuk') ciz();
      else if (yer === 'gaz' || yer === 'fren' || yer === 'sol' || yer === 'sag') {
        // Parmak kalkmadan gazdan frene, soldan sağa geçer.
        const yeni = dugmesi(e)?.dataset.yer as Yer | undefined;
        const es = yer === 'gaz' || yer === 'fren' ? ['gaz', 'fren'] : ['sol', 'sag'];
        if (yeni && yeni !== yer && es.includes(yeni)) {
          isaret(el.querySelector(`[data-yer=${yer}]`), false);
          isaret(el.querySelector(`[data-yer=${yeni}]`), true);
          p.tasi(e.pointerId, yeni);
        }
      }
    };
    const kalk = (e: PointerEvent) => {
      const yer = p.yeri(e.pointerId);
      p.kalk(e.pointerId);
      const kod = tutulan.get(e.pointerId);
      tutulan.delete(e.pointerId);
      if (yer === 'cubuk') ciz();
      else if (yer === 'tut') for (const b of el.querySelectorAll('[data-yer=tut].basili')) (!kod || (b as HTMLElement).dataset.basili === kod) && b.classList.remove('basili');
      else if (yer && yer !== 'bak' && !p.basili(yer)) isaret(el.querySelector(`[data-yer=${yer}]`), false);
    };
    // Seçme, büyüteç, çift dokunup büyütme ve soldan çekip geri gitme burada başlar; olaylar yine parmak olarak gelir.
    const sus = (e: TouchEvent) => e.cancelable && e.preventDefault();
    // Ses yalnız parmak kalkarken açılabilir; arama gelince ya da ekran kilitlenince de susar.
    const ses = () => !game.sound.awake && game.sound.start();
    const gizli = () => document.hidden && birak();

    game.before = () => {
      p.arac = ui.halim.peek() === 'surucu';
      const t = p.al();
      for (const kod of tutulan.values()) t.guc.set(kod, 1);
      input.sanal = t.guc;
      input.bakiyor = t.bakiyor;
      input.mouseX += t.dx * BAKIS;
      input.mouseY += t.dy * BAKIS * 0.8;
      if (t.yakin) input.wheel += t.yakin / Math.log(1.12);
    };
    el.addEventListener('pointerdown', bas);
    el.addEventListener('pointermove', git);
    for (const n of ['pointerup', 'pointercancel'] as const) el.addEventListener(n, kalk);
    el.addEventListener('touchstart', sus, { passive: false });
    el.addEventListener('touchmove', sus, { passive: false });
    el.addEventListener('touchend', ses);
    addEventListener('blur', birak);
    addEventListener('resize', birak);
    document.addEventListener('visibilitychange', gizli);
    return () => {
      birak();
      game.before = null;
      removeEventListener('blur', birak);
      removeEventListener('resize', birak);
      document.removeEventListener('visibilitychange', gizli);
    };
  }, []);

  /** Oyunun söylediği ipucu ("F  Sedan: bin     G  Yolcu koltuğu") burada düğme olur. */
  const isler = ui.hint.value.split(/\s{4,}/).filter(Boolean).map((t) => {
    const [tus = '', ...ad] = t.split('  ');
    return { tus: `Key${tus}`, ad: ad.join(' ') };
  });
  return (
    <div class="eller" ref={kok} onContextMenu={(e) => e.preventDefault()}>
      <button type="button" class="el harita" data-yer="tut" data-harita aria-label="Harita" onClick={(e) => e.detail === 0 && (ui.panel.value = 'harita')} />
      <button type="button" class="el menu" data-yer="tut" data-menu aria-label="Menü" onClick={(e) => e.detail === 0 && menu()}><Im ad="menu" /></button>
      {!dugmeli && (hal === 'yaya' || hal === 'surucu' || hal === 'oturan') && (
        <div class={`cubuk${hal === 'surucu' ? ' direksiyon' : ''}`} ref={taban} aria-hidden="true"><i ref={topuz as never}>{hal === 'surucu' && <Im ad="direksiyon" />}</i></div>
      )}
      {dugmeli && <div class="yonler"><Dugme yer="sol" ad="Sola"><Im ad="sol" /></Dugme><Dugme yer="sag" ad="Sağa"><Im ad="sag" /></Dugme></div>}
      <div class="isler">
        {isler.map((i) => <Dugme key={i.tus} tus={i.tus} sinif={i.tus === 'KeyF' ? 'is bas' : 'is'} ad={isim(i.ad)} />)}
        {hal === 'surucu' && <Dugme tus="KeyF" sinif="is" ad="İn" />}
      </div>
      {(hal === 'yaya' || hal === 'oturan') && <div class="sagalt"><Dugme tus="Space" sinif="zipla" ad="Zıpla"><Im ad="zipla" /></Dugme></div>}
      {hal === 'surucu' && (
        <div class="pedallar">
          <Dugme basili="KeyH" sinif="kucuk korna" ad="Korna"><Im ad="korna" /></Dugme>
          <Dugme basili="Space" sinif="kucuk" ad="El freni"><Im ad="elfreni" /></Dugme>
          <Dugme yer="fren" sinif="fren" ad="Fren" />
          <Dugme yer="gaz" sinif="gaz" ad="Gaz" />
        </div>
      )}
    </div>
  );
}
/** "Sedan: bin" → "Bin: Sedan"; düğmede önce ne olacağı okunur. */
export function isim(t: string): string {
  const [ne, is] = t.split(': ');
  return is ? `${is.charAt(0).toLocaleUpperCase('tr')}${is.slice(1)}: ${ne}` : t;
}

/** Beş kez dokununca ölçüm penceresi açılır; adresi değiştirmek uygulama içi tarayıcıda zordur. */
function Surum({ game }: { game: Game }) {
  const kez = useRef(0);
  return <p class="quiet surum" onClick={() => ++kez.current >= 5 && ((kez.current = 0), void part(() => import('./olcum')).then((m) => m.pencere(game)))}>Sürüm {__BUILD__}</p>;
}

/** Klavyede tuşu olan, ekranda yer kaplamaması gereken her şey. */
function Menu({ game, close }: { game: Game; close: () => void }) {
  const panel = (p: ui.Panel) => () => (close(), (ui.panel.value = p));
  const tus = (k: string) => () => (close(), game.input.tap(k));
  const tam = document.fullscreenEnabled && !TEL.icinde;
  // Yalnız davetli dostlar birlikte oynar; tek başına gezene sohbet de liste de gösterilmez.
  const kisiler = ui.friend.value ? ui.people.value.filter((k) => !k.me) : [];
  return (
    <Window title="Menü" close={close}>
      <div class="liste">
        <button type="button" onClick={panel('harita')}><Im ad="harita" />Harita</button>
        <button type="button" onClick={panel('foto')}><Im ad="foto" />Fotoğraf</button>
        <button type="button" onClick={() => (void sendHere(game), close())}><Im ad="yol" />Arkadaşına gönder</button>
        <button type="button" onClick={panel('duzelt')}><Im ad="not" />Burası böyle değil</button>
        {ui.friend.value && <button type="button" onClick={panel('sohbet')}><Im ad="soz" />Sohbet</button>}
        <button type="button" onClick={panel('karakter')}><Im ad="kisi" />Karakterin</button>
        <button type="button" onClick={panel('ayar')}><Im ad="ayar" />Ayarlar</button>
        <button type="button" onClick={tus('KeyC')}><Im ad="goz" />Kamerayı değiştir</button>
        <button type="button" onClick={tus('KeyR')}><Im ad="yol" />En yakın yola dön</button>
        {ui.halim.value === 'surucu' && <button type="button" onClick={tus('KeyL')}><Im ad="far" />Farlar</button>}
        {tam && <button type="button" onClick={() => (close(), document.fullscreenElement ? void document.exitFullscreen() : void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}))}><Im ad="tam" />{document.fullscreenElement ? 'Tam ekrandan çık' : 'Tam ekran'}</button>}
        <button type="button" onClick={panel('hakkinda')}><Im ad="bilgi" />Hakkında</button>
      </div>
      <Surum game={game} />
      {kisiler.length > 0 && (
        <ul class="kisiler" aria-label="Şehirdekiler">
          {kisiler.map((k) => <li key={k.id}><i style={{ background: k.color }} /><b>{k.name}</b><span>{k.away ? 'Uzakta' : `${k.where}, ${metres(k.far)}`}</span>{k.far > 15 && <button type="button" onClick={() => (close(), game.goTo(k.id))}>Yanına git</button>}</li>)}
        </ul>
      )}
    </Window>
  );
}
