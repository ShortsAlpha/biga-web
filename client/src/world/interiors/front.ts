import { mat, type Kit, type Mat } from './kit';
import { sideOf, type Shell } from './solids';
import type { Front } from './types';

type V3 = [number, number, number];
const T = 0.12; // thickness of a front
/** Cuts a convex outline with another convex one (either direction of travel). */
function clip(p: number[], c: number[]): number[] {
  let area = 0; for (let i = 0, n = c.length, j = n - 2; i < n; j = i, i += 2) area += c[j]! * c[i + 1]! - c[i]! * c[j + 1]!; const w = area > 0 ? 1 : -1;
  for (let i = 0, n = c.length, j = n - 2; i < n && p.length; j = i, i += 2) { const ax = c[j]!, az = c[j + 1]!, ex = c[i]! - ax, ez = c[i + 1]! - az, side = (x: number, z: number) => (ex * (z - az) - ez * (x - ax)) * w, out: number[] = []; for (let a = 0, m = p.length, b = m - 2; a < m; b = a, a += 2) { const s = side(p[b]!, p[b + 1]!), t = side(p[a]!, p[a + 1]!); if (s >= 0 !== t >= 0) { const k = s / (s - t); out.push(p[b]! + (p[a]! - p[b]!) * k, p[b + 1]! + (p[a + 1]! - p[b + 1]!) * k); } if (t >= 0) out.push(p[a]!, p[a + 1]!); } p = out; }
  return p;
}
/** Floor or ceiling: an outline cut into squares so that light and shade have corners to live on. */
function spread(k: Kit, p: number[], y: (x: number, z: number) => number, up: boolean, m: Mat, step: number): void {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]!); c = Math.max(c, p[i]!); b = Math.min(b, p[i + 1]!); d = Math.max(d, p[i + 1]!); }
  const seen = new Map<string, number>(), at = (x: number, z: number) => { const key = `${x.toFixed(3)},${z.toFixed(3)}`; let v = seen.get(key); if (v === undefined) seen.set(key, (v = k.vert(x, y(x, z), z, 0, up ? 1 : -1, 0, x, z, m))); return v; };
  for (let x = a; x < c; x += step) for (let z = b; z < d; z += step) { const q = clip([x, z, x + step, z, x + step, z + step, x, z + step], p); for (let i = 4; i < q.length; i += 2) { const u = at(q[0]!, q[1]!), v = at(q[i - 2]!, q[i - 1]!), w = at(q[i]!, q[i + 1]!); if (up) k.tri(u, w, v); else k.tri(u, v, w); } }
}

/** Origin on the middle of a wall of the room, looking into it; x runs to the right. */
export function onWall(k: Kit, e: number, f: (len: number) => void): void { const s = sideOf(k.shell.room.p, e, -1), [x, z] = s.at(s.len / 2, 0), [nx, nz] = s.at(s.len / 2, 1); k.at(x, 0, z, Math.atan2(nx - x, nz - z), () => f(s.len)); }

