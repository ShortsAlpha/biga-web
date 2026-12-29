import '@fontsource-variable/big-shoulders/index.css';
import '@fontsource-variable/overpass/index.css';
import './style.css';
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { CHAT_MAX } from '@shared/protocol';
import type { Game } from '../game/game';
import type { Quality } from '../game/worldApi';
import type { Who } from '../net/net';
import { Window } from './bits';
import { Credits, Entry } from './entry';
import { FixList, FixPanel } from './fixpanel';
import { fixes, waiting } from './fixes';
import { streetFirst } from './notlar';
import { NotePanel } from './notpanel';
import { About } from './about';
import { Arrival } from './arrival';
import { BirdMap } from './birdmap';
import { Character } from './character';
import { MiniMap } from './maps';
import { Outline } from './outline';
import { Photo } from './photo/photo';
import { keepPlace, type Place } from './places';
import { sendHere } from './send';
import * as ui from './state';
import { tidy } from './stored';
import { Dokunmatik } from '../telefon/Dokunmatik';
import { TEL } from '../telefon/butce';
import { Harita } from '../telefon/Harita';
import { Tips } from './tips';

export type { Place };

/** `start` is asked once the town is there; null leaves the choice to the game. */
export interface Actions { /** `own`: the name as it was typed, '' for a guest. */ join(who: Who, start: () => Place | null, own: string): void }

export function mount(root: HTMLElement, game: Game, actions: Actions): void {
  // In the scene from the beginning, so that its shaders are ready with those of the town.
  const outline = new Outline();
  tidy();
  game.scene.add(outline.group);
  render(<App game={game} actions={actions} outline={outline} />, root);
  const keep = () => {
    const me = ui.phase.value === 'oyun' ? game.standing() : null;
    if (me) keepPlace({ x: me[0], z: me[2], yaw: me[3] });
  };
  setInterval(keep, 10_000);
  addEventListener('pagehide', keep);
}

function App({ game, actions, outline }: { game: Game; actions: Actions; outline: Outline }) {
  if (ui.failure.value) return <div class="fail"><h1>Şehir açılamadı</h1><p>{ui.failure.value}</p><button onClick={() => location.reload()}>Yeniden dene</button></div>;
  return ui.phase.value === 'giris' ? <Entry game={game} actions={actions} /> : <Hud game={game} outline={outline} />;
}

