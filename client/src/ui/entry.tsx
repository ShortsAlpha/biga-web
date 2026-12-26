import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { NAME_MAX, bigaHour, cleanText, type ErrorCode } from '@shared/protocol';
import type { Game } from '../game/game';
import type { Actions } from './app';
import { Character, portrait } from './character';
import { River } from './ducks';
import { Icon } from './icons';
import { PLACES, anyPlace, foundPlace, lastPlace, type Place } from './places';
import { search, type Found } from './search';
import * as ui from './state';

const COLORS: [string, string][] = [['#1f6fd6', 'Mavi'], ['#d23b32', 'Kırmızı'], ['#1f9d61', 'Yeşil'], ['#e08a00', 'Turuncu'], ['#8a4fd0', 'Mor'], ['#d14a8b', 'Pembe'], ['#1796a6', 'Turkuaz'], ['#6d7783', 'Gri']];
const WHY: Record<ErrorCode, string> = {
  dolu: 'Şehir şu an dolu. Biraz sonra bir daha dene.', surum: 'Oyun güncellendi. Sayfayı yenile.', baska: 'Oyun başka bir sekmede açıldı.',
  hiz: 'Bağlantı koptu. Yeniden gir.', bekle: 'Çok sık girip çıktın. Bir dakika sonra bir daha dene.', mesaj: 'Bağlantı koptu. Yeniden gir.', sessiz: 'Bağlantı koptu. Yeniden gir.',
};
const pictures = import.meta.glob<string>('./resim/*.webp', { eager: true, query: '?url', import: 'default' });
/** For the moments in which nobody has said what is being prepared. */
const says = (p: number) => (p < 0.3 ? 'Sokaklar döşeniyor' : p < 0.6 ? 'Dükkânlar kepenk açıyor' : p < 0.85 ? 'Çaylar demleniyor' : 'Biga hazırlanıyor');

/** The door: a street of the town, a road sign with the questions, and the river to pass the time at. */
export function Entry({ game, actions }: { game: Game; actions: Actions }) {
  const m = ui.me.value;
  const [name, setName] = useState(m.name);
  const [color, setColor] = useState(m.color);
  const [woman, setWoman] = useState(m.woman);
  const [look, setLook] = useState(m.look);
  const [dressing, setDressing] = useState(false);
  const face = look ? portrait() : '';
  const [sent, setSent] = useState(false);
  const [noName, setNoName] = useState(false);
  const last = useMemo(lastPlace, []);
  const [pick, setPick] = useState<{ id: string; found?: Found }>({ id: last ? 'son' : 'carsi' });
  const wrong = ui.netError.value;
  const ready = ui.ready.value;
  // Somebody who has been here before only says where to.
  const [known, setKnown] = useState(() => !!m.name);
  const [fed, setFed] = useState(false);
  useEffect(() => {
    if (wrong) setSent(false);
    if (wrong === 'mesaj') setKnown(false);
  }, [wrong]);
  /** The same street as it looks in the town at this hour. */
  const picture = useMemo(() => {
    const h = bigaHour(Date.now());
    return pictures[`./resim/${h < 6.3 || h > 20 ? 'gece' : h > 18.7 ? 'aksam' : 'gunduz'}.webp`];
  }, []);
  const busy = sent && !wrong;
  /** Nobody answers: the door stays in sight, and another try may be asked for at once. */
  const lost = busy && ready && ui.net.value === 'koptu';
  // Before anybody has been let in, the room only finds fault with the name.
  const badName = noName || wrong === 'mesaj';
  const start = (): Place | null => {
    if (pick.found) return foundPlace(pick.found);
    if (pick.id === 'son') return last;
    if (pick.id === 'sans') return anyPlace(game.world.data, (x, z) => game.border.contains(x, z, 25));
    return PLACES.find((p) => p.id === pick.id) ?? null;
  };

  return (
    <main class={`join${ready ? ' ready' : ''}${busy && ready && !lost ? ' going' : ''}`}>
      <div class="still" aria-hidden="true">{picture && <img src={picture} alt="" />}</div>
      <form
        class="gate sign"
        onSubmit={(e) => {
          e.preventDefault();
          ui.netError.value = null;
          // Spaces and invisible signs alone are no name.
          const none = !cleanText(name, NAME_MAX);
          setNoName(none);
          if (none) return setKnown(false);
          setSent(true);
          actions.join({ name: name.trim(), color, woman, ...(look ? { look } : {}) }, start);
        }}
      >
        <section class="who">
          <h1>Biga</h1>
          {known ? (
            <div class="again">
              {face && <img class="face" src={face} alt="" width={96} height={96} />}
              <p>Hoş geldin <b>{name}</b></p>
              <button type="button" class="soft" onClick={() => setDressing(true)}>{look ? 'Karakterini değiştir' : 'Karakterini yap'}</button>
              <button type="button" class="plain" onClick={() => setKnown(false)}><i style={{ background: color }} />Adımı, rengimi değiştir</button>
            </div>
          ) : (
            <>
              <label>Adın<input value={name} onInput={(e) => (setName(e.currentTarget.value), setNoName(false))} required maxLength={NAME_MAX} autoComplete="nickname" name="ad" aria-invalid={badName} aria-describedby={badName ? 'ad-olmaz' : undefined} /></label>
              {badName && <p class="wrong" id="ad-olmaz" role="alert">Bu ad görünmüyor, başka bir ad yaz.</p>}
              <fieldset class="choice figure">
                <legend>Karakterin</legend>
                {look ? face && <img class="face" src={face} alt="" width={64} height={64} /> : (
                  <>
                    <label><input type="radio" name="beden" checked={!woman} onChange={() => setWoman(false)} /><span>Erkek</span></label>
                    <label><input type="radio" name="beden" checked={woman} onChange={() => setWoman(true)} /><span>Kadın</span></label>
                  </>
                )}
                <button type="button" class="soft" onClick={() => setDressing(true)}>{look ? 'Değiştir' : 'Kendin yap'}</button>
              </fieldset>
              <fieldset class="dots">
                <legend>Rengin</legend>
                {COLORS.map(([c, label]) => (
                  <label key={c} class="dot" style={{ '--c': c }}><input type="radio" name="renk" checked={color === c} onChange={() => setColor(c)} aria-label={label} /></label>
                ))}
              </fieldset>
            </>
          )}
        </section>
        <section class="where">
          <h2 id="nereden">Nereden başlayalım?</h2>
          <div class="plates" role="radiogroup" aria-labelledby="nereden">
            {last && <Plate on={pick.id === 'son'} pick={() => setPick({ id: 'son' })}>Kaldığın yer</Plate>}
            {PLACES.map((p) => <Plate key={p.id} on={pick.id === p.id} pick={() => setPick({ id: p.id })}>{p.name}</Plate>)}
            <Plate on={pick.id === 'sans'} pick={() => setPick({ id: 'sans' })}>Şansına</Plate>
            {pick.found && <Plate on pick={() => {}}>{pick.found.name}</Plate>}
          </div>
          <Finder onPick={(found) => setPick({ id: 'ara', found })} />
          {wrong && wrong !== 'mesaj' && <p class="wrong" role="alert">{WHY[wrong]}</p>}
          <button type="submit" class="go" disabled={busy && !lost}>{lost ? 'Bağlantı yok, yeniden deneniyor' : busy ? (ready ? 'Bağlanıyor' : 'Şehir hazır olunca gireceksin') : 'Şehre gir'}</button>
        </section>
      </form>
      {(!ready || fed) && <River share={ui.load.value} done={ready} text={ready ? 'Biga hazır' : ui.loadText.value || says(ui.load.value)} onFeed={() => setFed(true)} />}
      <Credits />
      {dressing && (
        <Character
          close={() => setDressing(false)}
          done={(l, w) => {
            setLook(l);
            setWoman(w);
            ui.me.value = { ...ui.me.value, look: l, woman: w };
            // Whoever comes back later finds the character, even if he does not enter now.
            ui.save('biga-oyuncu', ui.me.value);
            setDressing(false);
          }}
        />
      )}
    </main>
  );
}
export const Credits = () => <p class="credits">© OpenStreetMap katkıda bulunanlar, Overture Maps, Esri</p>;

