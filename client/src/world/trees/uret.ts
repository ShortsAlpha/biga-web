/** Grows the trees: trunk, limbs and twigs as real geometry, leaf twigs as bent cards. Pure arithmetic, runs in a worker. */
type V = [number, number, number];
export const LAYER = { cinar: 0, akcaagac: 1, ihlamur: 2, kavak: 3, sogut: 4, akasya: 5, zeytin: 6, meyve: 7, fidan: 8, fistikcami: 9, cam: 10, sedir: 11, ladin: 12, servi: 13, palmiye: 14, cali: 15, cicek: 16, ot: 17, saz: 18, kCinar: 19, kCam: 20, kKaba: 21, kPalmiye: 22, kDuz: 23, kSedir: 24 } as const;
export const LEAF_LAYERS = 19;

export function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a: V) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
const norm = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mix = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

interface Node { p: V; up: number; r: number }                                          // up = parent, -1 at the root
interface Card { p: V; d: V; n: V; l: number; w: number; bend: number; half: number; layer: number; segs?: number; far?: boolean; /** Light that reaches the card, 1 = as computed. */ dim?: number; lit?: [{ ao: number; n: V }, { ao: number; n: V }] }
export interface Shape {
  name: string; h: number; r: number; bark: number; leaf: number;
  build(t: Grow): void;
  /** Crown darkness (leaf area per cell), share of cards kept in the light mesh. */
  dense?: number; keep?: number; /** Leaf cards need no bend. */ stiff?: boolean; barkTile?: number; flare?: number;
}
export interface ModelInfo { name: string; h: number; r: number; trunk: number; bark: number; leaf: number; near: [number, number]; mid: [number, number]; box: [number, number, number] } // index ranges; box: half width, half height, centre of a picture that holds the tree from any side
export interface Built { pos: Float32Array; nrm: Int8Array; uv: Float32Array; dat: Uint8Array; idx: Uint32Array; models: ModelInfo[] }

/** Collects one tree. */
export class Grow {
  nodes: Node[] = []; cards: Card[] = []; tubes: { pts: V[]; rad: number[]; layer: number; min: number }[] = []; readonly R: () => number;
  constructor(readonly s: Shape, seed: number) { this.R = rng(seed); }
  g(s = 1) { return (this.R() + this.R() + this.R() - 1.5) * 1.15 * s; }
  /** Trunk of straight-ish pieces; returns the index of the last node. */
  stem(from: V, to: V, bow = 0.15, step = 0.3, up = -1): number { const n = Math.max(2, Math.round(len(sub(to, from)) / step)), a = this.R() * 6.28; let i = up; for (let k = up < 0 ? 0 : 1; k <= n; k++) { const t = k / n, b = Math.sin(t * Math.PI) * bow, p = mix(from, to, t); this.nodes.push({ p: [p[0] + Math.cos(a) * b + this.g(0.012), p[1], p[2] + Math.sin(a) * b + this.g(0.012)], up: i, r: 0 }); i = this.nodes.length - 1; } return i; }
  /** Space colonisation: branches grow towards free points of the crown, as in Runions et al. 2007. */
  colonize(pts: V[], o: { step: number; reach: number; kill: number; rise?: number; keepDir?: number; max?: number; wobble?: number }) {
    const N = this.nodes, near = new Int32Array(pts.length).fill(-1), dist = new Float32Array(pts.length).fill(1e9), alive = pts.map(() => true), dir = N.map((n) => (n.up < 0 ? [0, 1, 0] as V : norm(sub(n.p, N[n.up]!.p)))); const X = new Float32Array(18000); N.forEach((n, i) => X.set(n.p, i * 3)); let from = 0;
    for (let it = 0; it < (o.max ?? 90); it++) {
      const sum = new Map<number, V>();
      for (let i = 0; i < pts.length; i++) { if (!alive[i]) continue; const p = pts[i]!; for (let k = from; k < N.length; k++) { const x = p[0] - X[k * 3]!, y = p[1] - X[k * 3 + 1]!, z = p[2] - X[k * 3 + 2]!, d = x * x + y * y + z * z; if (d < dist[i]!) { dist[i] = d; near[i] = k; } } if (dist[i]! < o.kill * o.kill) { alive[i] = false; continue; } if (dist[i]! < o.reach * o.reach || it === 0) { const k = near[i]!, v = norm(sub(p, N[k]!.p)), s = sum.get(k); if (s) { s[0] += v[0]; s[1] += v[1]; s[2] += v[2]; } else sum.set(k, v); } }
      from = N.length; if (!sum.size) { // nothing in reach: walk the closest node towards its point
        let b = -1; for (let i = 0; i < pts.length; i++) if (alive[i] && (b < 0 || dist[i]! < dist[b]!)) b = i; if (b < 0) break; sum.set(near[b]!, norm(sub(pts[b]!, N[near[b]!]!.p))); }
      for (const [k, s] of sum) { const w = o.wobble ?? 0.12, d = norm(add(add(norm(s), dir[k]!, o.keepDir ?? 0.5), [this.g(w), (o.rise ?? 0.1) + this.g(w), this.g(w)])); const p = add(N[k]!.p, d, o.step); X.set(p, N.length * 3); N.push({ p, up: k, r: 0 }); dir.push(d); }
      if (N.length > 5000) break;
    }
  }
  /** Leonardo's rule for thickness, bent so that the trunk gets the wanted radius. */
  thicken(trunk: number, tip = 0.006, e = 2.2) {
    const N = this.nodes, a = new Float64Array(N.length); for (let i = N.length - 1; i >= 0; i--) { if (!a[i]) a[i] = tip ** e; const u = N[i]!.up; if (u >= 0) a[u]! += a[i]!; N[i]!.r = a[i]! ** (1 / e); }
    const base = Math.max(tip * 1.5, N[0]!.r), k = Math.log(trunk / tip) / Math.log(base / tip); for (const n of N) n.r = tip * (n.r / tip) ** k;
    const main = new Int32Array(N.length).fill(-1); N.forEach((n, i) => { if (n.up >= 0 && (main[n.up]! < 0 || N[main[n.up]!]!.r < n.r)) main[n.up] = i; }); const left = new Float32Array(N.length); for (let i = N.length - 1; i > 0; i--) { const u = N[i]!.up; if (u >= 0) left[u] = Math.max(left[u]!, left[i]! + len(sub(N[i]!.p, N[u]!.p))); }
    N.forEach((n, i) => { if (n.up < 0) return; const p = N[n.up]!.r; if (p > 0.05) n.r = Math.max(n.r, Math.min(p * (main[n.up] === i ? 0.86 : 0.58), tip + left[i]! * 0.085)); }); // wood swells where limbs join, no sudden steps
  }
  /** Removes the zigzag of growth. */
  smooth(times = 2) { const N = this.nodes, best = new Int32Array(N.length).fill(-1); N.forEach((n, i) => { if (n.up >= 0 && (best[n.up]! < 0 || N[best[n.up]!]!.r < n.r)) best[n.up] = i; }); for (let t = 0; t < times; t++) { const old = N.map((n) => n.p); N.forEach((n, i) => { if (n.up < 0 || best[i]! < 0) return; n.p = mix(old[i]!, mix(old[n.up]!, old[best[i]!]!, 0.5), 0.55); }); } }
  /** Chains from the thickest line outwards; each new limb starts inside its parent. */
  chains(): { pts: V[]; rad: number[] }[] {
    const N = this.nodes, kids: number[][] = N.map(() => []), out: { pts: V[]; rad: number[] }[] = []; N.forEach((n, i) => { if (n.up >= 0) kids[n.up]!.push(i); }); const todo: [number, number][] = []; N.forEach((n, i) => { if (n.up < 0) todo.push([-1, i]); });
    while (todo.length) { let [u, i] = todo.pop()!; const c = { pts: [] as V[], rad: [] as number[] }; if (u >= 0) { c.pts.push(N[u]!.p); c.rad.push(Math.min(N[u]!.r * 0.85, N[i]!.r * 1.25)); } for (;;) { c.pts.push(N[i]!.p); c.rad.push(N[i]!.r); const k = kids[i]!; if (!k.length) break; k.sort((a, b) => N[b]!.r - N[a]!.r); for (const q of k.slice(1)) todo.push([i, q]); i = k[0]!; } out.push(c); }
    return out;
  }
  /** Branches of the grown skeleton become tubes; leaf twigs sit on everything thinner than `thin`. */
  finish(o: { trunk: number; thin?: number; cards: number; l: number; w: number; out?: number; up?: number; bend?: number; flat?: number; spread?: number; smooth?: number; tips?: number; e?: number; axis?: (p: V) => V }) {
    this.thicken(o.trunk, 0.006, o.e ?? 2.2); this.smooth(o.smooth ?? 2); const ch = this.chains(), thin = o.thin ?? 0.022, spots: { p: V; d: V; tip: boolean }[] = [];
    for (const c of ch) { this.tubes.push({ ...c, layer: this.s.bark, min: 0 }); for (let i = 1; i < c.pts.length; i++) if (c.rad[i]! < thin) { const d = norm(sub(c.pts[i]!, c.pts[i - 1]!)); spots.push({ p: c.pts[i]!, d, tip: i === c.pts.length - 1 }); } }
    this.leaves(spots, o);
  }
  leaves(spots: { p: V; d: V; tip: boolean }[], o: { cards: number; l: number; w: number; out?: number; up?: number; bend?: number; flat?: number; spread?: number; tips?: number; axis?: (p: V) => V }) {
    if (!spots.length) return; const R = this.R, tips = spots.filter((s) => s.tip), list: typeof spots = []; for (const t of tips) for (let k = 0; k < (o.tips ?? 1); k++) list.push(t); for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [spots[i], spots[j]] = [spots[j]!, spots[i]!]; } for (let i = 0; list.length < o.cards; i++) list.push(spots[i % spots.length]!);
    const ax = o.axis ?? ((p: V): V => [p[0], (p[1] - this.s.h * 0.45) * 0.7, p[2]]);
    for (const s of list) {
      const outw = norm(ax(s.p)), sp = o.spread ?? 0.8, d = norm(add(add(add(s.d, outw, o.out ?? 0.5), [0, o.up ?? 0.1, 0]), [this.g(sp), this.g(sp), this.g(sp)])), f = o.flat ?? 0, want = norm(add(add(mix(outw, [0, 1, 0], 0.35 + f * 0.65), [this.g(0.9 * (1 - f)), this.g(0.6 * (1 - f)), this.g(0.9 * (1 - f))]), [0, 0.15, 0])), n = norm(add(want, d, -dot(want, d))), k = 0.8 + R() * 0.4;
      this.cards.push({ p: add(s.p, d, -0.06 * o.l), d, n, l: o.l * k, w: o.w * k, bend: (o.bend ?? 0.25) * (0.5 + R()), half: R() < 0.5 ? 0 : 1, layer: this.s.leaf });
    }
  }
}

