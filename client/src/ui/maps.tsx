import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Game } from '../game/game';
import { clamp } from '../game/math';
import { arrow, drawMap, type MapView } from './mapdraw';
import * as ui from './state';

/** Side of the prepared picture in metres and its sharpness; it is drawn anew when the player nears its edge. */
const PATCH = 460;
const SHARP = 1.7;

export function MiniMap({ game }: { game: Game }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const g = c.getContext('2d')!;
    const patch = document.createElement('canvas');
    patch.width = patch.height = PATCH * SHARP;
    const pg = patch.getContext('2d')!;
    let at = { x: Infinity, z: 0 };
    let raf = 0;
    let skip = 0;
    let zoom = 1;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (skip++ % 2) return;
      const r = Math.min(2, devicePixelRatio);
      const w = c.clientWidth * r;
      const h = c.clientHeight * r;
      if (!w) return;
      if (c.width !== Math.round(w) || c.height !== Math.round(h)) (c.width = w), (c.height = h);
      const [me, ...others] = game.dots();
      if (!me) return;
      if (Math.hypot(me.x - at.x, me.z - at.z) > 70 || at.x === Infinity) {
        at = { x: me.x, z: me.z };
        drawMap(pg, game.world.data, { x: at.x, z: at.z, k: SHARP, w: patch.width, h: patch.height }, false);
      }
      // Further out when fast.
      zoom += (1 / (1 + clamp((ui.speed.value ?? 0) - 30, 0, 90) / 110) - zoom) * 0.05;
      const k = 1.05 * r * zoom;
      const yaw = game.heading;
      const px = w / 2;
      const py = h * 0.6;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#c9c6bd';
      g.fillRect(0, 0, w, h);
      g.translate(px, py);
      g.rotate(yaw);
      g.scale(k / SHARP, k / SHARP);
      g.drawImage(patch, -patch.width / 2 - (me.x - at.x) * SHARP, -patch.height / 2 - (me.z - at.z) * SHARP);
      g.setTransform(1, 0, 0, 1, 0, 0);
      const spot = (x: number, z: number) => {
        const dx = (x - me.x) * k;
        const dz = (z - me.z) * k;
        const X = px + dx * Math.cos(yaw) - dz * Math.sin(yaw);
        const Y = py + dx * Math.sin(yaw) + dz * Math.cos(yaw);
        const b = 11 * r;
        return { x: clamp(X, b, w - b), y: clamp(Y, b, h - b), off: X < b || X > w - b || Y < b || Y > h - b };
      };
      const m = ui.mark.value;
      if (m) {
        const s = spot(m.x, m.z);
        g.fillStyle = '#ff9d00';
        g.strokeStyle = '#fff';
        g.lineWidth = 2 * r;
        g.beginPath();
        g.arc(s.x, s.y, 6 * r, 0, 7);
        g.fill();
        g.stroke();
      }
      for (const o of others) {
        const s = spot(o.x, o.z);
        if (s.off) {
          g.fillStyle = o.color;
          g.strokeStyle = '#fff';
          g.lineWidth = 1.6 * r;
          g.beginPath();
          g.arc(s.x, s.y, 4.5 * r, 0, 7);
          g.fill();
          g.stroke();
        } else arrow(g, s.x, s.y, o.yaw - yaw, o.color, 8 * r);
      }
      arrow(g, px, py, me.yaw - yaw, '#0b4da2', 9.5 * r);
      // North on the rim.
      const n = Math.min(w, h) / 2 - 11 * r;
      const nx = w / 2 + Math.sin(yaw) * n * (w / Math.min(w, h));
      const ny = h / 2 - Math.cos(yaw) * n;
      g.fillStyle = 'rgba(20,24,29,0.75)';
      g.beginPath();
      g.arc(nx, ny, 8 * r, 0, 7);
      g.fill();
      g.fillStyle = '#fff';
      g.font = `700 ${10 * r}px "Overpass Variable"`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('K', nx, ny + r);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} class="mini" aria-hidden="true" />;
}

const plain = (s: string) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '');

