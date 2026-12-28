import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { ease, smooth } from '../game/math';
import { Finder } from './entry';
import { Icon } from './icons';
import { labelsOf, type Label } from './names';
import { askStreet } from './notlar';
import { foundPlace } from './places';
import { isStreet, type Found } from './search';
import * as ui from './state';

const STEP = 1.24;

/** The hands on the camera over the town, and what is written on it. The map itself is the town. */
export function BirdMap({ game, close }: { game: Game; close: () => void }) {
  const { bird } = game;
  const ref = useRef<HTMLDivElement>(null);
  const hands = useRef(new Map<number, { x: number; y: number }>());
  const last = useRef({ t: 0, far: 0, turning: false, click: 0 });
  const [found, setFound] = useState<Found | null>(null);
  const [lines, setLines] = useState(false);
  const touch = useRef(matchMedia('(pointer: coarse)').matches).current;
  /** Place in the picture, -1..1. */
  const at = (x: number, y: number): [number, number] => [(x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2];
  const land = (x: number, z: number, title = '') => {
    if (bird.mode !== 'harita') return;
    if (!game.border.contains(x, z)) return ui.tell('Buradan ötesi henüz yok');
    game.sound.ui('harita');
    game.drop(x, z, title);
  };

  /** To what was searched: a shop from the front, a street in its middle. */
  const landAt = (f: Found) => {
    if (bird.mode !== 'harita') return;
    const p = foundPlace(f, game.world.data, game.world);
    if (!game.border.contains(p.x, p.z)) return ui.tell('Buradan ötesi henüz yok');
    game.sound.ui('harita');
    game.drop(p.x, p.z, f.name, p.yaw);
  };

  useEffect(() => {
    game.rise();
    ref.current?.focus({ preventScroll: true });
    const down = new Set<string>();
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey) return;
      if (/^(Key[WASDQE]|Arrow)/.test(e.code)) (e.preventDefault(), down.add(e.code));
      else if (e.key === '+' || e.key === '=') bird.zoom(-1);
      else if (e.key === '-') bird.zoom(1);
      else if (e.code === 'KeyN') bird.north();
      else if (e.code === 'Enter' && e.target === ref.current) land(bird.x, bird.z);
    };
    const up = (e: KeyboardEvent) => down.delete(e.code);
    const none = () => down.clear();
    const axis = (plus: string[], minus: string[]) => (plus.some((k) => down.has(k)) ? 1 : 0) - (minus.some((k) => down.has(k)) ? 1 : 0);
    let raf = 0;
    let before = performance.now();
    const step = () => {
      raf = requestAnimationFrame(step);
      const now = performance.now();
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      // Until then a second click can still take the first one back.
      if (bird.committed) ui.panel.value = 'yok';
      bird.pan(axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']), axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), dt);
      const turn = axis(['KeyQ'], ['KeyE']);
      if (turn) bird.turn(turn * dt * 1.6);
    };
    step();
    addEventListener('keydown', key);
    addEventListener('keyup', up);
    addEventListener('blur', none);
    return () => (cancelAnimationFrame(raf), removeEventListener('keydown', key), removeEventListener('keyup', up), removeEventListener('blur', none));
  }, []);

  return (
    <div
      class="sky" ref={ref} tabIndex={0} role="application" aria-label="Kuşbakışı harita. Ok tuşlarıyla gez, artı ve eksiyle yaklaş, Q ve E ile dön, Enter ile ortadaki yere in, Escape ile kapat."
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return;
        e.currentTarget.focus({ preventScroll: true });
        e.currentTarget.setPointerCapture(e.pointerId);
        hands.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        Object.assign(last.current, { t: performance.now(), far: hands.current.size > 1 ? 99 : 0, turning: e.button === 2 });
        if (hands.current.size === 1 && e.button !== 2) bird.grab(...at(e.clientX, e.clientY));
        else bird.release(1);
      }}
      onPointerMove={(e) => {
        const p = hands.current.get(e.pointerId);
        if (!p) return;
        const now = performance.now();
        const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
        const l = last.current;
        l.far += Math.hypot(dx, dy);
        const other = [...hands.current].find(([id]) => id !== e.pointerId)?.[1];
        if (other) {
          // Two fingers: apart is closer, round each other turns.
          const [ax, ay, bx, by] = [p.x - other.x, p.y - other.y, e.clientX - other.x, e.clientY - other.y];
          bird.zoom(Math.log(Math.hypot(ax, ay) / Math.max(1, Math.hypot(bx, by))) / Math.log(STEP), ...at((e.clientX + other.x) / 2, (e.clientY + other.y) / 2));
          bird.turn(-(Math.atan2(by, bx) - Math.atan2(ay, ax)));
        } else if (l.turning) bird.turn(dx * 0.005);
        else if (l.far > 5) bird.drag(...at(e.clientX, e.clientY), (now - l.t) / 1000);
        l.t = now;
        (p.x = e.clientX), (p.y = e.clientY);
      }}
      onPointerUp={(e) => {
        if (!hands.current.delete(e.pointerId)) return;
        const l = last.current;
        bird.release((performance.now() - l.t) / 1000);
        if (l.far > 5 || hands.current.size) return;
        const p = bird.under(...at(e.clientX, e.clientY));
        if (l.turning) {
          ui.mark.value = ui.mark.value && Math.hypot(ui.mark.value.x - p.x, ui.mark.value.z - p.z) < bird.h * 0.06 ? null : p;
          return;
        }
        // Twice: not down but north up. The way down has hardly begun by then.
        if (e.timeStamp - l.click < 350 && !bird.committed) return void (game.stay(), bird.north());
        l.click = e.timeStamp;
        land(p.x, p.z);
      }}
      onPointerCancel={(e) => (hands.current.delete(e.pointerId), bird.release(1))}
      onWheel={(e) => (e.preventDefault(), bird.zoom(Math.max(-3, Math.min(3, e.deltaY / (e.deltaMode ? 3 : 100))), ...at(e.clientX, e.clientY)))}
    >
      <Names game={game} found={found} lines={lines} />
      <div class="over" style={{ opacity: ui.above.value }}>
        <div class="seek sign">
          <Finder onPick={(f) => (setFound(f), bird.show(f.x, f.z, isStreet(f) ? 360 : 210), ref.current?.focus({ preventScroll: true }))} lost={{ text: 'Durduğum sokağın adını yazayım', hint: 'Sokağının adını sen de yazabilirsin: önce haritada ona dokun, in.', go: () => askStreet(() => game.settleDown()) }} />
          <button type="button" class="shut" onClick={close} aria-label="Haritayı kapat"><Icon name="kapat" /></button>
        </div>
        {found && <button type="button" class="down go" onClick={() => landAt(found)}>Buraya in: {found.name}</button>}
        <div class="tools">
          <button type="button" onClick={() => bird.north()} aria-label="Kuzeyi yukarı al"><Compass game={game} /></button>
          <button type="button" onClick={() => bird.zoom(-2)} aria-label="Yaklaş"><Icon name="arti" /></button>
          <button type="button" onClick={() => bird.zoom(2)} aria-label="Uzaklaş"><Icon name="eksi" /></button>
          {ui.lines2.value.length > 0 && <button type="button" aria-pressed={lines} onClick={() => setLines(!lines)} aria-label="Minibüs hatları"><Icon name="hat" /></button>}
        </div>
        {lines && (
          <ul class="legend">
            {ui.lines2.value.map((l) => <li key={l.name}><i style={{ background: l.color }} />{l.name}<small>{l.minutes} dakikada bir</small></li>)}
          </ul>
        )}
        <p class="how" hidden={!!found}>{touch ? <><b>Dokun, oraya in.</b> Sürükle gez, iki parmakla yaklaş ve dön.</> : <><b>Tıkla, oraya in.</b> Sürükle gez, tekerlekle yaklaş, sağ tuşla dön.</>}</p>
      </div>
    </div>
  );
}

