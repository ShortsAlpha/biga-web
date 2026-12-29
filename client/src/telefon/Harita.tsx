import { useEffect, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { Finder } from '../ui/entry';
import { Icon } from '../ui/icons';
import { PAPER, arrow, drawMap } from '../ui/mapdraw';
import { labelsOf, type Label } from '../ui/names';
import { isStreet, type Found } from '../ui/search';
import * as ui from '../ui/state';

/**
 * Telefonun haritası: kâğıt plan. Kuşbakışı şehir bütün binaları birden ister ve iPhone'da sayfayı kapatıyordu; bu ise tek bir küçük
 * resimdir. Sürüklerken yalnız resim kayar, parmak kalkınca yeniden çizilir.
 */
const PAY = 1.3, NET = 1.5;
const YAZI: Record<Label['kind'], string> = { mahalle: '800 21px "Big Shoulders Variable", sans-serif', yer: '700 13px "Overpass Variable", sans-serif', sokak: '650 12px "Overpass Variable", sans-serif', dukkan: '550 11.5px "Overpass Variable", sans-serif' };
const RENK: Record<Label['kind'], string> = { mahalle: '#0b4da2', yer: '#8a4b00', sokak: '#3d4652', dukkan: '#5b5140' };
/** Bir ad bu ölçekten (piksel/metre) itibaren yazılır. */
const DEN: Record<Label['kind'], number> = { mahalle: 0, yer: 0.16, sokak: 0.55, dukkan: 2.1 };

export function Harita({ game, close }: { game: Game; close: () => void }) {
  const kap = useRef<HTMLDivElement>(null);
  const resim = useRef<HTMLCanvasElement>(null);
  const [found, setFound] = useState<Found | null>(null);
  const simdi = useRef<Found | null>(null);
  simdi.current = found;
  const goster = useRef<(x: number, z: number, k: number) => void>(() => {});
  const yakin = useRef<(n: number) => void>(() => {});
  const git = (x: number, z: number, ad = '') => {
    if (!game.border.contains(x, z)) return ui.tell('Buradan ötesi henüz yok');
    ui.panel.value = 'yok';
    void game.hop(x, z, ad);
  };

  useEffect(() => {
    const el = kap.current!, c = resim.current!, g = c.getContext('2d')!;
    const data = game.world.data, ben = game.dots()[0]!;
    /** Ekranın ortası ve ölçek; `cizilen`: resmin çizildiği hâli. */
    const v = { x: ben.x, z: ben.z, k: 0.9 };
    let cizilen = { ...v }, bekleyen = 0, raf = 0;
    const [W, H] = [el.clientWidth, el.clientHeight];
    const w = Math.round(W * PAY), h = Math.round(H * PAY);
    c.width = Math.round(w * NET);
    c.height = Math.round(h * NET);
    c.style.width = `${w}px`;
    c.style.height = `${h}px`;
    const ciz = () => {
      cizilen = { ...v };
      g.setTransform(1, 0, 0, 1, 0, 0);
      drawMap(g, data, { x: v.x, z: v.z, k: v.k * NET, w: c.width, h: c.height });
      g.setTransform(NET, 0, 0, NET, 0, 0);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      const dolu: [number, number, number, number][] = [];
      for (const l of [...labelsOf(data)].sort((a, b) => a.rank - b.rank)) {
        if (v.k < DEN[l.kind]) continue;
        const [x, y] = [(l.x - v.x) * v.k + w / 2, (l.z - v.z) * v.k + h / 2];
        if (x < -40 || y < -20 || x > w + 40 || y > h + 20) continue;
        g.font = YAZI[l.kind];
        const t = l.kind === 'mahalle' ? l.text.toLocaleUpperCase('tr') : l.text, e = g.measureText(t).width / 2 + 5, b = l.kind === 'mahalle' ? 13 : 9;
        if (dolu.some(([p, q, r, s]) => x - e < r && x + e > p && y - b < s && y + b > q)) continue;
        dolu.push([x - e, y - b, x + e, y + b]);
        g.strokeStyle = PAPER;
        g.lineWidth = 4;
        g.strokeText(t, x, y);
        g.fillStyle = RENK[l.kind];
        g.fillText(t, x, y);
      }
      const nokta = (x: number, z: number, renk: string, r: number) => {
        g.beginPath();
        g.arc((x - v.x) * v.k + w / 2, (z - v.z) * v.k + h / 2, r, 0, 7);
        g.fillStyle = renk;
        g.strokeStyle = '#fff';
        g.lineWidth = 3;
        g.stroke();
        g.fill();
      };
      for (const d of game.dots().slice(1)) nokta(d.x, d.z, d.color, 6.5);
      const f = simdi.current;
      if (f) nokta(f.x, f.z, '#e2402f', 9);
      const m = game.dots()[0]!;
      arrow(g, (m.x - v.x) * v.k + w / 2, (m.z - v.z) * v.k + h / 2, m.yaw, '#0b4da2', 11);
      yer();
    };
    /** Çizili resmi bugünkü yerine kaydırır ve büyütür. */
    const yer = () => {
      const o = v.k / cizilen.k;
      c.style.transform = `translate(${(W - w) / 2 + (cizilen.x - v.x) * v.k}px, ${(H - h) / 2 + (cizilen.z - v.z) * v.k}px) scale(${o})`;
    };
    const sonra = (ms = 130) => {
      clearTimeout(bekleyen);
      bekleyen = window.setTimeout(ciz, ms);
    };
    const oyna = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(yer);
      const uzak = Math.hypot(cizilen.x - v.x, cizilen.z - v.z) * v.k > Math.min(W, H) * (PAY - 1) * 0.5;
      sonra(uzak ? 0 : 130);
    };
    const sinir = data.meta.bounds;
    const tut = () => ((v.x = Math.max(sinir.minX, Math.min(sinir.maxX, v.x))), (v.z = Math.max(sinir.minZ, Math.min(sinir.maxZ, v.z))), (v.k = Math.max(0.09, Math.min(5, v.k))));
    const buyut = (o: number, px = W / 2, py = H / 2) => {
      const [x, z] = [v.x + (px - W / 2) / v.k, v.z + (py - H / 2) / v.k];
      v.k = Math.max(0.09, Math.min(5, v.k * o));
      (v.x = x - (px - W / 2) / v.k), (v.z = z - (py - H / 2) / v.k);
      tut();
      oyna();
    };
    goster.current = (x, z, k) => (Object.assign(v, { x, z, k }), tut(), sonra(0));
    yakin.current = (n) => buyut(n);
    const el2 = new Map<number, { x: number; y: number }>();
    let yol = 0;
    const bas = (e: PointerEvent) => {
      if (e.target !== el && e.target !== c) return;
      el.setPointerCapture(e.pointerId);
      el2.set(e.pointerId, { x: e.clientX, y: e.clientY });
      yol = el2.size > 1 ? 99 : 0;
    };
    const kay = (e: PointerEvent) => {
      const p = el2.get(e.pointerId);
      if (!p) return;
      const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
      const o = [...el2].find(([id]) => id !== e.pointerId)?.[1];
      yol += Math.hypot(dx, dy);
      if (o) buyut(Math.max(20, Math.hypot(e.clientX - o.x, e.clientY - o.y)) / Math.max(20, Math.hypot(p.x - o.x, p.y - o.y)), (e.clientX + o.x) / 2, (e.clientY + o.y) / 2);
      if (yol > 6) (v.x -= dx / v.k / (o ? 2 : 1)), (v.z -= dy / v.k / (o ? 2 : 1)), tut(), oyna();
      (p.x = e.clientX), (p.y = e.clientY);
    };
    const kalk = (e: PointerEvent) => {
      if (!el2.delete(e.pointerId) || e.type === 'pointercancel' || el2.size || yol > 6) return;
      git(v.x + (e.clientX - W / 2) / v.k, v.z + (e.clientY - H / 2) / v.k);
    };
    el.addEventListener('pointerdown', bas);
    el.addEventListener('pointermove', kay);
    el.addEventListener('pointerup', kalk);
    el.addEventListener('pointercancel', kalk);
    game.sound.ui('harita');
    ciz();
    return () => (clearTimeout(bekleyen), cancelAnimationFrame(raf), (c.width = c.height = 1));
  }, []);

  return (
    <div class="sky plan" ref={kap} role="application" aria-label="Harita. Dokun, oraya git; sürükle gez, iki parmakla yaklaş.">
      <canvas ref={resim} aria-hidden="true" />
      <div class="over">
        <div class="seek sign">
          <Finder onPick={(f) => ((simdi.current = f), setFound(f), goster.current(f.x, f.z, isStreet(f) ? 1.4 : 2.4))} />
          <button type="button" class="shut" onClick={close} aria-label="Haritayı kapat"><Icon name="kapat" /></button>
        </div>
        <div class="tools">
          <button type="button" onClick={() => yakin.current(1.7)} aria-label="Yaklaş"><Icon name="arti" /></button>
          <button type="button" onClick={() => yakin.current(1 / 1.7)} aria-label="Uzaklaş"><Icon name="eksi" /></button>
        </div>
        {found ? <button type="button" class="down" onClick={() => git(found.x, found.z, found.name)}>Buraya git: {found.name}</button> : <p class="how"><b>Dokun, oraya git.</b> Sürükle gez, iki parmakla yaklaş.</p>}
      </div>
    </div>
  );
}