function Hud({ game, outline }: { game: Game; outline: Outline }) {
  const panel = ui.panel.value;
  const close = (relock = true) => {
    const flying = ui.panel.value === 'harita';
    ui.panel.value = 'yok';
    game.input.release();
    if (flying) return game.settleDown();
    // Esc is the way out of the capture, so it must not lead back in.
    if (relock) game.input.lock();
  };
  useEffect(() => {
    if (panel !== 'yok') game.input.unlock();
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement && e.target.type !== 'range';
      if (e.code === 'Escape' && panel !== 'yok') (e.preventDefault(), close(false));
      else if (!typing && !e.repeat && ((panel === 'harita' && e.code === 'KeyM') || (panel === 'ayar' && e.code === 'KeyP') || (panel === 'yardim' && e.code === 'F1'))) close();
      if (e.code === 'F1') e.preventDefault();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [panel]);

  return (
    <div class={`hud${ui.air.value || panel === 'harita' ? ' air' : ''}${panel === 'foto' ? ' shooting' : ''}`}>
      <Credits />
      <Dokunmatik game={game} />
      <div class="corner">
        <MiniMap game={game} />
        {ui.street.value && <div class="plate">{ui.street.value}</div>}
      </div>
      <div class="top">
        <span class="time">{ui.clock.value}</span>
        <button onClick={() => (ui.panel.value = 'harita')}>Harita <kbd>M</kbd></button>
        <button onClick={() => (ui.panel.value = 'foto')}>Fotoğraf <kbd>V</kbd></button>
        <button class="send" onClick={() => void sendHere(game)}>Arkadaşına gönder</button>
        <button onClick={() => (ui.panel.value = 'ayar')}>Ayarlar <kbd>P</kbd></button>
        <button onClick={() => (ui.panel.value = 'karakter')}>Karakter <kbd>K</kbd></button>
        <button onClick={() => (ui.panel.value = 'yardim')}>Tuşlar <kbd>F1</kbd></button>
        <button onClick={() => (ui.panel.value = 'duzelt')}>{ui.friend.value ? 'Binayı düzelt' : 'Burası böyle değil'} <kbd>B</kbd></button>
        {ui.friend.value && fixes.value.length + waiting.value.length > 0 && <button class="count" onClick={() => (ui.panel.value = 'notlar')} aria-label="Düzeltme listesi">{fixes.value.length + waiting.value.length} not</button>}
      </div>
      {ui.friend.value && <People game={game} />}
      <Arrival />
      {ui.speed.value !== null && (
        <div class="speed" aria-label="Hız"><b>{ui.speed.value}</b><span>km/sa</span><small>{ui.vehicle.value}</small></div>
      )}
      {ui.mark.value && <div class="far">Hedef {ui.markFar.value >= 1000 ? `${(ui.markFar.value / 1000).toFixed(1).replace('.', ',')} km` : `${ui.markFar.value} m`}</div>}
      <div class="middle" aria-live="polite">
        {ui.border.value && <p class="edge">Buradan ötesi henüz yok</p>}
        {ui.note.value && <p>{ui.note.value}</p>}
        {ui.net.value === 'koptu' && !ui.solo.value && <p class="lost">Bağlantı koptu, yeniden bağlanılıyor</p>}
      </div>
      {ui.hint.value && panel === 'yok' && <Hint text={ui.hint.value} />}
      {!ui.locked.value && panel === 'yok' && !ui.air.value && <p class="click">Etrafa bakmak için tıkla</p>}
      <Chat game={game} open={panel === 'sohbet' && ui.friend.value} close={close} />
      {panel === 'harita' && (TEL.on ? <Harita game={game} close={() => close(false)} /> : <BirdMap game={game} close={close} />)}
      {TEL.on && <div class={`perde${ui.perde.value ? ' kapali' : ''}`} aria-hidden={!ui.perde.value}><p>Sokak kuruluyor</p></div>}
      {panel === 'ayar' && <SettingsPanel game={game} close={close} />}
      {panel === 'yardim' && <Help close={close} />}
      {panel === 'foto' && <Photo game={game} close={close} />}
      {panel === 'hakkinda' && <About close={close} />}
      <Tips game={game} />
      {panel === 'karakter' && (
        <Character
          close={() => close(false)}
          done={(look, woman) => {
            ui.me.value = { ...ui.me.value, look, woman };
            ui.save('biga-oyuncu', ui.me.value);
            game.setLook(look);
            close();
          }}
        />
      )}
      {panel === 'duzelt' && (ui.friend.value && !streetFirst.value ? <FixPanel game={game} close={close} outline={outline} /> : <NotePanel game={game} close={close} outline={outline} />)}
      {panel === 'notlar' && <FixList game={game} close={close} outline={outline} />}
    </div>
  );
}

/** "F  Sedan: bin" with the keys drawn as keys. */
function Hint({ text }: { text: string }) {
  return (
    <p class="hint">
      {text.split(/\s{4,}/).map((t) => {
        const [key, ...rest] = t.split('  ');
        return <span key={t}><kbd>{key}</kbd> {rest.join(' ')}</span>;
      })}
    </p>
  );
}

function People({ game }: { game: Game }) {
  return (
    <ul class="people">
      {ui.people.value.map((p) => (
        <li key={p.id} class={p.away ? 'away' : ''}>
          <i style={{ background: p.color }} />
          <b>{p.name}</b>
          <span>{p.me ? 'Sen' : p.away ? 'Uzakta' : `${p.where}, ${p.far >= 1000 ? `${(p.far / 1000).toFixed(1).replace('.', ',')} km` : `${p.far} m`}`}</span>
          {!p.me && p.far > 15 && <button onClick={() => game.goTo(p.id)}>Yanına git</button>}
        </li>
      ))}
    </ul>
  );
}

function Chat({ game, open, close }: { game: Game; open: boolean; close: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const [now, setNow] = useState(0);
  const seen = useRef(new Map<number, number>());
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    list.current?.scrollTo(0, 1e6);
  }, [ui.lines.value, open]);
  useEffect(() => {
    const t = setInterval(() => setNow(performance.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const time = performance.now();
  for (const l of ui.lines.value) if (!seen.current.has(l.key)) seen.current.set(l.key, time);
  // Old lines go away by themselves, all come back while writing.
  const shown = ui.lines.value.filter((l) => open || Math.max(now, time) - seen.current.get(l.key)! < 12_000).slice(open ? -40 : -6);
  return (
    <div class={`chat${open ? ' open' : ''}`}>
      <ol ref={list} aria-live="polite">
        {shown.map((l) => (
          <li key={l.key} class={l.system ? 'system' : ''}>{!l.system && <b style={{ '--c': l.color }}>{l.name}</b>} {l.text}</li>
        ))}
      </ol>
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const v = input.current!.value.trim();
            if (v) game.chat(v);
            input.current!.value = '';
            close();
          }}
        >
          <input ref={input} maxLength={CHAT_MAX} placeholder="Mesaj yaz, Enter ile gönder" aria-label="Mesaj" onBlur={() => ui.panel.value === 'sohbet' && (ui.panel.value = 'yok')} />
        </form>
      )}
    </div>
  );
}