// ---------------------------------------------------------------- crowns
/** Points in an uneven crown: an ellipsoid with bulges and dents, more points near its skin. */
function crown(t: Grow, n: number, c: V, r: V, o: { bumps?: number; low?: number; skin?: number; bulge?: number } = {}): V[] {
  const R = t.R, lobes = Array.from({ length: o.bumps ?? 9 }, () => { const a = R() * 6.283, y = R() * 1.6 - 0.6; const q = Math.sqrt(Math.max(0, 1 - y * y)); return { d: norm([Math.cos(a) * q, y, Math.sin(a) * q]), k: (R() - 0.42) * (o.bulge ?? 0.55), w: 5 + R() * 9 }; }), out: V[] = [];
  while (out.length < n) { const a = R() * 6.283, y = R() * 2 - 1, q = Math.sqrt(1 - y * y), d: V = [Math.cos(a) * q, y, Math.sin(a) * q]; let k = 1; for (const l of lobes) k += l.k * Math.exp((dot(d, l.d) - 1) * l.w); if (y < (o.low ?? -0.75)) continue; const s = (o.skin ?? 0.4) + (1 - (o.skin ?? 0.4)) * Math.sqrt(R()); out.push([c[0] + d[0] * r[0] * k * s, c[1] + d[1] * r[1] * k * s, c[2] + d[2] * r[2] * k * s]); }
  return out;
}

/** Straight leader with side limbs: spruce, cedar, black pine, poplar. */
function leader(t: Grow, o: { h: number; r: number; trunk: number; y0: number; limbs: number; tier?: number; profile: (u: number) => number; angle: (u: number) => number; droop: number; lift: number; cards: number; l: number; w: number; flat: number; forks?: number; bend?: number; cardUp?: number; lean?: number; tipOnly?: number; topCards?: number }) {
  const R = t.R, top = t.stem([0, -0.45, 0], [t.g(0.2) * (o.lean ?? 1), o.h * 0.985, t.g(0.2) * (o.lean ?? 1)], (o.lean ?? 1) * 0.12, 0.35), stem = t.nodes.slice(0, top + 1), at = (y: number): V => { const f = clamp((y + 0.45) / (o.h * 0.985 + 0.45)) * (stem.length - 1), i = Math.min(stem.length - 2, Math.floor(f)); return mix(stem[i]!.p, stem[i + 1]!.p, f - i); }, rad = (y: number) => Math.max(0.012, o.trunk * (1 - clamp(y / o.h)) ** 0.85 + 0.008);
  t.tubes.push({ pts: stem.map((n) => n.p), rad: stem.map((n) => rad(n.p[1])), layer: t.s.bark, min: 0 }); const spots: { p: V; d: V; tip: boolean }[] = [], sprays: Card[] = []; let a = R() * 6.28;
  const limb = (p: V, dir: V, L: number, r0: number, depth: number) => {
    const n = Math.max(3, Math.round(L / 0.28)), pts: V[] = [p], rr = [r0]; let d = dir, q = p; for (let i = 1; i <= n; i++) { const u = i / n; d = norm(add(d, [t.g(0.07), -o.droop / n + (u > 0.55 ? (o.lift * 2.2) / n : 0), t.g(0.07)])); q = add(q, d, L / n); pts.push(q); rr.push(Math.max(0.005, r0 * (1 - u) ** 0.8)); if (u > (o.tipOnly ?? 0.12)) spots.push({ p: q, d, tip: i === n }); if (depth > 0 && i < n && i > 1 && R() < (o.forks ?? 0.5)) { const s = norm(cross(d, [0, 1, 0])), g = R() < 0.5 ? -1 : 1; limb(q, norm(add(add(d, s, g * (0.7 + R() * 0.5)), [0, t.g(0.12), 0])), L * (1 - u) * (0.55 + R() * 0.3) + 0.15, rr[i]! * 0.7, depth - 1); } } t.tubes.push({ pts, rad: rr, layer: t.s.bark, min: 0 });
  };
  for (let i = 0; i < o.limbs; i++) { let u = (i + R() * 0.8) / o.limbs; if (o.tier) u = (Math.floor(u * o.tier) + 0.25 + t.g(0.13)) / o.tier; u = clamp(u, 0, 0.985); const y = o.y0 + (o.h - o.y0) * u, L = o.r * o.profile(u) * (0.75 + R() * 0.4); if (L < 0.12) continue; a += 2.39996 + t.g(0.35); const e = o.angle(u) + t.g(0.12), c = Math.cos(e), p = at(y); limb(p, [Math.cos(a) * c, Math.sin(e), Math.sin(a) * c], L, Math.min(rad(y) * 0.6, 0.012 + L * 0.014), 1); }
  for (let i = 0; i < (o.topCards ?? 6); i++) { const b = i * 2.4; spots.push({ p: at(o.h * (0.95 - i * 0.012)), d: norm([Math.cos(b) * 0.35, 1, Math.sin(b) * 0.35]), tip: true }); }
  void sprays; t.leaves(spots, { cards: o.cards, l: o.l, w: o.w, out: 0.15, up: o.cardUp ?? 0, flat: o.flat, spread: 0.55, bend: o.bend ?? 0.2, axis: (p) => [p[0], 0.2, p[2]] });
}