export function BigMap({ game, close }: { game: Game; close: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const data = game.world.data;
  const b = data.meta.bounds;
  const [view, setView] = useState(() => ({ x: game.dots()[0]!.x, z: game.dots()[0]!.z, k: 0.9 }));
  const [menu, setMenu] = useState<{ x: number; z: number; px: number; py: number } | null>(null);
  const [text, setText] = useState('');
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight });
  const drag = useRef<{ x: number; y: number; far: number } | null>(null);
  const least = Math.min(size.w / (b.maxX - b.minX), size.h / (b.maxZ - b.minZ)) * 0.9;

  useEffect(() => {
    const f = () => setSize({ w: innerWidth, h: innerHeight });
    addEventListener('resize', f);
    return () => removeEventListener('resize', f);
  }, []);
  const map = useMemo(() => document.createElement('canvas'), []);
  useEffect(() => {
    const r = Math.min(2, devicePixelRatio);
    map.width = size.w * r;
    map.height = size.h * r;
    const g = map.getContext('2d')!;
    g.setTransform(r, 0, 0, r, 0, 0);
    drawMap(g, data, { ...view, ...size } satisfies MapView, true, ui.lines2.value);
  }, [view, size]);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = ref.current;
      if (!c) return;
      if (c.width !== map.width || c.height !== map.height) (c.width = map.width), (c.height = map.height);
      const g = c.getContext('2d')!;
      const r = map.width / size.w;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(map, 0, 0);
      g.setTransform(r, 0, 0, r, 0, 0);
      const X = (x: number) => (x - view.x) * view.k + size.w / 2;
      const Z = (z: number) => (z - view.z) * view.k + size.h / 2;
      const m = ui.mark.value;
      if (m) {
        g.fillStyle = '#ff9d00';
        g.strokeStyle = '#fff';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(X(m.x), Z(m.z), 9, 0, 7);
        g.stroke();
        g.fill();
      }
      for (const d of game.dots().reverse()) {
        arrow(g, X(d.x), Z(d.z), d.yaw, d.me ? '#0b4da2' : d.color, 11);
        g.font = '700 13px "Overpass Variable", sans-serif';
        g.textAlign = 'center';
        g.lineWidth = 4;
        g.strokeStyle = '#fff';
        g.fillStyle = '#14181d';
        const n = d.me ? 'Sen' : d.name;
        g.strokeText(n, X(d.x), Z(d.z) - 18);
        g.fillText(n, X(d.x), Z(d.z) - 18);
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [view, size]);

  const move = (v: typeof view) => setView({ x: clamp(v.x, b.minX, b.maxX), z: clamp(v.z, b.minZ, b.maxZ), k: clamp(v.k, least, 6) });
  const at = (px: number, py: number) => ({ x: view.x + (px - size.w / 2) / view.k, z: view.z + (py - size.h / 2) / view.k });
  const found = useMemo(() => {
    const q = plain(text.trim());
    if (q.length < 2) return [];
    const out = new Map<string, { name: string; sub: string; x: number; z: number }>();
    for (const r of data.roads) if (r.name && !out.has(r.name) && plain(r.name).includes(q)) {
      const i = (r.p.length >> 2) * 2;
      out.set(r.name, { name: r.name, sub: 'Sokak', x: r.p[i]!, z: r.p[i + 1]! });
    }
    for (const p of data.places) if (out.size < 60 && plain(p.name).includes(q)) out.set(`${p.name}${p.x}`, { name: p.name, sub: 'Yer', x: p.x, z: p.z });
    return [...out.values()].sort((x, y) => plain(x.name).indexOf(q) - plain(y.name).indexOf(q)).slice(0, 8);
  }, [text]);
  const inPlay = menu && game.border.contains(menu.x, menu.z);

  return (
    <div class="bigmap">
      <canvas
        ref={ref}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, far: 0 };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          d.far += Math.abs(dx) + Math.abs(dy);
          if (d.far < 5) return;
          (d.x = e.clientX), (d.y = e.clientY);
          setMenu(null);
          move({ ...view, x: view.x - dx / view.k, z: view.z - dy / view.k });
        }}
        onPointerUp={(e) => {
          if (drag.current && drag.current.far < 5) setMenu({ ...at(e.clientX, e.clientY), px: e.clientX, py: e.clientY });
          drag.current = null;
        }}
        onWheel={(e) => {
          e.preventDefault();
          setMenu(null);
          const k = clamp(view.k * 1.22 ** -Math.sign(e.deltaY), least, 6);
          const p = at(e.clientX, e.clientY);
          move({ k, x: p.x - (e.clientX - size.w / 2) / k, z: p.z - (e.clientY - size.h / 2) / k });
        }}
      />
      <div class="mapbar">
        <input type="search" placeholder="Sokak ya da yer ara" value={text} onInput={(e) => setText(e.currentTarget.value)} aria-label="Sokak ya da yer ara" />
        {found.length > 0 && (
          <ul>
            {found.map((f) => (
              <li key={f.name + f.x}>
                <button onClick={() => (move({ x: f.x, z: f.z, k: 2.2 }), setMenu({ x: f.x, z: f.z, px: size.w / 2, py: size.h / 2 }), setText(''))}>
                  {f.name} <small>{f.sub}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {ui.lines2.value.length > 0 && (
        <ul class="legend">
          {ui.lines2.value.map((l) => <li key={l.name}><i style={{ background: l.color }} />{l.name}<small>{l.minutes} dakikada bir</small></li>)}
        </ul>
      )}
      <button class="close" onClick={close}>Kapat <kbd>M</kbd></button>
      {menu && (
        <div class="mapmenu" style={{ left: `${clamp(menu.px, 110, size.w - 110)}px`, top: `${clamp(menu.py + 14, 10, size.h - 120)}px` }}>
          {inPlay ? (
            <>
              <button onClick={() => ((ui.mark.value = { x: menu.x, z: menu.z }), close())}>Hedef koy</button>
              <button onClick={() => (game.teleport(menu.x, menu.z), close())}>Buraya ışınlan</button>
            </>
          ) : <p>Buradan ötesi henüz yok</p>}
          {ui.mark.value && <button onClick={() => ((ui.mark.value = null), setMenu(null))}>Hedefi kaldır</button>}
        </div>
      )}
    </div>
  );
}
