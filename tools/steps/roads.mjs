// Yollar: eksenleri sokak boşluğuna ortalar, genişlik/kaldırım verir, parçalar ve araç grafını kurar.
import { CONFIG, PLAY, splitByPoly, polyDist, BOUNDS, Grid, bbox, clamp, inBox, lineLen, r1, segHit, segDist, zoneAt, clipLine } from '../lib/geo.mjs';
import { fold, cleanName } from '../lib/text.mjs';

const CLS = { // genişlik, en dar, hız (km/s), araç
  trunk: [8.5, 7, 80, 1], trunk_link: [5.5, 4.5, 45, 1], primary: [8, 6, 45, 1], primary_link: [5, 4, 35, 1], secondary: [7.5, 4.5, 40, 1], secondary_link: [5, 4, 30, 1],
  tertiary: [7, 4, 40, 1], tertiary_link: [4.5, 3.5, 30, 1], unclassified: [6, 3.5, 40, 1], residential: [6, 3, 30, 1], living_street: [5, 3, 20, 1], service: [4.5, 3, 20, 1], track: [3.2, 2.6, 20, 1],
  pedestrian: [6, 2.4, 0, 0], footway: [2.2, 1.4, 0, 0], path: [1.6, 1.2, 0, 0], cycleway: [2.4, 1.6, 0, 0], steps: [2.2, 1.4, 0, 0] };
export const RANK = { trunk: 4, primary: 6, secondary: 5.5, tertiary: 5, pedestrian: 5.2, residential: 3, living_street: 3.2, unclassified: 3, service: 1.6, primary_link: 3, trunk_link: 1.5, tertiary_link: 2.5, footway: 1, track: 1, path: 0.6, steps: 0.8, cycleway: 0.5 };

