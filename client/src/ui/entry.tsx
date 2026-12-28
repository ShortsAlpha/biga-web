import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { NAME_MAX, bigaHour, cleanText, type ErrorCode } from '@shared/protocol';
import { files } from '../files';
import { TEL } from '../telefon/butce';
import type { Game } from '../game/game';
import { arandi, bulunamadi } from '../net/olcum';
import { counts, type Counts } from '../net/sayilar';
import { About } from './about';
import type { Actions } from './app';
import { Character, portrait } from './character';
import { River } from './ducks';
import { guestName } from './guest';
import { Icon } from './icons';
import { PLACES, anyPlace, foundPlace, lastPlace, type Place } from './places';
import { crowdLine } from './crowd';
import { find, indexOf, readIndex, type Found, type Index } from './search';
import { forgetPlace, readPlace } from './send';
import * as ui from './state';

const COLORS: [string, string][] = [['#1f6fd6', 'Mavi'], ['#d23b32', 'Kırmızı'], ['#1f9d61', 'Yeşil'], ['#e08a00', 'Turuncu'], ['#8a4fd0', 'Mor'], ['#d14a8b', 'Pembe'], ['#1796a6', 'Turkuaz'], ['#6d7783', 'Gri']];
const WHY: Record<ErrorCode, string> = {
  surum: 'Oyun güncellendi. Sayfayı yenile.', baska: 'Oyun başka bir sekmede açıldı.', hiz: 'Bağlantı koptu. Yeniden gir.', mesaj: 'Bağlantı koptu. Yeniden gir.', sessiz: 'Bağlantı koptu. Yeniden gir.',
  // Never seen: the town opens all the same, for him alone.
  davet: '',
};
const pictures = import.meta.glob<string>('./resim/*.webp', { eager: true, query: '?url', import: 'default' });
/** For the moments in which nobody has said what is being prepared. */
const says = (p: number) => (p < 0.3 ? 'Sokaklar döşeniyor' : p < 0.6 ? 'Dükkânlar kepenk açıyor' : p < 0.85 ? 'Çaylar demleniyor' : 'Biga hazırlanıyor');

/** Names to search, from their own small file: long before the town itself, so that nobody waits with a street in mind. */
const early = signal<Index | null>(null);
if (import.meta.env.PROD) void readIndex(`${files('hazir')}arama.bin`).then((i) => (early.value = i));

/** Where to begin: a place, `yer` the one of the link he came with, `son` the last one, `sans` anywhere, `harita` over the town. */
interface Pick { id: string; name?: string; found?: Found; place?: Place }