/** Everything that hugs a column: Italian cypress. */
function column(t: Grow, o: { h: number; r: number; trunk: number; y0: number; cards: number; l: number; w: number; profile: (u: number) => number }) {
  const R = t.R, top = t.stem([0, -0.45, 0], [0, o.h * 0.95, 0], 0.05, 0.5); t.tubes.push({ pts: t.nodes.slice(0, top + 1).map((n) => n.p), rad: t.nodes.slice(0, top + 1).map((n) => o.trunk * (1 - clamp(n.p[1] / o.h)) + 0.01), layer: t.s.bark, min: 0 });
  const bump = Array.from({ length: 14 }, () => [R() * 6.28, R(), 0.1 + R() * 0.16, 0.04 + R() * 0.05] as const); // tufts that stand out a little
  for (let i = 0; i < o.cards; i++) { const u = ((i + R()) / o.cards) ** 0.92, y = o.y0 + (o.h - o.y0) * u, a = i * 2.39996 + t.g(0.3), deep = R() < 0.25 ? 0.55 : 0.86 + R() * 0.12; let k = o.profile(u); for (const b of bump) { const d = Math.cos(a - b[0]); if (d > 0) k *= 1 + b[2] * d * d * Math.exp(-(((u - b[1]) / b[3]) ** 2)); } const r = o.r * k * deep - 0.05, out: V = [Math.cos(a), 0, Math.sin(a)], e = 1.36 + t.g(0.12) - (1 - u) * 0.12, d = norm([out[0] * Math.cos(e) + t.g(0.1), Math.sin(e), out[2] * Math.cos(e) + t.g(0.1)]), l = o.l * (0.8 + R() * 0.45) * (1 - 0.45 * u ** 3), p: V = [out[0] * r, y - l * 0.35, out[2] * r], n = norm(add(add(out, d, -dot(out, d)), [t.g(0.35), 0, t.g(0.35)])); t.cards.push({ p, d, n, l, w: o.w * (0.85 + R() * 0.4) * (1 - 0.35 * u ** 3), bend: -0.12, half: R() < 0.5 ? 0 : 1, layer: t.s.leaf }); }
}

function palm(t: Grow, o: { h: number; trunk: number; fronds: number; l: number; w: number; dry: number; fat?: boolean }) {
  const R = t.R, top = t.stem([0, -0.3, 0], [t.g(0.25), o.h, t.g(0.25)], 0.12, 0.22), T = t.nodes.slice(0, top + 1), c = T[T.length - 1]!.p; t.tubes.push({ pts: [...T.map((n) => n.p), add(c, [0, 0.35, 0])], rad: [...T.map((n, i) => o.trunk * (1.16 - 0.25 * clamp(n.p[1] / o.h)) * (i % 2 ? 1.05 : 0.97) * (o.fat && i > T.length - 5 ? 1.25 : 1)), o.trunk * 0.3], layer: t.s.bark, min: 0 });
  for (let i = 0; i < o.fronds + o.dry; i++) { const dry = i >= o.fronds, u = dry ? 1.12 + R() * 0.12 : i / o.fronds, a = i * 2.39996 + t.g(0.12), e = 1.42 - u * 1.75 + t.g(0.08), ce = Math.cos(e), d: V = [Math.cos(a) * ce, Math.sin(e), Math.sin(a) * ce], out: V = [Math.cos(a), 0, Math.sin(a)], n = norm(add(add([0, 1, 0], d, -d[1]), out, dry ? 1 : 0.02)); t.cards.push({ p: add(add(c, [0, 0.22 - u * 0.3, 0]), out, o.trunk * 0.55), d, n: norm(add(n, d, -dot(n, d))), l: o.l * (dry ? 0.75 : 0.85 + R() * 0.25), w: o.w, bend: dry ? 0.15 : 0.75 + u * 0.35, half: dry ? 1 : 0, layer: t.s.leaf, segs: 6, far: true }); }
}

/** Leaf cards on a closed clipped surface given as (point, normal) pairs. */
function clipped(t: Grow, spot: () => { p: V; n: V }, cards: number, l: number, w: number) {
  for (let i = 0; i < cards; i++) { const { p, n } = spot(), q = norm([t.g(1), t.g(1), t.g(1)]), d = norm(add(q, n, -dot(q, n))); t.cards.push({ p: add(add(p, n, -0.035 + t.R() * 0.05), d, -l / 2), d: norm(add(d, n, t.g(0.16))), n: norm(add(n, [t.g(0.5), t.g(0.5), t.g(0.5)])), l, w, bend: 0.1, half: t.R() < 0.5 ? 0 : 1, layer: t.s.leaf }); }
}

const broad = (name: string, leaf: number, bark: number, h: number, r: number, o: { clear: number; trunk: number; cards: number; l: number; w: number; pts?: number; low?: number; bulge?: number; bumps?: number; rise?: number; cy?: number; step?: number; bow?: number; up?: number; out?: number; bend?: number; stems?: number; dense?: number; wobble?: number; barkTile?: number; flare?: number; skin?: number; spread?: number; e?: number; stake?: boolean; keep?: number }): Shape => ({
  name, h, r, leaf, bark, dense: o.dense, barkTile: o.barkTile, flare: o.flare, keep: o.keep,
  build(t) {
    const base = t.stem([0, -0.45, 0], [t.g(0.06) * o.clear, o.clear, t.g(0.06) * o.clear], (o.bow ?? 0.05) * o.clear, Math.min(0.3, o.clear / 4)), top = t.nodes[base]!.p; for (let i = 1; i < (o.stems ?? 1); i++) { const a = i * 2.4 + t.R(); t.stem(top, add(top, [Math.cos(a) * r * 0.35, h * 0.22, Math.sin(a) * r * 0.35]), 0.12, 0.25, base); }
    const cy = o.cy ?? (o.clear + h) / 2 + 0.03 * h, ry = h - cy, step = o.step ?? clamp(r * 0.09, 0.14, 0.42);
    t.colonize(crown(t, o.pts ?? 520, [top[0] * 0.5, cy, top[2] * 0.5], [r * 0.93, ry * 0.95, r * 0.93], { low: o.low ?? -0.7, bulge: o.bulge, bumps: o.bumps, skin: o.skin }), { step, reach: step * 9, kill: step * 1.9, rise: o.rise ?? 0.12, wobble: o.wobble });
    t.finish({ trunk: o.trunk, thin: 0.013 + o.trunk * 0.05, cards: o.cards, l: o.l, w: o.w, up: o.up ?? 0.05, out: o.out ?? 0.55, bend: o.bend ?? 0.35, spread: o.spread ?? 1.15, e: o.e ?? 2.45 });
    if (o.stake) for (const g of [-1, 1]) { t.tubes.push({ pts: [[g * 0.3, -0.3, 0.02], [g * 0.29, 1.55, 0]], rad: [0.032, 0.03], layer: LAYER.kSedir, min: 1 }); t.tubes.push({ pts: [[g * 0.29, 1.4, 0.03], [0, 1.42, 0.04]], rad: [0.012, 0.012], layer: LAYER.kSedir, min: 1 }); }
  },
});