function Compass({ game }: { game: Game }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    let raf = 0;
    const step = () => {
      raf = requestAnimationFrame(step);
      if (ref.current) ref.current.style.transform = `rotate(${game.bird.yaw}rad)`;
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <svg ref={ref} class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 16 12H8z" fill="#ffb020" /><path d="M12 21.5 8 12h8z" fill="currentColor" /></svg>;
}

interface Shown { l: Label; w: number; a: number; on: boolean; x: number; y: number }
const FONT: Record<Label['kind'], string> = {
  mahalle: '800 23px "Big Shoulders Variable", sans-serif', yer: '700 14px "Overpass Variable", sans-serif', sokak: '650 12.5px "Overpass Variable", sans-serif', dukkan: '550 12px "Overpass Variable", sans-serif',
};
const INK: Record<Label['kind'], string> = { mahalle: '#ffffff', yer: '#ffc845', sokak: '#ffffff', dukkan: '#f3ead4' };

/** All the words over the town on one canvas: always the same size, never on top of each other, fading in and out. */
function Names({ game, found, lines }: { game: Game; found: Found | null; lines: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const now = useRef({ found, lines });
  now.current = { found, lines };
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext('2d')!;
    const { bird, camera, world } = game;
    const list: Shown[] = labelsOf(world.data).map((l) => ({ l, w: 0, a: 0, on: false, x: 0, y: 0 }));
    const heights = new Map<Label, number>();
    const spot = { x: 0, y: 0, ahead: true };
    let e = camera.matrixWorldInverse.elements;
    let raf = 0;
    let before = performance.now();
    let chosen = 0;
    /** From the world into the picture, in CSS pixels. */
    const project = (x: number, y: number, z: number, W: number, H: number) => {
      const [vx, vy, vz] = [e[0]! * x + e[4]! * y + e[8]! * z + e[12]!, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!, e[2]! * x + e[6]! * y + e[10]! * z + e[14]!];
      const p = camera.projectionMatrix.elements;
      spot.ahead = vz < -1;
      spot.x = (1 - (p[0]! * vx) / vz) * 0.5 * W;
      spot.y = (1 + (p[5]! * vy) / vz) * 0.5 * H;
      return spot;
    };
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const share = ui.above.value;
      const t = performance.now();
      const dt = Math.min(0.1, (t - before) / 1000);
      before = t;
      if (!share) {
        if (c.style.opacity !== '0') c.style.opacity = '0';
        return;
      }
      c.style.opacity = String(share);
      const r = Math.min(2, devicePixelRatio);
      const [W, H] = [innerWidth, innerHeight];
      if (c.width !== Math.round(W * r) || c.height !== Math.round(H * r)) (c.width = Math.round(W * r)), (c.height = Math.round(H * r));
      e = camera.matrixWorldInverse.elements;
      g.setTransform(r, 0, 0, r, 0, 0);
      g.clearRect(0, 0, W, H);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (now.current.lines) routes(W, H);
      const { h } = bird;
      const choose = t - chosen > 90;
      if (choose) chosen = t;
      const taken: [number, number, number, number][] = [[W / 2 - 250, 0, W / 2 + 250, 90], [W / 2 - 260, H - 50, W / 2 + 260, H], [W - 74, H - 270, W, H]];
      const free = (x0: number, y0: number, x1: number, y1: number) => !taken.some(([a, b, q, s]) => x0 < q && x1 > a && y0 < s && y1 > b);
      for (const s of list) {
        const { l } = s;
        const wanted = h < l.top * (s.on ? 1.05 : 1);
        if (!wanted && s.a <= 0) continue;
        // Only what is near enough to be read is looked at closely.
        const reach = h * 2.6;
        if (Math.abs(l.x - bird.x) > reach || Math.abs(l.z - bird.z) > reach) {
          s.on = false;
          s.a = 0;
          continue;
        }
        let y = heights.get(l);
        if (y === undefined) heights.set(l, (y = world.groundAt(l.x, l.z) + (l.kind === 'yer' ? 9 : l.kind === 'dukkan' ? 4 : 1)));
        const p = project(l.x, y, l.z, W, H);
        const inside = p.ahead && p.x > -80 && p.x < W + 80 && p.y > -30 && p.y < H + 30;
        s.x = p.x;
        s.y = p.y;
        if (choose) {
          if (!s.w) (g.font = FONT[l.kind]), (s.w = g.measureText(l.kind === 'mahalle' ? l.text.toLocaleUpperCase('tr') : l.text).width);
          // Seen flat, near the horizon, there is no room for names of streets.
          const [half, up] = [s.w / 2 + 7, l.kind === 'mahalle' ? 14 : 10];
          const room = wanted && inside && free(p.x - half, p.y - up, p.x + half, p.y + up);
          s.on = room;
          if (room) taken.push([p.x - half, p.y - up, p.x + half, p.y + up]);
        }
        s.a += ((s.on ? 1 : 0) - s.a) * ease(s.on ? 9 : 14, dt);
        if (s.a < 0.02) {
          s.a = s.on ? s.a : 0;
          continue;
        }
        write(l.kind === 'mahalle' ? l.text.toLocaleUpperCase('tr') : l.text, l.kind, s.x, s.y, s.a * (l.kind === 'mahalle' ? smooth(130, 260, h) * 0.95 + 0.05 : 1));
      }
      const f = now.current.found;
      if (f) {
        const p = project(f.x, world.groundAt(f.x, f.z) + 6, f.z, W, H);
        if (p.ahead) (g.fillStyle = 'rgba(8,30,66,0.86)'), (g.font = '700 16px "Overpass Variable", sans-serif'), pill(f.name, p.x, p.y);
      }
      const m = ui.mark.value;
      if (m) {
        const p = project(m.x, world.groundAt(m.x, m.z), m.z, W, H);
        if (p.ahead) ring(p.x, p.y, 7, '#ff9d00');
      }
      for (const d of game.dots().reverse()) {
        const p = project(d.x, world.groundAt(d.x, d.z) + 2, d.z, W, H);
        if (!p.ahead) continue;
        if (d.me) ring(p.x, p.y, 7, '#e2402f');
        else {
          ring(p.x, p.y, 6.5, d.color);
          write(d.name, 'yer', p.x, p.y - 18, 1, '#ffffff', false);
        }
      }
    };
    const write = (text: string, kind: Label['kind'], x: number, y: number, a: number, ink = INK[kind], dot = kind === 'yer') => {
      g.globalAlpha = a;
      g.font = FONT[kind];
      g.lineJoin = 'round';
      g.lineWidth = kind === 'mahalle' ? 4 : 3.5;
      g.strokeStyle = 'rgba(12,20,30,0.55)';
      g.strokeText(text, x, y);
      g.fillStyle = ink;
      g.fillText(text, x, y);
      if (dot) {
        g.beginPath();
        g.arc(x, y + 12, 2.6, 0, 7);
        g.lineWidth = 2;
        g.stroke();
        g.fill();
      }
      g.globalAlpha = 1;
    };
    const ring = (x: number, y: number, s: number, color: string) => {
      g.beginPath();
      g.arc(x, y, s, 0, 7);
      g.fillStyle = color;
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.shadowColor = 'rgba(0,0,0,0.5)';
      g.shadowBlur = 5;
      g.stroke();
      g.shadowBlur = 0;
      g.fill();
    };
    const pill = (text: string, x: number, y: number) => {
      const w = g.measureText(text).width / 2 + 12;
      g.beginPath();
      g.roundRect(x - w, y - 34, w * 2, 27, 7);
      g.fill();
      g.fillStyle = '#ffc845';
      g.fillText(text, x, y - 19.5);
      ring(x, y, 5, '#ffb020');
    };
    const routes = (W: number, H: number) => {
      ui.lines2.value.forEach((l, i, all) => {
        const off = (i - (all.length - 1) / 2) * 3.6;
        g.beginPath();
        let open = false;
        for (let q = 0; q + 1 < l.path.length; q += 2) {
          const p = project(l.path[q]!, world.groundAt(l.path[q]!, l.path[q + 1]!) + 1, l.path[q + 1]!, W, H);
          if (!p.ahead) open = false;
          else if (open) g.lineTo(p.x + off, p.y + off);
          else g.moveTo(p.x + off, p.y + off), (open = true);
        }
        g.lineJoin = 'round';
        g.strokeStyle = 'rgba(12,20,30,0.5)';
        g.lineWidth = 5.5;
        g.stroke();
        g.strokeStyle = l.color;
        g.lineWidth = 3.2;
        g.stroke();
        for (const s of l.stops) {
          const p = project(s.x, world.groundAt(s.x, s.z) + 1, s.z, W, H);
          if (!p.ahead || p.x < 0 || p.x > W || p.y < 0 || p.y > H) continue;
          g.beginPath();
          g.arc(p.x, p.y, 4.5, 0, 7);
          g.fillStyle = '#fff';
          g.strokeStyle = l.color;
          g.lineWidth = 3;
          g.stroke();
          g.fill();
          if (bird.h < 700) write(s.name, 'sokak', p.x, p.y - 14, 1);
        }
      });
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} class="names" aria-hidden="true" />;
}
