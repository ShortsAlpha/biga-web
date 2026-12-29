import type { WorldData } from '@shared/world';
import { clamp, lerp } from '../math';
import { offset } from '../traffic';
import type { Plan } from './ground';

/**
 * Pavements people walk along: sides of streets joined around corners without stepping on a carriageway, led around whatever stands
 * there. Everybody keeps to the right and is as fast as the others on it, so nobody ever walks into anybody.
 */
export interface Route {
  /** Closed line, one point every STEP metres: out on one side, back on the other. x, z, how many fit beside each other (0..1). */
  p: Float32Array; n: number; len: number;
  /** Streets it runs along. */
  names: string[];
}
export const STEP = 0.5;
/** Where on a route: `s` metres along it, `side` metres to the right of the way one goes. */
export function onRoute(r: Route, s: number, side: number, out: { x: number; z: number; yaw: number }): void {
  const f = (((s % r.len) + r.len) % r.len) / STEP;
  const i = Math.floor(f) % r.n;
  const t = f - Math.floor(f);
  const at = (k: number, c: 0 | 1 | 2) => r.p[((k + r.n) % r.n) * 3 + c]!;
  // The way ahead as the mean over a metre, so that nobody jerks at a point of the line.
  const dx = (1 - t) * (at(i + 1, 0) - at(i - 1, 0)) + t * (at(i + 2, 0) - at(i, 0));
  const dz = (1 - t) * (at(i + 1, 1) - at(i - 1, 1)) + t * (at(i + 2, 1) - at(i, 1));
  const l = Math.hypot(dx, dz) || 1;
  out.x = lerp(at(i, 0), at(i + 1, 0), t) - (dz / l) * side;
  out.z = lerp(at(i, 1), at(i + 1, 1), t) + (dx / l) * side;
  out.yaw = Math.atan2(-dx, -dz);
}
export function roomAt(r: Route, s: number): number {
  const f = (((s % r.len) + r.len) % r.len) / STEP;
  const i = Math.floor(f) % r.n;
  return lerp(r.p[i * 3 + 2]!, r.p[((i + 1) % r.n) * 3 + 2]!, f - Math.floor(f));
}

interface Free { x: number; z: number; nx: number; nz: number; /** Where a person's middle can be, metres to the right of the point. */ a: number; b: number; /** Height there. */ y: number }
/** Metres between two looks at the ground, along and across. */
const ALONG = 1;
const ACROSS = 0.35;
const REACH = 2.1;
/** Longest pinch one goes through, m. */
const PINCH = 5;