/** Stone pine: a short, slightly leaning trunk that opens into long arms, and a closed roof of round needle clumps. `rim` = height of its lower edge, `dome` = 0 flat .. 1 half a ball. */
const umbrella = (h: number, r: number, o: { trunk: number; rim: number; dome: number; cards: number; lean?: number; clumps?: number }): Shape => ({
  name: 'fistikcami', h, r, leaf: LAYER.fistikcami, bark: LAYER.kCam, barkTile: 0.8, dense: 1.15, flare: 0.25, keep: 0.4, stiff: true,
  build(t) {
    const R = t.R, clear = o.rim + 0.25, a0 = R() * 6.283, L = o.lean ?? 0.4, foot: V = [Math.cos(a0) * L, clear, Math.sin(a0) * L], b = t.stem([0, -0.45, 0], foot, 0.1, 0.35), n = o.clumps ?? 34, clumps: { c: V; q: number; s: number }[] = [];
    const bays = Array.from({ length: 5 }, (_, i) => [i * 1.2566 + R(), 0.82 + R() * 0.26] as const), edge = (a: number) => { let k = 0, w = 0; for (const [d, v] of bays) { const e = Math.exp(3 * Math.cos(a - d)); k += e * v; w += e; } return k / w; }; // the outline is no circle
    const roof = (u: number) => (1 - o.dome) * (1 - u ** 3.2) + o.dome * Math.sqrt(Math.max(0, 1 - u * u)); // 1 in the middle, 0 at the rim
    for (let i = 0; i < n; i++) { const u = Math.sqrt((i + 0.5) / n), a = i * 2.39996 + t.g(0.25), s = r * (0.31 - 0.06 * u) * (0.75 + R() * 0.55), q = (r - s * 0.75) * u * edge(a), y = o.rim + s * 0.7 + (h - o.rim - s * 1.55) * roof(u) * (0.87 + R() * 0.19); clumps.push({ c: [foot[0] + Math.cos(a) * q, y, foot[2] + Math.sin(a) * q], q: u, s }); }
    for (let i = 0; i < 9; i++) { const u = 0.2 + 0.5 * ((i * 0.618) % 1), a = i * 2.39996 + 1, s = r * (0.17 + R() * 0.07); clumps.push({ c: [foot[0] + Math.cos(a) * r * u, o.rim + s * (0.9 + R()), foot[2] + Math.sin(a) * r * u], q: u, s }); } // the shaded underside closes round the arms
    for (const [i, { c, q }] of clumps.entries()) if (i % 4 === 1 && q < 0.78 && i < n) { const from = b - (i % 4); t.stem(t.nodes[from]!.p, [c[0] * 0.9 + foot[0] * 0.1, c[1] - 0.35, c[2] * 0.9 + foot[2] * 0.1], 0.22, 0.42, from); }
    t.thicken(o.trunk, 0.014, 2.5); t.smooth(2); for (const c of t.chains()) t.tubes.push({ ...c, layer: t.s.bark, min: 0 });
    const put = (p: V, d: V, n2: V, l: number, w: number, dim: number) => t.cards.push({ p, d, n: norm(add(n2, d, -dot(n2, d))), l, w, dim, bend: 0, half: R() < 0.5 ? 0 : 1, layer: t.s.leaf }), total = clumps.reduce((s, c) => s + c.s * c.s, 0);
    for (const { c, s } of clumps) for (let i = 0, m = Math.round((o.cards * s * s) / total); i < m; i++) { // brushes lie on the clump like tiles, every third one stands out of it
      const a = i * 2.39996 + R(), y = 1 - (1.62 * (i + 0.5)) / m, e = Math.sqrt(Math.max(0, 1 - y * y)), out: V = [Math.cos(a) * e, y, Math.sin(a) * e], stand = i % 2 === 0, l = (0.92 + R() * 0.3) * (0.75 + s * 0.22), up: V = [t.g(0.4), 1, t.g(0.4)], d = stand ? norm(add(add([0, 0.95, 0], out, 0.6), [t.g(0.3), t.g(0.2), t.g(0.3)])) : norm(add(add(up, out, -dot(up, out) + 0.3), [t.g(0.25), 0.25 + t.g(0.2), t.g(0.25)]));
      put(stand ? add(c, out, s * 0.95 - l * 0.55) : add(add(c, out, s * (0.86 + R() * 0.12)), d, -l * 0.5), d, stand ? norm([t.g(1), 0.6 + t.g(0.6), t.g(1)]) : norm(add(out, [t.g(0.45), t.g(0.45), t.g(0.45)])), l, l * 0.52, 0.3 + 0.75 * Math.min(1, (y + 0.62) / 1.35)); // the foot of a clump lies in the shade of its own top
      }
    for (let i = 0; i < 70; i++) { const u = Math.sqrt((i + 0.5) / 70) * 0.72, a = i * 2.39996, q = r * u * edge(a), d = norm([Math.cos(a + 1.4), 0.12 + t.g(0.2), Math.sin(a + 1.4)]); put([foot[0] + Math.cos(a) * q - d[0], o.rim + (h - o.rim) * (0.24 + 0.3 * roof(u) * R()), foot[2] + Math.sin(a) * q - d[2]], d, [t.g(0.3), 1, t.g(0.3)], 2, 1.25, 0.3); } // a dark ceiling, so that no sky shows through the roof
  },
});

const willow = (h: number, r: number): Shape => ({
  name: 'sogut', h, r, leaf: LAYER.sogut, bark: LAYER.kKaba, dense: 0.5, keep: 0.42,
  build(t) {
    t.stem([0, -0.45, 0], [t.g(0.4), h * 0.24, t.g(0.4)], 0.15, 0.3); const R = t.R; t.colonize(crown(t, 420, [0, h * 0.68, 0], [r * 0.82, h * 0.31, r * 0.82], { low: -0.35, bulge: 0.5 }), { step: 0.34, reach: 3, kill: 0.62, rise: 0.12 }); t.thicken(0.27); t.smooth(); const ch = t.chains(), spots: { p: V; d: V }[] = [];
    for (const c of ch) { t.tubes.push({ ...c, layer: t.s.bark, min: 0 }); c.pts.forEach((p, i) => { if (i && c.rad[i]! < 0.055) spots.push({ p, d: norm(sub(p, c.pts[i - 1]!)) }); }); }
    for (let k = 0; k < 1050; k++) { const s = spots[Math.floor(R() * spots.length)]!, q = Math.hypot(s.p[0], s.p[2]) / r, out = norm([s.p[0], 0.01, s.p[2]]), floor = 0.9 + R() * 1.8 + (1 - q) * 1.6, L = Math.min(s.p[1] - floor, 1.4 + R() * 3.4 * (0.35 + q)); if (L < 0.5) continue; let p = s.p, d = norm(add(add(s.d, out, 0.5), [t.g(0.3), 0.15, t.g(0.3)])); const n = Math.max(1, Math.round(L / 1.25)), l = L / n; for (let i = 0; i < n; i++) { const nn = norm(add(out, [t.g(0.8), 0.1, t.g(0.8)])); const e = norm(mix(d, [0, -1, 0], i ? 0.97 : 0.55)); t.cards.push({ p, d: e, n: norm(add(nn, e, -dot(nn, e))), l: l * 1.12, w: 0.42, bend: i ? 0 : 0.7, half: R() < 0.5 ? 0 : 1, layer: t.s.leaf }); p = add(p, i ? e : norm(mix(e, [0, -1, 0], 0.45)), l); d = [0, -1, 0]; } }
  },
});

