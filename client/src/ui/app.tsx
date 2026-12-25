import '@fontsource-variable/overpass/index.css';
import './style.css';
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { CHAT_MAX, NAME_MAX, type ErrorCode } from '@shared/protocol';
import type { Game } from '../game/game';
import type { Quality } from '../game/worldApi';
import type { Who } from '../net/net';
import { BigMap, MiniMap } from './maps';
import * as ui from './state';

const COLORS = ['#1f6fd6', '#d23b32', '#1f9d61', '#e08a00', '#8a4fd0', '#d14a8b', '#1796a6', '#6d7783'];
const WHY: Record<ErrorCode, string> = {
  kod: 'Grup kodu yanlış.', dolu: 'Şehir dolu, en çok 8 kişi girebiliyor.', surum: 'Oyun güncellendi. Sayfayı yenile.', baska: 'Oyun başka bir sekmede açıldı.',
  hiz: 'Bağlantı koptu. Yeniden gir.', bekle: 'Çok fazla yanlış kod denendi. Birkaç dakika sonra tekrar dene.', mesaj: 'Bağlantı koptu. Yeniden gir.', sessiz: 'Bağlantı koptu. Yeniden gir.',
};

export interface Actions { join(who: Who): void }

export function mount(root: HTMLElement, game: Game, actions: Actions): void {
  render(<App game={game} actions={actions} />, root);
}

function App({ game, actions }: { game: Game; actions: Actions }) {
  if (ui.failure.value) return <div class="fail"><h1>Şehir açılamadı</h1><p>{ui.failure.value}</p><button onClick={() => location.reload()}>Yeniden dene</button></div>;
  return ui.phase.value === 'giris' ? <Join actions={actions} /> : <Hud game={game} />;
}

function Join({ actions }: { actions: Actions }) {
  const m = ui.me.value;
  const [code, setCode] = useState(m.code);
  const [name, setName] = useState(m.name);
  const [color, setColor] = useState(m.color);
  const [woman, setWoman] = useState(m.woman);
  const [sent, setSent] = useState(false);
  const wrong = ui.netError.value;
  useEffect(() => wrong ? setSent(false) : undefined, [wrong]);
  const p = Math.round(ui.progress.value * 100);
  const busy = sent && !wrong;
  return (
    <main class="join">
      <form
        class="sign"
        onSubmit={(e) => {
          e.preventDefault();
          ui.netError.value = null;
          setSent(true);
          actions.join({ code: code.trim(), name: name.trim(), color, woman });
        }}
      >
        <h1>Biga</h1>
        <label>
          Grup kodu
          <input value={code} onInput={(e) => setCode(e.currentTarget.value)} required={!ui.solo.value} maxLength={64} autoComplete="off" autoCapitalize="off" spellcheck={false} name="kod" />
        </label>
        <label>
          Adın
          <input value={name} onInput={(e) => setName(e.currentTarget.value)} required maxLength={NAME_MAX} autoComplete="nickname" name="ad" />
        </label>
        <fieldset class="choice">
          <legend>Karakterin</legend>
          <label><input type="radio" name="beden" checked={!woman} onChange={() => setWoman(false)} /><span>Erkek</span></label>
          <label><input type="radio" name="beden" checked={woman} onChange={() => setWoman(true)} /><span>Kadın</span></label>
        </fieldset>
        <fieldset>
          <legend>Rengin</legend>
          {COLORS.map((c, i) => (
            <label key={c} class="dot" style={{ '--c': c }}>
              <input type="radio" name="renk" checked={color === c} onChange={() => setColor(c)} aria-label={`Renk ${i + 1}`} />
            </label>
          ))}
        </fieldset>
        {wrong && <p class="wrong" role="alert">{WHY[wrong]}</p>}
        <button type="submit" disabled={busy}>{busy ? (ui.ready.value ? 'Bağlanıyor' : 'Şehir hazır olunca gireceksin') : 'Şehre gir'}</button>
        {!ui.ready.value && <p class="load"><span>Şehir hazırlanıyor</span><span>%{Math.min(99, p)}</span><progress value={ui.progress.value} max={1} aria-label="Yükleniyor" /></p>}
      </form>
      <Credits />
    </main>
  );
}
const Credits = () => <p class="credits">© OpenStreetMap katkıda bulunanlar, Overture Maps, Esri</p>;