export function buildRoads(raw, blds, obstacles = []) {
  const g = new Grid(); for (const b of blds) g.add(b.bb, b);
  for (const o of obstacles) { const p = []; for (let k = 0; k < 10; k++) p.push(o.x + o.r * Math.cos(k * Math.PI / 5), o.z - o.r * Math.sin(k * Math.PI / 5)); g.add(bbox(p), { p }); } // şadırvan, anıt gibi sabit engeller
  let ways = raw.ways.filter(w => CLS[w.tags?.highway] && w.tags.area !== 'yes' && !/^(proposed|construction)$/.test(w.tags.highway))
    .map(w => ({ w, t: w.tags, ids: w.nodes.filter(i => raw.nodes.has(i)), c: CLS[w.tags.highway], bridge: !!w.tags.bridge && w.tags.bridge !== 'no' })).filter(w => w.ids.length > 1);
  const pos = new Map(); for (const w of ways) for (const i of w.ids) if (!pos.has(i)) { const n = raw.nodes.get(i); pos.set(i, [n.x, n.z]); }

  // Bir noktadan verilen yöne en yakın bina duvarı
  const ray = (x, z, dx, dz, max) => {
    let best = max; const ex = x + dx * max, ez = z + dz * max;
    for (const b of g.near([Math.min(x, ex), Math.min(z, ez), Math.max(x, ex), Math.max(z, ez)])) {
      const p = b.p; for (let i = 0, n = p.length, j = n - 2; i < n; j = i, i += 2) { const h = segHit(x, z, ex, ez, p[j], p[j + 1], p[i], p[i + 1]); if (h) best = Math.min(best, h[0] * max); }
    } return best;
  };
  // 1) eksen düzeltme: iki yandaki duvarların ortasına
  for (let it = 0; it < 3; it++) {
    const acc = new Map();
    for (const w of ways) {
      if (w.bridge || w.t.highway === 'trunk' || w.t.highway === 'footway' && w.t.footway) continue; const need = w.c[0] / 2 + 1.4;
      for (let k = 1; k < w.ids.length; k++) {
        const a = pos.get(w.ids[k - 1]), b = pos.get(w.ids[k]), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 2) continue;
        if (!inBox(a[0], a[1], BOUNDS, 50) && !inBox(b[0], b[1], BOUNDS, 50)) continue;
        const nx = -dz / l, nz = dx / l, n = Math.max(1, Math.round(l / 4));
        for (let s = 0; s < n; s++) {
          const t = (s + .5) / n, x = a[0] + dx * t, z = a[1] + dz * t, L = ray(x, z, -nx, -nz, 12), R = ray(x, z, nx, nz, 12); if (Math.min(L, R) >= need) { add(w.ids[k - 1], nx, nz, 0, (1 - t) * .5); add(w.ids[k], nx, nz, 0, t * .5); continue; }
          const sh = clamp(L < R ? Math.min(need - L, (R - L) / 2) : -Math.min(need - R, (L - R) / 2), -2, 2);
          add(w.ids[k - 1], nx, nz, sh, 1 - t); add(w.ids[k], nx, nz, sh, t);
        }
      }
    }
    function add(id, nx, nz, s, wt) { let q = acc.get(id); if (!q) acc.set(id, q = [0, 0, 0, 0, 0]); q[0] += wt * nx * nx; q[1] += wt * nx * nz; q[2] += wt * nz * nz; q[3] += wt * nx * s; q[4] += wt * nz * s; }
    for (const [id, q] of acc) {
      const lam = 0.15 * (q[0] + q[2]) + 0.2, A = q[0] + lam, B = q[1], C = q[2] + lam, D = A * C - B * B, p = pos.get(id), o = raw.nodes.get(id); if (o.fixed) continue;
      let x = p[0] + clamp((C * q[3] - B * q[4]) / D, -1.5, 1.5), z = p[1] + clamp((A * q[4] - B * q[3]) / D, -1.5, 1.5);
      const d = Math.hypot(x - o.x, z - o.z); if (d > 3.5) { x = o.x + (x - o.x) * 3.5 / d; z = o.z + (z - o.z) * 3.5 / d; } pos.set(id, [x, z]);
    }
  }
  // 2) dünya sınırına kırpma: dışarıdaki uçlar yeni düğüm olur
  const inb = i => { const p = pos.get(i); return inBox(p[0], p[1], BOUNDS); }; const cut = []; let nid = -1; const borders = [];
  for (const w of ways) {
    let cur = null; const push = () => { if (cur && cur.length > 1) cut.push({ ...w, ids: cur, part: cut.length }); cur = null; };
    for (let k = 0; k < w.ids.length; k++) {
      const i = w.ids[k], I = inb(i);
      if (k) { const j = w.ids[k - 1], J = inb(j); if (I !== J || (!I && !J)) { const s = clipLine([...pos.get(j), ...pos.get(i)], BOUNDS)[0]; if (s) { if (!J) { const q = nid--; pos.set(q, [s[0], s[1]]); borders.push(q); cur = [q]; } if (!I) { const q = nid--; pos.set(q, [s.at(-2), s.at(-1)]); borders.push(q); (cur ||= []).push(q); push(); } } else push(); } }
      if (I) (cur ||= []).push(i);
    } push();
  }
  // 2b) oyun alanı: içerisi sürülebilir, hemen dışı yalnız görüntü, gerisi atılır
  ways = [];
  if (!CONFIG.play) ways = cut; else for (const w of cut) {
    const pl = w.ids.flatMap(i => pos.get(i)), prev = new Map();
    for (const s of splitByPoly(pl, PLAY)) {
      const ids = s.idx.map((q, k) => { if (q != null) return w.ids[q]; const x = s.p[k * 2], z = s.p[k * 2 + 1], key = x.toFixed(2) + ',' + z.toFixed(2); if (!prev.has(key)) { const n = nid--; pos.set(n, [x, z]); borders.push(n); prev.set(key, n); } return prev.get(key); });
      if (ids.length < 2) continue; if (s.in) ways.push({ ...w, ids, part: ways.length }); else { const far = CONFIG.play.roadsBeyond; let k = 0; const D = i => Math.abs(polyDist(...pos.get(i), PLAY)); const keep = []; for (; k < ids.length; k++) if (D(ids[k]) < far || (k && D(ids[k - 1]) < far) || (k < ids.length - 1 && D(ids[k + 1]) < far)) keep.push(ids[k]); else if (keep.length) break; if (keep.length > 1) ways.push({ ...w, ids: keep, part: ways.length, out: true, c: [w.c[0], w.c[1], w.c[2], 0], bridge: w.bridge && keep.length === w.ids.length }); }
    }
  }
  // 3) düğüm derecesi, kavşaklar
  const use = new Map(); for (const w of ways) w.ids.forEach((i, k) => { const e = k === 0 || k === w.ids.length - 1; use.set(i, (use.get(i) || 0) + (e ? 1 : 2)); });
  const cuse = new Map(); for (const w of ways) if (w.c[3]) w.ids.forEach((i, k) => { const e = k === 0 || k === w.ids.length - 1; cuse.set(i, (cuse.get(i) || 0) + (e ? 1 : 2)); });
  // 4) kavşaklar arası genişlik, benzer komşular birleşir
  const roads = [], nodesOf = [];
  for (const w of ways) {
    const cuts = [0]; for (let k = 1; k < w.ids.length - 1; k++) if (use.get(w.ids[k]) > 2) cuts.push(k); cuts.push(w.ids.length - 1);
    const links = [];
    for (let c = 1; c < cuts.length; c++) {
      const ids = w.ids.slice(cuts[c - 1], cuts[c] + 1), f = []; let len = 0, cx = 0, cz = 0, n = 0;
      for (let k = 1; k < ids.length; k++) {
        const a = pos.get(ids[k - 1]), b = pos.get(ids[k]), dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < .3) continue; len += l; const m = Math.max(1, Math.round(l / 3));
        for (let s = 0; s < m; s++) { const t = (s + .5) / m, x = a[0] + dx * t, z = a[1] + dz * t; f.push(Math.min(ray(x, z, dz / l, -dx / l, 14), ray(x, z, -dz / l, dx / l, 14))); cx += x; cz += z; n++; }
      }
      f.sort((a, b) => a - b); const q = f.length ? f[Math.floor(f.length * .12)] : 14, md = f.length ? f[Math.floor(f.length * .3)] : 14, zone = n ? zoneAt(cx / n, cz / n) : 'dis';
      let W = w.c[0]; const cls = w.t.highway, one = w.t.oneway === 'yes';
      if (w.t.lanes) W = Math.max(W, 3.5 * +w.t.lanes + 1.5); if (cls === 'residential' && one) W = 5; if (cls === 'primary' && !one) W = 9; if (cls === 'residential' && zone === 'dis') W = 6;
      if (w.bridge && cls === 'pedestrian') W = 4; if (+w.t.genislik) W = +w.t.genislik; // elle (roadEdit tags.genislik)
      const room = 2 * (q - .45); let wd = clamp(Math.min(W, room), Math.min(w.c[1], W), W);
      // çarşıda asfalt daralır ki kaldırıma yer kalsın
      const walkable = w.c[3] && zone !== 'dis' && !/^(service|track|trunk|trunk_link)$/.test(cls) && !w.bridge;
      if (walkable && room > w.c[1] + 2) wd = clamp(room - 2, Math.min(wd, Math.max(w.c[1], W * .72)), wd);
      let sw = walkable ? clamp(md - .2 - wd / 2, 0, zone === 'carsi' ? 2.6 : 1.8) : w.bridge && w.c[3] ? 1.5 : 0; if (sw < .6) sw = 0;
      links.push({ ids, w: wd, sw, len });
    }
    const pcs = [];
    for (const l of links) { const p = pcs.at(-1); if (p && (Math.abs(p.w - l.w) < .9 && Math.abs(p.sw - l.sw) < .8 || l.len < 9)) { const T = p.len + l.len || 1; p.w = (p.w * p.len + l.w * l.len) / T; p.sw = (p.sw * p.len + l.sw * l.len) / T; p.len = T; p.ids.push(...l.ids.slice(1)); } else pcs.push({ ...l, ids: [...l.ids] }); }
    pcs.forEach((s, n) => {
      const cls = w.t.highway, isCar = CLS[cls][3], car = !!w.c[3] && !/^(no|private)$/.test(w.t.motor_vehicle || ''), nm = w.t.name && /\p{L}/u.test(w.t.name) ? w.t.name.replace(/ sokak$/, ' Sokak') : undefined;
      const r = { id: 'w' + w.w.id + (ways.filter(q => q.w === w.w).length > 1 ? 'b' + w.part : '') + (n ? '.' + n : ''), p: s.ids.flatMap(i => pos.get(i).map(r1)), w: r1(s.w), cls, ...(nm ? { name: nm } : {}),
        oneway: w.t.oneway === '-1' ? -1 : /^(yes|1|true)$/.test(w.t.oneway || '') || w.t.junction === 'roundabout' ? 1 : 0, lanes: 0, sidewalk: r1(s.sw) < .6 ? 0 : r1(s.sw),
        surface: w.out && isCar && cls !== 'track' ? 'asphalt' : w.t.surface === 'unpaved' || (cls === 'track' && w.t.surface !== 'asphalt') || cls === 'path' ? 'dirt' : car && cls !== 'living_street' ? 'asphalt' : 'paving', ...(w.bridge ? { bridge: true } : {}), ...(/^(circular|roundabout)$/.test(w.t.junction || '') ? { round: true } : {}), car };
      r.lanes = car ? +w.t.lanes || (r.oneway ? (r.w >= 6.5 ? 2 : 1) : r.w >= 5 ? 2 : 1) : 0;
      roads.push(r); nodesOf.push(s.ids);
    });
  }
  // 5) sınırda karşılıklı tek yönlü uçları dönüş bağlantısıyla kapat (trafik dünyada kalsın)
  const ends = []; roads.forEach((r, i) => { if (!r.car || !r.oneway) return; const ids = nodesOf[i], [s, e] = r.oneway === 1 ? [ids[0], ids.at(-1)] : [ids.at(-1), ids[0]]; if (borders.includes(s)) ends.push({ n: s, k: 'giris' }); if (borders.includes(e)) ends.push({ n: e, k: 'cikis' }); });
  let turn = 0;
  for (const o of ends.filter(e => e.k === 'cikis')) {
    const a = pos.get(o.n); let best = null; for (const i of ends) if (i.k === 'giris') { const b = pos.get(i.n), d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < 60 && (!best || d < best[0])) best = [d, i.n, b]; }
    if (!best) continue; roads.push({ id: 'donus' + ++turn, p: [...a, ...best[2]].map(r1), w: 6, cls: 'trunk_link', oneway: 1, lanes: 1, sidewalk: 0, surface: 'asphalt', car: true }); nodesOf.push([o.n, best[1]]);
  }
  return { roads, nodesOf, pos, turn };
}

