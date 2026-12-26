import type { Road, WorldData } from '@shared/world';

/** A patch of the paper map in the corner: `k` pixels per metre, x and z in its middle, north up. */
export interface MapView { x: number; z: number; k: number; w: number; h: number }
interface Shape { p: number[]; x0: number; z0: number; x1: number; z1: number }
interface Drawn { roads: (Shape & { r: Road; major: boolean })[]; areas: (Shape & { fill: string })[]; water: (Shape & { w: number })[] }

export const PAPER = '#f4edda';
const GREEN: Partial<Record<string, string>> = { park: '#cfdcae', grass: '#dde3c0', forest: '#c6d5a6', pitch: '#cddcaa', cemetery: '#d7dcbd', plaza: '#eadfc4' };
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
      roads: d.roads.map((r) => ({ ...box(r.p), r, major: major.test(r.cls) })).sort((a, b) => Number(a.major) - Number(b.major)),
      areas: d.areas.filter((a) => GREEN[a.kind]).map((a) => ({ ...box(a.p), fill: GREEN[a.kind]! })),
      water: d.water.map((w) => ({ ...box(w.p), w: w.w })),
    };
    cache.set(d, c);
  }
  return c;
}

/** Streets, parks and the river as if printed on paper; nothing else. */
export function drawMap(g: CanvasRenderingContext2D, d: WorldData, v: MapView): void {
  const m = prepare(d);
  const X = (x: number) => (x - v.x) * v.k + v.w / 2;
  const Z = (z: number) => (z - v.z) * v.k + v.h / 2;
  const [rx, rz] = [v.w / 2 / v.k, v.h / 2 / v.k];
  const seen = (s: Shape, pad = 0) => s.x1 + pad > v.x - rx && s.x0 - pad < v.x + rx && s.z1 + pad > v.z - rz && s.z0 - pad < v.z + rz;
  const line = (p: number[]) => {
    g.beginPath();
    g.moveTo(X(p[0]!), Z(p[1]!));
    for (let i = 2; i < p.length; i += 2) g.lineTo(X(p[i]!), Z(p[i + 1]!));
  };
  g.fillStyle = PAPER;
  g.fillRect(0, 0, v.w, v.h);
  for (const a of m.areas) if (seen(a)) (g.fillStyle = a.fill), line(a.p), g.fill();
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = '#a9cbd6';
  for (const w of m.water) if (seen(w, w.w)) (g.lineWidth = Math.max(2, w.w * v.k)), line(w.p), g.stroke();
  const roads = m.roads.filter((r) => (r.r.car || r.r.name) && seen(r, 10));
  const wide = (r: (typeof roads)[number]) => Math.max(r.major ? 6.5 : r.r.car ? 4 : 2, r.r.w * v.k * 0.9);
  for (const edge of [true, false])
    for (const r of roads) {
      g.lineWidth = wide(r) + (edge ? 1.8 : 0);
      g.strokeStyle = edge ? '#dccfae' : r.major ? '#ffe3a1' : '#fffdf6';
      line(r.r.p);
      g.stroke();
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
  g.lineWidth = size * 0.26;
  g.lineJoin = 'round';
  g.stroke();
  g.fill();
  g.restore();
}
