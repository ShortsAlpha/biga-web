import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { FIXES_MAX, FIX_TEXT_MAX, type Fix, type FixDraft, type FixKind } from '@shared/protocol';
import { exportFixes } from '@shared/fixes';
import type { Game } from '../game/game';
import { Close, Window, trap } from './bits';
import { PAINTS, ROOFS, add, colourName, fixes, newId, nowOf, remove, sentence, waiting } from './fixes';
import type { Outline } from './outline';
import { pick, shopsOf, type Hit } from './pick';
import { CATS } from './search';
import * as ui from './state';

const BUILDING: [FixKind, string][] = [['kat', 'Kat sayısı'], ['renk', 'Renk'], ['cati', 'Çatı'], ['tabela', 'Tabela adı'], ['tur', 'Dükkân türü'], ['yok', 'Burada böyle bina yok'], ['eksik', 'Eksik bina']];
const SPOT: [FixKind, string][] = [['eksik', 'Eksik bina'], ['zemin', 'Zemin'], ['yol', 'Yol'], ['agac', 'Ağaç'], ['esya', 'Eşya, direk, tabela']];
const kinds = Object.entries(CATS).sort((a, b) => a[1].localeCompare(b[1], 'tr'));

/** The line of sight through a point of the window. */
export function sight(game: Game, px = innerWidth / 2, py = innerHeight / 2): Hit | null {
  const c = game.camera;
  c.updateMatrixWorld();
  const e = c.position;
  const d = e.clone().set((px / innerWidth) * 2 - 1, 1 - (py / innerHeight) * 2, 0.5).unproject(c).sub(e).normalize();
  return pick(game.world, e, d);
}

/** A click or tap into the town chooses something else; whoever drags only looks round. */
export function useAim(game: Game, chosen: (h: Hit) => void): void {
  const now = useRef(chosen);
  useLayoutEffect(() => void (now.current = chosen));
  useEffect(() => {
    const canvas = game.renderer.domElement;
    let from = [0, 0];
    const down = (e: PointerEvent) => (from = [e.clientX, e.clientY]);
    const up = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - from[0]!, e.clientY - from[1]!) > (e.pointerType === 'mouse' ? 6 : 14)) return;
      const h = sight(game, e.clientX, e.clientY);
      if (h) now.current(h);
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointerup', up);
    return () => (canvas.removeEventListener('pointerdown', down), canvas.removeEventListener('pointerup', up));
  }, []);
}