function Hud({ game }: { game: Game }) {
  const panel = ui.panel.value;
  const close = (relock = true) => {
    ui.panel.value = 'yok';
    game.input.release();
    // Esc is the way out of the capture, so it must not lead back in.
    if (relock) game.input.lock();
  };
  useEffect(() => {
    if (panel !== 'yok') game.input.unlock();
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement && e.target.type !== 'range';
      if (e.code === 'Escape' && panel !== 'yok') (e.preventDefault(), close(false));
      else if (!typing && !e.repeat && ((panel === 'harita' && e.code === 'KeyM') || (panel === 'ayar' && e.code === 'KeyP') || (panel === 'yardim' && (e.code === 'KeyK' || e.code === 'F1')))) close();
      if (e.code === 'F1') e.preventDefault();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [panel]);

  return (
    <div class="hud">
      <div class="corner">
        <MiniMap game={game} />
        {ui.street.value && <div class="plate">{ui.street.value}</div>}
      </div>
      <div class="top">
        <span class="time">{ui.clock.value}</span>
        <button onClick={() => (ui.panel.value = 'harita')}>Harita <kbd>M</kbd></button>
        <button onClick={() => (ui.panel.value = 'ayar')}>Ayarlar <kbd>P</kbd></button>
        <button onClick={() => (ui.panel.value = 'yardim')}>Tuşlar <kbd>K</kbd></button>
      </div>
      <People game={game} />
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
      {!ui.locked.value && panel === 'yok' && <p class="click">Etrafa bakmak için tıkla</p>}
      <Chat game={game} open={panel === 'sohbet'} close={close} />
      {panel === 'harita' && <BigMap game={game} close={close} />}
      {panel === 'ayar' && <SettingsPanel game={game} close={close} />}
      {panel === 'yardim' && <Help close={close} />}
      <Credits />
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
      <fieldset class="choice">
        <legend>Görüntü kalitesi</legend>
        {q.map(([v, label]) => (
          <label key={v}><input type="radio" name="kalite" checked={s.quality === v} onChange={() => ui.change({ quality: v, auto: false })} /><span>{label}</span></label>
        ))}
      </fieldset>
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
      <p class="aside">Saat herkes için değişir.</p>
      <label class="slide">Ses %{Math.round(s.volume * 100)}<input type="range" min={0} max={1} step={0.05} value={s.volume} onInput={(e) => ui.change({ volume: Number(e.currentTarget.value) })} /></label>
      <label class="tick"><input type="checkbox" checked={s.bubbles} onChange={(e) => ui.change({ bubbles: e.currentTarget.checked })} />Konuşma balonlarını göster</label>
      <label class="slide">Fare hızı {s.mouse.toFixed(1).replace('.', ',')}<input type="range" min={0.3} max={2.5} step={0.1} value={s.mouse} onInput={(e) => ui.change({ mouse: Number(e.currentTarget.value) })} /></label>
    </Window>
  );
}

const KEYS: [string, [string, string][]][] = [
  ['Yaya', [['W A S D', 'Yürü'], ['Shift', 'Koş'], ['Boşluk', 'Zıpla'], ['F', 'En yakın araca bin'], ['G', 'Yolcu koltuğuna otur']]],
  ['Araçta', [['W S', 'Gaz, fren ve geri'], ['A D', 'Direksiyon'], ['Boşluk', 'El freni'], ['H', 'Korna'], ['L', 'Farlar'], ['F', 'İn']]],
  ['Her yerde', [['Fare', 'Etrafa bak'], ['Tekerlek', 'Yaklaş, uzaklaş'], ['C', 'Kamerayı değiştir'], ['R', 'En yakın yola dön'], ['M', 'Harita'], ['T', 'Sohbet'], ['P', 'Ayarlar']]],
];
function Help({ close }: { close: () => void }) {
  return (
    <Window title="Tuşlar" close={close} wide>
      <div class="keys">
        {KEYS.map(([title, list]) => (
          <section key={title}>
            <h3>{title}</h3>
            <dl>{list.map(([k, v]) => <div key={k}><dt>{k.split(' ').map((x) => <kbd key={x}>{x}</kbd>)}</dt><dd>{v}</dd></div>)}</dl>
          </section>
        ))}
      </div>
    </Window>
  );
}
function Window({ title, close, wide, children }: { title: string; close: () => void; wide?: boolean; children: preact.ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div class="shade" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div class={`window${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header><h2>{title}</h2><button onClick={close}>Kapat</button></header>
        {children}
      </div>
    </div>
  );
}
