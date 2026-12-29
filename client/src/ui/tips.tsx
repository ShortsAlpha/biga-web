import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { Close } from './bits';
import { Guide, WORDS, type Seen, type TipId } from './guide';
import { forgetPlace, readPlace, sendHere } from './send';
import * as ui from './state';

const KEY = 'biga-ipucu';
const kept = (): Seen => {
  try {
    const { ilk, davet, sn } = (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Seen | null) ?? {};
    return { ...(ilk ? { ilk } : {}), ...(davet ? { davet } : {}), ...(sn ? { sn } : {}) };
  } catch {
    return {};
  }
};
/** Words with the keys drawn as keys: "[F] bin". */
const drawn = (text: string) => text.split(/\[([^\]]+)\]/).map((t, i) => (i % 2 ? <kbd key={i}>{t}</kbd> : t));

/** The game's own voice, top middle and out of the way of the thumbs; see guide.ts for what comes when. */
export function Tips({ game }: { game: Game }) {
  const guide = useMemo(() => new Guide(kept(), (s) => ui.save(KEY, s)), []);
  const [tip, setTip] = useState<TipId | null>(null);
  const [done, setDone] = useState(false);
  const did = useRef({ walked: 0, drove: false, mapped: false });
  const touch = ui.dokunma.value;
  useEffect(() => {
    let last = game.standing();
    let before = performance.now();
    const t = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(1, (now - before) / 1000);
      before = now;
      if (document.hidden) return;
      const at = game.standing();
      const d = did.current;
      const step = Math.hypot(at[0] - last[0], at[2] - last[2]);
      last = at;
      // A flight to another place is no walk.
      if (ui.speed.peek() === null && step < 3) d.walked += step;
      if (ui.speed.peek() !== null) d.drove = true;
      if (ui.panel.peek() === 'harita') d.mapped = true;
      setTip(guide.tick(dt, { ...d, busy: ui.panel.peek() !== 'yok' || ui.air.peek() }));
      setDone(guide.done);
    }, 200);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!ui.mapFirst.value || ui.air.value) return;
    ui.mapFirst.value = false;
    ui.panel.value = 'harita';
    ui.tell('Sokağına dokun, oraya in. Sonra “Burası böyle değil”e basıp adını yazabilirsin.', 9000);
  }, [ui.air.value]);
  // A link opened in the tab where one plays: there at once.
  useEffect(() => {
    const link = () => {
      const p = readPlace(location.hash);
      if (!p) return;
      forgetPlace();
      if (game.border.contains(p.x, p.z)) game.teleport(p.x, p.z, p.yaw);
    };
    addEventListener('hashchange', link);
    return () => removeEventListener('hashchange', link);
  }, []);
  if (!tip || ui.panel.value !== 'yok') return null;
  const shut = () => (guide.dismiss(), setTip(null));
  // In a car the speed stands where the words would.
  const low = ui.speed.value === null ? '' : ' low';
  const text = drawn(WORDS[tip][touch ? 'touch' : 'keys']);
  if (tip !== 'davet') return <p class={`tip${done ? ' done' : ''}${low}`} role="status" key={tip}>{text}</p>;
  return (
    <div class={`tip card${low}`} role="status">
      <p>{text}</p>
      <div>
        <button type="button" class="go" onClick={() => (void sendHere(game), shut())}>Arkadaşına gönder</button>
        <button type="button" class="soft" onClick={() => (shut(), (ui.panel.value = 'duzelt'))}>Burası böyle değil</button>
      </div>
      <Close close={shut} />
    </div>
  );
}