export interface Wanted { name: string; box: readonly [minX: number, minZ: number, maxX: number, maxZ: number] }
/** Yields often: every step looks at a few metres of one street. */
export function* findRoutes(data: WorldData, plan: Plan, road: (x: number, z: number) => number, wanted: readonly Wanted[]): Generator<void, Route[]> {
  /** Height of the ground where somebody can be, NaN where not. `tight`: only just, for a few steps between a wall and a post. */
  const ok = (x: number, z: number, tight = false): number => {
    if (road(x, z) < (tight ? 0.24 : 0.42) || plan.taken(x, z, tight ? 0.12 : 0.22, true)) return NaN;
    const h = plan.height(x, z);
    return plan.blocked(x, z, tight ? 0.26 : 0.32, h) ? NaN : h;
  };
  /** A kerb can be climbed, a flight of steps is the end of a way. */
  const level = (h: number, y: number) => Math.abs(h - y) < 0.21;
  /** Free width around a point of the pavement; null where one cannot get through. `last`: the width a step before. */
  const look = (x: number, z: number, nx: number, nz: number, last: Free | null, tight = false): Free | null => {
    const at = (k: number) => ok(x + nx * k * ACROSS, z + nz * k * ACROSS, tight);
    // Nearest to where one came from first; only as far as the way is open.
    const start = Math.round((last ? clamp((last.a + last.b) / 2, -REACH, REACH) : 0) / ACROSS);
    for (let k = 0; k <= 4; k++) for (const g of k ? [k, -k] : [0]) {
      const h = at(start + g);
      if (Number.isNaN(h) || (last && !level(h, last.y))) continue;
      const ends = [start + g, start + g];
      for (const e of [0, 1] as const) for (let q = start + g + (e ? 1 : -1), y = h; Math.abs(q * ACROSS) <= REACH; q += e ? 1 : -1) {
        const y2 = at(q);
        if (Number.isNaN(y2) || !level(y2, y)) break;
        (ends[e] = q), (y = y2);
      }
      // Two have to get past each other; where it is tight they squeeze.
      if (ends[0] === ends[1] && !tight) continue;
      // As far apart as the place allows, never nearer to a wall than somebody who makes way may come (sidestep.ts).
      const pad = (g: number) => (ends[0] !== ends[1] ? 0 : [0.18, 0.09].find((d) => !plan.blocked(x + nx * (ends[0]! * ACROSS + g * d), z + nz * (ends[0]! * ACROSS + g * d), 0.26, h)) ?? 0);
      return { x, z, nx, nz, a: ends[0]! * ACROSS - pad(-1), b: ends[1]! * ACROSS + pad(1), y: h };
    }
    return null;
  };

  // Every open stretch beside the wanted streets.
  interface Part { at: Free[]; name: string; used: boolean }
  const parts: Part[] = [];
  /** Where people walk already: the map draws some streets twice, and pavements meet at corners. */
  const used = new Map<number, number[]>();
  const cell = (x: number, z: number) => Math.floor(x / 2) * 65536 + Math.floor(z / 2);
  const mark = (at: Free[]) => { for (const f of at) { const m = (f.a + f.b) / 2, x = f.x + f.nx * m, z = f.z + f.nz * m, k = cell(x, z); (used.get(k) ?? used.set(k, []).get(k)!).push(x, z); } };
  const taken = (f: Free) => {
    const m = (f.a + f.b) / 2, x = f.x + f.nx * m, z = f.z + f.nz * m;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = used.get(cell(x + i * 2, z + j * 2)); if (a) for (let q = 0; q < a.length; q += 2) if (Math.hypot(a[q]! - x, a[q + 1]! - z) < 1.3) return true; }
    return false;
  };
  let n = 0;
  for (const r of data.roads) {
    const w = wanted.find((q) => q.name === r.name);
    if (!w || r.bridge || /motorway|trunk|track|service/.test(r.cls)) continue;
    for (const side of r.car ? [-1, 1] : [0]) {
      const walk = r.car ? r.w / 2 + Math.max(1.1, r.sidewalk * 0.5) : 0;
      const line = side ? offset(r.p, side * walk) : [...r.p];
      let at: Free[] = [];
      let last: Free | null = null;
      let pinch = 0;
      const close = () => {
        // Nobody turns round in a pinch.
        if (pinch) at.length -= pinch;
        if (at.length > 6) parts.push({ at, name: r.name!, used: false }), mark(at);
        at = [];
        last = null;
        pinch = 0;
      };
      for (let i = 0; i + 3 < line.length; i += 2) {
        const [ax, az, bx, bz] = [line[i]!, line[i + 1]!, line[i + 2]!, line[i + 3]!];
        const l = Math.hypot(bx - ax, bz - az);
        if (l < 0.05) continue;
        const [nx, nz] = [-(bz - az) / l, (bx - ax) / l];
        for (let s = 0; s < l; s += ALONG) {
          const [x, z] = [ax + ((bx - ax) * s) / l, az + ((bz - az) * s) / l];
          if (x < w.box[0] || z < w.box[1] || x > w.box[2] || z > w.box[3]) { close(); continue; }
          if (++n % 2 === 0) yield;
          if (!plan.inPlay(x, z) || plan.wet(x, z)) { close(); continue; }
          let f = look(x, z, nx, nz, last);
          if (f) pinch = 0;
          else if (at.length && pinch < PINCH && (f = look(x, z, nx, nz, last, true))) pinch++;
          if (f && taken(f)) { close(); continue; }
          // A jump sideways means the way through is somewhere else.
          if (f && last && (f.a > last.b + 0.4 || f.b < last.a - 0.4)) close();
          if (f) at.push((last = f));
          else close();
        }
      }
      close();
    }
  }

  // Around the corner to the next one, as long as no street has to be crossed.
  const spot = (f: Free) => ({ x: f.x + (f.nx * (f.a + f.b)) / 2, z: f.z + (f.nz * (f.a + f.b)) / 2 });
  const turned = (at: Free[]) => at.map((f): Free => ({ x: f.x, z: f.z, nx: -f.nx, nz: -f.nz, a: -f.b, b: -f.a, y: f.y })).reverse();
  const between = (p: { x: number; z: number }, q: { x: number; z: number }): { x: number; z: number; y: number }[] | null => {
    const l = Math.hypot(q.x - p.x, q.z - p.z);
    const out: { x: number; z: number; y: number }[] = [];
    for (let s = 0.5; s < l; s += 0.5) {
      const [x, z] = [p.x + ((q.x - p.x) * s) / l, p.z + ((q.z - p.z) * s) / l];
      const y = ok(x, z, true);
      if (Number.isNaN(y)) return null;
      out.push({ x, z, y });
    }
    return out;
  };
  const routes: Route[] = [];
  parts.sort((a, b) => b.at.length - a.at.length);
  for (const first of parts) {
    if (first.used) continue;
    first.used = true;
    let way = first.at;
    const names = new Set([first.name]);
    for (const end of [0, 1]) {
      for (let k = 0; k < 6 && way.length < 420; k++) {
        const e = spot(way.at(-1)!);
        const from = spot(way.at(-5)!);
        let best: { d: number; part: Part; at: Free[]; via: { x: number; z: number; y: number }[] } | null = null;
        for (const q of parts) {
          if (q.used) continue;
          for (const at of [q.at, turned(q.at)]) {
            const p = spot(at[0]!);
            const d = Math.hypot(p.x - e.x, p.z - e.z);
            if (d > 11 || (best && d >= best.d)) continue;
            // Around a corner, not back again.
            const on = spot(at[4]!);
            const bend = (ax: number, az: number, bx: number, bz: number) => (ax * bx + az * bz) / (Math.hypot(ax, az) * Math.hypot(bx, bz) || 1);
            if (bend(e.x - from.x, e.z - from.z, on.x - p.x, on.z - p.z) < -0.35 || (d > 1.2 && (bend(e.x - from.x, e.z - from.z, p.x - e.x, p.z - e.z) < -0.25 || bend(p.x - e.x, p.z - e.z, on.x - p.x, on.z - p.z) < -0.25))) continue;
            const via = between(e, p);
            if (via) best = { d, part: q, at, via };
          }
        }
        yield;
        if (!best) break;
        best.part.used = true;
        names.add(best.part.name);
        const [a, b] = [e, spot(best.at[0]!)];
        const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
        const [nx, nz] = [-(b.z - a.z) / l, (b.x - a.x) / l];
        way = [...way, ...best.via.map((p): Free => ({ ...p, nx, nz, a: -0.12, b: 0.12 })), ...best.at];
      }
      // Then on from its beginning.
      way = turned(way);
      void end;
    }
    if (way.length < 32) continue;
    routes.push(yield* lay(way, [...names], (x, z, y) => plan.beside(x, z, 0.27, y), (x, z, y) => !plan.blocked(x, z, 0.27, y)));
    yield;
  }
  return routes;
}