const L = LAYER;
/** Several shapes per kind, so that neighbours differ. The picker takes the one closest in height and width. */
export const TREE_SHAPES: Shape[] = [
  broad('cinar', L.cinar, L.kCinar, 11, 4.3, { clear: 2.9, trunk: 0.25, cards: 2325, l: 1.01, w: 0.53, bulge: 0.75, bumps: 11, rise: 0.16, pts: 480, barkTile: 1.3, dense: 0.45, stems: 3 }),
  broad('cinar', L.cinar, L.kCinar, 9.5, 3.6, { clear: 2.5, trunk: 0.19, cards: 1938, l: 0.92, w: 0.49, bulge: 0.7, rise: 0.2, pts: 420, barkTile: 1.2, dense: 0.45, stems: 2 }),
  broad('cinar', L.cinar, L.kCinar, 18, 8.6, { clear: 3.9, trunk: 0.72, cards: 5115, l: 1.19, w: 0.63, bulge: 0.85, bumps: 15, rise: 0.12, pts: 900, step: 0.46, low: -0.62, barkTile: 1.5, flare: 0.55, dense: 0.35, stems: 5, e: 2.9 }),
  broad('cinar', L.cinar, L.kCinar, 15.5, 7.4, { clear: 3.3, trunk: 0.56, cards: 4340, l: 1.14, w: 0.60, bulge: 0.9, bumps: 13, rise: 0.12, pts: 800, step: 0.42, low: -0.6, barkTile: 1.5, flare: 0.5, dense: 0.35, stems: 4, e: 2.9 }),
  umbrella(10, 5, { trunk: 0.24, rim: 2.9, dome: 0.75, cards: 2800 }), umbrella(9.4, 5.3, { trunk: 0.26, rim: 3.3, dome: 0.35, cards: 2800, lean: 0.75, clumps: 37 }), umbrella(11.2, 5, { trunk: 0.25, rim: 3.4, dome: 0.95, cards: 2900, lean: 0.25, clumps: 36 }),
  { name: 'cam', h: 12, r: 2.9, leaf: L.cam, bark: L.kCam, barkTile: 0.8, dense: 0.5, keep: 0.36, stiff: true, build: (t) => leader(t, { h: 12, r: 2.9, trunk: 0.19, y0: 3.2, limbs: 58, tier: 13, profile: (u) => (0.72 + 0.5 * u) * (1 - u ** 2.6) + 0.16, angle: (u) => 0.02 + u * 0.75, droop: 0.05, lift: 0.5, cards: 3400, l: 0.68, w: 0.44, flat: 0.1, forks: 0.6, cardUp: 0.8, tipOnly: 0.38, bend: -0.1 }) },
  { name: 'cam', h: 9.5, r: 2.8, leaf: L.cam, bark: L.kCam, barkTile: 0.8, dense: 0.5, keep: 0.36, stiff: true, build: (t) => leader(t, { h: 9.5, r: 2.8, trunk: 0.16, y0: 1.5, limbs: 56, tier: 12, profile: (u) => 1.02 * (1 - u) ** 0.62 + 0.12, angle: (u) => 0.05 + u * 0.8, droop: 0.1, lift: 0.6, cards: 3400, l: 0.66, w: 0.44, flat: 0.1, forks: 0.6, cardUp: 0.8, tipOnly: 0.35, bend: -0.1 }) },
  { name: 'sedir', h: 13, r: 4.6, leaf: L.sedir, bark: L.kSedir, barkTile: 1, dense: 0.7, build: (t) => leader(t, { h: 13, r: 4.6, trunk: 0.3, y0: 1.4, limbs: 52, tier: 10, profile: (u) => 1.05 * (1 - u) ** 0.75 + 0.14, angle: (u) => 0.12 + u * 0.7, droop: 0.22, lift: 0.1, cards: 3300, l: 0.88, w: 0.6, flat: 0.9, forks: 0.75, bend: 0.25 }) },
  { name: 'sedir', h: 10, r: 3.7, leaf: L.sedir, bark: L.kSedir, barkTile: 1, dense: 0.7, build: (t) => leader(t, { h: 10, r: 3.7, trunk: 0.22, y0: 0.8, limbs: 48, tier: 9, profile: (u) => 1.05 * (1 - u) ** 0.9 + 0.1, angle: (u) => 0.05 + u * 0.75, droop: 0.4, lift: 0, cards: 2700, l: 0.82, w: 0.56, flat: 0.88, forks: 0.75, bend: 0.4 }) },
  // an old cedar as beside the car park: bare trunk, then a few long flat storeys with sky between them
  { name: 'sedir', h: 17, r: 5.4, leaf: L.sedir, bark: L.kSedir, barkTile: 1.2, dense: 0.62, flare: 0.3, build: (t) => leader(t, { h: 17, r: 5.4, trunk: 0.38, y0: 6.6, limbs: 34, tier: 7, profile: (u) => (0.72 + 0.45 * u) * (1 - u ** 2.4) + 0.18, angle: (u) => 0.1 + u * 0.35, droop: 0.34, lift: 0.12, cards: 4200, l: 1.12, w: 0.76, flat: 0.95, forks: 0.8, tipOnly: 0.26, bend: 0.3 }) },
  { name: 'ladin', h: 11, r: 2.5, leaf: L.ladin, bark: L.kSedir, barkTile: 0.8, dense: 0.85, build: (t) => leader(t, { h: 11, r: 2.5, trunk: 0.17, y0: 0.7, limbs: 104, tier: 23, profile: (u) => 1.05 * (1 - u) ** 0.92 + 0.04, angle: (u) => -0.16 + u * 0.75, droop: 0.35, lift: 0.5, cards: 2900, l: 0.76, w: 0.54, flat: 0.72, forks: 0.4, bend: 0.4, lean: 0.3 }) },
  { name: 'ladin', h: 7.5, r: 1.9, leaf: L.ladin, bark: L.kSedir, barkTile: 0.8, dense: 0.85, build: (t) => leader(t, { h: 7.5, r: 1.9, trunk: 0.11, y0: 0.35, limbs: 82, tier: 18, profile: (u) => 1.05 * (1 - u) ** 0.95 + 0.04, angle: (u) => -0.05 + u * 0.75, droop: 0.3, lift: 0.4, cards: 2100, l: 0.66, w: 0.48, flat: 0.72, forks: 0.4, bend: 0.35, lean: 0.3 }) },
  { name: 'servi', h: 10, r: 0.92, leaf: L.servi, bark: L.kSedir, dense: 1.5, keep: 0.4, build: (t) => column(t, { h: 10, r: 0.92, trunk: 0.12, y0: 0.45, cards: 1150, l: 0.95, w: 0.46, profile: (u) => Math.min(1, 0.55 + u * 2.4) * (1 - u ** 2.3) ** 0.8 + 0.03 }) },
  { name: 'servi', h: 7.5, r: 0.78, leaf: L.servi, bark: L.kSedir, dense: 1.5, keep: 0.4, build: (t) => column(t, { h: 7.5, r: 0.78, trunk: 0.09, y0: 0.3, cards: 860, l: 0.85, w: 0.42, profile: (u) => Math.min(1, 0.65 + u * 1.8) * (1 - u ** 1.8) ** 0.85 + 0.03 }) },
  { name: 'palmiye', h: 6.4, r: 2.5, leaf: L.palmiye, bark: L.kPalmiye, barkTile: 0.9, dense: 0.5, build: (t) => palm(t, { h: 4.3, trunk: 0.3, fronds: 58, l: 2.7, w: 0.92, dry: 9, fat: true }) },
  { name: 'palmiye', h: 9, r: 1.9, leaf: L.palmiye, bark: L.kPalmiye, barkTile: 0.9, dense: 0.5, build: (t) => palm(t, { h: 7.5, trunk: 0.19, fronds: 40, l: 1.9, w: 0.95, dry: 14 }) },
  broad('akcaagac', L.akcaagac, L.kKaba, 7.2, 2.5, { clear: 2.1, trunk: 0.115, cards: 1782, l: 0.70, w: 0.39, bulge: 0.55, rise: 0.22, pts: 360, dense: 0.7, barkTile: 0.8 }),
  broad('akcaagac', L.akcaagac, L.kDuz, 6.2, 2.3, { clear: 1.9, trunk: 0.095, cards: 1550, l: 0.67, w: 0.37, bulge: 0.7, rise: 0.16, pts: 330, dense: 0.7, barkTile: 0.8 }),
  broad('ihlamur', L.ihlamur, L.kKaba, 8.6, 2.8, { clear: 2, trunk: 0.15, cards: 2170, l: 0.70, w: 0.39, bulge: 0.4, rise: 0.26, pts: 420, cy: 4.7, low: -0.8, dense: 0.85, barkTile: 0.8 }),
  broad('ihlamur', L.ihlamur, L.kKaba, 7, 2.4, { clear: 1.9, trunk: 0.11, cards: 1705, l: 0.67, w: 0.37, bulge: 0.5, rise: 0.24, pts: 360, cy: 4.1, dense: 0.85, barkTile: 0.8 }),
  { name: 'kavak', h: 17, r: 1.75, leaf: L.kavak, bark: L.kKaba, dense: 0.6, build: (t) => leader(t, { h: 17, r: 1.75, trunk: 0.24, y0: 1.2, limbs: 74, profile: (u) => (1.55 * Math.min(1, 0.6 + u * 2) * (1 - u ** 2.4) + 0.5), angle: (u) => 1.12 + u * 0.12, droop: -0.35, lift: 0.1, cards: 1900, l: 0.78, w: 0.42, flat: 0, forks: 0.35, bend: 0.1, cardUp: 0.7 }) },
  { name: 'kavak', h: 13.5, r: 1.5, leaf: L.kavak, bark: L.kKaba, dense: 0.6, build: (t) => leader(t, { h: 13.5, r: 1.5, trunk: 0.18, y0: 0.9, limbs: 62, profile: (u) => (1.5 * Math.min(1, 0.55 + u * 2) * (1 - u ** 2.2) + 0.45), angle: (u) => 1.1 + u * 0.14, droop: -0.35, lift: 0.1, cards: 1500, l: 0.76, w: 0.4, flat: 0, forks: 0.35, bend: 0.1, cardUp: 0.7 }) },
  willow(9, 4.6), willow(7.6, 3.9),
  broad('akasya', L.akasya, L.kKaba, 9.5, 3.1, { clear: 2.8, trunk: 0.16, cards: 1318, l: 0.84, w: 0.46, bulge: 1.05, bumps: 14, rise: 0.2, pts: 300, wobble: 0.24, dense: 0.45, barkTile: 0.7, bend: 0.55 }),
  broad('akasya', L.akasya, L.kKaba, 7.5, 2.7, { clear: 2.3, trunk: 0.12, cards: 1085, l: 0.79, w: 0.44, bulge: 1, bumps: 13, rise: 0.18, pts: 260, wobble: 0.24, dense: 0.45, barkTile: 0.7, bend: 0.55 }),
  broad('zeytin', L.zeytin, L.kKaba, 4.6, 2.3, { clear: 0.95, trunk: 0.21, cards: 1500, l: 0.56, w: 0.3, bulge: 0.95, bumps: 12, rise: 0.12, pts: 420, stems: 3, wobble: 0.3, bow: 0.22, dense: 0.6, flare: 0.6, step: 0.19, barkTile: 0.8 }),
  broad('zeytin', L.zeytin, L.kKaba, 3.8, 2, { clear: 0.75, trunk: 0.16, cards: 1200, l: 0.52, w: 0.28, bulge: 0.9, bumps: 12, rise: 0.12, pts: 360, stems: 2, wobble: 0.3, bow: 0.25, dense: 0.6, flare: 0.6, step: 0.18, barkTile: 0.8 }),
  broad('meyve', L.meyve, L.kDuz, 4.2, 2.1, { clear: 1.05, trunk: 0.1, cards: 1472, l: 0.55, w: 0.30, bulge: 0.8, rise: 0.2, pts: 320, stems: 3, dense: 0.65, step: 0.19 }),
  broad('meyve', L.meyve, L.kDuz, 3.4, 1.7, { clear: 0.9, trunk: 0.07, cards: 1116, l: 0.49, w: 0.28, bulge: 0.7, rise: 0.16, pts: 260, stems: 2, dense: 0.65, step: 0.17 }),
  broad('fidan', L.fidan, L.kDuz, 3.7, 0.85, { clear: 1.65, trunk: 0.036, cards: 465, l: 0.40, w: 0.22, bulge: 0.7, rise: 0.3, pts: 130, step: 0.13, dense: 0.6, stake: true }),
  broad('fidan', L.akcaagac, L.kDuz, 3.3, 0.75, { clear: 1.6, trunk: 0.03, cards: 310, l: 0.44, w: 0.24, bulge: 0.8, rise: 0.35, pts: 110, step: 0.13, dense: 0.6, stake: true }),
  broad('fidan', L.ihlamur, L.kDuz, 4.1, 0.95, { clear: 1.8, trunk: 0.042, cards: 527, l: 0.42, w: 0.23, bulge: 0.6, rise: 0.32, pts: 150, step: 0.14, dense: 0.6, stake: true }),
];