/** Floors, ceiling, walls and fronts of a room: what every shop has. */
export function shellOf(k: Kit, s: Shell): void {
  const { room } = s, p = room.p, abs = (f: () => void) => k.at(0, 0, 0, 0, f, true);
  abs(() => {
    room.floors.forEach((f, i) => { const z = s.zones[i]!; spread(k, clip(f.p.slice(), s.building.p), (x, q) => z.a + z.gx * x + z.gz * q, true, mat(f.mat, f.color, 0.5), 0.2); });
    spread(k, p, () => s.ceil, false, mat(room.ceiling === 'ahsap' ? 'ahsap' : 'siva', room.ceiling === 'ahsap' ? '#4a2f1d' : room.ceiling, 0.8), 0.4);
  });
  const fronts = new Set<number>();
  for (const f of room.fronts) { front(k, s, f); const q = sideOf(s.building.p, f.edge, 1), [mx, mz] = q.at(q.len / 2, -T); let best = 9, e = -1; for (let i = 0; i < p.length / 2; i++) { const w = sideOf(p, i, 1), [x, z] = w.at(w.len / 2, 0), d = Math.hypot(x - mx, z - mz); if (d < best) (best = d), (e = i); } fronts.add(e); }
  for (let e = 0; e < p.length / 2; e++) {
    if (fronts.has(e)) continue; const j = ((e + 1) % (p.length / 2)) * 2, a = [p[j]!, p[j + 1]!] as const, b = [p[e * 2]!, p[e * 2 + 1]!] as const, lo = Math.min(s.near(...a), s.near(...b)) - 0.25, low = room.wall.low, y = low ? Math.max(s.near(...a), s.near(...b)) + low.h : lo;
    abs(() => { if (low) k.sheet([a[0], lo, a[1]], [b[0], lo, b[1]], [a[0], y, a[1]], mat('ahsap', low.color, 0.5), 0.35); k.sheet([a[0], y, a[1]], [b[0], y, b[1]], [a[0], s.ceil, a[1]], mat('siva', room.wall.color, 0.8), 0.35); });
    if (low) onWall(k, e, (len) => k.box(0, y - s.near(...a), 0.012, len, 0.05, 0.03, mat('ahsap', low.color, 0.45), 'k'));
  }
}
/** One street front from outside and inside: posts, glass, open doors; signs and goods come from the record. */
function front(k: Kit, s: Shell, f: Front): void {
  const side = sideOf(s.building.p, f.edge, 1), [x, z] = side.at(0, 0), [nx, nz] = side.at(0, 1), yaw = Math.atan2(nx - x, nz - z), door = f.bays.find((b) => b.kind === 'kapi')!, [dx, dz] = side.at((door.s0 + door.s1) / 2, -0.1), y = s.near(dx, dz), top = s.top - y, low = -0.45, m = mat(f.frame === '#ffffff' ? 'duz' : 'ahsap', f.frame === '#ffffff' ? '#ecebe6' : f.frame, 0.5), P = f.post;
  const inner = mat('siva', s.room.wall.color, 0.8), len = side.len, ceil = s.ceil - y;
  k.at(x, y, z, yaw, () => {
    /** A bar seen from both sides. */
    const bar = (u0: number, u1: number, y0: number, y1: number, d0 = -0.085, d1 = -0.025) => { if (u1 - u0 < 1e-3 || y1 - y0 < 1e-3) return; for (const b of [k.far, k.solid]) { k.buf = b; k.box((u0 + u1) / 2, (y0 + y1) / 2, (d0 + d1) / 2, u1 - u0, y1 - y0, d1 - d0, m, b === k.far ? 'k' : 'f'); } k.buf = k.solid; };
    const pane = (u0: number, u1: number, y0: number, y1: number, d = -0.055) => { k.buf = k.glass; k.quad([u0, y0, d], [u1, y0, d], [u1, y1, d], [u0, y1, d], mat('cam', '#ffffff')); k.buf = k.solid; };
    for (const b of f.bays) {
      const w = b.s1 - b.s0;
      if (b.kind === 'ayak') { k.buf = k.far; k.box((b.s0 + b.s1) / 2, (f.head + low) / 2, -T / 2, w, f.head - low, T, m, 'k'); k.buf = k.solid; k.quad([b.s1, low, -T], [b.s0, low, -T], [b.s0, f.head, -T], [b.s1, f.head, -T], inner); k.quad([b.s0, low, -T], [b.s0, low, 0], [b.s0, f.head, 0], [b.s0, f.head, -T], inner); k.quad([b.s1, low, 0], [b.s1, low, -T], [b.s1, f.head, -T], [b.s1, f.head, 0], inner); continue; }
      bar(b.s0, b.s1, f.head - P, f.head);
      if (b.kind === 'cam') {
        const sill = b.sill ?? 0.1; k.buf = k.far; k.box((b.s0 + b.s1) / 2, (sill + low) / 2, -T / 2, w, sill - low, T, m, 'k'); k.buf = k.solid; k.sheet([b.s1, low, -T], [b.s0, low, -T], [b.s1, sill, -T], s.room.wall.low ? mat('ahsap', s.room.wall.low.color, 0.5) : inner, 0.3); k.box((b.s0 + b.s1) / 2, sill + 0.01, -T / 2, w, 0.02, T + 0.05, m, 'b');
        const n = Math.max(1, Math.round(w / 0.95)); for (let i = 0; i <= n; i++) { const u = b.s0 + ((w - P) * i) / n; bar(u, u + P, sill, f.head - P); } bar(b.s0, b.s1, sill + 0.02, sill + 0.02 + P); pane(b.s0 + P, b.s1 - P, sill + 0.02 + P, f.head - P);
      } else {
        k.buf = k.glass; k.quad([b.s0, 0, -0.07], [b.s1, 0, -0.07], [b.s1, f.head, -0.07], [b.s0, f.head, -0.07], mat('cam', '#ffffff'), [2, 0, 2, 0, 2, 0, 2, 0]); k.buf = k.solid; // closes the doorway while the room behind is not drawn
        bar(b.s0, b.s0 + P, 0, f.head - P); bar(b.s1 - P, b.s1, 0, f.head - P); k.box((b.s0 + b.s1) / 2, 0.006, -T / 2, w, 0.02, T + 0.04, mat('mermer', '#b9b4aa', 0.4)); k.buf = k.far; k.box((b.s0 + b.s1) / 2, low / 2 + 0.005, 0, w, -low + 0.01, 0.03, mat('mermer', '#a8a297', 0.6), 'k'); k.buf = k.solid;
        for (const l of b.leaves ?? []) { // the leaf turns inwards around its hinge
          const left = l.at === 's0', h = f.head - P - 0.02, a = ((left ? 1 : -1) * l.deg * Math.PI) / 180; k.at(left ? b.s0 + P : b.s1 - P, 0.012, -0.07, a, () => {
            const q = left ? 1 : -1, W = l.w, mid = (q * W) / 2, B = 0.075; for (const [cx, cy, sx, sy] of [[(q * B) / 2, h / 2, B, h], [q * (W - B / 2), h / 2, B, h], [mid, h - B / 2, W - 2 * B, B], [mid, 0.12, W - 2 * B, 0.24], [mid, 1.02, W - 2 * B, 0.07]] as const) k.box(cx, cy, 0, sx, sy, 0.04, m);
            k.buf = k.glass; k.quad([Math.min(0, q * W) + B, 0.24, 0], [Math.max(0, q * W) - B, 0.24, 0], [Math.max(0, q * W) - B, h - B, 0], [Math.min(0, q * W) + B, h - B, 0], mat('cam', '#ffffff')); k.buf = k.solid;
            for (const e of [-1, 1]) { const g = q * (W - 0.13), t = mat('duz', f.frame === '#ffffff' ? '#f7f7f4' : '#b98f45', 0.25); k.rod([g, 0.85, e * 0.02], [g, 0.87, e * 0.075], 0.013, 6, t); k.rod([g, 0.87, e * 0.075], [g, 1.23, e * 0.075], 0.013, 6, t); k.rod([g, 1.23, e * 0.075], [g, 1.25, e * 0.02], 0.013, 6, t); }
          });
        }
      }
    }
    // Wall over the openings, inside
    k.sheet([len, f.head, -T], [0, f.head, -T], [len, ceil, -T], inner, 0.4); k.buf = k.far; k.quad([0, f.head, 0], [len, f.head, 0], [len, top, 0], [0, top, 0], m); k.quad([len, f.head, -T], [0, f.head, -T], [0, f.head, 0], [len, f.head, 0], m);
    f.outside(k, side); k.buf = k.solid;
  }, true);
}
/** Flat board with a picture in front of the wall, for signs and giant pictures. */
export function board(k: Kit, cell: string, u0: number, u1: number, y0: number, y1: number, d: number, thick: number, edge: Mat, glow = 0, crop: readonly [number, number] = [0, 1]): void {
  const q = k.outer[cell]!, c0 = q[0] + (q[2] - q[0]) * crop[0], c1 = q[0] + (q[2] - q[0]) * crop[1]; k.box((u0 + u1) / 2, (y0 + y1) / 2, d - thick / 2, u1 - u0, y1 - y0, thick, edge, 'kf'); const a: V3 = [u0, y0, d]; k.quad(a, [u1, y0, d], [u1, y1, d], [u0, y1, d], { ...mat('resim', '#ffffff', 0.55), e: glow }, [c0, q[3], c1, q[3], c1, q[1], c0, q[1]]);
}