function SettingsPanel({ game, close }: { game: Game; close: () => void }) {
  const s = ui.settings.value;
  const q: [Quality, string][] = [['dusuk', 'Düşük'], ['orta', 'Orta'], ['yuksek', 'Yüksek']];
  const real = ui.shift.value === 0;
  const [pick, setPick] = useState(12);
  return (
    <Window title="Ayarlar" close={close}>
      {TEL.on && <PhoneSettings />}
      {!TEL.on && <fieldset class="choice">
        <legend>Görüntü kalitesi</legend>
        {q.map(([v, label]) => (
          <label key={v}><input type="radio" name="kalite" checked={s.quality === v} onChange={() => ui.change({ quality: v, auto: false })} /><span>{label}</span></label>
        ))}
      </fieldset>}
      <fieldset class="choice">
        <legend>Saat</legend>
        <label><input type="radio" name="saat" checked={real} onChange={() => game.setHour(null)} /><span>Biga’da şu an</span></label>
        <label><input type="radio" name="saat" checked={!real} onChange={() => game.setHour(pick)} /><span>Başka bir saat</span></label>
      </fieldset>
      {!real && (
        <label class="slide">Saat {String(Math.floor(pick)).padStart(2, '0')}:{String(Math.round((pick % 1) * 60)).padStart(2, '0')}
          <input type="range" min={0} max={23.75} step={0.25} value={pick} onInput={(e) => setPick(Number(e.currentTarget.value))} onChange={(e) => game.setHour(Number(e.currentTarget.value))} />
        </label>
      )}
      {!ui.solo.value && <p class="aside">Saat herkes için değişir.</p>}
      <label class="slide">Ses %{Math.round(s.volume * 100)}<input type="range" min={0} max={1} step={0.05} value={s.volume} onInput={(e) => ui.change({ volume: Number(e.currentTarget.value) })} /></label>
      <label class="tick"><input type="checkbox" checked={s.bubbles} onChange={(e) => ui.change({ bubbles: e.currentTarget.checked })} />Konuşma balonlarını göster</label>
      {!TEL.on && <label class="tick"><input type="checkbox" checked={s.blur} onChange={(e) => ui.change({ blur: e.currentTarget.checked })} />Hızlanınca hareket bulanıklığı</label>}
      <label class="slide">{TEL.on ? 'Bakış hızı' : 'Fare hızı'} {s.mouse.toFixed(1).replace('.', ',')}<input type="range" min={0.3} max={2.5} step={0.1} value={s.mouse} onInput={(e) => ui.change({ mouse: Number(e.currentTarget.value) })} /></label>
      <button type="button" class="plain" onClick={() => (ui.panel.value = 'hakkinda')}>Hakkında, gizlilik, kaynaklar</button>
    </Window>
  );
}

/** What a phone can choose instead of the three levels: they all stay within what its memory allows. */
function PhoneSettings() {
  const s = ui.settings.value;
  const look = [['kendi', 'Kendiliğinden'], ['hafif', 'Hafif'], ['guzel', 'Güzel']] as const;
  const steer = [['cubuk', 'Çubuk'], ['dugme', 'İki düğme']] as const;
  return (
    <>
      <fieldset class="choice">
        <legend>Görüntü</legend>
        {look.map(([v, label]) => <label key={v}><input type="radio" name="telefon" checked={s.telefon === v} onChange={() => ui.change({ telefon: v })} /><span>{label}</span></label>)}
      </fieldset>
      <label class="tick"><input type="checkbox" checked={s.kare30} onChange={(e) => ui.change({ kare30: e.currentTarget.checked })} />Pili koru (saniyede 30 kare)</label>
      <fieldset class="choice">
        <legend>Direksiyon</legend>
        {steer.map(([v, label]) => <label key={v}><input type="radio" name="direksiyon" checked={s.direksiyon === v} onChange={() => ui.change({ direksiyon: v })} /><span>{label}</span></label>)}
      </fieldset>
      <p class="aside">Ses gelmiyorsa telefonun yanındaki sessiz anahtarına bak.</p>
    </>
  );
}

const KEYS: [string, [string, string][]][] = [
  ['Yaya', [['W A S D', 'Yürü'], ['Shift', 'Koş'], ['Boşluk', 'Zıpla'], ['F', 'En yakın araca bin, otur, hayvanı sev'], ['G', 'Yolcu koltuğuna otur']]],
  ['Araçta', [['W S', 'Gaz, fren ve geri'], ['A D', 'Direksiyon'], ['Boşluk', 'El freni'], ['H', 'Korna'], ['L', 'Farlar'], ['F', 'İn']]],
  ['Her yerde', [['Fare', 'Etrafa bak'], ['Tekerlek', 'Yaklaş, uzaklaş'], ['C', 'Kamerayı değiştir'], ['R', 'En yakın yola dön'], ['B', 'Baktığın yer böyle değilse yaz'], ['M', 'Harita'], ['T', 'Sohbet'], ['K', 'Karakterin'], ['V', 'Fotoğraf çek'], ['P', 'Ayarlar'], ['F1', 'Tuşlar']]],
];
function Help({ close }: { close: () => void }) {
  return (
    <Window title="Tuşlar" close={close} wide>
      <div class="keys">
        {KEYS.map(([title, list]) => (
          <section key={title}>
            <h3>{title}</h3>
            <dl>{list.filter(([k]) => k !== 'T' || ui.friend.value).map(([k, v]) => <div key={k}><dt>{k.split(' ').map((x) => <kbd key={x}>{x}</kbd>)}</dt><dd>{v}</dd></div>)}</dl>
          </section>
        ))}
      </div>
    </Window>
  );
}