/** `order`: yolların ağa girme sırası; trafik turları kenarların sırasına bağlıdır. */
export function buildGraph(roads, nodesOf, pos, order = roads) {
  const deg = new Map(); roads.forEach((r, i) => { if (r.car) nodesOf[i].forEach((n, k) => { const e = k === 0 || k === nodesOf[i].length - 1; deg.set(n, (deg.get(n) || 0) + (e ? 3 : 2)); }); }); // uçlar her zaman düğüm
  let edges = []; const SP = Object.fromEntries(Object.entries(CLS).map(([k, v]) => [k, v[2]]));
  const at = new Map(roads.map((r, i) => [r, i])); order.forEach(r => {
    const i = at.get(r); if (!r.car) return; const ids = nodesOf[i]; let s = 0;
    for (let k = 1; k < ids.length; k++) if (k === ids.length - 1 || deg.get(ids[k]) > 2) {
      const seg = ids.slice(s, k + 1), p = seg.flatMap(n => pos.get(n).map(r1)); s = k; const len = lineLen(p); if (len < .05 && seg[0] === seg.at(-1)) continue;
      edges.push({ A: seg[0], B: seg.at(-1), road: i, p, len: r1(len), speed: Math.min(SP[r.cls], r.w < 4 ? 20 : 99), oneway: r.oneway });
    }
  });
  // en büyük güçlü bağlı bileşen (tek yön dahil gidip dönülebilen ağ)
  const total = edges.length, totalLen = edges.reduce((s, e) => s + e.len, 0), out = new Map(), inn = new Map(), put = (m, a, b) => { const q = m.get(a); q ? q.push(b) : m.set(a, [b]); };
  for (const e of edges) { if (e.oneway >= 0) { put(out, e.A, e.B); put(inn, e.B, e.A); } if (e.oneway <= 0) { put(out, e.B, e.A); put(inn, e.A, e.B); } }
  const reach = (s, ...ms) => { const seen = new Set([s]), st = [s]; while (st.length) { const n = st.pop(); for (const m of ms) for (const q of m.get(n) || []) if (!seen.has(q)) { seen.add(q); st.push(q); } } return seen; };
  const all = new Set(edges.flatMap(e => [e.A, e.B])); let weak = new Set(); { const left = new Set(all); while (left.size) { const c = reach(left.values().next().value, out, inn); for (const n of c) left.delete(n); if (c.size > weak.size) weak = c; } }
  let strong = new Set(); for (const s of [...weak].filter((_, i) => i % 97 === 0)) { if (strong.has(s)) continue; const f = reach(s, out), b = reach(s, inn), c = new Set([...f].filter(x => b.has(x))); if (c.size > strong.size) strong = c; }
  const L = f => edges.filter(f).reduce((s, e) => s + e.len, 0) / totalLen;
  const st = { edges: total, km: totalLen / 1000, weakShare: edges.filter(e => weak.has(e.A)).length / total, weakLen: L(e => weak.has(e.A)), strongShare: edges.filter(e => strong.has(e.A) && strong.has(e.B)).length / total, strongLen: L(e => strong.has(e.A) && strong.has(e.B)) };
  edges = edges.filter(e => strong.has(e.A) && strong.has(e.B));
  const ix = new Map(), nodes = []; const id = n => { if (!ix.has(n)) { ix.set(n, nodes.length / 2); nodes.push(...pos.get(n).map(r1)); } return ix.get(n); };
  return { graph: { nodes, edges: edges.map(e => ({ a: id(e.A), b: id(e.B), road: e.road, p: e.p, len: e.len, speed: e.speed, oneway: e.oneway })) }, st };
}

// Yol gövdesi (bina kırpma ve ML denetimi için) çokgenleri
export function corridors(roads, extra = 0.25) {
  const g = new Grid(), all = [];
  for (const r of roads) {
    if (r.bridge || /^(footway|path|steps|cycleway)$/.test(r.cls)) continue; const h = r.w / 2 + extra;
    for (let i = 2; i < r.p.length; i += 2) {
      const ax = r.p[i - 2], az = r.p[i - 1], dx = r.p[i] - ax, dz = r.p[i + 1] - az, l = Math.hypot(dx, dz); if (l < .1) continue; const ux = dx / l * h, uz = dz / l * h, e = .35;
      const q = [ax - ux * e - uz, az - uz * e + ux, ax + dx + ux * e - uz, az + dz + uz * e + ux, ax + dx + ux * e + uz, az + dz + uz * e - ux, ax - ux * e + uz, az - uz * e - ux]; all.push(q); g.add(bbox(q), q);
    }
  }
  return bb => [...g.near(bb)].filter(q => { const b = bbox(q); return b[0] < bb[2] && b[2] > bb[0] && b[1] < bb[3] && b[3] > bb[1]; });
}