/** The door: what this is, one button, and the way to one's own street; behind it the town, along the bottom the river to pass the time at. */
export function Entry({ game, actions }: { game: Game; actions: Actions }) {
  const m = ui.me.value;
  // Only friends meet others, so only they need a name.
  const friend = ui.friend.value;
  const [name, setName] = useState(m.name);
  // Strangers who choose nothing should not all wear blue.
  const [color, setColor] = useState(() => (m.name || m.look ? m.color : COLORS[Math.floor(Math.random() * COLORS.length)]![0]));
  const [woman, setWoman] = useState(m.woman);
  const [look, setLook] = useState(m.look);
  const [dressing, setDressing] = useState(false);
  const [about, setAbout] = useState(() => location.hash === '#hakkinda');
  const face = look ? portrait() : '';
  const [sent, setSent] = useState(false);
  const last = useMemo(lastPlace, []);
  const [shown, setShown] = useState(() => readPlace(location.hash));
  const pick = useRef<Pick>(shown ? { id: 'yer', place: shown } : { id: last ? 'son' : 'carsi' });
  const [target, setTarget] = useState('');
  const wrong = ui.netError.value;
  const ready = ui.ready.value;
  // Somebody who has been here before only says where to.
  const [known, setKnown] = useState(() => !!m.name);
  const [fed, setFed] = useState(false);
  const [seeking, setSeeking] = useState(false);
  const [crowd, setCrowd] = useState<Counts | null>(null);
  const guest = useMemo(guestName, []);
  useEffect(() => {
    if (wrong) setSent(false);
    if (wrong === 'mesaj') setKnown(false);
  }, [wrong]);
  useEffect(() => {
    void counts().then((c) => c && setCrowd(c), () => {});
    // A link opened in a tab where this page already waits.
    const link = () => {
      const p = readPlace(location.hash);
      if (p) (setShown(p), (pick.current = { id: 'yer', place: p }));
    };
    addEventListener('hashchange', link);
    return () => removeEventListener('hashchange', link);
  }, []);
  /** The same street as it looks in the town at this hour. */
  const picture = useMemo(() => {
    const h = bigaHour(Date.now());
    return pictures[`./resim/${h < 6.3 || h > 20 ? 'gece' : h > 18.7 ? 'aksam' : 'gunduz'}.webp`];
  }, []);
  const busy = sent && !wrong;
  /** Nobody answers: the door stays in sight, and another try may be asked for at once. */
  const lost = busy && ready && ui.net.value === 'koptu';
  /** Asked for once the town is there; until then another place may still be chosen. */
  const start = (): Place | null => {
    const p = pick.current;
    forgetPlace();
    if (p.found) return foundPlace(p.found, game.world.data, game.world);
    if (p.place && game.border.contains(p.place.x, p.place.z)) return p.place;
    if (p.id === 'son' || p.id === 'yer') return last ?? PLACES[0] ?? null;
    if (p.id === 'sans') return anyPlace(game.world.data, (x, z) => game.border.contains(x, z, 25));
    return PLACES.find((q) => q.id === p.id) ?? PLACES[0] ?? null;
  };
  /** One tap is enough: whoever has chosen a place is on the way there. */
  const go = (to: Pick = pick.current) => {
    pick.current = to;
    setTarget(to.name ?? to.found?.name ?? '');
    ui.mapFirst.value = to.id === 'harita';
    if (busy && !lost) return;
    ui.netError.value = null;
    // Without a name, or with one of spaces and invisible signs alone, one is a guest.
    const own = friend ? cleanText(name, NAME_MAX) : m.name;
    setSent(true);
    actions.join({ name: (friend && own) || guest, color, woman, ...(look ? { look } : {}) }, start, own);
  };
  const people = crowd && crowdLine(crowd);

  return (
    <main class={`join${ready ? ' ready' : ''}${busy && ready && !lost ? ' going' : ''}${seeking ? ' seeking' : ''}`}>
      <div class="still" aria-hidden="true">{picture && <img src={picture} alt="" />}</div>
      <form class="gate sign" onSubmit={(e) => (e.preventDefault(), go())}>
        <section class="who">
          <h1>Biga</h1>
          <p class="what">Bizim Biga, oyun oldu. Yürü, araba sür, kendi sokağını bul.</p>
          {people && <p class="crowd">{people}</p>}
          {shown && <p class="shown">Sana Biga’dan bir yer gösterdiler. Gir, oraya inelim.</p>}
          {!friend ? null : known ? (
            <div class="again">
              {face && <img class="face" src={face} alt="" width={96} height={96} />}
              <p>Hoş geldin <b>{name}</b></p>
            </div>
          ) : (
            <label>Adın, istersen<input value={name} onInput={(e) => setName(e.currentTarget.value)} maxLength={NAME_MAX} placeholder={guest} autoComplete="nickname" enterkeyhint="go" name="ad" aria-invalid={wrong === 'mesaj'} aria-describedby={wrong === 'mesaj' ? 'ad-olmaz' : undefined} /></label>
          )}
          {wrong === 'mesaj' && <p class="wrong" id="ad-olmaz" role="alert">Bu ad olmadı, başka bir ad yaz ya da boş bırak.</p>}
          {wrong && wrong !== 'mesaj' && <p class="wrong" role="alert">{WHY[wrong]}</p>}
          <button type="submit" class="go" disabled={busy && !lost}>{lost ? 'Bağlantı yok, yeniden deneniyor' : busy ? (ready ? 'İniyoruz' : 'Şehir hazır olunca gireceksin') : 'Şehre gir'}</button>
          {busy && !ready && target && <p class="quiet" role="status">İlk durak: {target}</p>}
          <details class="self">
            <summary>{friend && known ? 'Adımı, karakterimi değiştir' : 'Karakterimi seçeyim'}</summary>
            {friend && known && <button type="button" class="plain" onClick={() => setKnown(false)}>Adımı değiştir</button>}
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
          </details>
        </section>
        <section class="where">
          <h2>Evini ya da dükkânını bul</h2>
          <Finder full={setSeeking} onPick={(found) => (arandi(found.name), go({ id: 'ara', found }))} onNone={bulunamadi} lost={{ text: 'Sokağımı bulamadım, haritadan göstereyim', go: () => go({ id: 'harita' }) }} />
          <p class="quiet">{TEL.on ? 'Seç, oraya gidelim.' : 'Seç, kuşbakışından oraya inelim.'} Aramalar adsız sayılır.</p>
          <h3 id="nereden">Ya da buradan başla</h3>
          <div class="plates" role="group" aria-labelledby="nereden">
            {last && <Plate pick={() => go({ id: 'son', name: 'Kaldığın yer' })}>Kaldığın yer</Plate>}
            {PLACES.map((p) => <Plate key={p.id} pick={() => go({ id: p.id, name: p.name })}>{p.name}</Plate>)}
            <Plate pick={() => go({ id: 'sans', name: 'Şansına' })}>Şansına</Plate>
          </div>
          <p class="foot"><button type="button" class="plain" onClick={() => setAbout(true)}>Hakkında</button><span>Hayran yapımı, resmî değil</span></p>
        </section>
      </form>
      {(!ready || fed) && <River share={ui.load.value} done={ready} text={ready ? 'Biga hazır' : ui.loadText.value || says(ui.load.value)} onFeed={() => setFed(true)} />}
      <Credits />
      {about && <About close={() => setAbout(false)} />}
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

const Plate = ({ pick, children }: { pick: () => void; children: preact.ComponentChildren }) => <button type="button" class="plate" onClick={pick}><span>{children}</span></button>;

/**
 * A field that finds streets, shops and parks; arrows and Enter choose. With `full` it takes the whole of a small screen while
 * somebody types, so that the list and the keyboard both have room; `lost`: the way out for whoever finds nothing,
 * `onNone`: told what was typed then.
 */
export function Finder({ onPick, onNone, lost, full }: { onPick: (f: Found) => void; onNone?: (text: string) => void; lost?: { text: string; hint?: string; go: () => void }; full?: (on: boolean) => void }) {
  const [text, setText] = useState('');
  const [on, setOn] = useState(0);
  const [wide, setWide] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const index = early.value ?? (ui.town.value ? indexOf(ui.town.value) : null);
  const list = useMemo(() => (index ? find(index, text) : []), [index, text]);
  const open = text.trim().length > 1;
  useEffect(() => {
    if (!onNone || !index || !open || list.length) return;
    // Not every letter on the way to a word.
    const t = setTimeout(() => onNone(text), 1500);
    return () => clearTimeout(t);
  }, [text, index]);
  const spread = (yes: boolean) => {
    if (!full || yes === wide) return;
    setWide(yes);
    full(yes);
  };
  const take = (f: Found) => {
    setText('');
    setOn(0);
    if (wide) (field.current?.blur(), spread(false));
    onPick(f);
  };
  // The part of the window that the keyboard leaves; only the browser knows it.
  useLayoutEffect(() => {
    const v = window.visualViewport;
    if (!wide || !v) return;
    const measure = () => {
      box.current?.style.setProperty('--top', `${v.offsetTop}px`);
      box.current?.style.setProperty('--high', `${v.height}px`);
    };
    measure();
    v.addEventListener('resize', measure);
    v.addEventListener('scroll', measure);
    return () => (v.removeEventListener('resize', measure), v.removeEventListener('scroll', measure));
  }, [wide]);
  return (
    <div class={`finder${wide ? ' wide' : ''}`} ref={box}>
      <Icon name="ara" />
      <input
        ref={field} type="search" list={undefined} value={text} placeholder="Sokak ya da dükkân ara" aria-label="Sokak ya da dükkân ara" autoComplete="off" autoCorrect="off" spellcheck={false} enterkeyhint="search"
        role="combobox" aria-expanded={open} aria-controls="bulunan" aria-activedescendant={list[on] ? `bulunan-${on}` : undefined}
        onFocus={() => matchMedia('(max-width: 860px) and (pointer: coarse), (max-width: 560px)').matches && spread(true)}
        onInput={(e) => (setText(e.currentTarget.value), setOn(0))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') (e.preventDefault(), setOn((n) => (n + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % Math.max(1, list.length)));
          // Never sends the form from here.
          else if (e.key === 'Enter') (e.preventDefault(), open && list[on] && take(list[on]));
          else if (e.key === 'Escape' && (text || wide)) (e.stopPropagation(), setText(''), spread(false), wide && field.current?.blur());
        }}
      />
      {wide && <button type="button" class="shut" aria-label="Aramayı kapat" onClick={() => (setText(''), field.current?.blur(), spread(false))}><Icon name="kapat" /></button>}
      {open && (
        <ul id="bulunan" role="listbox" aria-label="Bulunanlar">
          {list.map((f, i) => (
            <li key={f.name + f.x} id={`bulunan-${i}`} role="option" aria-selected={i === on} onPointerEnter={() => setOn(i)} onClick={() => take(f)}>{f.name}<small>{f.sub}</small></li>
          ))}
          {!list.length && (
            <li class="none">
              {!index ? 'Sokaklar birazdan gelecek, yazmaya devam et' : `Bulamadım. Haritada adı olmayan sokaklar var; mahalleni ya da yakındaki bir dükkânı yaz.${lost?.hint ? ` ${lost.hint}` : ''}`}
              {index && lost && <button type="button" class="soft" onClick={() => (setText(''), field.current?.blur(), spread(false), lost.go())}>{lost.text}</button>}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