/** Clipped and planted greenery; drawn by createGreens. */
export const GREEN_SHAPES: Shape[] = [
  { name: 'cit', h: 0.95, r: 0.85, leaf: L.cali, bark: L.kDuz, dense: 3, keep: 0.45, build(t) { // 1.5 m of hedge along x
    const R = t.R, X = 0.76, Y = 0.9, Z = 0.27; clipped(t, () => { const q = R(); if (q < 0.34) return { p: [(R() * 2 - 1) * X, Y + t.g(0.02), (R() * 2 - 1) * Z], n: [0, 1, 0] }; if (q < 0.94) { const g = R() < 0.5 ? -1 : 1; return { p: [(R() * 2 - 1) * X, 0.03 + R() * Y, g * Z], n: [0, 0.12, g] }; } const g = R() < 0.5 ? -1 : 1; return { p: [g * X, 0.03 + R() * Y, (R() * 2 - 1) * Z], n: [g, 0.1, 0] }; }, 230, 0.44, 0.24); } },
  { name: 'top', h: 1, r: 0.52, leaf: L.cali, bark: L.kDuz, dense: 3, keep: 0.45, build(t) { const R = t.R; clipped(t, () => { const a = R() * 6.283, y = R() * 1.85 - 0.85, q = Math.sqrt(Math.max(0, 1 - y * y)), n: V = [Math.cos(a) * q, y, Math.sin(a) * q]; return { p: [n[0] * 0.47, 0.49 + n[1] * 0.46, n[2] * 0.47], n }; }, 190, 0.34, 0.19); } },
  { name: 'sarmal', h: 2.5, r: 0.45, leaf: L.cali, bark: L.kSedir, dense: 2, keep: 0.5, build(t) { // a rope of clipped cypress winding up a thin trunk
    const R = t.R; t.tubes.push({ pts: [[0, -0.2, 0], [0, 1.2, 0], [0, 2.3, 0]], rad: [0.045, 0.035, 0.015], layer: L.kSedir, min: 0 }); const at = (u: number): V => { const a = u * 6.283 * 3.6, q = 0.27 * (1 - u) ** 0.8 + 0.02; return [Math.cos(a) * q, 0.2 + u * 2.15, Math.sin(a) * q]; }; clipped(t, () => { const u = R() ** 1.25, c = at(u), a = R() * 6.283, w = 0.17 * (1 - u) + 0.05, out = norm([c[0], 0, c[2]]), n = norm(add([0, Math.sin(a), 0], out, Math.cos(a))); return { p: add(c, n, w), n }; }, 340, 0.26, 0.15); } },
  { name: 'bulut', h: 2.3, r: 0.72, leaf: L.cali, bark: L.kSedir, dense: 2, keep: 0.5, build(t) { // tiers of clipped cushions on one trunk (median by the municipality)
    const R = t.R, tiers = [[0.52, 0.7, 0.36], [1.17, 0.54, 0.29], [1.7, 0.4, 0.26], [2.1, 0.22, 0.2]] as const; t.tubes.push({ pts: [[0, -0.2, 0], [0.03, 0.9, 0.02], [0, 2, 0]], rad: [0.06, 0.045, 0.02], layer: L.kSedir, min: 0 }); clipped(t, () => { const k = R(), [y, r, h] = tiers[k < 0.46 ? 0 : k < 0.76 ? 1 : k < 0.93 ? 2 : 3]!, a = R() * 6.283, v = R() * 1.7 - 0.7, q = Math.sqrt(Math.max(0, 1 - v * v)), n = norm([Math.cos(a) * q / r, v / h, Math.sin(a) * q / r]); return { p: [Math.cos(a) * q * r * 0.93, y + v * h * 0.93, Math.sin(a) * q * r * 0.93], n }; }, 420, 0.3, 0.17); } },
  { name: 'cicek', h: 0.42, r: 0.75, leaf: L.cicek, bark: L.kDuz, dense: 0.6, keep: 0.8, build(t) { const R = t.R; for (let i = 0; i < 90; i++) { const a = R() * 6.283, q = Math.sqrt(R()) * 0.66, d = norm([Math.cos(a) * 0.5 + t.g(0.5), 0.75, Math.sin(a) * 0.5 + t.g(0.5)]), w: V = norm([d[0], 0.4, d[2]]); t.cards.push({ p: [Math.cos(a) * q, -0.03, Math.sin(a) * q], d, n: norm(add(w, d, -dot(w, d))), l: 0.36 + R() * 0.1, w: 0.24, bend: 0.5, half: R() < 0.5 ? 0 : 1, layer: L.cicek }); } } },
  { name: 'cali', h: 1.3, r: 0.85, leaf: L.cali, bark: L.kDuz, dense: 1.1, build: (t) => { broad('cali', L.cali, L.kDuz, 1.3, 0.85, { clear: 0.12, trunk: 0.03, cards: 260, l: 0.4, w: 0.22, bulge: 1, rise: 0.2, pts: 120, step: 0.12, stems: 4, low: -0.9 }).build(t); } },
];

