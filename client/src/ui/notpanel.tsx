import { useEffect, useMemo, useState } from 'preact/hooks';
import { FIX_TEXT_MAX, STREET_MAX, type NoteDraft, type NoteKind } from '@shared/protocol';
import type { Game } from '../game/game';
import { Close, trap } from './bits';
import { nowOf, newId } from './fixes';
import { near, sight, useAim } from './fixpanel';
import { KINDS, sendNote, streetFirst } from './notlar';
import type { Outline } from './outline';
import { shopsOf, type Hit } from './pick';
import { streetAt } from './sokak';
import * as ui from './state';

const AT_BUILDING: NoteKind[] = ['tabela', 'gorunus', 'baska', 'kapandi', 'yol', 'diger', 'kaldir'];
const AT_SPOT: NoteKind[] = ['yol', 'baska', 'diger'];

/** "Burası böyle değil": look at it, say what, send. Everything else is optional. */
export function NotePanel({ game, close, outline }: { game: Game; close: (relock?: boolean) => void; outline: Outline }) {
  const me = useMemo(() => game.standing(), []);
  const [hit, setHit] = useState<Hit>(() => sight(game) ?? { x: me[0], y: me[1], z: me[2], b: null, e: -1, t: 0, far: 0 });
  const [kind, setKind] = useState<NoteKind | null>(() => (streetFirst.peek() ? 'sokak' : null));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const { data } = game.world;
  const { b } = hit;
  const shops = useMemo(() => (b ? shopsOf(b, data, hit) : { list: [], looked: null }), [hit]);
  const [shop, setShop] = useState('');
  const street = useMemo(() => near(game, hit, me), [hit]);
  useEffect(() => setShop(shops.looked?.name ?? (shops.list.length === 1 ? shops.list[0]!.name : '')), [shops]);
  /** The street he aims at; if he looks at a house, the one he stands on. */
  const road = useMemo(() => (b ? null : streetAt(data, hit.x, hit.z)) ?? streetAt(data, me[0], me[2]), [hit]);
  useEffect(() => {
    if (kind === 'sokak' && road) outline.spot({ x: road.x, y: game.world.groundAt(road.x, road.z), z: road.z });
    else if (b) outline.building(b, game.world);
    else outline.spot(hit);
  }, [hit, kind === 'sokak']);
  useEffect(() => () => ((streetFirst.value = false), outline.hide()), []);
  useAim(game, (h) => {
    setHit(h);
    setKind((k) => (k === 'sokak' || (k && (h.b ? AT_BUILDING : AT_SPOT).includes(k)) ? k : null));
  });

  const names = [...new Set(shops.list.map((s) => s.name))].slice(0, 8);
  const title = shop || b?.name || (b ? (street ? `${street} üzerindeki bina` : 'Bu bina') : street || 'Bu nokta');
  // Most of our streets have no name, and he knows it: that is asked first.
  const nameless = !!road && !road.name;
  const list: NoteKind[] = [...(nameless ? ['sokak' as const] : []), ...(b ? AT_BUILDING : AT_SPOT), ...(road?.name ? ['sokak' as const] : [])];
  const naming = kind === 'sokak' && !!road;
  const ready = !!kind && !busy && (naming ? /[\p{L}\p{N}]/u.test(text) : kind !== 'sokak' && (kind !== 'diger' || !!text.trim()));
  const submit = async (e: Event) => {
    e.preventDefault();
    if (!ready || !kind) return;
    setBusy(true);
    const r = (n: number) => Math.round(n * 100) / 100;
    // The road is where he stands, not in the house he looks at.
    const onRoad = kind === 'yol' && !!b;
    const about = onRoad || naming ? null : b;
    const d: NoteDraft = {
      id: newId(), b: about?.id ?? '', k: kind, at: naming ? [r(road!.x), r(game.world.groundAt(road!.x, road!.z)), r(road!.z)] : onRoad ? [me[0], me[1], me[2]] : [r(hit.x), r(hit.y), r(hit.z)], p: me, e: about ? hit.e : -1, t: about ? r(hit.t) : 0,
      s: naming ? road!.name.slice(0, 60) : about ? shop.slice(0, 60) : '', x: naming ? '' : text.trim(), now: about ? nowOf(about, data) : null,
      ...(naming ? { y: road!.id, ad: text.trim() } : {}),
    };
    game.sound.ui('mesaj');
    close();
    ui.tell(await sendNote(d), 5000);
  };

  return (
    <div class="fix sign wrong-here" role="dialog" aria-label="Burası böyle değil" onKeyDown={trap}>
      <header>
        <div>
          <h2>{naming ? road!.name || 'Adsız sokak' : title}</h2>
          <p class="quiet">{naming ? 'Başka bir sokak için ona dokun.' : 'Burada ne yanlış? Başka bir yer için ona dokun.'}</p>
        </div>
        <Close close={() => close(false)} />
      </header>
      <form onSubmit={submit}>
        {b && !naming && names.length > 1 && (
          <div class="picks small" role="group" aria-label="Hangisi?">
            {names.map((n) => <button type="button" key={n} aria-pressed={shop === n} onClick={() => setShop(n)}>{n}</button>)}
            <button type="button" aria-pressed={!shop} onClick={() => setShop('')}>Bütün bina</button>
          </div>
        )}
        <div class="picks kinds" role="group" aria-label="Ne yanlış?">
          {list.map((k) => <button type="button" key={k} class={k === 'sokak' && nameless ? 'first' : ''} aria-pressed={kind === k} onClick={() => ((kind === 'sokak') !== (k === 'sokak') && setText(''), setKind(k))}>{k === 'sokak' && nameless ? 'Bu sokağın adını biliyor musun?' : KINDS[k]}</button>)}
        </div>
        {naming && (
          <label class="words">{road!.name ? 'Doğrusu ne?' : 'Bu sokağın adı'}
            <input key="ad" value={text} maxLength={STREET_MAX} autoComplete="off" autoCapitalize="words" enterKeyHint="send" placeholder="Gül Sokak" aria-describedby="kisisel" onInput={(e) => setText(e.currentTarget.value)} />
          </label>
        )}
        {kind && !naming && (
          <label class="words">{kind === 'diger' ? 'Kısaca yaz' : 'Eklemek istersen (şart değil)'}
            <input value={text} maxLength={FIX_TEXT_MAX} autoComplete="off" enterKeyHint="send" placeholder={kind === 'baska' ? 'Şimdi ne var?' : kind === 'gorunus' ? '4 katlı, sarı' : ''} aria-describedby="kisisel" onInput={(e) => setText(e.currentTarget.value)} />
          </label>
        )}
        {kind && <p class="quiet" id="kisisel">{naming ? 'Yalnız sokağın adını yaz. Bakıp haritaya biz ekleriz.' : 'Notu yalnız oyunu yapanlar görür. Ad, telefon gibi kişisel bilgi yazma.'}</p>}
        <button type="submit" class="go" disabled={!ready}>Gönder</button>
      </form>
    </div>
  );
}