const Plate = ({ on, pick, children }: { on: boolean; pick: () => void; children: preact.ComponentChildren }) => <label class="plate"><input type="radio" name="yer" checked={on} onChange={pick} /><span>{children}</span></label>;

/** A field that finds streets, shops and parks; arrows and Enter choose. */
export function Finder({ onPick }: { onPick: (f: Found) => void }) {
  const [text, setText] = useState('');
  const [on, setOn] = useState(0);
  const field = useRef<HTMLInputElement>(null);
  const data = ui.town.value;
  const list = useMemo(() => (data ? search(data, text) : []), [data, text]);
  const take = (f: Found) => (onPick(f), setText(''), setOn(0));
  const open = text.trim().length > 1;
  return (
    <div class="finder">
      <Icon name="ara" />
      <input
        ref={field} type="search" list={undefined} value={text} placeholder="Sokak ya da dükkân ara" aria-label="Sokak ya da dükkân ara" autoComplete="off"
        role="combobox" aria-expanded={open} aria-controls="bulunan" aria-activedescendant={list[on] ? `bulunan-${on}` : undefined}
        onInput={(e) => (setText(e.currentTarget.value), setOn(0))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') (e.preventDefault(), setOn((n) => (n + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % Math.max(1, list.length)));
          // Never sends the form from here.
          else if (e.key === 'Enter' && open) (e.preventDefault(), list[on] && take(list[on]));
          else if (e.key === 'Escape' && text) (e.stopPropagation(), setText(''));
        }}
      />
      {open && (
        <ul id="bulunan" role="listbox" aria-label="Bulunanlar">
          {list.map((f, i) => (
            <li key={f.name + f.x} id={`bulunan-${i}`} role="option" aria-selected={i === on} onPointerEnter={() => setOn(i)} onClick={() => (take(f), field.current?.focus())}>{f.name}<small>{f.sub}</small></li>
          ))}
          {!list.length && <li class="none">{data ? 'Böyle bir yer bulamadım' : 'Sokaklar birazdan gelecek'}</li>}
        </ul>
      )}
    </div>
  );
}