/** "Binayı düzelt": what is wrong with the building one looks at, in one or two clicks or a sentence. */
export function FixPanel({ game, close, outline }: { game: Game; close: (relock?: boolean) => void; outline: Outline }) {
  const me = useMemo(() => game.standing(), []);
  const here = (): Hit => ({ x: me[0], y: me[1], z: me[2], b: null, e: -1, t: 0, far: 0 });
  const [hit, setHit] = useState<Hit>(() => sight(game) ?? here());
  const [spot, setSpot] = useState(() => !hit.b);
  const [kind, setKind] = useState<FixKind | null>(null);
  const [text, setText] = useState('');
  const [value, setValue] = useState('');
  const words = useRef<HTMLInputElement>(null);
  const right = useRef<HTMLInputElement>(null);
  const b = spot ? null : hit.b;
  const { data } = game.world;
  const shops = useMemo(() => (b ? shopsOf(b, data, hit) : { list: [], looked: null }), [b, hit]);
  const [shop, setShop] = useState('');
  const street = useMemo(() => near(game, hit, me), [hit]);
  const touch = useMemo(() => matchMedia('(pointer: coarse)').matches, []);

  useEffect(() => {
    if (hit.b && !spot) outline.building(hit.b, game.world);
    else outline.spot(hit);
  }, [hit, spot]);
  useEffect(() => () => outline.hide(), []);
  useEffect(() => {
    if (!touch) words.current?.focus({ preventScroll: true });
  }, []);
  useAim(game, (h) => {
    setHit(h);
    setSpot((s) => !h.b || (s && sticky.current));
    if (!sticky.current) (setKind(null), setValue(''));
  });
  /** A kind of spot is chosen: the next click only moves the spot. */
  const sticky = useRef(false);
  sticky.current = spot && !!kind;
  useEffect(() => setShop(shops.looked?.name ?? shops.list[0]?.name ?? ''), [shops]);
  useEffect(() => {
    if (kind === 'tabela' && !touch) right.current?.focus();
  }, [kind]);

  const save = (k: FixKind, v = '', s = '') => {
    const r = (n: number) => Math.round(n * 100) / 100;
    const d: FixDraft = {
      id: newId(), b: b?.id ?? '', k, at: [r(hit.x), r(hit.y), r(hit.z)], p: me, e: b ? hit.e : -1, t: b ? r(hit.t) : 0,
      v, s: s.slice(0, 60), x: text.trim(), now: b ? nowOf(b, data) : null,
    };
    if (!add(d)) return ui.tell('Bu kaydedilemedi, metni kısalt');
    game.sound.ui('mesaj');
    ui.tell(`Yazıldı: ${sentence(d)}`);
    close();
  };
  const submit = (e: Event) => {
    e.preventDefault();
    const v = value.trim();
    if (kind === 'tabela' && v) return save('tabela', v, shop);
    if (kind === 'tur' && v) return save('tur', v, shop);
    if (spot && kind) return save(kind);
    if (text.trim()) save('diger', '', b ? (shops.looked?.name ?? '') : '');
  };
  const ready = !!text.trim() || (spot && !!kind) || ((kind === 'tabela' || kind === 'tur') && !!value.trim());
  const old = b ? fixes.value.filter((f) => f.b === b.id) : [];
  const title = b ? (b.name || shops.looked?.name || (street ? `${street} üzerindeki bina` : 'İsimsiz bina')) : 'Bu nokta';
  const choose = (k: FixKind) => {
    if (k === 'yok') return save('yok');
    if (k === 'eksik' && !spot) setSpot(true);
    setValue('');
    setKind(kind === k && !(k === 'eksik' && !spot) ? null : k);
  };

  return (
    <div class="fix sign" role="dialog" aria-label="Binayı düzelt" onKeyDown={trap}>
      <header>
        <div>
          <h2>{title}</h2>
          <p class="quiet">{b ? <><i class="chip" style={{ background: b.wc }} />{b.f} kat, {colourName(b.wc)}, {ROOFS[b.roof]!.toLocaleLowerCase('tr')} çatı</> : street || 'Haritada adsız yer'}</p>
        </div>
        <Close close={() => close(false)} />
      </header>
      <div class="two" role="group" aria-label="Neyi düzeltiyorsun?">
        <button type="button" aria-pressed={!spot} disabled={!hit.b} onClick={() => (setSpot(false), setKind(null))}>Bu bina</button>
        <button type="button" aria-pressed={spot} onClick={() => (setSpot(true), setKind(null))}>Bu nokta</button>
      </div>
      <form onSubmit={submit}>
        <h3 id="ne-yanlis">Ne yanlış?</h3>
        <div class="picks" role="group" aria-labelledby="ne-yanlis">
          {(spot ? SPOT : BUILDING).filter(([k]) => k !== 'tur' || shops.list.some((s) => !s.floor)).map(([k, label]) => (
            <button type="button" key={k} aria-pressed={kind === k} onClick={() => choose(k)}>{label}</button>
          ))}
        </div>
        {b && kind === 'kat' && (
          <div class="picks numbers" role="group" aria-label="Doğru kat sayısı, zemin dahil">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <button type="button" key={n} disabled={n === b.f} aria-label={`${n} kat`} onClick={() => save('kat', String(n))}>{n}</button>)}
            <p class="quiet">Zemin kat dahil kaç kat olmalı?</p>
          </div>
        )}
        {b && kind === 'renk' && (
          <div class="picks paints" role="group" aria-label="Doğru duvar rengi">
            {PAINTS.map(([hex, name]) => <button type="button" key={hex} style={{ '--c': hex }} title={name} aria-label={name} onClick={() => save('renk', hex)} />)}
            <p class="quiet">Duvar hangi renk olmalı?</p>
          </div>
        )}
        {b && kind === 'cati' && (
          <div class="picks" role="group" aria-label="Doğru çatı">
            {Object.entries(ROOFS).map(([k, label]) => <button type="button" key={k} disabled={k === b.roof} onClick={() => save('cati', k)}>{label}</button>)}
          </div>
        )}
        {b && (kind === 'tabela' || kind === 'tur') && (
          <div class="shops">
            {shops.list.length > 0 && (
              <label>Hangisi?
                <select value={shop} onChange={(e) => setShop(e.currentTarget.value)}>
                  {shops.list.filter((s) => kind === 'tabela' || !s.floor).map((s) => <option key={s.name + s.floor} value={s.name}>{s.name}{s.floor ? ` (${s.floor}. kat)` : ''}</option>)}
                </select>
              </label>
            )}
            {kind === 'tabela' ? (
              <>
                <label>Doğrusu ne?<input ref={right} value={value} maxLength={60} onInput={(e) => setValue(e.currentTarget.value)} /></label>
                {shop && <button type="button" class="plain" onClick={() => save('tabela', '-', shop)}>“{shop}” artık yok</button>}
              </>
            ) : (
              <label>Aslında ne?
                <select value={value} onChange={(e) => setValue(e.currentTarget.value)}>
                  <option value="">Seç</option>
                  {kinds.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </label>
            )}
          </div>
        )}
        <label class="words">{kind ? 'Eklemek istediğin' : 'Ya da kısaca yaz'}
          <input ref={words} value={text} maxLength={FIX_TEXT_MAX} autoComplete="off" placeholder={spot ? 'Burada büyük bir çınar olmalı' : 'Balkonlar yan cephede olmalı'} onInput={(e) => setText(e.currentTarget.value)} />
        </label>
        <button type="submit" class="go" disabled={!ready}>Yaz</button>
      </form>
      {old.length > 0 && (
        <section class="old">
          <h3>Bu binada yazılanlar</h3>
          <ul>{old.map((f) => <li key={f.id}><span>{sentence(f)}</span><Remove f={f} /></li>)}</ul>
        </section>
      )}
      <footer>
        <span class="quiet">Başka bir yere tıklayıp seçebilirsin</span>
        <button type="button" class="plain" onClick={() => (ui.panel.value = 'notlar')}>Hepsi ({fixes.value.length + waiting.value.length})</button>
      </footer>
    </div>
  );
}