const blur = (v: number[], k: number) => v.map((_, i) => { let [s, n] = [0, 0]; for (let j = Math.max(0, i - k); j <= Math.min(v.length - 1, i + k); j++) (s += v[j]!), n++; return s / n; });
/** Two lanes in the free width, joined to a loop. */
function* lay(way: Free[], names: string[], clear: (x: number, z: number, y: number) => { x: number; z: number }, open: (x: number, z: number, y: number) => boolean): Generator<void, Route> {
  // Never outside what is free there, however the neighbours pull.
  const inside = (v: number[]) => v.map((q, i) => clamp(q, way[i]!.a, way[i]!.b));
  const mid = way.map((f) => clamp(clamp(0, f.a + 0.85, f.b - 0.85), (f.a + f.b) / 2 - Math.max(0, (f.b - f.a) / 2 - 0.85), (f.a + f.b) / 2 + Math.max(0, (f.b - f.a) / 2 - 0.85)));
  const half = way.map((f, i) => Math.min(f.b - mid[i]!, mid[i]! - f.a));
  const lane = half.map((h) => clamp(h * 0.62, Math.min(h, 0.24), 0.62));
  const right = inside(blur(inside(blur(mid.map((m, i) => m + lane[i]!), 2)), 1));
  const left = inside(blur(inside(blur(mid.map((m, i) => m - lane[i]!), 2)), 1));
  const room = blur(way.map((f, i) => clamp((Math.min(f.b - right[i]!, right[i]! - left[i]! - 0.42) - 0.02) / 0.28, 0, 1)), 2);
  const pts: number[] = [];
  const put = (i: number, o: number) => pts.push(way[i]!.x + way[i]!.nx * o, way[i]!.z + way[i]!.nz * o, room[i]!, way[i]!.y);
  const end = way.length - 1;
  for (let i = 1; i < end; i++) put(i, right[i]!);
  // Round the end in a small bow over the last metre, back on the other side.
  const bow = (i: number, to: number, o1: number, o2: number) => {
    const [f, g] = [way[i]!, way[to]!];
    for (const t of [0.17, 0.33, 0.5, 0.67, 0.83]) {
      const o = lerp(o1, o2, (1 - Math.cos(t * Math.PI)) / 2);
      const k = Math.sin(t * Math.PI) * 0.95;
      pts.push(lerp(f.x, g.x, k) + f.nx * o, lerp(f.z, g.z, k) + f.nz * o, 0, f.y);
    }
  };
  bow(end - 1, end, right[end - 1]!, left[end - 1]!);
  for (let i = end - 1; i > 0; i--) put(i, left[i]!);
  bow(1, 0, left[1]!, right[1]!);
  // Even steps.
  const m = pts.length / 4;
  let len = 0;
  const run = [0];
  for (let i = 0; i < m; i++) { const k = ((i + 1) % m) * 4; run.push((len += Math.hypot(pts[k]! - pts[i * 4]!, pts[k + 1]! - pts[i * 4 + 1]!))); }
  const n = Math.max(8, Math.round(len / STEP));
  const p = new Float32Array(n * 3);
  /** The ground there as the search has found it. */
  const y = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    const s = (i / n) * len;
    while (run[j + 1]! < s) j++;
    const t = (s - run[j]!) / (run[j + 1]! - run[j]! || 1);
    const [a, b] = [j * 4, ((j + 1) % m) * 4];
    for (let c = 0; c < 3; c++) p[i * 3 + c] = lerp(pts[a + c]!, pts[b + c]!, t);
    y[i] = lerp(pts[a + 3]!, pts[b + 3]!, t);
  }
  // No kinks where one stretch meets the next, and nothing touched.
  for (let k = 0; k < 3; k++) {
    const q = p.slice();
    for (let i = 0; i < n; i++) for (const c of [0, 1]) p[i * 3 + c] = (q[((i + n - 1) % n) * 3 + c]! + 2 * q[i * 3 + c]! + q[((i + 1) % n) * 3 + c]!) / 4;
    if (k === 2) for (let i = 0; i < n; i++) {
      if (i % 48 === 47) yield;
      const a = clear(p[i * 3]!, p[i * 3 + 1]!, y[i]!);
      (p[i * 3] = a.x), (p[i * 3 + 1] = a.z);
    }
  }
  // Where it is so narrow that smoothing has folded the bow at an end flat, it is opened again as far as there is room: nobody spins on the spot.
  for (let i = 0; i < n; i++) {
    const at = (k: number) => ((i + k + n) % n) * 3;
    const [bx, bz] = [p[at(0)]!, p[at(0) + 1]!];
    const [ix, iz] = [bx - p[at(-1)]!, bz - p[at(-1) + 1]!];
    // Folded in one point, or in two so close together that they are one.
    const back = (from: number) => {
      const [ox, oz] = [p[at(from + 1)]! - p[at(from)]!, p[at(from + 1) + 1]! - p[at(from) + 1]!];
      return ix * ox + iz * oz <= -0.5 * Math.hypot(ix, iz) * Math.hypot(ox, oz);
    };
    if (!back(0) && !(Math.hypot(p[at(1)]! - bx, p[at(1) + 1]! - bz) < STEP / 4 && back(1))) continue;
    const [ux, uz] = [bx - (p[at(-4)]! + p[at(4)]!) / 2, bz - (p[at(-4) + 1]! + p[at(4) + 1]!) / 2];
    const l = Math.hypot(ux, uz) || 1;
    const aside = (j: number) => ((p[j]! - bx) * -uz + (p[j + 1]! - bz) * ux) / l;
    const g = Math.sign(aside(at(4)) - aside(at(-4))) || 1;
    for (const k of [1, 2, 3]) for (const e of [-1, 1]) {
      const j = at(k * e);
      const more = e * g * (k > 1 ? 0.24 : 0.2) - aside(j);
      if (more * e * g <= 0) continue;
      const [x, z] = [p[j]! - (uz / l) * more, p[j + 1]! + (ux / l) * more];
      if (open(x, z, y[j / 3]!)) (p[j] = x), (p[j + 1] = z);
    }
  }
  // A post between two looks at the ground: there they go behind each other as well.
  const tight = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (i % 24 === 23) yield;
    if (p[i * 3 + 2]! < 0.05) continue;
    const [a, b] = [((i + n - 1) % n) * 3, ((i + 1) % n) * 3];
    const [dx, dz] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!];
    const l = Math.hypot(dx, dz) || 1;
    if ([-0.3, 0.29].some((s) => !open(p[i * 3]! - (dz / l) * s, p[i * 3 + 1]! + (dx / l) * s, y[i]!))) tight[i] = 1;
  }
  const room2 = Array.from({ length: n }, (_, i) => { for (let k = -2; k <= 2; k++) if (tight[(i + k + n) % n]) return 0; return p[i * 3 + 2]!; });
  for (let i = 0; i < n; i++) { let s = 0; for (let k = -2; k <= 2; k++) s += room2[(i + k + n) % n]!; p[i * 3 + 2] = Math.min(s / 5, room2[i]! ? 1 : s / 5); }
  return { p, n, len: n * STEP, names };
}
