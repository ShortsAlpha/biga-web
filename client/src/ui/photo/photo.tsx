import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Game } from '../../game/game';
import { POSES, type PoseName } from '../../game/pozlar';
import { cekildi } from '../../net/olcum';
import { Icon } from '../icons';
import * as ui from '../state';
import { develop } from './develop';
import { CREDITS, FORMATS, GREETING, SITE, firstFormat, fit, formatOf, sheet, type Box, type FormatId, type Line } from './formats';
import { LOOKS, PAPER, lookOfPhoto, styleOf, type LookId } from './looks';
import { Shot } from './shot';

const clock = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`;
const TABS = [['kadraj', 'Kadraj'], ['isik', 'Işık'], ['poz', 'Poz']] as const;

/** The photo mode: the canvas becomes the picture itself, so what one sees is what one gets. */
export function Photo({ game, close }: { game: Game; close: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [format, setFormat] = useState<FormatId>(() => firstFormat(innerWidth, innerHeight));
  const [look, setLook] = useState<LookId>('dogal');
  const [hour, setHour] = useState<number | null>(null);
  /** The player has set the clock himself; a look then leaves it alone. */
  const ownHour = useRef(false);
  const [pose, setPose] = useState<PoseName | null>(null);
  const [figure, setFigure] = useState(true);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('kadraj');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const touch = useMemo(() => matchMedia('(pointer: coarse)').matches, []);
  const stands = useMemo(() => game.canPose, []);
  const f = formatOf(format);
  const l = lookOfPhoto(look);
  const s = sheet(f, l.paper);
  const at = box && fit(s.w, s.h, box);

  useLayoutEffect(() => {
    const canvas = game.renderer.domElement;
    const before = canvas.style.cssText;
    if (!game.shoot(true)) return void close();
    if (stands) (setPose('selam'), game.strike('selam'));
    document.body.classList.add('shooting');
    // What was said before has nothing to do with the picture and would lie on it.
    ui.note.value = '';
    const measure = () => {
      const r = stage.current!.getBoundingClientRect();
      setBox({ x: r.left, y: r.top, w: r.width, h: r.height });
    };
    measure();
    const eye = new ResizeObserver(measure);
    eye.observe(stage.current!);
    return () => {
      eye.disconnect();
      document.body.classList.remove('shooting');
      canvas.style.cssText = before;
      game.shoot(false);
    };
  }, []);
  // The canvas lies exactly where the town is on the sheet.
  useLayoutEffect(() => {
    if (!at || at.w < 20) return;
    const t = { x: at.x + s.town.x * at.scale, y: at.y + s.town.y * at.scale, w: s.town.w * at.scale, h: s.town.h * at.scale };
    Object.assign(game.renderer.domElement.style, { inset: 'auto', left: `${t.x}px`, top: `${t.y}px`, width: `${t.w}px`, height: `${t.h}px`, filter: styleOf(l) });
    game.frameShot(t.w, t.h);
  }, [box, format, look]);
  useEffect(() => {
    if (game.photo) game.photo.hour = hour;
  }, [hour]);

  const pick = (id: LookId) => {
    setLook(id);
    const h = lookOfPhoto(id).hour;
    if (h !== undefined) (setHour(h), (ownHour.current = false));
    else if (!ownHour.current) setHour(null);
  };
  const stand = (p: PoseName | null) => (setPose(p), game.strike(p), show(true));
  const show = (on: boolean) => (setFigure(on), game.photo?.show(on));
  const shoot = async () => {
    if (busy || blob) return;
    setBusy(true);
    try {
      const town = game.snap(s.town.w, s.town.h);
      if (!town) throw new Error('boş');
      setBlob(await develop(town, f, l));
      cekildi();
    } catch (e) {
      console.warn('Resim çekilemedi', e);
      ui.tell('Resim çekilemedi, bir daha dene');
    }
    setBusy(false);
  };

  // --- hands
  const hands = useRef(new Map<number, { x: number; y: number }>());
  const now = useRef({ shoot, close, blob });
  now.current = { shoot, close, blob };
  useEffect(() => {
    const down = new Set<string>();
    const key = (e: KeyboardEvent) => {
      if (now.current.blob || e.ctrlKey || e.metaKey) return;
      const field = e.target instanceof HTMLInputElement;
      if (e.code === 'KeyV' && !e.repeat) now.current.close();
      else if ((e.code === 'Enter' || e.code === 'Space') && !field && !(e.target instanceof HTMLButtonElement)) (e.preventDefault(), e.repeat || void now.current.shoot());
      else if (/^(Key[WASDQE]|Arrow)/.test(e.code) && !field) (e.preventDefault(), down.add(e.code));
    };
    const up = (e: KeyboardEvent) => down.delete(e.code);
    const none = () => down.clear();
    const axis = (a: string[], b: string[]) => (a.some((k) => down.has(k)) ? 1 : 0) - (b.some((k) => down.has(k)) ? 1 : 0);
    let raf = 0;
    let before = performance.now();
    const step = () => {
      raf = requestAnimationFrame(step);
      const t = performance.now();
      const d = Math.min(0.1, (t - before) / 1000) * 2.4;
      before = t;
      const [x, y, z] = [axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']), axis(['KeyE'], ['KeyQ']), axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown'])];
      if (x || y || z) game.step(x * d, y * d, z * d);
    };
    step();
    addEventListener('keydown', key);
    addEventListener('keyup', up);
    addEventListener('blur', none);
    return () => (cancelAnimationFrame(raf), removeEventListener('keydown', key), removeEventListener('keyup', up), removeEventListener('blur', none));
  }, []);

  const mark = (line: Line) => ({ left: `${line.x * at!.scale}px`, top: `${line.y * at!.scale}px`, fontSize: `${line.size * at!.scale}px` });
  return (
    <div class="photo" role="dialog" aria-label="Fotoğraf modu">
      <div class="bar">
        <p>{touch ? (figure ? 'Sürükle: etrafında dön. İki parmak: yaklaş, kaydır.' : 'Sürükle: etrafa bak. İki parmak: ilerle, kaydır.') : figure ? 'Sürükle: etrafında dön. Tekerlek: yaklaş. A D Q E: kaydır.' : 'Sürükle: etrafa bak. W A S D: ilerle. Q E: alçal, yüksel.'}</p>
        <button type="button" class="shut" onClick={close} aria-label="Fotoğraf modunu kapat"><Icon name="kapat" /></button>
      </div>
      <div
        class="stage" ref={stage} onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          hands.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={(e) => {
          const p = hands.current.get(e.pointerId);
          const cam = game.photo;
          if (!p || !cam) return;
          const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
          const other = [...hands.current].find(([id]) => id !== e.pointerId)?.[1];
          if (other) {
            const [a, b] = [Math.hypot(p.x - other.x, p.y - other.y), Math.hypot(e.clientX - other.x, e.clientY - other.y)];
            game.nearer((Math.log(Math.max(1, a)) - Math.log(Math.max(1, b))) * 6);
            // Each finger moves the picture by half of its way.
            game.step(-dx * 0.004, dy * 0.004, 0);
          } else if (e.buttons & 2) game.step(-dx * 0.006, dy * 0.006, 0);
          else {
            // Round the person the scene follows the finger; looking around it does so too.
            const k = figure ? 0.0062 : 0.0036;
            cam.look(figure ? -dx * k : dx * k, figure ? -dy * k : dy * k);
          }
          (p.x = e.clientX), (p.y = e.clientY);
        }}
        onPointerUp={(e) => hands.current.delete(e.pointerId)} onPointerCancel={(e) => hands.current.delete(e.pointerId)}
        onWheel={(e) => (e.preventDefault(), game.nearer(Math.max(-3, Math.min(3, e.deltaY / (e.deltaMode ? 3 : 100)))))}
      />
      {at && (
        <div
          class={`pane${l.paper ? ' paper' : ''}`} aria-hidden="true"
          style={{ left: `${at.x}px`, top: `${at.y}px`, width: `${at.w}px`, height: `${at.h}px`, ...(l.paper ? { borderColor: PAPER, borderStyle: 'solid', borderWidth: `${s.town.y * at.scale}px ${s.town.x * at.scale}px ${(s.h - s.town.y - s.town.h) * at.scale}px` } : {}) }}
        >
          {l.corners && <i style={{ '--dark': l.corners }} />}
          <div class="marks" style={l.paper ? { inset: `${-s.town.y * at.scale}px ${-s.town.x * at.scale}px ${-(s.h - s.town.y - s.town.h) * at.scale}px` } : undefined}>
            {s.greeting && <b class="greeting" style={mark(s.greeting)}>{GREETING}</b>}
            <span class="site" style={mark(s.site)}>{SITE}</span>
            <span class="source" style={mark(s.credits)}>{CREDITS}</span>
          </div>
        </div>
      )}
      <div class="bench sign">
        <div class="tabs" role="tablist">
          {TABS.map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{name}</button>)}
        </div>
        <div class="tray">
          {tab === 'kadraj' && <div class="picks" role="group" aria-label="Resmin biçimi">{FORMATS.map((q) => <button key={q.id} type="button" aria-pressed={q.id === format} onClick={() => setFormat(q.id)}><i class="shape" style={{ aspectRatio: `${q.w} / ${q.h}` }} />{q.name}</button>)}</div>}
          {tab === 'isik' && (
            <>
              <div class="picks" role="group" aria-label="Görünüm">{LOOKS.map((q) => <button key={q.id} type="button" aria-pressed={q.id === look} onClick={() => pick(q.id)}>{q.name}</button>)}</div>
              <label class="slide clock">
                <span>{hour === null ? 'Şu anki saat' : `Saat ${clock(hour)}`}</span>
                <input type="range" min={0} max={23.75} step={0.25} value={hour ?? new Date().getHours()} onInput={(e) => (setHour(Number(e.currentTarget.value)), (ownHour.current = true))} />
                {hour !== null && <button type="button" class="plain" onClick={() => (setHour(null), (ownHour.current = false))}>Şu an</button>}
              </label>
            </>
          )}
          {tab === 'poz' && (
            <div class="picks" role="group" aria-label="Poz">
              {stands && (Object.keys(POSES) as PoseName[]).map((p) => <button key={p} type="button" aria-pressed={figure && p === pose} onClick={() => stand(p)}>{POSES[p]}</button>)}
              <button type="button" aria-pressed={figure && !pose} onClick={() => stand(null)}>{stands ? 'Olduğu gibi' : 'Arabayla'}</button>
              <button type="button" aria-pressed={!figure} onClick={() => show(false)}>Ben olmayayım</button>
            </div>
          )}
        </div>
        <button type="button" class="shutter" disabled={busy} onClick={() => void shoot()} aria-label="Çek" />
      </div>
      {busy && <div class="flash" />}
      {blob && <Shot blob={blob} name="foto" back="Bir daha çek" again={() => setBlob(null)} />}
    </div>
  );
}