// ---------------------------------------------------------------- mesh
class Mesh {
  pos: number[] = []; nrm: number[] = []; uv: number[] = []; dat: number[] = []; idx: number[] = [];
  v(p: V, n: V, flut: number, u: number, w: number, ao: number, sway: number, phase: number, layer: number) { this.pos.push(p[0], p[1], p[2]); this.nrm.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127), Math.round(flut * 127)); this.uv.push(u, w); this.dat.push(Math.round(clamp(ao) * 255), Math.round(clamp(sway) * 255), Math.round(phase * 255), layer); return this.pos.length / 3 - 1; }
}

/** How much sky reaches a point of the crown and from where, by walking through a coarse grid of leaf area. */
const DIRS = Array.from({ length: 18 }, (_, i): V => { const y = 1 - (2 * (i + 0.5)) / 18, s = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * s, y, Math.sin(a) * s]; });
class Shade {
  private readonly c: number; private readonly g: Float32Array; private readonly n = 96;
  constructor(cards: Card[], r: number, h: number, k: number) { const n = this.n; this.c = clamp(r * 0.13, 0.12, 0.6); this.c = Math.max(this.c, (h * 1.3) / n, (r * 4) / n); this.g = new Float32Array(n * n * n); for (const q of cards) { const j = this.key(q.p[0] + q.d[0] * q.l * 0.5, q.p[1] + q.d[1] * q.l * 0.5, q.p[2] + q.d[2] * q.l * 0.5); if (j >= 0) this.g[j]! += ((q.l * q.w * 0.42) / this.c ** 2) * k; } }
  private key(x: number, y: number, z: number) { const n = this.n, i = Math.floor(x / this.c) + n / 2, j = Math.floor(y / this.c) + 6, k = Math.floor(z / this.c) + n / 2; return i < 0 || j < 0 || k < 0 || i >= n || j >= n || k >= n ? -1 : (i * n + j) * n + k; }
  at(p: V): { ao: number; n: V } { let sum = 0, tot = 0, nx = 0, ny = 0, nz = 0; const c = this.c, g = this.g; for (const d of DIRS) { let s = 0; for (let i = 1; i < 9; i++) { const j = this.key(p[0] + d[0] * i * c, p[1] + d[1] * i * c, p[2] + d[2] * i * c); if (j < 0) break; s += g[j]!; } const T = Math.exp(-s * 0.55), w = 0.45 + 0.55 * Math.max(0, d[1] + 0.25); sum += T * w; tot += w; nx += d[0] * T; ny += d[1] * T; nz += d[2] * T; } return { ao: sum / tot, n: [nx, ny, nz] }; }
}

