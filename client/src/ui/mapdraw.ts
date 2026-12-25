import type { Road, WorldData } from '@shared/world';
import { playArea } from '../game/border';
import type { Line } from '../game/lines';

export interface MapView { x: number; z: number; /** Pixels per metre. */ k: number; w: number; h: number }
interface Shape { p: number[]; x0: number; z0: number; x1: number; z1: number }
interface Drawn { buildings: (Shape & { fill: string })[]; roads: (Shape & { r: Road; major: boolean })[]; areas: (Shape & { fill: string })[]; water: (Shape & { w: number; name?: string })[]; play: number[] }

const PAPER = '#e8e4d9';
const GREEN = { park: '#bfd8a4', grass: '#d0dfb6', forest: '#aecb95', pitch: '#b4d6a0', cemetery: '#c8d3b4', farmland: '#e0dfc0', plaza: '#dccfb9', parking: '#dcdad4', industrial: '#dcd8d2' };
const cache = new WeakMap<WorldData, Drawn>();

function box(p: number[]): Shape {
  const s = { p, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
  for (let i = 0; i < p.length; i += 2) {
    s.x0 = Math.min(s.x0, p[i]!);
    s.x1 = Math.max(s.x1, p[i]!);
    s.z0 = Math.min(s.z0, p[i + 1]!);
    s.z1 = Math.max(s.z1, p[i + 1]!);
  }
  return s;
}
function prepare(d: WorldData): Drawn {
  let c = cache.get(d);
  if (!c) {
    const major = /^(motorway|trunk|primary|secondary|tertiary)/;
    c = {
      buildings: d.buildings.map((b) => ({ ...box(b.p), fill: b.kind === 'mosque' ? '#9db7b3' : b.kind === 'school' || b.kind === 'public' ? '#c9b48e' : '#d0c5b4' })),
      roads: d.roads.map((r) => ({ ...box(r.p), r, major: major.test(r.cls) })),
      areas: d.areas.map((a) => ({ ...box(a.p), fill: GREEN[a.kind] ?? '#ddd' })),
      water: d.water.map((w) => ({ ...box(w.p), w: w.w, ...(w.name ? { name: w.name } : {}) })),
      play: playArea(d),
    };
    cache.set(d, c);
  }
  return c;
}

/** The town as a map, north up. Sizes are read from the data; nothing here knows Biga. */
export function drawMap(g: CanvasRenderingContext2D, d: WorldData, v: MapView, labels: boolean, lines: readonly Line[] = []): void {
  const m = prepare(d);
  const X = (x: number) => (x - v.x) * v.k + v.w / 2;
  const Z = (z: number) => (z - v.z) * v.k + v.h / 2;
  const rx = v.w / 2 / v.k;
  const rz = v.h / 2 / v.k;
  const seen = (s: Shape, pad = 0) => s.x1 + pad > v.x - rx && s.x0 - pad < v.x + rx && s.z1 + pad > v.z - rz && s.z0 - pad < v.z + rz;
  const line = (p: number[]) => {
    g.moveTo(X(p[0]!), Z(p[1]!));
    for (let i = 2; i < p.length; i += 2) g.lineTo(X(p[i]!), Z(p[i + 1]!));
  };
  g.fillStyle = PAPER;
  g.fillRect(0, 0, v.w, v.h);
  for (const a of m.areas) {
    if (!seen(a)) continue;
    g.fillStyle = a.fill;
    g.beginPath();
    line(a.p);
    g.fill();
  }
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = '#94c3d8';
  for (const w of m.water) {
    if (!seen(w, w.w)) continue;
    g.lineWidth = Math.max(1.2, w.w * v.k);
    g.beginPath();
    line(w.p);
    g.stroke();
  }
  if (v.k > 0.28) {
    const fills = new Map<string, Shape[]>();
    for (const b of m.buildings) if (seen(b)) (fills.get(b.fill) ?? fills.set(b.fill, []).get(b.fill)!).push(b);
    for (const [fill, list] of fills) {
      g.fillStyle = fill;
      g.beginPath();
      for (const b of list) line(b.p);
      g.fill('nonzero');
    }
  }
  const roads = m.roads.filter((r) => seen(r, 10) && (r.major || r.r.car ? v.k > 0.12 || r.major : v.k > 0.5));
  const width = (r: (typeof roads)[number]) => Math.max(r.major ? 2.4 : r.r.car ? 1 : 0.7, r.r.w * v.k);
  for (const pass of [0, 1, 2]) {
    for (const major of [false, true]) {
      g.beginPath();
      for (const r of roads) {
        if (r.major !== major || (pass === 2) !== !r.r.car) continue;
        // Widths differ, so every street is its own stroke.
        g.beginPath();
        line(r.p);
        g.lineWidth = width(r) + (pass === 0 ? Math.min(2.4, 1 + v.k) : 0);
        g.strokeStyle = pass === 0 ? (major ? '#c2952f' : '#bfb8a8') : pass === 2 ? '#c9bfae' : major ? '#fbd976' : '#ffffff';
        g.stroke();
      }
    }
  }
  // Beyond the border the map fades out.
  g.fillStyle = 'rgba(70,74,80,0.42)';
  g.beginPath();
  g.rect(0, 0, v.w, v.h);
  line(m.play);
  g.closePath();
  g.fill('evenodd');
  g.strokeStyle = '#c8322b';
  g.lineWidth = labels ? 2.5 : 3;
  g.setLineDash([10, 7]);
  g.beginPath();
  line(m.play);
  g.closePath();
  g.stroke();
  g.setLineDash([]);

  if (!labels) return;
  // Minibus lines side by side where they share a street, stops as white discs.
  lines.forEach((l, i) => {
    const off = (i - (lines.length - 1) / 2) * 3.6;
    g.strokeStyle = l.color;
    g.lineWidth = v.k > 0.5 ? 3.4 : 2.4;
    g.globalAlpha = 0.85;
    g.beginPath();
    for (let q = 0; q < l.path.length; q += 2) g.lineTo(X(l.path[q]!) + off, Z(l.path[q + 1]!) + off);
    g.stroke();
    g.globalAlpha = 1;
  });
  const boxes: [number, number, number, number][] = [];
  const free = (x: number, y: number, w: number, h: number) => {
    if (boxes.some(([a, b, c, e]) => x < c && x + w > a && y < e && y + h > b)) return false;
    boxes.push([x, y, x + w, y + h]);
    return true;
  };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 12.5px "Overpass Variable", sans-serif';
  const known = new Set<string>();
  for (const l of lines) for (const s of l.stops) {
    const [x, y] = [X(s.x), Z(s.z)];
    if (known.has(s.name) || x < 0 || y < 0 || x > v.w || y > v.h) continue;
    known.add(s.name);
    g.lineWidth = 3.5;
    g.strokeStyle = '#14181d';
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(x, y, 5.5, 0, 7);
    g.fill();
    g.stroke();
    const w = g.measureText(s.name).width;
    if (!free(x - w / 2, y - 25, w, 32)) continue;
    g.strokeStyle = 'rgba(255,255,255,0.92)';
    g.lineWidth = 4;
    g.strokeText(s.name, x, y - 16);
    g.fillStyle = '#14181d';
    g.fillText(s.name, x, y - 16);
  }
  g.lineWidth = 3.5;
  g.strokeStyle = 'rgba(255,255,255,0.88)';
  const named = new Set<string>();
  // The river: its name once per stretch of the picture, along the water.
  g.font = 'italic 650 14px "Overpass Variable", sans-serif';
  for (const w of m.water) {
    if (!w.name || !seen(w)) continue;
    const width = g.measureText(w.name).width;
    for (let i = 0; i + 3 < w.p.length; i += 2) {
      const x = X((w.p[i]! + w.p[i + 2]!) / 2);
      const y = Z((w.p[i + 1]! + w.p[i + 3]!) / 2);
      const key = `${w.name}|${Math.round(y / 330)}|${Math.round(x / 330)}`;
      if (x < 60 || x > v.w - 60 || y < 60 || y > v.h - 60 || named.has(key) || !free(x - width / 2, y - 9, width, 18)) continue;
      named.add(key);
      let a = Math.atan2(w.p[i + 3]! - w.p[i + 1]!, w.p[i + 2]! - w.p[i]!);
      if (a > Math.PI / 2) a -= Math.PI;
      if (a < -Math.PI / 2) a += Math.PI;
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.strokeText(w.name, 0, 1);
      g.fillStyle = '#1d5f80';
      g.fillText(w.name, 0, 1);
      g.restore();
    }
  }
  for (const r of [...roads].sort((a, b) => Number(b.major) - Number(a.major) || b.r.w - a.r.w)) {
    if (!r.r.name || (!r.major && v.k < 0.7)) continue;
    // Written along the longest straight piece in view.
    let best = 0;
    let at = 0;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const cx = (r.p[i]! + r.p[i + 2]!) / 2;
      const cz = (r.p[i + 1]! + r.p[i + 3]!) / 2;
      if (Math.abs(cx - v.x) > rx * 0.92 || Math.abs(cz - v.z) > rz * 0.92) continue;
      const l = Math.hypot(r.p[i + 2]! - r.p[i]!, r.p[i + 3]! - r.p[i + 1]!);
      if (l > best) (best = l), (at = i);
    }
    g.font = `${r.major ? 650 : 550} ${r.major ? 13 : 11.5}px "Overpass Variable", sans-serif`;
    const w = g.measureText(r.r.name).width;
    const x = X((r.p[at]! + r.p[at + 2]!) / 2);
    const y = Z((r.p[at + 1]! + r.p[at + 3]!) / 2);
    const key = `${r.r.name}|${Math.round(x / 420)}|${Math.round(y / 420)}`;
    if (!best || named.has(key) || (best * v.k < w * 0.45 && v.k < 2) || !free(x - w / 2, y - 9, w, 18)) continue;
    named.add(key);
    let a = Math.atan2(r.p[at + 3]! - r.p[at + 1]!, r.p[at + 2]! - r.p[at]!);
    if (a > Math.PI / 2) a -= Math.PI;
    if (a < -Math.PI / 2) a += Math.PI;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.strokeText(r.r.name, 0, 1);
    g.fillStyle = r.major ? '#5b430c' : '#3f4348';
    g.fillText(r.r.name, 0, 1);
    g.restore();
  }
  if (v.k < 1.5) return;
  g.font = '600 11px "Overpass Variable", sans-serif';
  let n = 0;
  for (const p of [...d.places].sort((a, b) => b.conf - a.conf)) {
    if (Math.abs(p.x - v.x) > rx || Math.abs(p.z - v.z) > rz || n > 160) continue;
    const x = X(p.x);
    const y = Z(p.z);
    const w = g.measureText(p.name).width;
    if (!free(x - w / 2, y - 4, w, 20)) continue;
    n++;
    g.fillStyle = '#0b4da2';
    g.beginPath();
    g.arc(x, y, 3, 0, 7);
    g.fill();
    g.strokeText(p.name, x, y + 11);
    g.fillText(p.name, x, y + 11);
  }
}

/** Arrow for a player; yaw 0 looks up. */
export function arrow(g: CanvasRenderingContext2D, x: number, y: number, yaw: number, color: string, size: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(-yaw);
  g.beginPath();
  g.moveTo(0, -size);
  g.lineTo(size * 0.75, size * 0.8);
  g.lineTo(0, size * 0.42);
  g.lineTo(-size * 0.75, size * 0.8);
  g.closePath();
  g.fillStyle = color;
  g.strokeStyle = '#fff';
  g.lineWidth = 2.4;
  g.lineJoin = 'round';
  g.stroke();
  g.fill();
  g.restore();
}
