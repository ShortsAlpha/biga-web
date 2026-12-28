import { useEffect, useRef } from 'preact/hooks';
import type { Game } from '../game/game';
import { clamp } from '../game/math';
import { PAPER, arrow, drawMap } from './mapdraw';
import * as ui from './state';
import { TEL } from '../telefon/butce';

/** Side of the prepared picture in metres and its sharpness; it is drawn anew when the player nears its edge. */
const PATCH = 460;
const SHARP = 1.9;

/** The round paper map in the corner; the way one looks is up. */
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
      if (skip++ % (TEL.on ? 3 : 2) || ui.air.value) return;
      const r = Math.min(2, devicePixelRatio);
      const s = Math.round(c.clientWidth * r);
      if (!s) return;
      if (c.width !== s) c.width = c.height = s;
      const me = game.dots()[0]!;
      if (at.x === Infinity || Math.hypot(me.x - at.x, me.z - at.z) > 70) {
        at = { x: me.x, z: me.z };
        drawMap(pg, game.world.data, { x: at.x, z: at.z, k: SHARP, w: patch.width, h: patch.height });
      }
      // Further out when fast.
      zoom += (1 / (1 + clamp((ui.speed.value ?? 0) - 30, 0, 90) / 110) - zoom) * 0.05;
      const k = (s / 150) * zoom;
      const yaw = game.heading;
      const [px, py] = [s / 2, s * 0.56];
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = PAPER;
      g.fillRect(0, 0, s, s);
      g.translate(px, py);
      g.rotate(yaw);
      g.scale(k / SHARP, k / SHARP);
      g.drawImage(patch, -patch.width / 2 - (me.x - at.x) * SHARP, -patch.height / 2 - (me.z - at.z) * SHARP);
      g.setTransform(1, 0, 0, 1, 0, 0);
      const m = ui.mark.value;
      if (m) {
        // The target stays on the rim when it is further away.
        const [dx, dz] = [(m.x - me.x) * k, (m.z - me.z) * k];
        const [x, y] = [px + dx * Math.cos(yaw) - dz * Math.sin(yaw) - s / 2, py + dx * Math.sin(yaw) + dz * Math.cos(yaw) - s / 2];
        const l = Math.min(1, (s / 2 - 10 * r) / (Math.hypot(x, y) || 1));
        g.fillStyle = '#ff9d00';
        g.strokeStyle = '#fff';
        g.lineWidth = 2 * r;
        g.beginPath();
        g.arc(s / 2 + x * l, s / 2 + y * l, 5.5 * r, 0, 7);
        g.fill();
        g.stroke();
      }
      arrow(g, px, py, me.yaw - yaw, '#0b4da2', 9 * r);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} class="mini" aria-hidden="true" />;
}