function tube(m: Mesh, t: { pts: V[]; rad: number[]; layer: number }, o: { sides: (r: number) => number; min: number; skip: number; tile: number; flare: number; h: number; r: number; shade: Shade; phase: number; lod: number }) {
  let end = t.pts.length; while (end > 1 && t.rad[end - 1]! < o.min) end--; if (end < 2) return; const keep: number[] = [0]; for (let i = 1; i < end - 1; i++) { const a = keep[keep.length - 1]!, thick = t.rad[i]! > 0.09; if (i - a < o.skip && !(o.skip < 3 && thick)) continue; const d1 = norm(sub(t.pts[i]!, t.pts[a]!)), d2 = norm(sub(t.pts[i + 1]!, t.pts[i]!)); if (dot(d1, d2) > (o.lod ? 0.985 : 0.996) && i - a < 5 && Math.abs(t.rad[i]! / t.rad[a]! - 1) < 0.25) continue; keep.push(i); } keep.push(end - 1);
  const n = o.sides(t.rad[keep[Math.min(1, keep.length - 1)]!]!), reps = Math.max(1, Math.round((6.283 * t.rad[0]!) / o.tile)), up = norm(sub(t.pts[keep[1]!]!, t.pts[0]!)); let side = norm(cross(up, Math.abs(up[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0])), v = 0, last: number[] = [], pd = up;
  keep.forEach((i, k) => {
    const p = t.pts[i]!, d = k < keep.length - 1 ? norm(sub(t.pts[keep[k + 1]!]!, p)) : pd, mid = norm(add(d, pd)); side = norm(add(side, mid, -dot(side, mid))); const bi = cross(mid, side), ground = o.flare * Math.exp(-Math.max(0, p[1] + 0.05) / (t.rad[0]! * 1.6)), s = o.shade.at(p), horiz = Math.hypot(p[0], p[2]) / o.r, sway = clamp(horiz * 0.55 + (p[1] / o.h) ** 2 * 0.3) * clamp(0.03 / t.rad[i]!, 0.12, 1); if (k) v += len(sub(p, t.pts[keep[k - 1]!]!)) / Math.max(0.02, (6.283 * t.rad[i]!) / reps); const ring: number[] = [];
    for (let q = 0; q <= n; q++) { const a = (q / n) * 6.283185, c = Math.cos(a), z = Math.sin(a), nn = add([side[0] * c, side[1] * c, side[2] * c], bi, z), r = t.rad[i]! * (1 + ground * (0.7 + 0.45 * Math.cos(a * 5 + o.phase * 9))); ring.push(m.v(add(p, nn, r), nn, 0, (q / n) * reps, v, 0.25 + 0.75 * s.ao, sway, o.phase, t.layer + o.lod * 32)); }
    if (k) for (let q = 0; q < n; q++) { const a = last[q]!, b = last[q + 1]!, c = ring[q + 1]!, e = ring[q]!; m.idx.push(a, e, b, b, e, c); } last = ring; pd = d;
  });
}

function card(m: Mesh, c: Card, o: { shade: Shade; h: number; r: number; phase: number; lod: number; grow: number; segs: number }) {
  const l = c.l * (c.segs ? 1 : o.grow), w = c.w * (c.segs ? 1 : o.grow) * 0.5, side = norm(cross(c.d, c.n)), n = c.segs ? Math.max(2, Math.round(c.segs * (o.lod ? 0.5 : 1))) : o.segs, vee = c.segs ? 0.28 : 0; let p = c.p, d = c.d, prev: number[] = []; const lay = c.layer + o.lod * 32, [root, tip] = (c.lit ??= [0.2, 0.7].map((q) => { const s = o.shade.at(add(c.p, c.d, c.l * q)); s.ao *= c.dim ?? 1; return s; }) as NonNullable<Card['lit']>), out = (s: { ao: number; n: V }): V => norm(add(add(s.n, norm(add(c.n, c.d, 0.4)), 0.5 + s.ao), [0, 0.3, 0])), n0 = out(root), n1 = out(tip), flip = o.phase * 7 % 1 < 0.5;
  for (let i = 0; i <= n; i++) {
    const t = i / n, sw = clamp((Math.hypot(p[0], p[2]) / o.r) * 0.55 + (Math.max(0, p[1]) / o.h) ** 2 * 0.3) * (0.7 + 0.3 * t), nn = norm(mix(n0, n1, t)), ao = root.ao + (tip.ao - root.ao) * t, up = norm(cross(side, d)), row: number[] = [], cols = vee ? 3 : 2;
    for (let q = 0; q < cols; q++) { const g = (q / (cols - 1)) * 2 - 1, u = c.half * 0.5 + 0.002 + 0.496 * (flip ? 1 - (g + 1) / 2 : (g + 1) / 2); row.push(m.v(add(add(p, side, g * w), up, Math.abs(g) * w * vee), nn, t, u, 0.004 + t * 0.992, ao, sw, o.phase, lay)); }
    if (i) for (let q = 0; q < cols - 1; q++) m.idx.push(prev[q]!, prev[q + 1]!, row[q]!, prev[q + 1]!, row[q + 1]!, row[q]!); prev = row; if (i < n) { const step = add(d, [0, -1, 0], (c.bend * 1.2) / n); d = norm(step); p = add(p, d, l / n); }
  }
}

/** `only`: grow just these kinds. */
export function buildModels(shapes: Shape[], seed = 11, light = 1, only?: string[]): Built {
  const m = new Mesh(), models: ModelInfo[] = [];
  shapes.forEach((s, i) => {
    if (only && !only.includes(s.name)) return; const t = new Grow(s, seed + i * 101); s.build(t); const shade = new Shade(t.cards, s.r, s.h, s.dense ?? 0.7), R = rng(i + 5), range = (f: () => void): [number, number] => { const a = m.idx.length; f(); return [a, m.idx.length - a]; }, base = m.pos.length;
    const near = range(() => {
      for (const b of t.tubes) tube(m, b, { sides: (r) => (r > 0.3 ? 14 : r > 0.12 ? 10 : r > 0.05 ? 7 : r > 0.02 ? 5 : 3), min: t.cards.length > 2000 && s.bark === LAYER.kSedir ? 0.011 : 0.0065, skip: 1, tile: s.barkTile ?? 0.9, flare: b === t.tubes[0] || b.rad[0]! > 0.8 * t.tubes[0]!.rad[0]! ? s.flare ?? 0.3 : 0, h: s.h, r: s.r, shade, phase: R(), lod: 0 });
      for (const c of t.cards) card(m, c, { shade, h: s.h, r: s.r, phase: R(), lod: 0, grow: 1, segs: s.stiff ? 1 : 2 });
    });
    const keep = (s.keep ?? 0.32) * light, grow = Math.min(1.75, 0.94 * keep ** -0.5);
    const mid = range(() => {
      for (const b of t.tubes) tube(m, b, { sides: (r) => (r > 0.3 ? 8 : r > 0.08 ? 6 : r > 0.035 ? 4 : 3), min: Math.max(0.018, s.r * 0.007), skip: 3, tile: s.barkTile ?? 0.9, flare: 0, h: s.h, r: s.r, shade, phase: R(), lod: 1 });
      let e = 0; for (const c of t.cards) { e += c.segs ? 1 : keep; if (e < 1) continue; e -= 1; card(m, c, { shade, h: s.h, r: s.r, phase: R(), lod: 1, grow, segs: 1 }); }
    });
    let bw = 0, bh = 0, topY = 0; for (let k = base + 1; k < m.pos.length; k += 3) topY = Math.max(topY, m.pos[k]!); const hy = topY / 2; for (let k = base; k < m.pos.length; k += 3) { const x = m.pos[k]!, y = m.pos[k + 1]!, z = m.pos[k + 2]!; if (y < -0.05) continue; const q = Math.hypot(x, z); bw = Math.max(bw, q); for (const e of [0.07, 0.6, 1.2]) bh = Math.max(bh, Math.abs(y - hy) * Math.cos(e) + q * Math.sin(e)); }
    const tips = t.cards.map((c) => add(c.p, c.d, c.l * 0.75)), rr = tips.map((p) => Math.hypot(p[0], p[2])).sort((a, b) => a - b), hh = tips.map((p) => p[1]).sort((a, b) => a - b); // measured size, so that a wanted height and width can be met
    models.push({ name: s.name, h: hh[Math.floor(hh.length * 0.995)] ?? s.h, r: rr[Math.floor(rr.length * 0.94)] ?? s.r,  trunk: t.tubes[0]?.rad[1] ?? 0.1, bark: t.tubes[0]?.layer ?? s.bark, leaf: t.cards[0]?.layer ?? s.leaf, near, mid, box: [bw * 1.03, bh * 1.03, hy] });
  });
  return { pos: new Float32Array(m.pos), nrm: new Int8Array(m.nrm), uv: new Float32Array(m.uv), dat: new Uint8Array(m.dat), idx: new Uint32Array(m.idx), models };
}