/** The street in front of what is looked at. */
export function near(game: Game, h: Hit, me: readonly number[]): string {
  const { world } = game;
  const [dx, dz] = [me[0]! - h.x, me[2]! - h.z];
  const l = Math.hypot(dx, dz) || 1;
  for (const d of [2, 5, 9]) {
    const n = world.roadNameAt(h.x + (dx / l) * Math.min(d, l), h.z + (dz / l) * Math.min(d, l));
    if (n) return n;
  }
  return world.roadNameAt(me[0]!, me[2]!) ?? '';
}

/** Everything that was written, newest first. */
export function FixList({ game, close, outline }: { game: Game; close: (relock?: boolean) => void; outline: Outline }) {
  const list = [...fixes.value].reverse();
  const go = (f: Fix) => {
    game.teleport(f.p[0], f.p[2], f.p[3]);
    const b = f.b ? game.world.data.buildings.find((q) => q.id === f.b) : undefined;
    if (b) outline.building(b, game.world, 6000);
    else outline.spot({ x: f.at[0], y: f.at[1], z: f.at[2] }, 6000);
    ui.tell(sentence(f), 6000);
    close();
  };
  return (
    <Window title="Düzeltmeler" close={() => close(false)} wide>
      <p class="quiet lead">
        <span>{list.length ? `${list.length} not var${list.length > FIXES_MAX * 0.9 ? `, en çok ${FIXES_MAX} olur` : ''}.` : 'Henüz bir şey yazılmamış. Bir binaya bakıp B’ye bas.'}{waiting.value.length ? ` ${waiting.value.length} not bağlantı bekliyor.` : ''}</span>
        {list.length > 0 && <button type="button" class="plain" onClick={() => download(JSON.stringify(exportFixes(fixes.value, Date.now()), null, 2), 'duzeltmeler.json', 'application/json')}>JSON indir</button>}
      </p>
      <ul class="notes">
        {list.map((f) => (
          <li key={f.id}>
            <div>
              <b>{sentence(f)}</b>
              <span class="quiet">{[f.now?.name || f.s || game.world.roadNameAt(f.at[0], f.at[2]) || game.world.roadNameAt(f.p[0], f.p[2]) || 'Adsız yer', f.n, when(f.c)].join(', ')}</span>
            </div>
            <button type="button" onClick={() => go(f)} aria-label={`Oraya git: ${sentence(f)}`}>Oraya git</button>
            <Remove f={f} />
          </li>
        ))}
      </ul>
    </Window>
  );
}
/** Asks once more: a note is gone for everybody. */
function Remove({ f }: { f: Fix }) {
  const [sure, setSure] = useState(false);
  return <button type="button" class={sure ? 'sure' : 'plain'} onClick={() => (sure ? remove(f.id) : setSure(true))} onBlur={() => setSure(false)} aria-label={`${sure ? 'Silmek için bir daha bas' : 'Sil'}: ${sentence(f)}`}>{sure ? 'Silinsin' : 'Sil'}</button>;
}
const when = (ms: number) => new Date(ms).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' });

export function download(data: string | Blob, name: string, type = ''): void {
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 20_000);
}
